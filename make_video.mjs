// Quiz reel: node make_video.mjs <question index> <out dir>     Story reel: node make_video.mjs <story id> <out dir>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { here, withPage, film } from './chrome.mjs';
const what = process.argv[2], out = resolve(process.argv[3]), quiz = /^\d+$/.test(what);
execFileSync(process.env.PYTHON || 'python', [join(here, quiz ? 'audio.py' : 'story_audio.py'), what, out], { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf8' } });
const T = JSON.parse(readFileSync(join(out, 'timing.json'), 'utf8'));
const D = quiz ? JSON.parse(readFileSync(join(here, 'questions.json'), 'utf8'))[what] : JSON.parse(readFileSync(join(here, 'stories', what, 'story.json'), 'utf8'));
await withPage(quiz ? 'template.html' : 'story.html', 1080, 1920, async p => {
  const bad = await p.run(`setup(${JSON.stringify(D)},${JSON.stringify(T)},${JSON.stringify(what)})`);
  if (Array.isArray(bad) && bad.length) throw new Error('text does not fit: ' + bad);
  await film(p, T.end, join(out, 'audio.wav'), join(out, 'video.mp4'));
});
