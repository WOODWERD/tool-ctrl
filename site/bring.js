// Bring in labels (TC-R220 to TC-R222): reads a Box Ctrl list once and matches it by number. Nothing moves until you confirm.
import { targetOf, labelKeys, contentsOf, sameContents, sideNames, heldAs, startLabels, undoLabels } from './labels.js';
import { startGroups, OTHER } from './label.js';

const clone = (v) => JSON.parse(JSON.stringify(v));
const splitSide = (id) => { const m = /^(.*?)\s*([<>])?$/.exec(String(id || '').trim().toUpperCase()); return { key: m[1], side: m[2] === '<' ? 'left' : m[2] === '>' ? 'right' : '' }; };

export function readBoxList(text) {
  let o; try { o = JSON.parse(text); } catch { o = null; }
  if (!o || !Array.isArray(o.boxes) || !Array.isArray(o.groups)) return { error: "That file isn't a Box Ctrl list. In Box Ctrl, press Export backup, then choose that file here." };
  if (o.examples) return { error: 'Box Ctrl in this browser only has its example labels.' };
  return { list: { boxes: o.boxes, groups: o.groups } };
}
const CASE = (s) => String(s || '').trim().toUpperCase();
export function planBring(rec, list) {
  const plan = { rows: [], noBox: [], noLabel: [], differ: [], icons: 0, groups: clone(list.groups), sizes: 0 };
  if (!plan.groups.some((g) => g.id === OTHER)) plan.groups.push(startGroups().find((g) => g.id === OTHER));
  const got = new Set();
  for (const b of list.boxes) {
    if (!String(b.id || '').trim()) continue;
    const { key, side } = splitSide(b.id), t = targetOf(rec, key), sides = t?.comp && sideNames(t.comp.name);
    if (!t || t.box?.status !== 'active' || (side && !sides)) { plan.noBox.push(b.id); continue; }
    got.add(key); plan.rows.push({ b, key, side }); if (b.icon) plan.icons += 1;
    const name = side ? sides[side === 'left' ? 0 : 1] : t.comp ? t.comp.name : t.box.name;
    if (CASE(name) !== CASE(b.name)) plan.differ.push({ key, side, field: 'name', id: b.id, title: b.name || name, box: b.name, tool: name });
    if (!side) {
      const now = contentsOf(rec, { ...t, holder: { ...t.holder, label: null } });
      if (!sameContents(now, b)) plan.differ.push({ key, side, field: 'contents', id: b.id, title: b.name || name, box: [b.c1, b.c2].filter(Boolean).join(' · ') || 'Nothing', tool: [now.c1, now.c2].filter(Boolean).join(' · ') || 'Nothing' });
    }
  }
  plan.noLabel = labelKeys(rec, { off: true }).filter((k) => !got.has(k));
  return plan;
}
// picks: 'box' or 'tool' for each entry in plan.differ. Returns what Undo needs.
export function applyBring(rec, plan, picks = []) {
  const keys = [...new Set([...plan.rows.map((r) => r.key), ...plan.noLabel])];
  const undo = { labels: keys.map((k) => [k, targetOf(rec, k).holder.label ? clone(targetOf(rec, k).holder.label) : null]), meta: rec.meta.labels ? clone(rec.meta.labels) : null, names: [] };
  const choice = new Map(plan.differ.map((d, i) => [`${d.key}|${d.side}|${d.field}`, picks[i] || 'box']));
  rec.meta.labels = { ...startLabels(plan.groups), iconSet: rec.meta.labels?.iconSet || '' };
  for (const { b, key, side } of plan.rows) {
    const t = targetOf(rec, key), l = (t.holder.label ||= {}); delete l.off;
    if (choice.get(`${key}|${side}|name`) === 'box') {
      undo.names.push([key, t.holder.name]);
      if (side) { const p = sideNames(t.comp.name); p[side === 'left' ? 0 : 1] = b.name; t.comp.name = p.join(' | '); } else t.holder.name = b.name;
    }
    if (side) { l[side] = { ...(b.icon ? { icon: b.icon, by: 'picked' } : {}), ...(b.c1 ? { c1: b.c1 } : {}), ...(b.c2 ? { c2: b.c2 } : {}) }; if (b.iconBy === 'none') l[side].by = 'picked'; continue; }
    l.group = plan.groups.some((g) => g.id === b.groupId) ? b.groupId : OTHER;
    if (b.icon) { l.icon = b.icon; l.by = b.iconBy === 'suggested' ? 'suggested' : 'picked'; } // IC-11: what you have today counts as yours
    else if (b.iconBy === 'picked') { l.icon = ''; l.by = 'picked'; }
    const differs = choice.get(`${key}||contents`), now = contentsOf(rec, { ...t, holder: { ...t.holder, label: null } });
    if (differs === 'box') l.text = { c1: b.c1 || '', c2: b.c2 || '' };
    else if (!differs && (now.c1 !== (b.c1 || '') || now.c2 !== (b.c2 || ''))) l.text = { c1: b.c1 || '', c2: b.c2 || '', of: heldAs(rec, t) }; // the same tools in another order stay as printed today
    else delete l.text;
  }
  for (const k of plan.noLabel) (targetOf(rec, k).holder.label ||= {}).off = true;
  return undo;
}
export function undoBring(rec, u) {
  for (const [k, n] of u.names.slice().reverse()) targetOf(rec, k).holder.name = n;
  undoLabels(rec, u.labels);
  if (u.meta) rec.meta.labels = u.meta; else delete rec.meta.labels;
}
