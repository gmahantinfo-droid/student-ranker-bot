// The lesson of a day with its pictures: used by the notes post and both videos.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { here } from './chrome.mjs';
const J = f => JSON.parse(readFileSync(join(here, f), 'utf8'));
export const COUNT = readdirSync(join(here, 'lessons')).filter(f => /^\d{3}\.json$/.test(f)).length;
const CUTS = readFileSync(join(here, 'lessons/cuts.txt'), 'utf8').split(/\r?\n/).filter(l => l && l[0] !== '#').map(l => { const [id, cap, ...re] = l.split(' | ').map(x => x.trim()); const at = re.findIndex(x => x[0] === '@'), only = at < 0 ? null : re.splice(at)[0].slice(1); return { id, cap, only, re: `(?<![\\u0900-\\u097f])(?:${re.join('|')})(?!\\u094d)` }; });
// a picture belongs to the topics of the page it came from; "@..." at the end of its line names others (@. = every topic)
const HOME = { g1: 'सिंधु', s1: 'सिंधु', s2: 'सिंधु', s3: 'सिंधु', s4: 'सिंधु', g2: 'वैदिक', g3: 'बौद्ध|जैन|मौर्य', g36: '1857', g186: 'पाचन', g151: 'हिमालय', g152: 'गति', g153: 'गति|ऊष्मा', g157: '^प्रकाश$', g158: 'ध्वनि', g159: 'ISRO', g161: 'विद्युत' };
const CAP = J('lessons/captions.json');
export function lesson(n) {
  const L = J(`lessons/${String(n).padStart(3, '0')}.json`), text = JSON.stringify([L.title, L.secs.map(s => [s.head, s.items, s.more])]);
  const own = CUTS.filter(c => new RegExp(c.only || HOME[c.id.split('.')[0]] || '.').test(L.title)).map(c => [c, (text.match(new RegExp(c.re, 'g')) || []).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  // a chapter picture only keeps its name when the lesson really speaks about it
  const cap = c => { const w = c.replace(/ सामान्य ज्ञान$/, '').split(/[^\u0900-\u0963A-Za-z0-9]+/).filter(x => x.length > 2 && !/^(भारत|भारतीय|प्रमुख|और|विश्व|सामान्य|राष्ट्रीय)$/.test(x)); return w.length && w.filter(x => text.includes(x.slice(0, 5))).length / w.length >= .6 ? c.replace(/ सामान्य ज्ञान$/, '') : ''; };
  // the questions of the morning test are in the notes too: read at five, test yourself at eight
  const key = s => s.replace(/[^\u0900-\u0963A-Za-z0-9]/g, ''), seen = new Set(L.qa.map(x => key(x[0]))), qa = [];
  // the same question in other words (same answer, mostly the same words) comes only once in the notes
  const words = s => new Set(s.replace(/[^\u0900-\u0963A-Za-z0-9 -]/g, ' ').split(/[\s-]+/).filter(w => w.length > 2 && !/^(किस|किसे|किसने|किसके|क्या|कौन|कौनसा|कहाँ|कहां|कब|था|थी|थे|है|हैं|गया|गई|जाता|जाती|वाला|वर्ष|सन्|में|की|का|के|से|को|पर|ने)$/.test(w)));
  const same = (x, y) => { const f = s => key(s).replace(/^(अनुच्छेद|लॉर्ड|भाग|राजा|सम्राट|डॉ)/, '').replace(/[\u0901-\u0903\u093c\u093e-\u094d]/g, '').slice(0, 4); if (f(x[1]) !== f(y[1])) return false; const a = words(x[0]), b = words(y[0]); let n = 0; for (const w of a) if (b.has(w)) n++; return n >= 2 && n / Math.min(a.size, b.size) >= .6; };
  for (const x of [...L.qa, ...L.quiz[0].map(([q, o, a]) => [q, o[a]]).filter(x => !seen.has(key(x[0])))]) if (qa.length < 56 && !qa.some(y => same(x, y))) qa.push(x);
  return { ...L, qa, cuts: own, scenes: L.pics.map(id => ({ id, cap: cap(CAP[id]) })) };
}
