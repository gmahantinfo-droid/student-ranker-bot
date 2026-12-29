// Posts to Instagram, Facebook and YouTube with their official APIs, every platform at its own time (bot.json, India time):
//   p5 = notes of day 5 (Instagram, Facebook), q5 = 20 questions (all three), d5 = documentary (all three)
//   node post.mjs todo            -> what must be made or posted now (it is made up to 100 minutes early, so it goes out on time)
//   node post.mjs due <id>        -> ends well when the time has come for at least one platform
//   node post.mjs wait            -> seconds until there is something to do again
//   node post.mjs post <id> <dir> -> posts what make.mjs made to the platforms whose time has come; one without its secrets is skipped
//   node post.mjs fail <id>       -> it could not be made; it is tried again later
// posted.json remembers what went where, so nothing is posted twice.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BOT = JSON.parse(readFileSync(join(here, 'bot.json'), 'utf8')), LOG = join(here, 'posted.json');
const log = existsSync(LOG) ? JSON.parse(readFileSync(LOG, 'utf8')) : [];
const E = process.env, V = E.GRAPH_VERSION || 'v24.0', G = `https://graph.facebook.com/${V}`;
const STORE = 'https://play.google.com/store/apps/details?id=com.edtech.studentranker';
const now = E.NOW ? +new Date(E.NOW) : Date.now(), MIN = 60e3, EARLY = 100 * MIN, TRIES = 8;
const today = new Date(now + 330 * MIN).toISOString().slice(0, 10); // India date
const dayNo = Math.round((new Date(today) - new Date(BOT.start)) / 864e5) + 1;
const at = t => +new Date(`${today}T${t}:00+05:30`);
const KINDS = [['p', 'note', BOT.notes], ['q', 'reel', BOT.quiz], ['d', 'reel', BOT.film]];
const sleep = ms => new Promise(r => setTimeout(r, E.FAST ? 1 : ms));

const JOBS = [
  ['facebook', ['META_PAGE_TOKEN', 'FB_PAGE_ID'], facebook],
  ['instagram', ['META_PAGE_TOKEN', 'IG_USER_ID', 'FB_PAGE_ID'], instagram],
  ['youtube', ['YT_CLIENT_ID', 'YT_CLIENT_SECRET', 'YT_REFRESH_TOKEN'], youtube]];
const FN = Object.fromEntries(JOBS.map(([n, , fn]) => [n, fn])), ready = n => JOBS.some(([m, need]) => m === n && need.every(k => E[k]));

// Every platform of a post is a task of its own, with its own time and its own tries. A refused one is tried again
// after 10, 20, 40, 60 ... minutes, on its own day only. "make" counts the times the pictures or the video could not be made.
const find = id => log.find(x => x.id === id), GAP = [10, 20, 40, 60, 90];
const next = (e, n) => e?.last?.[n] ? e.last[n] + GAP[Math.min(4, e.tries[n] - 1)] * MIN : 0;
const tasks = (id0 = '') => !BOT.on || dayNo < 1 ? [] : KINDS.flatMap(([k, , times]) => Object.entries(times).map(([n, t]) => ({ id: k + dayNo, n, t: at(t) }))).filter(({ id, n }) => {
  const e = find(id); return (!id0 || id === id0) && ready(n) && !e?.[n] && (e?.tries?.[n] || 0) < TRIES && (e?.tries?.make || 0) < TRIES; });
const early = x => Math.max(x.t - EARLY, next(find(x.id), x.n), next(find(x.id), 'make')), exact = x => Math.max(x.t, early(x));
const todo = () => [...new Set(tasks().filter(x => now >= early(x)).sort((a, b) => a.t - b.t).map(x => x.id))];
const due = id => tasks(id).filter(x => now >= exact(x)).map(x => x.n);
function wait() { // seconds until the next moment something happens: making starts, a post is due, or a new try
  const t = tasks().flatMap(x => [early(x), exact(x)]).filter(x => x > now); return Math.round(Math.min(600, Math.max(15, (Math.min(...t, now + 600e3) - now) / 1000)));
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
    if (s.status_code === 'ERROR' || i > 90) throw new Error('Instagram processing: ' + JSON.stringify(s));
    await sleep(8000);
  }
}

// Now and then Instagram says "not ready" (9007) for something that is ready a moment later.
async function publish(id, t) {
  for (let n = 1; ; n++) try { return (await call(`${G}/${E.IG_USER_ID}/media_publish`, form(t, { creation_id: id }))).j.id; } catch (e) {
    const s = (await call(`${G}/${id}?fields=status_code`, { headers: { Authorization: `Bearer ${t}` } }).catch(() => ({ j: {} }))).j;
    if (s.status_code === 'PUBLISHED') return (await call(`${G}/${E.IG_USER_ID}/media?limit=1`, { headers: { Authorization: `Bearer ${t}` } })).j.data[0].id; // it did go out
    if (n >= 6 || !/9007|2207027|not ready|"code":[12]\b/.test(e.message)) throw e;
    console.log('Instagram: not ready yet, again in', 20 * n, 's'); await sleep(20e3 * n);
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
  if (q.kind === 'note') {
    const kids = [];
    for (const f of q.files) {
      const c = (await call(`${G}/${u}/media`, form(t, { image_url: (await photo(f, cache)).url, is_carousel_item: 'true' }))).j.id;
      await igReady(c, t); kids.push(c);
    }
    const c = (await call(`${G}/${u}/media`, form(t, { media_type: 'CAROUSEL', children: kids.join(','), caption: q.caption }))).j.id;
    await igReady(c, t);
    return publish(c, t);
  }
  // 1) a public address of our own on GitHub: the only way Instagram takes videos over about a minute (29 Dec 2026: 60 s went
  //    directly, 90 s and more were always refused with ProcessingFailedError / 2207076, and 172 s from an address was fine)
  if (E.GH_TOKEN && E.GITHUB_REPOSITORY) { let w; try {
    w = await webFile(q.id, file);
    const c = (await call(`${G}/${u}/media`, form(t, { media_type: 'REELS', video_url: w.url, caption: q.caption, share_to_feed: 'true' }))).j.id;
    await igReady(c, t);
    return await publish(c, t);
  } catch (e) { console.log('Instagram did not take the address on GitHub, trying a direct upload:', e.message); } finally { await w?.remove(); } }
  // 2) direct upload of our own file
  try {
    const { j } = await call(`${G}/${u}/media`, form(t, { media_type: 'REELS', upload_type: 'resumable', caption: q.caption, share_to_feed: 'true' }));
    await upload(j.uri || `https://rupload.facebook.com/ig-api-upload/${V}/${j.id}`, t, file);
    await igReady(j.id, t);
    return await publish(j.id, t);
  } catch (e) { console.log('Instagram direct upload failed, trying a copy on Facebook:', e.message); }
  // 3) let Instagram fetch the film from Facebook: the post there if it is already out, or else a hidden copy that is only made for this
  if (!cache.fbVideo) cache.fbVideo = cache.hidden = await fbVideo(file, { title: 'copy', published: 'false' }); let src;
  for (let i = 0; i < 60 && !src; i++) {
    const v = (await call(`${G}/${cache.fbVideo}?fields=source,status`, { headers: { Authorization: `Bearer ${t}` } })).j;
    if (v.status?.video_status === 'ready' && v.source) src = v.source; else await sleep(10000);
  }
  if (!src) throw new Error('Facebook copy not ready for Instagram');
  const c = (await call(`${G}/${u}/media`, form(t, { media_type: 'REELS', video_url: src, caption: q.caption, share_to_feed: 'true' }))).j.id;
  await igReady(c, t);
  return publish(c, t);
}

// Puts a file for a few minutes on the releases page of this repository (free, public) and takes it away again.
async function webFile(id, file) {
  const A = `https://api.github.com/repos/${E.GITHUB_REPOSITORY}`, headers = { Authorization: `Bearer ${E.GH_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'posts-bot' };
  const tag = `video-${id}-${Date.now()}`, { j } = await call(A + '/releases', { method: 'POST', headers, body: JSON.stringify({ tag_name: tag, name: tag, body: 'Only here for a few minutes, for Instagram.', prerelease: true }) });
  const remove = async () => { for (const p of [`/releases/${j.id}`, `/git/refs/tags/${tag}`]) await fetch(A + p, { method: 'DELETE', headers }).catch(() => {}); };
  try { return { url: (await call(j.upload_url.replace(/\{.*/, '') + '?name=video.mp4', { method: 'POST', headers: { ...headers, 'Content-Type': 'video/mp4' }, body: file })).j.browser_download_url, remove }; }
  catch (e) { await remove(); throw e; }
}

// the reels address of Facebook takes 90 seconds at most; the normal video address has no such limit
async function fbVideo(file, o) {
  const b = new FormData(); b.append('access_token', E.META_PAGE_TOKEN); for (const k in o) b.append(k, o[k]); b.append('source', new Blob([file], { type: 'video/mp4' }), 'video.mp4');
  return (await call(`https://graph-video.facebook.com/${V}/${E.FB_PAGE_ID}/videos`, { method: 'POST', body: b })).j.id;
}

const fbText = q => q.caption.replace(' (लिंक bio में)', '') + `\n\n${STORE}`;
async function facebook(q, file, cache) {
  const t = E.META_PAGE_TOKEN, p = E.FB_PAGE_ID;
  if (q.kind === 'note') {
    const o = { message: fbText(q) };
    for (const [i, f] of q.files.entries()) o[`attached_media[${i}]`] = JSON.stringify({ media_fbid: (await photo(f, cache)).id });
    return (await call(`${G}/${p}/feed`, form(t, o))).j.id;
  }
  return fbVideo(file, { title: q.title.replace(/ #shorts/, ''), description: fbText(q) });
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

const [cmd, id, dir] = process.argv.slice(2), save = () => writeFileSync(LOG, JSON.stringify(log.slice(-2000), null, 1) + '\n');
const entry = id => { let e = log.find(x => x.id === id); if (!e) log.push(e = { date: today, id }); return e; };
const tried = (e, n) => { (e.tries ||= {})[n] = (e.tries[n] || 0) + 1; (e.last ||= {})[n] = now; };
if (cmd === 'todo') console.log(todo().join(' '));
else if (cmd === 'wait') console.log(wait());
else if (cmd === 'due') { const d = due(id); console.log(id, d.length ? 'now: ' + d.join(', ') : 'is ready, its time has not come'); process.exitCode = d.length ? 0 : 1; }
else if (cmd === 'fail') { tried(entry(id), 'make'); save(); }
else if (cmd === 'post') {
  const m = JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')); if (m.id !== id) throw new Error('Wrong folder for ' + id);
  const q = { ...m, files: m.files.map(f => resolve(dir, f)) }, bytes = q.files.map(f => readFileSync(f));
  if (!bytes.length || bytes.some(b => b.length < 50000)) throw new Error('Files missing or broken for ' + id);
  // META_PAGE_TOKEN may be a long-lived user token: swap it for the page's own token (hidden in the log)
  if (E.META_PAGE_TOKEN && E.FB_PAGE_ID) try {
    const { j } = await call(`${G}/${E.FB_PAGE_ID}?fields=access_token`, { headers: { Authorization: `Bearer ${E.META_PAGE_TOKEN}` } });
    if (j.access_token) { if (E.GITHUB_ACTIONS) console.log('::add-mask::' + j.access_token); E.META_PAGE_TOKEN = j.access_token; }
  } catch (err) { console.log('page token lookup skipped:', err.message); }
  const names = due(id), cache = {}, e = entry(id); e.topic = q.topic;
  if (!names.length) console.log(id, 'nothing is due');
  for (const n of names) {
    tried(e, n); save(); if (q.kind === 'reel' && e.facebook) cache.fbVideo = e.facebook;
    try { e[n] = await FN[n](q, bytes[0], cache); console.log(id, n, 'posted', e[n]); }
    catch (err) { process.exitCode = 1; console.log(`::error::${id} ${n} failed: ${err.message}`); }
    save();
  }
  if (cache.hidden) await call(`${G}/${cache.hidden}`, { method: 'DELETE', headers: { Authorization: `Bearer ${E.META_PAGE_TOKEN}` } }).catch(e => console.log('hidden copy stays:', e.message));
} else { console.error('Use: todo | due <id> | wait | post <id> <dir> | fail <id>'); process.exitCode = 2; }
