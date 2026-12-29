// Looks at every topic without making anything: does all text fit?  node check.mjs [notes|quiz|film] [from] [to]   (film and quiz need the timings of out/dry.py)
import { readFileSync, existsSync } from 'node:fs'; import { withPage } from './chrome.mjs'; import { lesson, COUNT } from './lib.mjs';
const [what = 'notes', from = 1, to = COUNT] = process.argv.slice(2); let bad = 0, pages = {};
await withPage(what + '.html', 1080, what === 'notes' ? 1350 : 1920, async p => {
  for (let n = +from; n <= +to; n++) { const L = lesson(n); let r = [], t0 = Date.now();
    for (let set = 0; set < (what === 'quiz' ? L.quiz.length : 1); set++) try { await p.open();
      if (what === 'notes') { const x = await p.run(`setup(${JSON.stringify(L)})`); r.push(...x.bad); pages[x.pages] = (pages[x.pages] || 0) + 1; for (let i = 0; i < x.pages; i++) r.push(...await p.run(`show(${i})`)); if (x.pages < 2) r.push('one page'); }
      else { const f = `out/dry/${n}_${what}/timing.json`; r.push(...await p.run(`setup(${JSON.stringify({ ...L, set })},${readFileSync(f, 'utf8')})`)); await p.run('draw(1);draw(T.end/2);draw(T.end-1)'); }
    } catch (e) { r.push(e.message.slice(0, 200)); }
    if (r.length) { bad++; console.log(n, L.title, r.join(' ; ')); } }
});
console.log(what, from, to, 'problems:', bad, JSON.stringify(pages));
