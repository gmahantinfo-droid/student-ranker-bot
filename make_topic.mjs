// One lesson:  node make_topic.mjs <c1 | v1> <out dir>  -> ten pictures (c) or the explaining video (v), and meta.json      node make_topic.mjs check  -> does every text fit?
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { here, withPage, film } from './chrome.mjs';
import { TOPICS } from './topics.mjs';
const [id, dir] = process.argv.slice(2);
const STORE = 'https://play.google.com/store/apps/details?id=com.edtech.studentranker', plain = x => x.replace(/\*/g, '');
if (id === 'check') {
  let bad = 0; const no = (t, m) => { bad++; console.log(`${TOPICS.indexOf(t) + 1} ${t.title}: ${m}`); };
  const PART = dir ? TOPICS.slice(+dir - 1) : TOPICS; // check 56 = only from topic 56 on
  for (const t of PART) {
    if (t.secs.length !== 7 || t.rev.length < 5 || !t.hook || !t.say || t.secs.some(s => !s.say || s.items.length < 3)) no(t, 'incomplete');
    if (t.title.length > 55 || t.tags.length > 6) no(t, 'long title or tags'); for (const x of t.img) if (!existsSync(join(here, 'topics/img', x + '.jpg'))) no(t, 'no picture ' + x);
    const w = [t.say, ...t.secs.map(s => s.say)].join(' ').split(/\s+/).length; if (w < 85 || w > 165) no(t, w + ' spoken words');
  }
  await withPage('topic_slide.html', 1080, 1350, async p => { for (const t of PART) for (let k = 0; k < t.secs.length + 3; k++) { const b = await p.run(`setup(${JSON.stringify(t)},${k})`); if (b.length) no(t, 'slide ' + b); } });
  await withPage('topic_video.html', 1080, 1920, async p => { for (const t of PART) { const b = await p.run(`setup(${JSON.stringify(t)},null)`); if (b.length) no(t, 'video ' + b); } });
  console.log(PART.length, 'topics,', bad, 'problems'); process.exit(bad ? 1 : 0);
}
const t = TOPICS[+id.slice(1) - 1], out = resolve(dir); if (!t) throw new Error('no topic ' + id);
mkdirSync(out, { recursive: true });
const tags = [...t.tags, 'gk', 'gkinhindi', 'ssc', 'upsc', 'studentranker'].map(x => '#' + x).join(' ');
const save = m => writeFileSync(join(out, 'meta.json'), JSON.stringify({ id, title: t.title, ...m }, null, 1));
const list = t.secs.map(s => `${s.icon} ${s.head}`).join('\n'), app = 'Student Ranker App, Play Store से Install करें (लिंक bio में)';
if (id[0] === 'c') {
  const files = [];
  await withPage('topic_slide.html', 1080, 1350, async p => {
    for (let k = 0; k < t.secs.length + 3; k++) {
      const bad = await p.run(`setup(${JSON.stringify(t)},${k})`); if (bad.length) throw new Error('does not fit: ' + bad);
      writeFileSync(join(out, `${k + 1}.jpg`), await p.shot(93)); files.push(`${k + 1}.jpg`);
    }
  }, 4 / 3);
  save({ kind: 'note', files, caption: `📚 ${t.title}: पूरा टॉपिक एक ही पोस्ट में\n\n${plain(t.hook)}\n\nइस पोस्ट में:\n${list}\n⚡ एक नज़र में रिवीज़न\n\nस्वाइप करके पूरा पढ़ें और सेव कर लें।\n\n📲 पूरे नोट्स और मॉक टेस्ट: ${app}\n\n${tags}` });
} else {
  writeFileSync(join(out, 'topic.json'), JSON.stringify(t));
  execFileSync(process.env.PYTHON || 'python', [join(here, 'topic_audio.py'), out], { stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf8' } });
  const T = JSON.parse(readFileSync(join(out, 'timing.json'), 'utf8'));
  await withPage('topic_video.html', 1080, 1920, async p => {
    const bad = await p.run(`setup(${JSON.stringify(t)},${JSON.stringify(T)})`); if (bad.length) throw new Error('does not fit: ' + bad);
    if (process.env.PEEK) { for (const s of process.env.PEEK.split(',')) { await p.run(`draw(${s})`); writeFileSync(join(out, `peek${s}.jpg`), await p.shot(85)); } return; }
    await film(p, +process.env.SECS || T.end, join(out, 'audio.wav'), join(out, 'video.mp4'), 30, 19);
  });
  const text = `${plain(t.hook)}\n\nइस वीडियो में:\n${list}`, end = `${tags} #shorts`;
  save({ kind: 'reel', files: ['video.mp4'], title: `${t.title}: पूरा टॉपिक आसान भाषा में #shorts #gk`, caption: `🎬 ${t.title}: पूरा टॉपिक आसान भाषा में\n\n${text}\n\n📲 पूरे नोट्स और मॉक टेस्ट: ${app}\n\n${tags}`,
    youtube: `${text}\n\n📲 Student Ranker App: ${STORE}\n\n${end}\n\nचित्र और आवाज़ AI से बनाए गए हैं।` });
}
console.log('made', id, t.title);
