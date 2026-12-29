// Makes one post of the day:  node make.mjs <p5 | q5 | d5> <out dir>   -> pictures or video.mp4, and meta.json for post.mjs
//   p = handwritten notes (pictures), q = 20 questions (video), d = documentary (video); the number is the day: one topic a day, all topics in turn.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { here, withPage, film } from './chrome.mjs';
import { lesson, COUNT } from './lib.mjs';

const [id, dir] = process.argv.slice(2), out = resolve(dir), k = id[0], day = +id.slice(1);
if (!/^[pqd][1-9]\d*$/.test(id)) throw new Error('Use: node make.mjs <p5|q5|d5> <out dir>');
const L = { ...lesson((day - 1) % COUNT + 1), set: Math.floor((day - 1) / COUNT) }; // after the last topic it starts again, with the next set of questions
const STORE = 'https://play.google.com/store/apps/details?id=com.edtech.studentranker';
const APP = '📲 ऐसे नोट्स, वीडियो और मॉक टेस्ट रोज़: Student Ranker App, Play Store से Install करें (लिंक bio में)';
const name = L.title.split(':')[0], plain = s => s.replace(/\*/g, ''), cut = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
const tags = ['studentranker', 'gkinhindi', { maths: 'mathstricks', reasoning: 'reasoning' }[L.kind] || 'gk', ...L.tags].slice(0, 5).map(t => '#' + t).join(' ');
const heads = L.secs.map(s => `${s.icon} ${s.head}`).join('\n');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const save = m => writeFileSync(join(out, 'meta.json'), JSON.stringify({ id, topic: L.title, ...m, caption: cut(m.caption, 2100) }, null, 1));

if (k === 'p') {
  const files = [];
  await withPage('notes.html', 1080, 1350, async p => {
    const r = await p.run(`setup(${JSON.stringify(L)})`); if (r.bad.length || r.pages < 2 || r.pages > 10) throw new Error('notes: ' + JSON.stringify(r));
    for (let i = 0; i < r.pages; i++) { const bad = await p.run(`show(${i})`); if (bad.length) throw new Error(bad.join()); files.push(`${i + 1}.jpg`); writeFileSync(join(out, files[i]), await p.shot(92)); }
  }, 4 / 3); // 1440 x 1800
  save({ kind: 'note', files, title: `${name}: पूरे नोट्स`, caption: `📒 ${L.title}: पूरे टॉपिक के नोट्स, एक ही पोस्ट में\n\n${heads}\n❓ परीक्षा में पूछे गए प्रश्न\n\nसेव कर लो। सुबह 8 बजे इसी टॉपिक के 20 प्रश्न आएँगे, तैयार रहना!\nउस दोस्त को भेजो जो तैयारी कर रहा है।\n\n${APP}\n\n${tags}` });
} else {
  const quiz = k === 'q'; writeFileSync(join(out, 'lesson.json'), JSON.stringify(L));
  execFileSync(process.env.PYTHON || 'python', [join(here, 'voice.py'), quiz ? 'quiz' : 'film', out], { stdio: 'inherit', timeout: 20 * 60e3 });
  const T = JSON.parse(readFileSync(join(out, 'timing.json'), 'utf8'));
  await film(quiz ? 'quiz.html' : 'film.html', `setup(${JSON.stringify(L)},${JSON.stringify(T)})`, T.end, join(out, 'audio.wav'), join(out, 'video.mp4'));
  const Q = L.quiz[L.set % L.quiz.length], n = Q.length;
  const title = quiz ? `${name} के ${n} प्रश्न: कितने सही?` : `${name} की पूरी कहानी, 3 मिनट में`;
  const text = quiz ? `🔥 आज का टेस्ट: ${name}, ${n} प्रश्न\n\n${Q.slice(0, 6).map((q, i) => `${i + 1}. ${q[0]}`).join('\n')}\n… और ${n - 6} प्रश्न वीडियो में\n\nकितने सही हुए? कमेंट में अपना स्कोर लिखो।`
    : `🎬 ${plain(L.hook)}\n\nइस वीडियो में:\n${heads}\n\n⚡ याद रखो:\n${L.rev.slice(0, 4).map(r => `• ${plain(r[0])}: ${plain(r[1])}`).join('\n')}`;
  save({ kind: 'reel', files: ['video.mp4'], title: cut(title, 88) + ' #shorts', caption: `${text}\n\n${APP}\n\n${tags}`, youtube: `${text}\n\n📲 Student Ranker App: ${STORE}\n\n${tags} #shorts\n\nचित्र और आवाज़ कंप्यूटर (AI) से बनी हैं।` });
}
console.log('made', id, L.title);
