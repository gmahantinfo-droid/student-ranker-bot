// Makes one automatic post from bank.json:  node auto.mjs <n5 | r5> <out dir>   -> 1.jpg or video.mp4, and meta.json for post.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { here, withPage } from './chrome.mjs';
const [id, dir] = process.argv.slice(2), out = resolve(dir), i = +id.slice(1);
const B = JSON.parse(readFileSync(join(here, 'bank.json'), 'utf8')), pick = a => a[i % a.length];
const STORE = 'https://play.google.com/store/apps/details?id=com.edtech.studentranker';
const APP = 'Student Ranker App, Play Store से Install करें';
mkdirSync(out, { recursive: true });
const save = m => writeFileSync(join(out, 'meta.json'), JSON.stringify({ id, ...m }, null, 1));
if (id[0] === 'n') {
  const n = B.notes[i % B.notes.length];
  await withPage('auto_note.html', 1080, 1350, async p => {
    const bad = await p.run(`setup(${JSON.stringify(n)})`); if (bad.length) throw new Error('does not fit: ' + bad);
    writeFileSync(join(out, '1.jpg'), await p.shot(94));
  }, 1.5);
  save({ kind: 'note', files: ['1.jpg'], title: n.title, caption: `📘 ${n.title}: परीक्षा के ज़रूरी तथ्य\n\n${pick(['सेव कर लो, परीक्षा से पहले काम आएगा।', 'इनमें से कितने पहले से याद थे? कमेंट करो।', 'एक बार पढ़ो, फिर बिना देखे दोहराओ।', 'उस दोस्त को भेजो जो तैयारी कर रहा है।'])}\n\n📲 ऐसे नोट्स और मॉक टेस्ट: ${APP} (लिंक bio में)\n\n#gk #gknotes #studynotes #sscgd #studentranker` });
} else {
  const r = B.reels[i % B.reels.length], bg = k => `pool/b${(i + k) % 9}.jpg`;
  const hook = pick([`सिर्फ़ तीन सवाल! तीनों सही किए तो मान जाएँगे।`, `रुको! ये तीन सवाल परीक्षा में आ सकते हैं।`, `तीसरे सवाल तक रुकना, असली मज़ा वहीं है!`, `क्या आप तीनों सवाल सही कर पाएँगे?`, `अपना दिमाग़ परखो, सिर्फ़ तीन सवाल में!`, `SSC GD की तैयारी है? तो ये तीन सवाल करके दिखाओ!`, `तीन सेकंड, एक जवाब! तैयार हो?`]);
  const blocks = [{ type: 'scene', img: `pool/h${i % 7}.jpg`, say: hook, kick: pick(['GK चैलेंज', 'आज का टेस्ट', 'दिमाग़ी चुनौती', '3 सवाल']) }];
  r.q.forEach(([q, a, w], k) => {
    const at = (i * 7 + k * 5 + q.length) % 4, options = [...w]; options.splice(at, 0, a); const kick = `सवाल ${k + 1} / 3`;
    blocks.push({ type: 'ask', img: bg(k), q, options, answer: at, kick });
    blocks.push({ type: 'reveal', img: k === 2 ? 'pool/e0.jpg' : bg(k), name: a, kick, say: k === 2 ? `सही जवाब, ${a}! कितने सही हुए? कमेंट करो।` : [`सही जवाब, ${a}!`, `${a}! यही सही जवाब है।`][(i + k) % 2] });
  });
  const sid = 'auto', s = { id: sid, auto: true, badge: '', voice: 'hi-IN-SwaraNeural', mood: pick(['quiz', 'quest', 'happy', 'mystic']), blocks };
  mkdirSync(join(here, 'stories', sid), { recursive: true });
  writeFileSync(join(here, 'stories', sid, 'story.json'), JSON.stringify(s));
  execFileSync(process.execPath, [join(here, 'make_video.mjs'), sid, out], { stdio: 'inherit' });
  const title = `${r.topic}: 3 सवाल, कितने सही?`, text = `${r.q.map(([q], k) => `${k + 1}. ${q}`).join('\n')}\n\nअपना स्कोर कमेंट करो।`, tags = '#gk #gkquiz #gkinhindi #sscgd #studentranker';
  save({ kind: 'reel', files: ['video.mp4'], title: `${title} #shorts #gk`, caption: `${title}\n\n${text}\n\n📲 रोज़ मॉक टेस्ट और नोट्स: ${APP} (लिंक bio में)\n\n${tags}`,
    youtube: `${text}\n\n📲 Student Ranker App: ${STORE}\n\n${tags} #shorts\n\nचित्र AI से बनाए गए हैं।` });
}
console.log('made', id, out);
