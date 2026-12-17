// Opens every automatic note and reel question of bank.json once and lists those whose text does not fit.  node check_bank.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { here, withPage } from './chrome.mjs';
const B = JSON.parse(readFileSync(join(here, 'bank.json'), 'utf8')); let bad = 0, small = 0;
await withPage('auto_note.html', 1080, 1350, async p => { for (const n of B.notes) {
  const r = await p.run(`setup(${JSON.stringify(n)}).then(b=>[b.length,parseInt($('rw').style.fontSize)])`);
  if (r[0]) { bad++; console.log('note', n.id, n.title); } if (r[1] < 28) small++; } });
console.log('notes', B.notes.length, 'bad', bad, 'small text', small); bad = 0;
await withPage('story.html', 1080, 1920, async p => { for (const r of B.reels) {
  const blocks = r.q.flatMap(([q, a, w]) => [{ type: 'ask', q, options: [a, ...w] }, { type: 'reveal', name: a, say: a }]);
  const T = { blocks: blocks.map((_, i) => ({ at: i * 3, options_at: 1, count: 2 })), end: 20 };
  const x = await p.run(`setup(${JSON.stringify({ auto: true, blocks })},${JSON.stringify(T)},'x')`);
  if (x.length) { bad++; console.log('reel', r.id, x, r.topic); } } });
console.log('reels', B.reels.length, 'bad', bad);
