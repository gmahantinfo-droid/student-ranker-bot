// Reads topics/*.txt: one complete lesson per topic, used for the 10-picture post and for the explaining video.
//   @ images | title | subject | tags       ! cover line      > spoken line (cover, then one per section)
//   # emoji heading                          - point, *highlight*   or   - name | fact      ? name | fact (revision page)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = join(dirname(fileURLToPath(import.meta.url)), 'topics');
const ALL = readdirSync(dir).filter(f => f.endsWith('.txt')).sort().flatMap(f => {
  const out = []; let t, s;
  for (const [n, raw] of readFileSync(join(dir, f), 'utf8').split(/\r?\n/).entries()) {
    const l = raw.trim(); if (!l) continue;
    const k = l[0], v = l.slice(1).trim(), pair = () => v.split('|').map(x => x.trim());
    if (k === '@') { const [img, title, subject, tags] = pair(); out.push(t = { img: img.split(/\s+/), title, subject, tags: tags.split(/\s+/), secs: [], rev: [] }); s = null; }
    else if (k === '!') t.hook = v;
    else if (k === '>') (s || t).say = v;
    else if (k === '#') { const i = v.indexOf(' '); t.secs.push(s = { icon: v.slice(0, i), head: v.slice(i + 1), items: [] }); }
    else if (k === '-') s.items.push(pair());
    else if (k === '?') t.rev.push(pair());
    else throw new Error(`${f}:${n + 1}: ${l.slice(0, 40)}`);
  }
  return out;
});
// topics/order.json fixes the day order (titles); a new lesson goes to the end, so numbers already posted never change.
const ORDER = existsSync(join(dir, 'order.json')) ? JSON.parse(readFileSync(join(dir, 'order.json'), 'utf8')) : [];
const at = t => { const i = ORDER.indexOf(t.title); return i < 0 ? 1e6 : i; };
export const TOPICS = ALL.map((t, i) => [t, at(t), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]);
