// Reset numbers (TC-R210 to TC-R218). No page code: tested by TC-A ID.
import { formatId, parseId, compId, compsOf, getC, nextNumber, writeBackup, LIMITS } from './core.js';
import { statusOf, groupsOf, groupIdOf, targetOf, moveKey } from './labels.js';

const hasPrint = (c) => !!c.label?.printed;
const drawerPrint = (rec, c) => rec.compartments.some((k) => k.containerId === c.id && k.label?.printed);
export const keepsNumber = (rec, c) => hasPrint(c) || drawerPrint(rec, c); // a printed drawer label carries the box's number too

// What would change, before anything does. by: 'order' or 'group'.
export function planReset(rec, { by = 'order', includePrinted = false } = {}) {
  const prefix = rec.meta.prefix, mine = rec.containers.filter((c) => c.prefix === prefix), gs = groupsOf(rec).map((g) => g.id);
  const rank = new Map(by === 'group' ? mine.map((c) => [c.id, gs.indexOf(groupIdOf(rec, targetOf(rec, c.id)))]) : []);
  const order = mine.slice().sort((a, b) => (a.status === 'retired') - (b.status === 'retired') || (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0) || a.n - b.n);
  const stays = new Set(includePrinted ? [] : mine.filter((c) => keepsNumber(rec, c)).map((c) => c.n));
  let n = 0; const next = () => { do n += 1; while (stays.has(n)); return n; };
  const rows = order.map((c) => {
    const keeps = !includePrinted && keepsNumber(rec, c), to = keeps ? c.n : next(), ks = compsOf(rec, c.id);
    return { id: c.id, to: formatId(prefix, to), n: to, name: c.name, retired: c.status === 'retired', keeps, printed: keepsNumber(rec, c), drawers: ks.length, first: ks[0] ? `${ks[0].type}${ks[0].n}` : '', last: ks.length > 1 ? `${ks[ks.length - 1].type}${ks[ks.length - 1].n}` : '', state: statusOf(rec, c.id).state };
  });
  return { by, includePrinted, prefix, rows, changes: rows.filter((r) => r.to !== r.id).length, kept: rows.filter((r) => r.keeps).length, printed: rows.filter((r) => r.printed).length,
    retired: rows.filter((r) => r.retired).length, others: rec.containers.length - mine.length, next: formatId(prefix, Math.max(0, ...rows.map((r) => r.n)) + 1) };
}

// Moves every box to its new number at once. Drawers, tools and what a box sits on follow (TC-R212, TC-R213).
export function renumberAll(rec, map) {
  if (!map.size) return;
  const move = (k) => moveKey(map, k);
  for (const c of rec.containers) { const to = map.get(c.id); if (to) { const p = parseId(to); c.id = p.container; c.prefix = p.prefix; c.n = p.n; } if (c.sitsOn) c.sitsOn = move(c.sitsOn); }
  for (const k of rec.compartments) if (map.has(k.containerId)) { k.containerId = map.get(k.containerId); k.id = compId(k.containerId, k.type, k.n); }
  for (const i of rec.items) if (i.place) i.place = move(i.place);
}
const recount = (rec, prefix) => { rec.meta.counters[prefix] = Math.max(0, ...rec.containers.filter((c) => c.prefix === prefix).map((c) => c.n)); };

export function applyReset(rec, plan, at = new Date().toISOString()) {
  const map = plan.rows.filter((r) => r.to !== r.id).map((r) => [r.id, r.to]);
  const entry = { at, by: plan.by, prefix: plan.prefix, map, was: rec.meta.counters[plan.prefix] || 0, boxes: rec.containers.length };
  renumberAll(rec, new Map(map)); recount(rec, plan.prefix);
  rec.meta.renumbers = [...(rec.meta.renumbers || []), entry];
  return entry;
}
export const lastReset = (rec) => { const l = rec?.meta?.renumbers || []; return l[l.length - 1] || null; };
// TC-R216: until you print a label or add a box
export function canUndoReset(rec) {
  const e = lastReset(rec);
  if (!e || e.undone || e.gone?.length || rec.containers.length !== e.boxes) return false;
  return ![...rec.containers, ...rec.compartments].some((x) => x.label?.printed && x.label.printed.at > e.at);
}
export function undoReset(rec, at = new Date().toISOString()) {
  const e = lastReset(rec); if (!canUndoReset(rec)) return false;
  renumberAll(rec, new Map(e.map.map(([a, b]) => [b, a])));
  rec.meta.counters[e.prefix] = e.was; e.undone = at;
  return true;
}
export const resetBackup = (rec) => writeBackup(rec);

// ---------- a device that was away during a reset (TC-R217) ----------
// Brings a copy up to the numbers another copy already uses, before the two are merged, so no box comes back twice.
export function catchUp(copy, other, base) {
  copy.meta.counters ||= {};
  const have = new Map((copy.meta?.renumbers || []).map((e) => [e.at, e])), renamed = [];
  for (const e of other.meta?.renumbers || []) {
    const mine = have.get(e.at);
    const map = !mine && !e.undone ? new Map(e.map) : mine && !mine.undone && e.undone ? new Map(e.map.map(([a, b]) => [b, a])) : null;
    // Boxes taken out in the same step (gone) also tell whether this copy still has the old numbers: a copy that
    // took the new ones before this list was added must not move twice.
    if (map && !mine && e.gone?.length) {
      const old = e.gone.filter((g) => getC(copy, g.id)?.name === g.name);
      if (old.length * 2 < e.gone.length) { recount(copy, e.prefix); (copy.meta.renumbers ||= []).push(JSON.parse(JSON.stringify(e))); continue; }
      const out = new Set(e.gone.map((g) => g.id));
      copy.containers = copy.containers.filter((c) => !out.has(c.id)); copy.compartments = copy.compartments.filter((k) => !out.has(k.containerId));
      for (const i of copy.items) if (i.place && out.has(parseId(i.place)?.container)) i.place = null; // what was in them waits in Loose, never in another box
      for (const c of copy.containers) if (c.sitsOn && out.has(parseId(c.sitsOn)?.container)) c.sitsOn = '';
    }
    if (!map) { if (!mine) (copy.meta.renumbers ||= []).push(JSON.parse(JSON.stringify(e))); continue; }
    // a box added here while away steps aside if its number is about to be given to another box
    const news = new Set(map.values());
    for (const c of [...copy.containers]) {
      if (map.has(c.id) || !news.has(c.id)) continue;
      if (base && base.containers.some((x) => x.id === c.id)) continue;
      let n = Math.max(nextNumber(copy, c.prefix), nextNumber(other, c.prefix)); while (n <= LIMITS.number && news.has(formatId(c.prefix, n))) n += 1;
      const to = formatId(c.prefix, n), was = c.id; renumberAll(copy, new Map([[was, to]])); renamed.push([was, to]);
    }
    renumberAll(copy, map); recount(copy, e.prefix);
    if (mine) mine.undone = e.undone; else (copy.meta.renumbers ||= []).push(JSON.parse(JSON.stringify(e)));
  }
  return renamed;
}
