// Labels and their status, kept with each box in Tool Ctrl's record (TC-R190 to TC-R218).
// The same file is in Tool Ctrl and Box Ctrl: Tool Ctrl writes labels, and Box Ctrl only reads them. No page code here.
//
// A box or drawer has   label: { off, group, text: {c1, c2, of}, icon, by, m, left, right, sent, printed, seen }
//   text      typed contents. With `of` it was brought in, and holds only while the tools inside are the same
//   by        'picked' or 'suggested' (IC-9). m is the name the icon was looked up for
//   left, right   { icon, by, m, c1, c2 } for a drawer named in two parts (TC-R191)
//   sent      when it was sent to Box Ctrl
//   printed   { at, date, said, ok, redo }: what the label on the box says, and what you've accepted since (TC-R197, TC-R203)
//   seen      the newest print answer this label already knows about
// The status isn't stored. It follows from these, so an edit can never leave it wrong.
import { OTHER, startGroups } from './label.js';

const LINE = 40, NAME = 20, KIND = 28;
export const PRINTS_PATH = 'box-ctrl-prints.json', PRINTS_KIND = 'box-ctrl-prints';
export const NEEDS = ['Changed', 'New', 'Sent'];
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const byId = (a, b) => a.localeCompare(b, undefined, { numeric: true });

export const labelsOn = (rec) => !!rec?.meta?.labels?.on;
export const groupsOf = (rec) => rec?.meta?.labels?.groups || startGroups();
export const groupById = (rec, id) => { const g = groupsOf(rec); return g.find((x) => x.id === id) || g.find((x) => x.id === OTHER) || g[g.length - 1]; };
export const startLabels = (groups = startGroups()) => ({ on: true, groups, iconSet: '' });

// ---------- which labels there are ----------
// VISE GRIPS | PLIERS is one drawer with a left and a right label
export function sideNames(name) {
  const p = String(name || '').split('|').map((x) => x.trim());
  return p.length === 2 && p[0] && p[1] ? p : null;
}
export function targetOf(rec, key) {
  const box = rec.containers.find((c) => c.id === key);
  if (box) return { key, box, comp: null, holder: box };
  const comp = rec.compartments.find((k) => k.id === key);
  return comp ? { key, box: rec.containers.find((c) => c.id === comp.containerId), comp, holder: comp } : null;
}
// Each box in use and each named drawer in it, in number order (TC-R190, TC-E25)
export function labelKeys(rec, { off = false } = {}) {
  const out = [], comps = new Map();
  for (const k of rec.compartments) { if (!comps.has(k.containerId)) comps.set(k.containerId, []); comps.get(k.containerId).push(k); }
  for (const c of rec.containers.filter((x) => x.status === 'active').sort((a, b) => byId(a.id, b.id))) {
    if (off || !c.label?.off) out.push(c.id);
    for (const k of (comps.get(c.id) || []).sort((a, b) => a.type.localeCompare(b.type) || a.n - b.n)) if (String(k.name || '').trim() && (off || !k.label?.off)) out.push(k.id);
  }
  return out;
}

// ---------- what a label says ----------
// Whole tool names into two lines of 40, never cutting a word. Copied from core.js; a test compares them.
export function packLines(names, width = LINE) {
  const lines = ['', '']; let li = 0; const left = [];
  for (const n of names) {
    if (n.length > width) { left.push(n); continue; }
    while (li < 2) { const next = lines[li] ? `${lines[li]} · ${n}` : n; if (next.length <= width) { lines[li] = next; break; } li += 1; }
    if (li > 1) left.push(n);
  }
  return { c1: lines[0], c2: lines[1], left };
}
export function toolsFor(rec, t) {
  const at = new Set([t.key]);
  if (!t.comp) for (const k of rec.compartments) if (k.containerId === t.key) at.add(k.id);
  return rec.items.filter((i) => i.status === 'active' && at.has(i.place));
}
const listed = (c1, c2) => [c1, c2].join(' · ').split(/\s*·\s*/).map((x) => x.trim()).filter(Boolean);
const asSet = (c1, c2) => listed(c1, c2).map((x) => x.toLowerCase()).sort().join('|');
// From the tools inside, unless you typed your own (TC-R193)
export function contentsOf(rec, t) {
  const auto = packLines(toolsFor(rec, t).map((i) => i.name)), tx = t.holder.label?.text;
  if (tx && (tx.of == null || tx.of === asSet(auto.c1, auto.c2))) return { c1: tx.c1 || '', c2: tx.c2 || '', typed: tx.of == null, left: auto.left };
  return { c1: auto.c1, c2: auto.c2, typed: false, left: auto.left };
}
// Labels whose contents came from Box Ctrl but differ from the tools here, still waiting for you to pick (TC-R221)
export const autoContents = (rec, t) => contentsOf(rec, { ...t, holder: { ...t.holder, label: null } });
export const toChoose = (rec) => labelKeys(rec, { off: true }).filter((k) => { const t = targetOf(rec, k), l = t.holder.label; return l?.ask && l.text && l.text.of == null && !sameContents(l.text, autoContents(rec, t)); });
export const chooseContents = (rec, keys, who) => editLabels(rec, keys, (l) => { delete l.ask; if (who === 'tool') delete l.text; });
export const heldAs = (rec, t) => { const a = packLines(toolsFor(rec, t).map((i) => i.name)); return asSet(a.c1, a.c2); };
export const sameContents = (a, b) => asSet(a.c1, a.c2) === asSet(b.c1, b.c2);

const MAKER_GROUPS = ['Festool', 'Milwaukee', 'DEWALT', 'Bosch', 'Makita', 'Wera', 'Knipex'];
// Until you choose one, a label's group is its first tool's maker, or its kind of tool
export function groupIdOf(rec, t) {
  const gs = groupsOf(rec), set = t.holder.label?.group;
  if (set && gs.some((g) => g.id === set)) return set;
  const items = toolsFor(rec, t), m = items.find((i) => MAKER_GROUPS.includes(i.brand)), tier = items[0]?.tier;
  const name = m ? m.brand : tier === 'Hand' ? 'Hand tools' : tier === 'Consumable' ? 'Consumables' : tier === 'Power' ? 'Power tools' : 'Other';
  return (gs.find((g) => g.name.toLowerCase() === name.toLowerCase()) || gs.find((g) => g.id === OTHER) || gs[gs.length - 1]).id;
}
// IC-14: an icon that comes without its mark counts as Picked
export const iconMark = (l) => (l?.by ? l.by : l?.icon ? 'picked' : '');
const iconIn = (l) => ({ icon: l?.icon || '', by: iconMark(l) });

// The label as it would print now. A drawer in two parts has two parts here (TC-R191).
export function saidNow(rec, key, { whole = false } = {}) {
  const t = targetOf(rec, key); if (!t || !t.box) return null;
  const l = t.holder.label || {}, name = t.comp ? t.comp.name : t.box.name, sides = !whole && t.comp && sideNames(name);
  const base = { id: key, kind: String(t.comp ? t.box.name : t.box.kind || t.box.kindOfBox || '').slice(0, KIND), group: groupIdOf(rec, t) };
  if (sides) return { ...base, parts: sides.map((n, i) => { const s = (i ? l.right : l.left) || {}; return { side: i ? '>' : '<', name: n.slice(0, NAME), c1: s.c1 || '', c2: s.c2 || '', icon: s.icon || '' }; }) };
  const con = contentsOf(rec, t);
  return { ...base, parts: [{ side: '', name: String(name || '').slice(0, NAME), c1: con.c1, c2: con.c2, icon: l.icon || '' }] };
}
// As rows Box Ctrl can draw
export function rowsFrom(said, extra = {}) {
  return said.parts.map((p) => ({ ...extra, key: said.id, id: said.id + (p.side ? ` ${p.side}` : ''), side: p.side, name: p.name, kind: said.kind, c1: p.c1, c2: p.c2, groupId: said.group, icon: p.icon }));
}
// What's different between two labels. The same contents in another order don't count (TC-R202).
export function differs(a, b) {
  if (!a || !b) return ['name'];
  const out = [], up = (s) => String(s || '').trim().toUpperCase(), any = (f) => a.parts.length !== b.parts.length || a.parts.some((p, i) => f(p, b.parts[i]));
  if (a.id !== b.id) out.push('number');
  if (any((p, q) => up(p.name) !== up(q.name))) out.push('name');
  if (up(a.kind) !== up(b.kind)) out.push('kind');
  if (a.parts.length === b.parts.length && any((p, q) => !sameContents(p, q))) out.push('contents');
  if (a.group !== b.group) out.push('group');
  if (a.parts.length === b.parts.length && any((p, q) => p.icon !== q.icon)) out.push('icon');
  return out;
}

// ---------- status (TC-R190, TC-R200 to TC-R204) ----------
export function statusOf(rec, key) {
  const t = targetOf(rec, key), l = t?.holder.label || {}, p = l.printed;
  if (!t) return { state: 'Off' };
  if (l.off) return { state: 'Off', date: p?.date || '' };
  if (l.sent) return { state: 'Sent', at: l.sent, date: p?.date || '' };
  if (!p) return { state: 'New' };
  const now = saidNow(rec, key), diff = differs(p.said, now);
  if (!p.redo && (!diff.length || (p.ok && !differs(p.ok, now).length))) return { state: 'Printed', date: p.date };
  return { state: 'Changed', date: p.date, diff, said: p.said, now };
}
// Why a label is out of date, in words
export function whyChanged(s) {
  if (s.state !== 'Changed') return '';
  if (!s.diff.length) return 'You asked for a new one';
  if (s.diff.includes('contents') && s.said.parts.length === 1) {
    const was = listed(s.said.parts[0].c1, s.said.parts[0].c2), is = listed(s.now.parts[0].c1, s.now.parts[0].c2), has = (l, x) => l.some((y) => y.toLowerCase() === x.toLowerCase());
    const out = was.filter((x) => !has(is, x)), inn = is.filter((x) => !has(was, x));
    if (s.diff.length === 1 && out.length === 1 && !inn.length) return `${out[0]} moved out, and the label lists it`;
    if (s.diff.length === 1 && !out.length && inn.length === 1) return `${inn[0]} is new on the label`;
  }
  const w = s.diff.map((d) => ({ number: 'number', name: 'name', kind: 'kind', contents: 'contents', group: 'group', icon: 'icon' }[d]));
  return `The ${w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0]} changed`;
}
export function labelRows(rec, opts) { return labelKeys(rec, opts).map((key) => ({ key, ...statusOf(rec, key) })); }
export function labelCounts(rec) {
  const n = { New: 0, Sent: 0, Printed: 0, Changed: 0 };
  for (const r of labelRows(rec)) n[r.state] += 1;
  return { ...n, needs: n.New + n.Sent + n.Changed, has: n.Printed, all: n.New + n.Sent + n.Changed + n.Printed };
}

// ---------- changing it. Each hands back what Undo needs ----------
export function editLabels(rec, keys, fn) {
  const undo = [];
  for (const key of keys) {
    const t = targetOf(rec, key); if (!t) continue;
    undo.push([key, clone(t.holder.label)]);
    fn((t.holder.label ||= {}), t);
  }
  return undo;
}
export function undoLabels(rec, undo) { for (const [key, was] of undo) { const t = targetOf(rec, key); if (!t) continue; if (was) t.holder.label = clone(was); else delete t.holder.label; } }
export const sendLabels = (rec, keys, now) => editLabels(rec, keys, (l, t) => { if (!l.group) l.group = groupIdOf(rec, t); delete l.off; l.sent = now; }); // TC-R196
export const takeBack = (rec, keys) => editLabels(rec, keys, (l) => { delete l.sent; });
export const setOff = (rec, keys, off) => editLabels(rec, keys, (l) => { if (off) { l.off = true; delete l.sent; } else delete l.off; });
export const keepLabel = (rec, keys) => editLabels(rec, keys, (l, t) => { if (l.printed) { l.printed.ok = saidNow(rec, t.key); delete l.printed.redo; } delete l.sent; }); // TC-R203
// By hand, on one or many (TC-R198)
export const setStatus = (rec, keys, state, { now, date }) => editLabels(rec, keys, (l, t) => {
  delete l.off;
  if (state === 'Sent') { if (!l.group) l.group = groupIdOf(rec, t); l.sent = now; return; }
  delete l.sent; l.seen = now;
  if (state === 'New') delete l.printed;
  if (state === 'Printed') l.printed = { at: now, date, said: saidNow(rec, t.key), hand: true };
  if (state === 'Changed') { if (l.printed) l.printed.redo = true; }
});

// ---------- print answers (BX-R226, BX-R227) ----------
// Box Ctrl writes these beside the record; Tool Ctrl takes them in when it syncs.
export const emptyPrints = () => ({ kind: PRINTS_KIND, version: 1, prints: [] });
export function readPrints(text) {
  let o; try { o = JSON.parse(text); } catch { return null; }
  return o?.kind === PRINTS_KIND && Array.isArray(o.prints) ? { kind: PRINTS_KIND, version: 1, prints: o.prints.filter((p) => p && p.id && p.at && Array.isArray(p.labels)) } : null;
}
export const PRINTS_KEEP = 200;
export function addPrints(doc, entries) {
  const have = new Set(doc.prints.map((p) => p.id));
  return { ...doc, prints: [...doc.prints, ...entries.filter((e) => !have.has(e.id))].slice(-PRINTS_KEEP) };
}
// A label printed before the numbers started over belongs to the box that had that number then (TC-R217)
export function keyAfter(rec, key, since = '') {
  for (const r of rec.meta?.renumbers || []) {
    if (r.at > since) key = moveKey(new Map(r.map), key);
    if (r.undone && r.undone > since) key = moveKey(new Map(r.map.map(([a, b]) => [b, a])), key);
  }
  return key;
}
export function moveKey(map, key) {
  const m = /^(.+?-\d+)(-[DTB]\d+)?$/.exec(key || ''); if (!m) return key;
  return map.has(m[1]) ? map.get(m[1]) + (m[2] || '') : key;
}
export function applyPrints(rec, prints) {
  const done = [];
  for (const p of [...(prints || [])].sort((a, b) => a.at.localeCompare(b.at))) {
    for (const x of p.labels) {
      const t = targetOf(rec, keyAfter(rec, x.key, p.at)); if (!t) continue;
      const l = (t.holder.label ||= {});
      if (l.seen && l.seen >= p.at) continue;
      l.printed = { at: p.at, date: p.date, said: clone(x.said) }; l.seen = p.at;
      if (l.sent && l.sent <= p.at) delete l.sent;
      done.push(t.key);
    }
  }
  return done;
}

// ---------- icons (IC-9 to IC-17) ----------
// find is match.js's suggestIcon, handed in so this file has no list of icons of its own
const slots = (t) => { const s = t.comp && sideNames(t.comp.name); return s ? [['left', s[0]], ['right', s[1]]] : [['', t.comp ? t.comp.name : t.box.name]]; };
export const slotOf = (l, side) => (side ? (l[side] ||= {}) : l);
const parentsOf = (rec) => new Set(rec.containers.map((c) => String(c.name || '').toUpperCase()).filter(Boolean));
export function offersFor(rec, key, side, find, parents = parentsOf(rec)) {
  const t = targetOf(rec, key), said = saidNow(rec, key), p = side === 'right' ? said.parts[1] : said.parts[0];
  return find({ name: p.name, kind: said.kind, c1: p.c1, c2: p.c2 }, { group: groupById(rec, groupIdOf(rec, t)).name, parents });
}
// Looks up icons for labels whose name is new, and for all blanks when asked. A picked icon, a No icon and a printed label are never touched.
export function fillIcons(rec, find, { all = false } = {}) {
  const parents = parentsOf(rec), touched = [];
  for (const key of labelKeys(rec, { off: true })) {
    const t = targetOf(rec, key);
    for (const [side, name] of slots(t)) {
      const has = side ? t.holder.label?.[side] : t.holder.label, mark = iconMark(has);
      if (mark === 'picked' || t.holder.label?.printed || !String(name).trim()) continue;
      if (!all && has?.m === name) continue;
      const l = slotOf((t.holder.label ||= {}), side), r = offersFor(rec, key, side, find, parents);
      const icon = r.icon || (l.m === name || (all && l.icon) ? l.icon || '' : '');
      if (l.icon !== icon || l.m !== name) touched.push(key);
      l.m = name; if (icon) { l.icon = icon; l.by = 'suggested'; } else { delete l.icon; delete l.by; }
    }
  }
  return touched;
}
// Every icon still to check: suggested ones, and blanks you haven't settled (Check icons)
export function iconsToCheck(rec) {
  const out = { suggested: [], blank: [] };
  for (const key of labelKeys(rec)) {
    const t = targetOf(rec, key);
    for (const [side, name] of slots(t)) { const l = side ? t.holder.label?.[side] : t.holder.label, m = iconMark(l); if (m === 'suggested') out.suggested.push({ key, side, name, icon: l.icon }); else if (!m) out.blank.push({ key, side, name }); }
  }
  return out;
}
export const pickIcon = (rec, key, side, icon) => editLabels(rec, [key], (l) => { const s = slotOf(l, side); s.icon = icon; s.by = 'picked'; });
export function keepIcons(rec, list) { return editLabels(rec, [...new Set(list.map((x) => x.key))], (l, t) => { for (const x of list) if (x.key === t.key) { const s = slotOf(l, x.side); if (s.icon) s.by = 'picked'; } }); }
// New icons arrived (IC-15 to IC-17): what they'd change. Only blank and Suggested ones are looked at, and nothing is swapped here.
export function newIcons(rec, find) {
  const parents = parentsOf(rec), out = [];
  for (const key of labelKeys(rec)) {
    const t = targetOf(rec, key);
    for (const [side, name] of slots(t)) {
      const l = side ? t.holder.label?.[side] : t.holder.label; if (iconMark(l) === 'picked') continue;
      const r = offersFor(rec, key, side, find, parents);
      if (r.icon && r.icon !== (l?.icon || '')) out.push({ key, side, name, was: l?.icon || '', icon: r.icon, printed: !!t.holder.label?.printed });
    }
  }
  return out;
}
export const takeIcons = (rec, list) => editLabels(rec, [...new Set(list.map((x) => x.key))], (l, t) => { for (const x of list) if (x.key === t.key) { const s = slotOf(l, x.side); s.icon = x.icon; s.by = 'suggested'; s.m = x.name; } });

// ---------- merging two copies of a label (TC-R66) ----------
const same = (a, b) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(b));
const sortKeys = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : Array.isArray(v) ? v.map(sortKeys) : v === undefined ? null : v);
// Returns { label, clash }: clash lists what both sides changed to different things and only you can settle
export function mergeLabel(b, l, r) {
  b ||= {}; if (!l) l = {}; if (!r) r = {};
  const out = {}, clash = [];
  const pick = (f, to, B, L, R, name) => { const lv = L[f], rv = R[f], bv = B[f]; let v; if (same(lv, rv) || same(rv, bv)) v = lv; else if (same(lv, bv)) v = rv; else { v = lv; if (name) clash.push(name); else return true; } if (v !== undefined) to[f] = clone(v); return false; };
  for (const f of ['off', 'group', 'text']) pick(f, out, b, l, r, f);
  const icons = (to, B, L, R) => { // a picked icon beats a suggested one; two different picks are yours to settle
    const lk = [L.icon || '', iconMark(L)], rk = [R.icon || '', iconMark(R)], bk = [B.icon || '', iconMark(B)];
    let from = same(lk, rk) || same(rk, bk) ? L : same(lk, bk) ? R : lk[1] === 'picked' && rk[1] !== 'picked' ? L : rk[1] === 'picked' && lk[1] !== 'picked' ? R : null;
    if (!from) { from = L; if (lk[0] !== rk[0]) clash.push('icon'); }
    for (const f of ['icon', 'by', 'm']) if (from[f] !== undefined) to[f] = from[f];
    for (const f of ['c1', 'c2']) if (L[f] !== undefined || R[f] !== undefined) pick(f, to, B, L, R, 'contents');
  };
  icons(out, b, l, r);
  for (const s of ['left', 'right']) if (l[s] || r[s]) { out[s] = {}; icons(out[s], b[s] || {}, l[s] || {}, r[s] || {}); }
  // status: the newest word on it wins, so two devices never have to be asked
  for (const f of ['sent', 'printed', 'seen']) if (pick(f, out, b, l, r)) { const at = (v) => (f === 'printed' ? v?.at || '' : v || ''); const v = at(l[f]) >= at(r[f]) ? l[f] : r[f]; if (v) out[f] = clone(v); }
  if (l.ask && r.ask) out.ask = true; // picked on either device is picked
  if (out.sent && out.printed && out.printed.at >= out.sent) delete out.sent;
  return { label: out, clash };
}
export function mergeLabelsMeta(b, l, r) {
  if (!l || !r) return clone(l || r);
  b ||= {};
  const pick = (f) => (same(l[f], b[f]) ? r[f] : l[f]), out = { ...r, ...l, on: pick('on'), iconSet: pick('iconSet') };
  const at = (x) => new Map((x.groups || []).map((g) => [g.id, g])), B = at(b), L = at(l), R = at(r), gs = [];
  for (const id of new Set([...R.keys(), ...L.keys()])) {
    const x = L.get(id), y = R.get(id), z = B.get(id);
    if (x && !y) { if (!z || !same(x, z)) gs.push(x); continue; }
    if (y && !x) { if (!z || !same(y, z)) gs.push(y); continue; }
    gs.push(same(x, z) ? y : x);
  }
  out.groups = clone(gs);
  return out;
}
