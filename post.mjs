// Posts to Instagram, Facebook and YouTube with their official APIs.
//   node post.mjs todo            -> ids that are due now: automatic notes (n5) and reels (r5) as bot.json says, and planned items from plan*.json
//   node post.mjs post <id> [dir] -> posts (automatic ones from the folder auto.mjs made); a platform without its secrets is skipped
//   node post.mjs fail <id>       -> an automatic item could not be made: the next run goes on to the next one
// posted.json remembers what went where, so nothing is posted twice.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOPICS } from './topics.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const BOT = JSON.parse(readFileSync(join(here, 'bot.json'), 'utf8')); // hours between two posts
const LOG = join(here, 'posted.json');
const log = existsSync(LOG) ? JSON.parse(readFileSync(LOG, 'utf8')) : [];
const FROM = '2026-12-28'; // everything planned before this day is already scheduled by hand
const LATE = 6; // hours; a missed post older than this is dropped
const plan = readdirSync(here).filter(f => /^plan\d*\.json$/.test(f)).flatMap(f => JSON.parse(readFileSync(join(here, f), 'utf8'))).filter(x => x.date >= FROM);
const now = process.env.NOW ? new Date(process.env.NOW) : new Date();
const today = new Date(+now + 5.5 * 3600e3).toISOString().slice(0, 10); // India date
const hoursLate = (d, t) => (now - new Date(`${d}T${t}:00+05:30`)) / 3600e3;
const due = (d, t) => hoursLate(d, t) >= 0 && hoursLate(d, t) < LATE;
const E = process.env, V = E.GRAPH_VERSION || 'v24.0', G = `https://graph.facebook.com/${V}`;
const STORE = 'https://play.google.com/store/apps/details?id=com.edtech.studentranker';
const sleep = ms => new Promise(r => setTimeout(r, ms));

const isAuto = id => /^[nrcv]\d+$/.test(id); // n note, r quiz reel, c lesson in ten pictures, v lesson video
function item(id, dir) {
  if (isAuto(id)) { const m = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')); if (m.id !== id) throw new Error('Wrong folder for ' + id); return { ...m, files: m.files.map(f => resolve(dir, f)) }; }
  const p = plan.find(x => x.id === id); if (!p) throw new Error('Unknown id ' + id);
  return { ...p, files: p.files.map(f => { const up = join(here, `out/up/${id}.mp4`); return p.kind === 'reel' && existsSync(up) ? up : join(here, f); }) };
}

const JOBS = [
  ['facebook', ['META_PAGE_TOKEN', 'FB_PAGE_ID'], facebook], // first: Instagram takes the reel from Facebook's copy
  ['instagram', ['META_PAGE_TOKEN', 'IG_USER_ID', 'FB_PAGE_ID'], instagram],
  ['youtube', ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN'], youtube]];
// notes are pictures, so they do not go to YouTube
const jobsFor = kind => JOBS.filter(([n, need]) => !(kind === 'note' && n === 'youtube') && need.every(k => E[k]));

const slot = hours => Math.floor((+now / 3600e3 + 5.5) / hours); // counted in India hours: every 3 hours = 0, 3, 6 ... o'clock
function todo() {
  const left = (id, kind) => { const e = log.find(x => x.id === id); return jobsFor(kind).some(([n]) => !e?.[n]); };
  const ids = plan.filter(x => due(x.date, x.time) && left(x.id, x.kind)).map(x => x.id);
  for (const [k, kind] of [['n', 'note'], ['r', 'reel']]) if (BOT[kind] && jobsFor(kind).length) {
    const last = log.filter(x => isAuto(x.id) && x.id[0] === k).at(-1);
    if (!last || Math.floor(last.slot * (last.every || { n: 1, r: 3 }[k]) / BOT[kind]) < slot(BOT[kind])) ids.push(k + (last ? +last.id.slice(1) + 1 : 0)); // if one platform refused it, the next round brings a new one
  }
  // lessons: one topic a day from BOT.lessons.start; c5 and v5 are the pictures and the video of day 5. A failed one is tried again, up to 4 times, an hour apart.
  const L = BOT.lessons, day = L ? Math.round((new Date(today) - new Date(L.start)) / 864e5) + 1 : 0;
  if (day >= 1 && day <= TOPICS.length) for (const [k, kind, t] of [['c', 'note', L.pictures], ['v', 'reel', L.video]]) {
    const id = k + day, e = log.find(x => x.id === id), late = hoursLate(today, t);
    if (late >= 0 && left(id, kind) && jobsFor(kind).length && (e?.tries || 0) < 4 && (!e?.last || +now - e.last > 3300e3)) ids.push(id);
  }
  return ids;
}

async function call(url, opt = {}) {
  const r = await fetch(url, opt), text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { raw: text.slice(0, 300) }; }
  // the address can hold a token, so only its path is ever printed
  if (!r.ok || j.error) throw new Error(`${new URL(url).pathname}: ${r.status} ${JSON.stringify(j.error || j).slice(0, 500)}`);
  return { j, r };
}
const form = (token, o) => ({ method: 'POST', body: new URLSearchParams({ access_token: token, ...o }) });
const upload = (url, token, file) => call(url, { method: 'POST', body: file, headers: { Authorization: `OAuth ${token}`, offset: '0', file_size: String(file.length) } });

// Instagram only takes pictures from a public address, so they are first put, unpublished, on the Facebook page.
async function photo(file, cache) {
  if (cache[file]) return cache[file];
  const t = E.META_PAGE_TOKEN, b = new FormData();
  b.append('access_token', t); b.append('published', 'false'); b.append('temporary', 'true');
  b.append('source', new Blob([readFileSync(file)], { type: 'image/jpeg' }), 'page.jpg');
  const { j } = await call(`${G}/${E.FB_PAGE_ID}/photos`, { method: 'POST', body: b });
  const im = (await call(`${G}/${j.id}?fields=images`, { headers: { Authorization: `Bearer ${t}` } })).j.images;
  return cache[file] = { id: j.id, url: im.sort((x, y) => y.width - x.width)[0].source };
}

async function igReady(id, t) {
  for (let i = 0; ; i++) {
    const s = (await call(`${G}/${id}?fields=status_code,status`, { headers: { Authorization: `Bearer ${t}` } })).j;
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || i > 40) throw new Error('Instagram processing: ' + JSON.stringify(s));
    await sleep(8000);
  }
}

// Instagram often answers 2207076 (upload failed) for a good file, and the next try works. So a reel gets several tries.
async function instagram(q, file, cache) {
  if (q.kind !== 'reel') return instagramOnce(q, file, cache);
  for (let n = 1; ; n++) try { return await instagramOnce(q, file, cache); } catch (e) {
    if (n >= 4 || !/2207076|2207001|2207003|2207020|2207032|2207053|processing|not ready/.test(e.message)) throw e;
    console.log(`Instagram try ${n} failed, again in ${n} min:`, e.message.slice(0, 200)); await sleep(n * 60e3);
  }
}
async function instagramOnce(q, file, cache) {
  const t = E.META_PAGE_TOKEN, u = E.IG_USER_ID;
  if (q.kind === 'note' && q.files.length === 1) {
    const c = (await call(`${G}/${u}/media`, form(t, { image_url: (await photo(q.files[0], cache)).url, caption: q.caption }))).j.id;
    await igReady(c, t);
    return (await call(`${G}/${u}/media_publish`, form(t, { creation_id: c }))).j.id;
  }
  if (q.kind === 'note') {
    const kids = [];
    for (const f of q.files) {
      const c = (await call(`${G}/${u}/media`, form(t, { image_url: (await photo(f, cache)).url, is_carousel_item: 'true' }))).j.id;
      await igReady(c, t); kids.push(c);
    }
    const c = (await call(`${G}/${u}/media`, form(t, { media_type: 'CAROUSEL', children: kids.join(','), caption: q.caption }))).j.id;
    await igReady(c, t);
    return (await call(`${G}/${u}/media_publish`, form(t, { creation_id: c }))).j.id;
  }
  // 1) direct upload of our own file (now encoded 48 kHz AAC, H.264 high@4.2, as Instagram asks)
  try {
    const { j } = await call(`${G}/${u}/media`, form(t, { media_type: 'REELS', upload_type: 'resumable', caption: q.caption, share_to_feed: 'true' }));
    await upload(j.uri || `https://rupload.facebook.com/ig-api-upload/${V}/${j.id}`, t, file);
    await igReady(j.id, t);
    return (await call(`${G}/${u}/media_publish`, form(t, { creation_id: j.id }))).j.id;
  } catch (e) {
    if (!cache.fbVideo) throw e;
    console.log('Instagram direct upload failed, trying the Facebook copy:', e.message);
  }
  // 2) give Instagram the public copy on Facebook, but only after Facebook has finished processing it
  let src;
  for (let i = 0; i < 60 && !src; i++) {
    const v = (await call(`${G}/${cache.fbVideo}?fields=source,status`, { headers: { Authorization: `Bearer ${t}` } })).j;
    if (v.status?.video_status === 'ready' && v.source) src = v.source; else await sleep(10000);
  }
  if (!src) throw new Error('Facebook copy not ready for Instagram');
  const c = (await call(`${G}/${u}/media`, form(t, { media_type: 'REELS', video_url: src, caption: q.caption, share_to_feed: 'true' }))).j.id;
  await igReady(c, t);
  return (await call(`${G}/${u}/media_publish`, form(t, { creation_id: c }))).j.id;
}

const fbText = q => q.caption.replace(' (लिंक bio में)', '') + `\n\n${STORE}`;
async function facebook(q, file, cache) {
  const t = E.META_PAGE_TOKEN, p = E.FB_PAGE_ID;
  if (q.kind === 'note') {
    const o = { message: fbText(q) };
    for (const [i, f] of q.files.entries()) o[`attached_media[${i}]`] = JSON.stringify({ media_fbid: (await photo(f, cache)).id });
    return (await call(`${G}/${p}/feed`, form(t, o))).j.id;
  }
  const { j } = await call(`${G}/${p}/video_reels`, form(t, { upload_phase: 'start' }));
  await upload(j.upload_url, t, file);
  await call(`${G}/${p}/video_reels`, form(t, { upload_phase: 'finish', video_id: j.video_id, video_state: 'PUBLISHED', description: fbText(q) }));
  return j.video_id;
}

async function youtube(q, file) {
  const { j } = await call('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({
    client_id: E.YT_CLIENT_ID, client_secret: E.YT_CLIENT_SECRET, refresh_token: E.YT_REFRESH_TOKEN, grant_type: 'refresh_token' }) });
  const { r } = await call('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST', headers: { Authorization: `Bearer ${j.access_token}`, 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(file.length) },
    body: JSON.stringify({ snippet: { title: q.title, description: q.youtube, categoryId: '27', defaultLanguage: 'hi' },
      status: { privacyStatus: 'public', selfDeclaredMadeForKids: false } }) });
  const v = (await call(r.headers.get('location'), { method: 'PUT', headers: { 'Content-Type': 'video/mp4' }, body: file })).j;
  if (v.status?.privacyStatus !== 'public') console.log('::warning::YouTube kept the video', v.status?.privacyStatus);
  return v.id;
}

const [cmd, id, dir] = process.argv.slice(2), save = () => writeFileSync(LOG, JSON.stringify(log.slice(-3000), null, 1) + '\n');
const start = id => ({ date: today, id, ...(/^[nr]\d/.test(id) && { slot: slot(BOT[id[0] === 'n' ? 'note' : 'reel']), every: BOT[id[0] === 'n' ? 'note' : 'reel'] }) });
if (cmd === 'todo') console.log(todo().join(' '));
else if (cmd === 'fail' && /^[cv]/.test(id)) { const e = log.find(x => x.id === id) || start(id); if (!log.includes(e)) log.push(e); e.tries = (e.tries || 0) + 1; e.last = +now; save(); }
else if (cmd === 'fail') { if (!log.some(x => x.id === id)) { log.push({ ...start(id), failed: true }); save(); } }
else if (cmd === 'post') {
  const q = item(id, dir), bytes = q.files.map(f => readFileSync(f));
  if (!bytes.length || bytes.some(b => b.length < 50000)) throw new Error('Files missing or broken for ' + id);
  const e = log.find(x => x.id === id) || start(id), cache = {}, jobs = jobsFor(q.kind);
  // META_PAGE_TOKEN may be a long-lived user token: swap it for the page's own token (hidden in the log)
  if (E.META_PAGE_TOKEN && E.FB_PAGE_ID) try {
    const { j } = await call(`${G}/${E.FB_PAGE_ID}?fields=access_token`, { headers: { Authorization: `Bearer ${E.META_PAGE_TOKEN}` } });
    if (j.access_token) { if (E.GITHUB_ACTIONS) console.log('::add-mask::' + j.access_token); E.META_PAGE_TOKEN = j.access_token; }
  } catch (err) { console.log('page token lookup skipped:', err.message); }
  if (!jobs.length) console.log(id, 'skipped: no platform is connected yet');
  else if (!log.includes(e)) { log.push(e); save(); }
  if (/^[cv]/.test(id) && jobs.length) { e.tries = (e.tries || 0) + 1; e.last = Date.now(); save(); }
  for (const [name, , fn] of jobs) {
    if (e[name]) { console.log(id, name, 'already posted'); continue; }
    if (q.kind === 'reel' && e.facebook) cache.fbVideo = e.facebook;
    try { e[name] = await fn(q, bytes[0], cache); save(); console.log(id, name, 'posted', e[name]); }
    catch (err) { process.exitCode = 1; console.log(`::error::${id} ${name} failed: ${err.message}`); }
  }
} else { console.error('Use: todo | post <id> [dir] | fail <id>'); process.exitCode = 2; }
