// Small helper: headless Chrome page that can be scripted and photographed.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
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
    const open = async () => {
      await send('Page.navigate', { url: pathToFileURL(join(here, file)).href });
      for (let i = 0; i < 200 && !(await run('typeof window.setup=="function"&&document.readyState=="complete"')); i++) await new Promise(r => setTimeout(r, 100));
    };
    await open(); return await job({ run, shot, open });
  } finally {
    // ask it to close; whatever is still there after a few seconds is stopped (its helpers can hold the pipe open for minutes)
    const gone = new Promise(r => chrome.exitCode !== null ? r() : chrome.once('exit', r)), soon = ms => new Promise(r => setTimeout(r, ms));
    try { ws?.send(JSON.stringify({ id: 1e9, method: 'Browser.close' })); } catch {}
    await Promise.race([gone, soon(5000)]); chrome.kill(); await Promise.race([gone, soon(3000)]); chrome.stderr.destroy(); ws?.close();
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  }
}

// Films a page: several Chrome windows each make one part at the same time, then the parts are joined and the sound is added.
// The settings are the ones Instagram asks for: closed groups of 2 s, no B-frames, no edit list, index at the front.
export async function film(file, start, seconds, audio, out, { fps = 30, crf = 21, workers = +process.env.WORKERS || 4 } = {}) {
  const n = Math.ceil(seconds * fps / 60) * 60, t0 = Date.now(), jobs = [], parts = []; // whole groups
  for (let a = 0, step = Math.ceil(n / 60 / workers) * 60; a < n; a += step) jobs.push([a, Math.min(n, a + step)]);
  const one = async ([a, b], k) => {
    const part = `${out}.${k}.mp4`; parts[k] = part;
    await withPage(file, 1080, 1920, async p => {
      const bad = await p.run(start); if (bad?.length) throw new Error('text does not fit: ' + JSON.stringify(bad).slice(0, 300));
      const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=in_range=full:out_range=tv:flags=lanczos,format=yuv420p', '-c:v', 'libx264',
        '-preset', 'medium', '-crf', String(crf), '-maxrate', '9M', '-bufsize', '18M', '-profile:v', 'high', '-level', '4.2', '-bf', '0', '-g', '60', '-keyint_min', '60', '-sc_threshold', '0', '-flags', '+cgop', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-video_track_timescale', '30000', part], { stdio: ['pipe', 'inherit', 'inherit'] });
      const done = once(ff, 'close');
      for (let f = a; f < b; f++) { await p.run(`draw(${Math.min(seconds, f / fps)})`); if (!ff.stdin.write(await p.shot(92))) await once(ff.stdin, 'drain'); }
      ff.stdin.end(); const [code] = await done; if (code) throw new Error('ffmpeg failed ' + code);
    });
  };
  await Promise.all(jobs.map((j, k) => one(j, k).catch(e => { console.log('::warning::part', k, 'again:', e.message.slice(0, 200)); return one(j, k); })));
  writeFileSync(out + '.txt', parts.map(p => `file '${basename(p)}'`).join('\n'));
  const ff = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', out + '.txt', '-i', audio, '-c:v', 'copy', '-af', 'apad', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', '-t', String(n / fps), '-use_editlist', '0', '-movflags', '+faststart', out], { stdio: 'inherit' });
  const [code] = await once(ff, 'close'); if (code) throw new Error('joining failed ' + code);
  for (const p of [...parts, out + '.txt']) rmSync(p, { force: true });
  console.log(`video ready: ${out} (${n} frames, ${Math.round((Date.now() - t0) / 1000)} s)`);
}
