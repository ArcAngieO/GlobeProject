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

// Groq's docs still list llama-3.3-70b-versatile as production, but this account's key got
// "does not exist or you do not have access to it" from it -- Groq restricts some models per
// account/key even when the key works fine otherwise. llama-3.1-8b-instant is a smaller model
// that's reliably available on free accounts; switch back to a 70B-class model if/when console.groq.com
// confirms this key has access to one (check the Playground's model dropdown, or GET
// https://api.groq.com/openai/v1/models with the key to see exactly what it's allowed to use).
const MODEL = "llama-3.1-8b-instant";

// Ceiling on how long a single reply is allowed to be (tokens, roughly ~4 chars each). This is a
// cap, not a target. Raise it if replies are getting cut off mid-sentence; lower it to bound
// worst-case latency/token spend per message.
const MAX_TOKENS = 250;

// Best-effort per-IP rate limit. Lives in memory, so it resets whenever Vercel spins up a fresh
// function instance (cold start) -- it will NOT stop a determined/distributed abuser by itself.
// It's a cheap first line of defense on top of Groq's own account-level limits.
const RATE_LIMIT = 20; // requests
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

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) {
    res.status(429).json({ error: "Too many messages -- please wait a bit and try again." });
    return;
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: "Server is missing GROQ_API_KEY." });
    return;
  }

  const { message, place, date, history } = req.body || {};
  if (!message || typeof message !== "string") {
    res.status(400).json({ error: "Missing message." });
    return;
  }

  // No retrieval step feeds this -- answers come from the model's own training, not a fetched
  // source. The only safety net is asking it to flag uncertainty on specifics rather than guess.
  const system = `You are TERRA AI, the chat assistant inside an interactive globe app. The user clicked "${place || "an unspecified location"}" and set the date "${date || "unknown"}" on a timeline -- answer with that place and time in mind.

Answer in 1-3 short, plain sentences unless asked for more detail. If you're not confident about a specific detail (an exact name, number, or date), say so briefly rather than stating it as fact.`;

  const messages = [
    { role: "system", content: system },
    ...(Array.isArray(history) ? history.slice(-10) : []),
    { role: "user", content: message },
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
        max_tokens: MAX_TOKENS,
        temperature: 0.3,
        messages,
      }),
    });

    const data = await r.json();

    if (!r.ok) {
      res.status(r.status).json({ error: data?.error?.message || "Groq API error." });
      return;
    }

    const text = data.choices?.[0]?.message?.content || "";
    res.status(200).json({ reply: text });
  } catch (err) {
    res.status(502).json({ error: "Could not reach the AI service." });
  }
};
