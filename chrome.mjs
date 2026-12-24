// Small helper: headless Chrome page that can be scripted and photographed.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { once } from 'node:events';
export const here = dirname(fileURLToPath(import.meta.url));

export async function withPage(file, width, height, job, scale = 1) {
  const path = process.env.CHROME || ['/usr/bin/google-chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);
  const profile = mkdtempSync(join(tmpdir(), 'reels-'));
  const chrome = spawn(path, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-sandbox',
    '--hide-scrollbars', '--allow-file-access-from-files', `--window-size=${width},${height}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let ws;
  try {
    const port = await new Promise((ok, no) => {
      let s = ''; chrome.stderr.on('data', d => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]); });
      setTimeout(() => no(new Error('Chrome did not start')), 60000).unref();
    });
    const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(p => p.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl); await once(ws, 'open');
    let id = 0; const wait = new Map();
    ws.onmessage = e => { const m = JSON.parse(e.data), w = wait.get(m.id); if (!w) return; wait.delete(m.id); m.error ? w[1](new Error(m.error.message)) : w[0](m.result); };
    const send = (method, params = {}) => new Promise((a, b) => { wait.set(++id, [a, b]); ws.send(JSON.stringify({ id, method, params })); });
    const run = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 900)); return r.result.value; };
    const shot = async (quality = 96) => { for (let k = 0; ; k++) try { return Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality })).data, 'base64'); } // a busy computer can miss one: try again
      catch (e) { if (k > 8) throw e; await new Promise(r => setTimeout(r, 400 * (k + 1))); } };
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
    await send('Page.navigate', { url: pathToFileURL(join(here, file)).href });
    for (let i = 0; i < 200 && !(await run('typeof window.setup=="function"&&document.readyState=="complete"')); i++) await new Promise(r => setTimeout(r, 100));
    return await job({ run, shot });
  } finally {
    ws?.close(); const gone = once(chrome, 'close'); chrome.kill(); await gone;
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  }
}

export async function film({ run, shot }, seconds, audio, out, fps = 30, crf = 16) {
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-i', audio,
    '-vf', 'scale=in_range=full:out_range=tv:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-profile:v', 'high', '-level', '4.2', '-g', '60', '-color_range', 'tv',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = once(ff, 'close'), n = Math.ceil(seconds * fps), t0 = Date.now();
  for (let f = 0; f < n; f++) { await run(`draw(${f / fps})`); if (!ff.stdin.write(await shot())) await once(ff.stdin, 'drain'); }
  ff.stdin.end(); const [code] = await done; if (code) throw new Error('ffmpeg failed ' + code);
  console.log(`video ready: ${out} (${n} frames, ${Math.round((Date.now() - t0) / 1000)} s)`);
}
