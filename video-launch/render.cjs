/**
 * SPREE 30-Second Launch Motion Film — Deterministic CDP Frame Renderer
 * Drives local Google Chrome via Chrome DevTools Protocol (native Node 22 WebSocket),
 * calls window.renderFrame(t) deterministically for every frame, and pipes frames into ffmpeg
 * along with renders/track.wav to produce a broadcast-ready 1920x1080 30fps H.264/AAC MP4.
 *
 * Usage:
 *   node render.cjs --preview   # Fast 9-frame keyframe audit across all 6 scenes
 *   node render.cjs             # Full 900-frame (30.00s @ 30fps) master MP4 render
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const PROJECT_DIR = __dirname;
const RENDERS_DIR = path.join(PROJECT_DIR, 'renders');
const PREVIEW_DIR = path.join(RENDERS_DIR, 'preview');
const AUDIO_WAV = path.join(RENDERS_DIR, 'track.wav');
const OUT_MP4 = path.join(RENDERS_DIR, 'SPREE-Launch-30s.mp4');
const ROOT_COPY_MP4 = path.resolve(PROJECT_DIR, '..', 'SPREE-Launch-30s.mp4');

const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FFMPEG_PATH = 'C:/Users/User/.gemini/antigravity/brain/0cd0a6a5-f1e4-4028-830b-3e70794680c2/scratch/motion-video/node_modules/ffmpeg-static/ffmpeg.exe';

const FPS = 30;
const DURATION = 30.0;
const TOTAL_FRAMES = Math.round(FPS * DURATION); // 900
const WIDTH = 1920;
const HEIGHT = 1080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = cleanUrl === '/' ? '/scene.html' : cleanUrl;
      const fullPath = path.join(PROJECT_DIR, decodeURIComponent(rel));
      if (!fullPath.startsWith(PROJECT_DIR) || !fs.existsSync(fullPath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function waitForChromeWs(debugPort, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chrome DevTools endpoint');
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (evt) => {
      const msg = JSON.parse(evt.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try { this.ws.close(); } catch (_) {}
  }
}

async function main() {
  const isPreview = process.argv.includes('--preview');
  fs.mkdirSync(RENDERS_DIR, { recursive: true });
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });

  const { server, port } = await startStaticServer();
  const debugPort = 9222 + Math.floor(Math.random() * 400);
  const userDataDir = path.join(RENDERS_DIR, '.chrome-profile');
  fs.mkdirSync(userDataDir, { recursive: true });

  const chrome = spawn(CHROME_PATH, [
    '--headless=new',
    '--disable-gpu-sandbox',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    `--window-size=${WIDTH},${HEIGHT}`,
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    'about:blank',
  ], { stdio: 'ignore' });

  let cdp = null;
  try {
    const wsUrl = await waitForChromeWs(debugPort);
    cdp = new CDPClient(wsUrl);
    await cdp.ready;

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH,
      height: HEIGHT,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await cdp.send('Page.enable');
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/scene.html` });

    // Wait for DOM, images, and Google Fonts to finish loading completely
    await new Promise((r) => setTimeout(r, 1500));
    await cdp.send('Runtime.evaluate', {
      expression: `
        Promise.all([
          document.fonts.ready,
          ...Array.from(document.images).map((img) =>
            img.complete ? Promise.resolve() : new Promise((res) => { img.onload = res; img.onerror = res; })
          ),
        ]).then(() => ({ fonts: document.fonts.size, images: document.images.length }))
      `,
      awaitPromise: true,
      returnByValue: true,
    });
    await new Promise((r) => setTimeout(r, 300));

    if (isPreview) {
      const sampleTimes = [
        ['01_s1_intro_2.6s', 2.6],
        ['02_s1_brand_3.7s', 3.7],
        ['03_s2_wall_5.5s', 5.5],
        ['04_s2_macro_8.5s', 8.5],
        ['05_s3_fund_13.0s', 13.0],
        ['06_s4_pill_16.3s', 16.3],
        ['07_s4_drawer_18.95s', 18.95],
        ['08_s4_paid_20.0s', 20.0],
        ['09_s4_credited_21.8s', 21.8],
        ['10_s5_ribbon_24.0s', 24.0],
        ['11_s6_outro_29.0s', 29.0],
      ];
      for (const [label, t] of sampleTimes) {
        await cdp.send('Runtime.evaluate', {
          expression: `window.renderFrame(${t}); new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`,
          awaitPromise: true,
        });
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(PREVIEW_DIR, `${label}.png`), Buffer.from(data, 'base64'));
        console.log('Preview saved:', label);
      }
    } else {
      if (!fs.existsSync(AUDIO_WAV)) {
        throw new Error(`Missing audio track at ${AUDIO_WAV}. Run python audio.py first.`);
      }
      console.log(`Rendering ${TOTAL_FRAMES} frames (${WIDTH}x${HEIGHT} @ ${FPS}fps) + audio -> ${OUT_MP4}`);
      const ff = spawn(FFMPEG_PATH, [
        '-y',
        '-f', 'image2pipe',
        '-vcodec', 'mjpeg',
        '-framerate', String(FPS),
        '-i', 'pipe:0',
        '-i', AUDIO_WAV,
        '-c:v', 'libx264',
        '-preset', 'medium',
        '-crf', '17',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ar', '48000',
        '-shortest',
        '-movflags', '+faststart',
        OUT_MP4,
      ], { stdio: ['pipe', 'inherit', 'pipe'] });

      let ffStderr = '';
      ff.stderr.on('data', (d) => { ffStderr += d.toString(); });

      const t0 = Date.now();
      for (let i = 0; i < TOTAL_FRAMES; i++) {
        const t = i / FPS;
        await cdp.send('Runtime.evaluate', {
          expression: `window.renderFrame(${t.toFixed(6)}); new Promise((r) => requestAnimationFrame(r))`,
          awaitPromise: true,
        });
        const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 96 });
        const buf = Buffer.from(data, 'base64');
        if (!ff.stdin.write(buf)) {
          await new Promise((r) => ff.stdin.once('drain', r));
        }
        if ((i + 1) % 90 === 0 || i === TOTAL_FRAMES - 1) {
          const sec = ((Date.now() - t0) / 1000).toFixed(1);
          console.log(`Frame ${i + 1}/${TOTAL_FRAMES} (${(((i + 1) / TOTAL_FRAMES) * 100).toFixed(0)}%) - ${sec}s`);
        }
      }
      ff.stdin.end();

      const exitCode = await new Promise((resolve) => ff.on('close', resolve));
      if (exitCode !== 0) {
        throw new Error(`ffmpeg exited with code ${exitCode}:\n${ffStderr.slice(-1000)}`);
      }
      fs.copyFileSync(OUT_MP4, ROOT_COPY_MP4);
      console.log('SUCCESS! Rendered:', OUT_MP4);
      console.log('Also copied to:', ROOT_COPY_MP4);
    }
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill(); } catch (_) {}
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
