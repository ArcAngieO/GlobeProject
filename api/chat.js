// Vercel serverless function — proxies chat requests to Groq's API.
// Keeps GROQ_API_KEY server-side only; the browser never sees it.
//
// Set it in Vercel: Project -> Settings -> Environment Variables -> GROQ_API_KEY.
// Groq's free tier has its own rate limits (requests/tokens per minute and per day) enforced on
// their end regardless of anything below — check console.groq.com -> your account's Limits page
// for the current numbers; this code can't raise or lower those.
//
// Raw fetch, no SDK: this project is explicitly zero-npm-dependency (see CLAUDE.md), and adding
// one here would mean Vercel running `npm install` for this function at deploy time. Groq's API is
// OpenAI-compatible (POST /openai/v1/chat/completions, Bearer auth), so this is the same shape
// you'd use for any OpenAI-compatible provider.
//
// GROUNDING (log.md entry 21): the model gets one tool, `search_events`, over NOAA NCEI's
// earthquake/eruption/tsunami records. The records live in the browser (src/data/events.js), so the
// tool runs THERE, not here. One user question can take several round trips:
//   1. browser POSTs {message, place, lat, lon, date, history, steps: []}
//   2. if the model calls the tool, this returns {toolCalls:[{id,name,arguments}]} instead of a reply
//   3. the browser runs searchEvents() and POSTs again with steps:[{tool_calls, results}] appended
//   4. repeat until the model answers -> {reply}. At most MAX_STEPS tool rounds per question.

// This account's org (console.groq.com -> Limits -> Current Limits -> Chat Completions) only has
// allam-2-7b, openai/gpt-oss-120b, openai/gpt-oss-20b, openai/gpt-oss-safeguard-20b, and
// qwen/qwen3.8-27b -- no Llama-3.x model at all, which is why both llama-3.3-70b-versatile and
// llama-3.1-8b-instant failed with "does not exist or you do not have access to it" even though the
// key itself was valid (confirmed via Groq's own usage dashboard) and those model names are real,
// current Groq models in general -- just not ones this particular account/org has. gpt-oss-120b is
// Groq's own current flagship and is on this account's list. It supports tool calling (one call
// per turn: no parallel tool calls on Groq) and a reasoning_effort of low/medium/high.
const MODEL = "openai/gpt-oss-120b";

// Ceiling on one completion (tokens, roughly ~4 chars each). gpt-oss is a reasoning model: it thinks
// before answering or calling a tool, and Groq's docs warn their 1024 default "may be too low" for
// that, so this is higher than the old 250. Reply LENGTH is set by the system prompt
// ("1-3 short sentences"), not by this cap; the cap only bounds worst-case token spend.
const MAX_TOKENS = 1024;
const REASONING_EFFORT = "low"; // low/medium/high on gpt-oss; low keeps latency and tokens down

const MAX_STEPS = 3;            // tool round trips allowed per question
const MAX_TOOL_RESULT = 8000;   // chars per tool result the browser may send back
const MAX_HISTORY_CHARS = 6000; // chars of earlier conversation forwarded to the model

const TOOLS = [{
  type: "function",
  function: {
    name: "search_events",
    description:
      "Search NOAA NCEI's records of about 9,100 significant earthquakes, volcanic eruptions and tsunamis " +
      "from 4360 BCE to the present. Call it whenever a question involves a specific earthquake, eruption or " +
      "tsunami, or asks what natural disasters happened at a place or in a period. Returns the matching " +
      "records (date, place, magnitude/VEI/wave height, deaths, damage) and how many matched in total.",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        types: { type: "array", items: { type: "string", enum: ["earthquake", "volcano", "tsunami"] },
          description: "Event kinds to include. Omit for all three." },
        from_year: { type: "integer", description: "First year to include. BCE years are negative (500 BCE = -500)." },
        to_year: { type: "integer", description: "Last year to include (inclusive)." },
        country: { type: "string", description: "Country as NOAA names it, e.g. Japan, USA, UK, Indonesia, Italy, Chile." },
        text: { type: "string", description: "A word that must appear in the event's name or place: a volcano, city or region, e.g. Krakatau, Vesuvius, San Francisco, Sumatra." },
        near_lat: { type: "number", description: "With near_lon: only events within near_km of this point." },
        near_lon: { type: "number" },
        near_km: { type: "number", description: "Search radius for near_lat/near_lon, default 500." },
        sort: { type: "string", enum: ["significance", "deaths", "size", "date", "recent"],
          description: "significance (default), deaths, size (magnitude/VEI/wave height), date (oldest first) or recent (newest first)." },
        limit: { type: "integer", description: "How many records to return, 1-10 (default 6)." },
      },
    },
  },
}];

// Best-effort per-IP rate limit. Lives in memory, so it resets whenever Vercel spins up a fresh
// function instance (cold start) -- it will NOT stop a determined/distributed abuser by itself.
// It's a cheap first line of defense on top of Groq's own account-level limits. Only the first
// request of a question counts; its tool round trips (capped at MAX_STEPS) don't.
const RATE_LIMIT = 20; // questions
const RATE_WINDOW_MS = 10 * 60 * 1000; // per 10 minutes
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
    return false;
  }
  entry.count++;
  return entry.count > RATE_LIMIT;
}

const str = (x, max) => (typeof x === "string" ? x.slice(0, max) : "");

// Rebuild the tool-call rounds from what the browser sent, keeping only the fields Groq needs and
// only calls to our one tool. Returns null if the shape is wrong.
function cleanSteps(steps) {
  if (steps == null) return [];
  if (!Array.isArray(steps) || steps.length > MAX_STEPS) return null;
  const out = [];
  for (const s of steps) {
    if (!s || !Array.isArray(s.tool_calls) || !Array.isArray(s.results) || !s.tool_calls.length) return null;
    const calls = s.tool_calls.slice(0, 3).map(c => ({
      id: str(c && c.id, 100), type: "function",
      function: { name: "search_events", arguments: str(c && c.function ? c.function.arguments : c && c.arguments, 2000) || "{}" },
    }));
    if (calls.some(c => !c.id)) return null;
    out.push({ role: "assistant", content: "", tool_calls: calls });
    for (const c of calls) {
      const r = s.results.find(x => x && x.tool_call_id === c.id);
      out.push({ role: "tool", tool_call_id: c.id, name: "search_events",
        content: r ? str(r.content, MAX_TOOL_RESULT) : JSON.stringify({ error: "no result" }) });
    }
  }
  return out;
}

function cleanHistory(history) {
  if (!Array.isArray(history)) return [];
  const out = [];
  let chars = 0;
  for (const m of history.slice(-10).reverse()) { // newest first, so the budget keeps the latest turns
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") continue;
    chars += m.content.length;
    if (chars > MAX_HISTORY_CHARS) break;
    out.unshift({ role: m.role, content: m.content });
  }
  return out;
}

// "take me to ..." (app.js timeTravel()) for a request that isn't a NOAA-tracked disaster: asks the
// model to resolve a historical place/time reference (a person, era, event) into strict JSON the
// browser can fly the globe and timeline to. No tools, no history -- single-shot, short, cheap. Like
// any question outside NOAA's records, this has no retrieval step and can be confidently wrong.
const LOCATE_SYSTEM = `Resolve a short phrase naming a historical place, era, person or event into the single best-matching place and year. Respond with ONLY strict JSON, no prose, no markdown, no code fences, in exactly this shape: {"lat":<number>,"lon":<number>,"year":<integer, negative for BCE>,"month":<integer 1-12, optional>,"day":<integer 1-31, optional>,"label":"<short description under 60 chars, e.g. \\"Stratford-upon-Avon, England, 1600\\">"}. Pick the place and a representative year most associated with the subject. If you cannot confidently identify both a place and an approximate year, respond with exactly {"error":"unknown"}.`;

async function handleLocate(message, res) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "Server is missing GROQ_API_KEY." });
    return;
  }
  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: MODEL,
        max_completion_tokens: 150,
        reasoning_effort: REASONING_EFFORT,
        include_reasoning: false,
        temperature: 0,
        messages: [
          { role: "system", content: LOCATE_SYSTEM },
          { role: "user", content: str(message, 300) },
        ],
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      res.status(r.status).json({ error: data?.error?.message || "Groq API error." });
      return;
    }
    res.status(200).json({ reply: data.choices?.[0]?.message?.content || "" });
  } catch (err) {
    res.status(502).json({ error: "Could not reach the AI service." });
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const { message, place, lat, lon, date, history, steps, mode } = req.body || {};
  if (!message || typeof message !== "string") {
    res.status(400).json({ error: "Missing message." });
    return;
  }

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";

  if (mode === "locate") {
    if (rateLimited(ip)) {
      res.status(429).json({ error: "Too many messages -- please wait a bit and try again." });
      return;
    }
    await handleLocate(message, res);
    return;
  }

  const toolMsgs = cleanSteps(steps);
  if (!toolMsgs) {
    res.status(400).json({ error: "Bad tool steps." });
    return;
  }

  if (!toolMsgs.length && rateLimited(ip)) {
    res.status(429).json({ error: "Too many messages -- please wait a bit and try again." });
    return;
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "Server is missing GROQ_API_KEY." });
    return;
  }

  const coords = Number.isFinite(lat) && Number.isFinite(lon) ? ` (lat ${(+lat).toFixed(2)}, lon ${(+lon).toFixed(2)})` : "";
  const system = `You are TERRA AI, the chat assistant inside an interactive globe app. The user clicked "${str(place, 120) || "an unspecified location"}"${coords} and set the date "${str(date, 40) || "unknown"}" on a timeline -- answer with that place and time in mind.

You have a tool, search_events, over NOAA NCEI's records of significant earthquakes, volcanic eruptions and tsunamis. Whenever the question involves a specific earthquake, eruption or tsunami, or which disasters happened at a place or time, call it first and base every date, magnitude, death toll and damage figure on its results. If the records have nothing relevant, say NOAA has no record of it rather than guessing. You may add general background (causes, effects such as climate impacts) from your own knowledge, but keep it clearly separate from the record figures. The app shows the matching records as a clickable list under your reply, so don't list more than three yourself.

Answer in 1-3 short, plain sentences unless asked for more detail. Plain text only: no tables or headings. If you're not confident about a specific detail (an exact name, number, or date), say so briefly rather than stating it as fact.`;

  const messages = [
    { role: "system", content: system },
    ...cleanHistory(history),
    { role: "user", content: message.slice(0, 2000) },
    ...toolMsgs,
  ];

  try {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MODEL,
        max_completion_tokens: MAX_TOKENS,
        reasoning_effort: REASONING_EFFORT,
        include_reasoning: false,
        temperature: 0.3,
        messages,
        // after the last allowed round, don't offer the tool again, so the model has to answer
        ...(toolMsgs.filter(m => m.role === "assistant").length < MAX_STEPS ? { tools: TOOLS } : {}),
      }),
    });

    const data = await r.json();

    if (!r.ok) {
      res.status(r.status).json({ error: data?.error?.message || "Groq API error." });
      return;
    }

    const msg = data.choices?.[0]?.message || {};
    if (Array.isArray(msg.tool_calls) && msg.tool_calls.length) {
      res.status(200).json({
        toolCalls: msg.tool_calls.map(c => ({ id: c.id, name: c.function?.name, arguments: c.function?.arguments || "{}" })),
      });
      return;
    }
    res.status(200).json({ reply: msg.content || "" });
  } catch (err) {
    res.status(502).json({ error: "Could not reach the AI service." });
  }
};
