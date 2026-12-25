// Расписание: зеркало Logic.java
const p2 = n => String(n).padStart(2, '0');
const ymd = d => { d = d === undefined ? new Date() : new Date(d); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
const day = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
const atMs = (s, hm) => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10), +hm.slice(0, 2), +hm.slice(3, 5)).getTime();
function addTo(s, n, unit) {
  const d = day(s);
  if (unit !== 'm') { d.setDate(d.getDate() + n * (unit === 'w' ? 7 : 1)); return ymd(d); }
  const dd = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(dd, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return ymd(d);
}
const onDay = (days, s) => !days || !days.length || days.includes((day(s).getDay() + 6) % 7 + 1);
const gap = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const runs = (t, d) => d >= t.start && !(t.until && d > t.until) && onDay(t.days, d) && gap(t.start, d) % Math.max(1, t.step || 1) === 0;
const logOf = (s, id, key) => (s.log || []).find(l => l.task === id && l.key === key);
function complete(s, id, key, st, now) {
  const t = s.tasks.find(x => x.id === id);
  if (!t || logOf(s, id, key)) return null;
  const e = { id: 'j' + now + Math.random().toString(36).slice(2, 6), task: id, pet: t.pet, type: t.type, title: t.title || '', key, at: now, st };
  (s.log = s.log || []).push(e);
  delete t.snooze;
  if (t.mode === 'once') t.ended = true;
  if (t.mode === 'every') t.start = addTo(ymd(now), Math.max(1, t.n || 1), t.unit || 'd');
  return e;
}
function undo(s, logId) {
  const i = s.log.findIndex(l => l.id === logId); if (i < 0) return;
  const l = s.log.splice(i, 1)[0], t = s.tasks.find(x => x.id === l.task); if (!t) return;
  if (t.mode === 'once') t.ended = false;
  if (t.mode === 'every' && !s.log.some(x => x.task === t.id && x.at > l.at)) t.start = l.key.slice(0, 10);
}
// Дела на дату: [{t,key,at,late}]
function dueOn(s, date, now) {
  const today = ymd(now), out = [];
  for (const t of s.tasks || []) {
    if (t.off || t.ended || !t.times.length) continue;
    if (t.mode === 'days') {
      if (!runs(t, date)) continue;
      for (const hm of t.times) {
        const key = date + 'T' + hm, at = atMs(date, hm);
        if (at < (t.since || 0) || logOf(s, t.id, key)) continue;
        out.push({ t, key, at, late: at < now });
      }
    } else {
      const at = atMs(t.start, t.times[0]);
      if (t.start === date || (!t.quiet && date === today && t.start < today && !(t.until && today > t.until))) out.push({ t, key: t.start + 'T' + t.times[0], at, late: at < now });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}
// Курс препарата: сколько приёмов всего и сколько уже прошло без отметки
function course(s, t, now) {
  const from = t.made || 0, today = ymd(now), logs = s.log.filter(l => l.task === t.id);
  let total = 0, miss = 0;
  for (let d = t.start, i = 0; i < 1000 && d <= (t.until || today); d = addTo(d, 1, 'd'), i++) {
    if (!runs(t, d)) continue;
    for (const hm of t.times) { const at = atMs(d, hm); if (at < from) continue; total++; if (at < now - 36e5 && !logs.some(l => l.key === d + 'T' + hm)) miss++; }
  }
  return { total: t.until ? Math.max(total, logs.length) : 0, done: logs.filter(l => l.st === 'done').length, miss: t.off ? 0 : miss };
}
/* Порция. RER = 70 * кг^0.75, коэффициенты: AAHA 2021 Nutrition and Weight Management Guidelines, Box 1. */
const months = (birth, now) => { const a = day(birth), b = new Date(now); return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() - (b.getDate() < a.getDate() ? 1 : 0); };
function portion(p, food, now) {
  const d = p.diet || {}, w = [...(p.weights || [])].sort((a, b) => a.d < b.d ? 1 : -1)[0];
  if (p.species !== 'dog' && p.species !== 'cat') return { why: 'species' };
  if (d.cond === 'special') return { why: 'special' };
  if (!w) return { why: 'weight' };
  if (!p.birth) return { why: 'birth' };
  const m = months(p.birth, now), dog = p.species === 'dog', young = m < 12;
  if (m < 2) return { why: 'baby' };
  if (!young && !d.neut) return { why: 'neut' };
  const k = young ? (dog ? (m < 4 ? [3, 3] : [2, 2]) : [2.5, 2.5]) : d.cond === 'calm' ? (dog ? [1, 1.2] : [1, 1]) : d.neut === 'y' ? (dog ? [1.4, 1.6] : [1.2, 1.4]) : (dog ? [1.6, 1.8] : [1.4, 1.6]);
  const rer = 70 * Math.pow(w.kg, .75), r = { young, kcal: k.map(x => Math.round(rer * x)), old: gap(w.d, ymd(now)) > (young ? 14 : 90) };
  if (!food) return { ...r, why: 'food' };
  if (food.kcal > 0) r.byKcal = r.kcal.map(x => x / food.kcal * 100);
  const t = (food.table || []).filter(x => x.w > 0 && x.g > 0).sort((a, b) => a.w - b.w);
  if (!young && t.length) {
    const i = t.findIndex(x => x.w >= w.kg);
    if (i >= 0 && t[i].w === w.kg) r.byTable = t[i].g;
    else if (i > 0) { const a = t[i - 1], b = t[i]; r.byTable = a.g + (b.g - a.g) * (w.kg - a.w) / (b.w - a.w); }
    else r.outside = true;
  }
  if (!r.byKcal && !r.byTable) r.why = 'food';
  if (r.byKcal && r.byTable) r.apart = r.byTable < r.byKcal[0] * .7 || r.byTable > r.byKcal[1] * 1.3;
  return r;
}
const UNITS = { kcal100: 1, kcalkg: .1, kj100: 1 / 4.184, mjkg: 1000 / 41.84 };
// Разбор текста с упаковки: калорийность и таблица «вес - граммы»
function parseLabel(text) {
  const out = { table: [] }, s = text.replace(/(^|[\s-])[Зз](?=\s*(кг|kg|-|\d))/gm, '$13').replace(/(\d)[ОоOo](?![а-яa-zіїє])/g, '$10').replace(/(\d),(\d)/g, '$1.$2').replace(/[–—−]/g, '-');
  const re = /(\d{1,2}[ .]\d{3}|\d+(?:\.\d+)?)\s*([кkКK][кkсcКKСC][аaАA][лlnпЛLN]|[кkКK][дdДD]?[жjЖJ]|[мmМM][дdДD]?[жjЖJ])/g;
  const hits = []; let m;
  while ((m = re.exec(s))) {
    const u = m[2].toLowerCase(), kind = u.length === 4 ? 'kcal' : /^[мm]/.test(u) ? 'mj' : 'kj';
    let v = +(/^\d{1,2}[ .]\d{3}$/.test(m[1]) && kind !== 'mj' ? m[1].replace(/[ .]/, '') : m[1].replace(' ', ''));
    const aft = s.slice(re.lastIndex, re.lastIndex + 16), bef = s.slice(Math.max(0, m.index - 30), m.index);
    const kg = /^\s*(\/|на|в|per|\|)?\s*1?\s*(кг|kg)/i.test(aft), h = /100\s*(г|g|r)/i.test(aft) || /100\s*(г|g|r)/i.test(bef);
    if (kind === 'mj') v = v * 1000 / 4.184; if (kind === 'kj') v = v / 4.184;
    const per = kg ? v / 10 : h ? v : v > 800 ? v / 10 : v;
    if (per >= 20 && per <= 700) hits.push([kind === 'kcal' ? 0 : 1, Math.round(per)]);
  }
  if (hits.length) out.kcal = hits.sort((a, b) => a[0] - b[0])[0][1];
  const lines = s.split('\n').map(l => ({ l, n: /[кkКK][кkсcКKСC][аaАA][лlnЛL]|%/.test(l) ? [] : [...l.matchAll(/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?/g)].map(x => [+x[1], x[2] ? +x[2] : +x[1]]) }));
  const add = (w, g) => { for (const i of [0, 1]) if (w[i] > 0 && w[i] <= 100 && g[i] >= 5 && g[i] <= 2500 && g[i] > w[i] && !out.table.some(x => x.w === w[i])) out.table.push({ w: w[i], g: g[i] }); };
  const up = a => a.every((x, i) => !i || x[0] > a[i - 1][0]);
  for (let i = 0; i < lines.length; i++) {
    const a = lines[i].n, b = lines[i + 1] && lines[i + 1].n;
    if (a.length >= 3 && b && a.length === b.length && up(a) && up(b) && a[a.length - 1][1] <= 100 && b[0][0] > a[0][0] * 3) { a.forEach((w, j) => add(w, b[j])); i++; }
  }
  if (!out.table.length) { const c = lines.filter(x => x.n.length >= 2 && x.n.length <= 6); if (c.length >= 2) c.forEach(x => add(x.n[0], x.n[1])); }
  out.table.sort((a, b) => a.w - b.w);
  if (out.table.some((x, i) => i && x.g < out.table[i - 1].g)) out.odd = true;
  return out;
}
if (typeof module !== 'undefined') module.exports = { ymd, addTo, onDay, complete, undo, dueOn, course, portion, parseLabel, runs, atMs };
