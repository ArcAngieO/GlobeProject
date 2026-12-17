// Records a captioned demo of the live TERRA site and writes terra-demo.mp4.
// Run:  cd demo && npm install && npx playwright install chromium && npm run record
const { chromium } = require('playwright');
const ffmpeg = require('ffmpeg-static');
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'https://globe-project-sigma.vercel.app';
const HEADLESS = process.env.HEADLESS === '1'; // a visible window uses the GPU, so the globe is smooth
const W = 1920, H = 1080;
const FRAMES = path.join(__dirname, 'frames');
const OUT = path.join(__dirname, 'terra-demo.mp4');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Caption bar and a visible mouse pointer, added to every page.
const OVERLAY = () => addEventListener('DOMContentLoaded', () => {
  const cap = document.createElement('div');
  cap.id = 'demoCap';
  cap.style.cssText = 'position:fixed;left:50%;top:112px;transform:translateX(-50%);z-index:99999;pointer-events:none;' +
    'max-width:900px;padding:14px 28px;border-radius:12px;background:rgba(3,10,20,.88);border:1px solid #3fd0ff;' +
    'color:#fff;font:600 28px/1.35 system-ui,sans-serif;text-align:center;display:none';
  const dot = document.createElement('div');
  dot.style.cssText = 'position:fixed;left:-50px;top:-50px;width:22px;height:22px;margin:-11px 0 0 -11px;z-index:100000;' +
    'pointer-events:none;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid #fff';
  document.body.append(cap, dot);
  addEventListener('pointermove', (e) => { dot.style.left = e.clientX + 'px'; dot.style.top = e.clientY + 'px'; }, true);
});

const caption = (page, text) => page.evaluate((t) => {
  const c = document.getElementById('demoCap');
  c.textContent = t; c.style.display = 'block';
}, text);

// A step that fails is reported but doesn't stop the recording.
const problems = [];
async function attempt(label, fn) {
  try { await fn(); } catch (e) { problems.push(`${label}: ${e.message.split('\n')[0]}`); }
}

async function click(page, selector) {
  await attempt(`click ${selector}`, async () => {
    const el = page.locator(selector).first();
    await el.waitFor({ state: 'visible', timeout: 5000 });
    const b = await el.boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 });
    await sleep(200);
    await el.click({ timeout: 5000 });
  });
}

async function open(page, file) {
  await page.goto(`${BASE}/${file}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await sleep(5000);
}

const setDate = (page, values) => page.evaluate((v) => {
  for (const [id, value] of Object.entries(v)) {
    const el = document.getElementById(id);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
}, values);

async function drag(page, x1, y1, x2, y2) {
  await page.mouse.move(x1, y1, { steps: 10 });
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 50 });
  await page.mouse.up();
}

const ask = (page, text) => attempt(`ask "${text}"`, async () => {
  await click(page, '#q');
  await page.locator('#q').pressSequentially(text, { delay: 45 });
  await page.keyboard.press('Enter');
});

// Records exactly `seconds` of the page while `actions` runs.
async function record(page, index, seconds, actions) {
  const dir = path.join(FRAMES, String(index).padStart(2, '0'));
  fs.mkdirSync(dir, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => {
    const file = `${String(frames.length).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(f.data, 'base64'));
    frames.push({ file, t: f.metadata.timestamp });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H });
  const start = Date.now();
  const at = async (s) => { const ms = start + s * 1000 - Date.now(); if (ms > 0) await sleep(ms); };
  await actions(at);
  const took = (Date.now() - start) / 1000;
  if (took > seconds + 0.5) problems.push(`part ${index} needed ${took.toFixed(1)}s of its ${seconds}s, so its last steps may be cut off`);
  await at(seconds);
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  if (!frames.length) throw new Error(`No frames captured for part ${index}`);

  const list = frames.map((f, i) => {
    const next = frames[i + 1];
    return `file '${f.file}'\nduration ${next ? Math.max(next.t - f.t, 0.001).toFixed(3) : '0.04'}`;
  });
  fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n') + '\n');
  const clip = path.join(FRAMES, `${String(index).padStart(2, '0')}.mp4`);
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'),
    '-vf', `scale=${W}:${H},fps=30,tpad=stop_mode=clone:stop_duration=${seconds},format=yuv420p`,
    '-t', String(seconds), '-c:v', 'libx264', '-crf', '23', '-preset', 'medium', clip]);
  console.log(`part ${index}: ${seconds}s, ${frames.length} frames`);
  return clip;
}

// ---- The video: [page to load, seconds, setup before recording, actions while recording] ----
const PARTS = [
  ['index.html', 8, null, async (p) => {
    await caption(p, 'TERRA: an interactive globe of real earthquakes, eruptions and tsunamis');
  }],
  ['index.html', 11, null, async (p, at) => {
    await caption(p, 'Explore: drag to rotate, scroll to zoom, click anywhere for details');
    await at(1); await drag(p, 1100, 540, 800, 580);
    await at(3.5); await click(p, '#zIn');
    await at(5); await p.mouse.move(830, 505, { steps: 20 }); await p.mouse.click(830, 505);
  }],
  ['index.html', 10, null, async (p, at) => {
    await caption(p, 'Layers: real NOAA wind, grid, borders, events and voyages');
    await at(1.5); await click(p, '[data-layer=wind]');
    await at(3); await click(p, '[data-layer=wind]');
    await at(4.5); await click(p, '[data-layer=grid]');
    await at(6); await click(p, '[data-layer=borders]');
    await at(7.5); await click(p, '#zIn');
  }],
  ['index.html', 11, null, async (p, at) => {
    await caption(p, 'Timeline: jump through historical eras, from ancient to modern');
    await at(1.5); await click(p, '#erasTab');
    await at(5); await click(p, 'text=RENAISSANCE');
  }],
  ['index.html', 9, null, async (p, at) => {
    await caption(p, 'Events: open any NOAA record near the selected date');
    await at(2); await click(p, '#nearList > *');
  }],
  ['index.html', 11, async (p) => { await setDate(p, { year: 1912, month: 4, day: 14 }); await sleep(3000); }, async (p, at) => {
    await caption(p, "Voyages: follow RMS Titanic's route, with cited sources");
    await at(2.5); await click(p, '#nearList > *');
  }],
  ['index.html', 15, null, async (p, at) => {
    await caption(p, 'AI chat: ask about disasters or historical trade routes');
    await at(1); await click(p, '#openChat');
    await at(2.5); await ask(p, 'deadliest earthquakes in Japan');
    await at(8); await ask(p, 'tell me about the spice trade');
  }],
  ['index.html', 7, null, async (p, at) => {
    await caption(p, 'Random: land on a surprise date');
    await at(1.5); await click(p, '#randomDateBtn');
  }],
  ['weather.html', 17,
    // Visit each layer first so it is already downloaded when recorded.
    async (p) => {
      for (const name of ['Jet stream · 250 hPa', 'Air temperature', 'Precipitation rate', 'Sea-level pressure']) {
        await click(p, `#layerList button:text-is('${name}')`); await sleep(5000);
      }
      await open(p, 'weather.html');
    },
    async (p, at) => {
      await caption(p, 'Weather: live global data from NOAA GFS and NASA satellites');
      await at(3); await click(p, "#layerList button:text-is('Jet stream · 250 hPa')");
      await at(6); await click(p, "#layerList button:text-is('Air temperature')");
      await at(9); await click(p, "#layerList button:text-is('Precipitation rate')");
      await at(12); await click(p, "#layerList button:text-is('Sea-level pressure')");
      await at(14.5); await p.mouse.move(960, 500, { steps: 20 }); await p.mouse.click(960, 500);
    }],
  ['flights.html', 12,
    async (p) => {
      await attempt('wait for flights', () => p.waitForFunction(
        () => /[1-9]/.test(document.getElementById('stCount').textContent), null, { timeout: 45000 }));
      await sleep(3000);
    },
    async (p, at) => {
      await caption(p, 'Flights (beta): live aircraft from adsb.fi. Coverage is partial');
      await at(2); await click(p, '#zIn');
      await at(3.5); await click(p, '#zIn');
      await at(7);
      await attempt('click a plane', async () => {
        const found = await p.evaluate(() => {
          const globe = document.getElementById('globe'), probe = document.getElementById('probe');
          const fire = (type, x, y) => globe.dispatchEvent(new PointerEvent(type,
            { clientX: x, clientY: y, pointerId: 1, bubbles: true, isPrimary: true, button: 0 }));
          for (let d = 0; d < 300; d += 7) for (let a = 0; a < 6.28; a += 7 / (d + 7)) {
            const x = innerWidth / 2 + d * Math.cos(a), y = innerHeight / 2 + d * Math.sin(a);
            try { fire('pointerdown', x, y); } catch (e) {}
            fire('pointerup', x, y);
            if (getComputedStyle(probe).display !== 'none' && /speed|altitude/i.test(probe.innerText)) return true;
          }
          return false;
        });
        if (!found) throw new Error('no plane found near the middle of the screen');
      });
    }],
  ['index.html', 5, null, async (p) => {
    await caption(p, 'TERRA, by Angelina Christianson and Trenten Moore');
  }],
];

async function launch() {
  for (const channel of ['chrome', 'msedge', undefined]) {
    try { return await chromium.launch({ channel, headless: HEADLESS, args: ['--kiosk', '--window-position=0,0', '--force-device-scale-factor=1'] }); }
    catch (e) { if (!channel) throw e; }
  }
}

(async () => {
  fs.rmSync(FRAMES, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
  const browser = await launch();
  const clips = [];
  for (let i = 0; i < PARTS.length; i++) {
    const [file, seconds, setup, actions] = PARTS[i];
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await context.addInitScript(OVERLAY);
    const page = await context.newPage();
    await open(page, file);
    // Playwright resizes the window to fit the page, so go full screen after it has loaded.
    if (!HEADLESS) {
      await attempt('full screen', async () => {
        const cdp = await context.newCDPSession(page);
        const { windowId } = await cdp.send('Browser.getWindowForTarget');
        await cdp.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } });
        await cdp.detach();
        await sleep(1500);
      });
    }
    if (setup) await setup(page);
    clips.push(await record(page, i + 1, seconds, (at) => actions(page, at)));
    await context.close();
  }
  await browser.close();

  const listFile = path.join(FRAMES, 'clips.txt');
  fs.writeFileSync(listFile, clips.map((c) => `file '${path.basename(c)}'`).join('\n') + '\n');
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile,
    '-c', 'copy', '-movflags', '+faststart', OUT]);

  const info = spawnSync(ffmpeg, ['-i', OUT], { encoding: 'utf8' }).stderr;
  const [, h, m, s] = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const length = h * 3600 + m * 60 + Number(s);
  console.log(`\nWrote ${OUT}: ${length.toFixed(1)}s, ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB`);
  if (length < 60 || length > 120) { console.error('LENGTH IS OUTSIDE 60-120 SECONDS'); process.exitCode = 1; }
  if (problems.length) console.warn('\nSteps that did not work (check these in the video):\n- ' + problems.join('\n- '));
})();
