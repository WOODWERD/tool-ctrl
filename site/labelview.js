// The label screens: Needs a label, a box's label, icons, Bring in labels and Reset numbers (TC-S20 to TC-S28).
// Rules live in labels.js, bring.js and reset.js. app.js hands in what it shares.
import * as c from './core.js';
import * as L from './labels.js';
import { PALETTE, bandText, OTHER, LIMITS as LL, slug, nextColour, groupNameError, clipOwner } from './label.js';
import { paintLabel, paintIcon } from './draw.js';
import { labelSize, measured, startSizes, sizesFromOld } from './sizes.js';
import { ICONS, ICON_GROUPS, ICON_SET, searchIcons } from './icons.js';
import { suggestIcon } from './match.js';
import { readBoxList, planBring, applyBring, undoBring } from './bring.js';
import { planReset, applyReset, lastReset, canUndoReset, undoReset } from './reset.js';

export const V = { list: 'all', ticks: new Set(), mode: '', pick: null, iq: '', bring: null, picks: [], bringNote: '', reset: null, resetNote: '', resetAll: false, resetting: false, map: false, all: false, newList: null, choose: {} };
let A; // from app.js: h, S, rec, commit, change, render, offerUndo, clearUndo, area, rd, searchBox, vlist, icon, download, readFile, openDialog, field, openBox, ask, syncNow, BOX_URL, resetRemote
export function setup(app) {
  A = app;
  // the previews are drawn, so they wait for the label's own typeface
  Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 20px Inter`))).then(() => A.rec() && on() && A.render()).catch(() => {});
}
const h = (...a) => A.h(...a), rec = () => A.rec(), now = () => new Date().toISOString();
const nOf = (n, one, many = one + 's') => `${c.fmt(n)} ${n === 1 ? one : many}`;
const small = (...t) => h('span', { class: 'small' }, ...t), para = (...t) => h('p', { class: 'small', style: 'margin:0' }, ...t);
const key = (t, onclick, cls = '', more = {}) => h('button', { type: 'button', class: `key ${cls}`, onclick, ...more }, t);
const row = (...k) => h('div', { class: 'row' }, ...k), sp = () => h('span', { class: 'sp' });
const health = (cls, title, text, ...acts) => h('div', { class: `health ${cls}`, role: cls === 'bad' ? 'alert' : null }, h('b', {}, title), h('span', {}, text), ...acts);
const chip = (t, cls = '') => h('span', { class: `chip mk ${cls}` }, t);
const gh2 = (t, n, extra) => h('div', { class: 'ghead static' }, extra, h('span', { class: 'gn' }, t), h('span', { class: 'gc' }, c.fmt(n)));
const seg = (label, on, opts) => h('div', { class: 'segc', role: 'group', 'aria-label': label }, opts.map(([v, t, run]) => h('button', { type: 'button', 'aria-pressed': String(v === on), onclick: run }, t)));
export const on = () => L.labelsOn(rec());
const day = (iso) => { const [y, m, d] = String(iso || '').split('-').map(Number); return y ? new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(y === new Date().getFullYear() ? {} : { year: 'numeric' }) }) : ''; };
export const statusEl = (s, date) => h('span', { class: `st ls ${s.toLowerCase()}` }, s === 'Off' ? 'No label' : s + (date ? ` ${date}` : ''));
const iconName = (k) => ICONS[k]?.name || k;

// ---------- saving ----------
const chOf = (keys) => { const r = rec(), out = { containers: [], compartments: [] }; for (const k of keys) (c.getC(r, k) ? out.containers : out.compartments).push(k); return out; };
// Runs a label change that hands back Undo, saves it and offers the Undo
function act(keys, undo, text) {
  A.clearUndo(); A.commit(chOf(keys)); A.render();
  if (text) A.offerUndo(text, () => { L.undoLabels(rec(), undo); A.touch(); });
}
// Every save looks up icons for names that are new (IC-1, IC-12). Returns what it touched.
export function autoIcons() { if (!on() || A.S.phone) return null; const t = L.fillIcons(rec(), suggestIcon); return t.length ? chOf([...new Set(t)]) : null; }

// ---------- how Box Ctrl prints a label, for the previews here ----------
const LOOK_KEY = 'toolctrl.boxlook';
let look = null, lookFrom = '';
// Box Ctrl's list in this browser, or the settings it left in the repo
export function readLook() {
  let t = null; try { t = localStorage.getItem('boxctrl.v1') || localStorage.getItem(LOOK_KEY); } catch { /* storage off */ }
  if (!t || t === lookFrom) return look;
  lookFrom = t;
  try { const o = JSON.parse(t); look = { ...o, boxes: null, ...(o.sizesRev >= 1 ? {} : sizesFromOld(o.profile, o.custom)) }; } catch { /* not a list */ }
  return look;
}
export function keepLook(o) { if (!o) return; try { localStorage.setItem(LOOK_KEY, JSON.stringify(o)); } catch { /* storage off */ } }
const pics = new Map();
const image = (src) => { if (!pics.has(src)) { const i = new Image(); i.onload = () => A.render(); i.src = src; pics.set(src, i); } return pics.get(src); };
const mctx = document.createElement('canvas').getContext('2d');
const measure = (t, w) => { mctx.font = `${w} 100px Inter`; return mctx.measureText(t).width / 100; };
export function sizeOf(r, t) { const z = labelSize(readLook() || startSizes(), { id: r.id, kindOfBox: t?.box?.kindOfBox }); return measured(z) ? { w: z.w, h: z.h } : { w: 80, h: 52 }; }
export function labelPic(r, width, t) {
  const k0 = readLook() || {}, z = sizeOf(r, t), dpr = Math.max(2, window.devicePixelRatio || 1), k = width * dpr / z.w;
  const cv = h('canvas', { class: 'lab', role: 'img', 'aria-label': `Label ${r.id} ${r.name}`, style: `width:${width}px` });
  cv.width = Math.round(z.w * k); cv.height = Math.round(z.h * k);
  paintLabel(cv.getContext('2d'), r, 0, 0, k, { z, B: k0.inputs?.B ?? 1.5, mark: k0.mark?.kind === 'img' && !k0.mark.src ? { kind: 'none' } : k0.mark || { kind: 'none' }, owner: clipOwner(k0.owner || ''), qr: k0.qr !== false, group: L.groupById(rec(), r.groupId), measure, image });
  return cv;
}
export function iconPic(k, s = 21, col) {
  const cv = h('canvas', { class: 'ipic', style: `width:${s}px;height:${s}px`, 'aria-hidden': 'true' }); cv.width = cv.height = s * 3;
  if (ICONS[k]) paintIcon(cv.getContext('2d'), k, 0, 0, s * 3, col || getComputedStyle(document.body).color); return cv;
}
const tile = (g, k, s = 34) => h('span', { class: 'tile', style: `width:${s}px;height:${s}px;background:${g.color}` }, k && iconPic(k, Math.round(s * 0.68), bandText(g)));
const nice = (n) => String(n || 'No name').replace(' | ', ' + ');

// ---------- the two lists (TC-S20) ----------
const info = (k) => { const r = rec(), t = L.targetOf(r, k), said = L.saidNow(r, k), g = L.groupById(r, said.group); return { key: k, t, said, g, name: t.comp ? t.comp.name : t.box.name, icon: said.parts[0].icon }; };
const matches = (k, q) => { if (!q) return true; const i = info(k), text = `${k} ${i.name} ${i.g.name} ${i.said.parts.map((p) => `${p.name} ${p.c1} ${p.c2}`).join(' ')}`.toLowerCase(); return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => text.includes(w)); };
export function viewSeg() {
  if (!on()) return null;
  const n = L.labelCounts(rec()), go = (v) => () => { V.list = v; V.mode = ''; V.pick = null; A.S.scroll.b = 0; A.render(); };
  return seg('Which boxes', V.list, [['all', `All ${c.fmt(rec().containers.filter((x) => x.status === 'active').length)}`, go('all')], ['needs', `Needs a label ${c.fmt(n.needs)}`, go('needs')], ['has', `Has a label ${c.fmt(n.has)}`, go('has')]]);
}
const cbx = (checked, label, set) => h('span', { class: 'cb edit' }, h('input', { type: 'checkbox', checked, 'aria-label': label, onchange: (e) => set(e.target.checked) }));
function lrow(k, right, { check = true, sel = false, onopen } = {}) {
  const i = info(k), ticked = V.ticks.has(k);
  return h('div', { class: `lrow${ticked || sel ? ' on' : ''}${check && !A.S.phone ? '' : ' nocb'}` },
    check && !A.S.phone && cbx(ticked, `Tick ${k} ${nice(i.name)}`, (v) => { if (v) V.ticks.add(k); else V.ticks.delete(k); A.S.box = ''; V.pick = null; A.render(); }),
    tile(i.g, i.icon), h('button', { type: 'button', class: 't', onclick: onopen || (() => openLabel(k)) }, h('b', {}, nice(i.name)), h('small', {}, h('span', { class: 'mono' }, k), ` · ${i.g.name}`)), right);
}
export function openLabel(k) { const t = L.targetOf(rec(), k); V.mode = ''; V.pick = null; A.openBox(t.box.id, t.comp ? k : ''); }
export function listBody(q) {
  const r = rec(), all = L.labelRows(r), alive = new Set(all.map((x) => x.key)); for (const k of [...V.ticks]) if (!alive.has(k)) V.ticks.delete(k);
  const rows = [], show = V.list === 'has' ? ['Printed'] : L.NEEDS, cur = A.S.place && alive.has(A.S.place) ? A.S.place : A.S.box; let shown = 0;
  for (const s of show) {
    const list = all.filter((x) => x.state === s && matches(x.key, q)); if (!list.length) continue; shown += list.length;
    const allOn = list.every((x) => V.ticks.has(x.key));
    rows.push({ g: true, el: () => gh2(s, list.length, !A.S.phone && cbx(allOn, `Tick all ${s}`, (v) => { for (const x of list) if (v) V.ticks.add(x.key); else V.ticks.delete(x.key); A.S.box = ''; A.render(); })) });
    for (const x of list) rows.push({ el: () => lrow(x.key, statusEl(s, s === 'Printed' ? day(x.date) : ''), { sel: x.key === cur && !!A.S.box }) });
  }
  const n = L.labelCounts(r), ck = L.iconsToCheck(r), toCheck = ck.blank.length + ck.suggested.length, ready = n.New + n.Changed;
  return { count: shown, of: V.list === 'has' ? n.has : n.needs,
    body: rows.length ? A.vlist(`l${V.list}`, rows) : h('div', { class: 'empty' }, h('b', {}, q ? `No labels match “${q}”` : V.list === 'has' ? 'Nothing printed yet' : 'Every box has its label'), h('span', {}, q ? 'Searched numbers, names, groups and contents.' : V.list === 'has' ? 'Labels land here once Box Ctrl says they printed OK.' : 'A new box, or one whose label changes, shows up here.')),
    foot: V.list === 'needs' && h('div', { class: 'row edit' }, ready > 0 && key(`Send all ${c.fmt(ready)} that need one`, () => { V.ticks = new Set(all.filter((x) => x.state === 'New' || x.state === 'Changed').map((x) => x.key)); A.S.box = ''; V.pick = null; A.render(); }), toCheck > 0 && key(`Check icons ${c.fmt(toCheck)}`, () => { V.mode = 'icons'; V.pick = null; A.render(); scrollTo(0, 0); })) };
}
// ---------- two versions of the contents (TC-R221) ----------
export const toChoose = () => on() && !A.S.phone ? L.toChoose(rec()).length : 0;
export function chooseStrip() {
  const n = toChoose(); if (!n) return null;
  return health('warn', `${nOf(n, 'label')} to choose`, `${n === 1 ? 'Its contents differ' : 'Their contents differ'} between Box Ctrl and Tool Ctrl. ${n === 1 ? 'It prints' : 'They print'} as Box Ctrl had ${n === 1 ? 'it' : 'them'} until you pick.`, key('Choose', () => { V.mode = 'choose'; V.choose = {}; A.S.box = ''; A.render(); scrollTo(0, 0); }));
}
export function chooseView() {
  const r = rec(), ks = L.toChoose(r), join = (x) => [x.c1, x.c2].filter(Boolean).join(' · ') || 'Nothing', who = (k) => V.choose[k] || 'box';
  const op = (k, w, title, text) => h('label', { class: `op${who(k) === w ? ' on' : ''}` }, h('input', { type: 'radio', name: `ch${k}`, checked: who(k) === w, onchange: () => { V.choose[k] = w; A.render(); } }), h('span', {}, h('small', {}, title), text));
  return A.area(1, 'Choose the contents', 'Two versions of each', `${c.fmt(ks.length)} to choose`, 'warn',
    h('div', { class: 'box2' }, ks.map((k) => { const t = L.targetOf(r, k); return h('div', { class: 'dif' }, h('span', {}, h('b', { style: 'font-weight:600' }, nice(t.comp ? t.comp.name : t.box.name)), h('br'), h('span', { class: 'mono dim' }, k)), op(k, 'box', 'From Box Ctrl', join(t.holder.label.text)), op(k, 'tool', 'From Tool Ctrl, the tools inside', join(L.autoContents(r, t)))); })),
    row(key(`Use ${ks.length === 1 ? 'this' : `these ${c.fmt(ks.length)}`}`, () => { const u = []; for (const k of ks) u.push(...L.chooseContents(r, [k], who(k))); V.mode = ''; act(ks, u, `${nOf(ks.length, 'label')} settled`); scrollTo(0, 0); }, 'go'), key('Later', () => { V.mode = ''; A.render(); }), sp(), small('You can still type your own on any label.')));
}
export function newIconsStrip() {
  if (!on() || A.S.phone || (rec().meta.labels.iconSet || '') === ICON_SET) return null;
  const n = L.newIcons(rec(), suggestIcon).length;
  return n ? health('ok', 'New icons are in', `${nOf(n, 'label')} could have a better one.`, key('Look at them', () => { V.mode = 'new'; A.render(); scrollTo(0, 0); })) : null;
}

// ---------- the ticked labels, ready to send ----------
export function ticksPanel() {
  const r = rec(), ks = [...V.ticks], st = new Map(ks.map((k) => [k, L.statusOf(r, k).state])), send = ks.filter((k) => st.get(k) !== 'Sent'), again = send.filter((k) => st.get(k) === 'Printed');
  const ck = L.iconsToCheck(r), blank = ck.blank.filter((x) => V.ticks.has(x.key)).length, sug = ck.suggested.filter((x) => V.ticks.has(x.key)).length;
  const clear = () => { V.ticks.clear(); };
  return A.area(2, 'Send to Box Ctrl', 'The labels you ticked', `${c.fmt(ks.length)} ticked`, 'warn',
    h('div', { class: 'labs' }, ks.slice(0, 6).flatMap((k) => { const i = info(k); return L.rowsFrom(i.said).map((x) => labelPic(x, 205, i.t)); }).slice(0, 6)),
    ks.length > 6 && small(`And ${c.fmt(ks.length - 6)} more.`),
    para('Box Ctrl prints them exactly like this. You can still turn any of them off there.'),
    (blank > 0 || sug > 0) && health('warn', [sug && `${nOf(sug, 'icon')} to check`, blank && `${nOf(blank, 'label')} with no icon`].filter(Boolean).join(', '), 'You can send them as they are, or look at the icons first.', key('Check icons', () => { V.mode = 'icons'; A.render(); scrollTo(0, 0); })),
    again.length > 0 && health('warn', `${nOf(again.length, 'label')} already printed`, 'Sending one again asks for a second copy. For a lost or damaged label, Print again in Box Ctrl does the same.'),
    row(key(`Send ${c.fmt(send.length)} to Box Ctrl`, () => { const u = L.sendLabels(r, send, now()); clear(); act(send, u, `Sent ${nOf(send.length, 'label')} to Box Ctrl`); A.sendNow(); }, 'go', { disabled: !send.length }),
      key('No label for these', () => { const u = L.setOff(r, ks, true); clear(); act(ks, u, `${nOf(ks.length, 'box', 'boxes')} set to No label`); }),
      key('Set status', () => statusDialog(ks)), sp(), key('Clear ticks', () => { clear(); A.render(); })),
    sentStrip());
}
export function sentStrip() {
  const r = rec(), sent = L.labelRows(r).filter((x) => x.state === 'Sent').map((x) => x.key); if (!sent.length) return null;
  return health('ok', `${nOf(sent.length, 'label')} in Box Ctrl`, 'Waiting to print. When you tell Box Ctrl they came out right, they turn to Printed here.', h('a', { class: 'key', href: A.BOX_URL }, 'Open Box Ctrl ↗'),
    !A.S.phone && key(sent.length === 1 ? 'Take back' : 'Take all back', () => { const u = L.takeBack(r, sent); act(sent, u, `Took back ${nOf(sent.length, 'label')}`); }));
}
function statusDialog(ks) {
  const r = rec();
  A.openDialog(ks.length === 1 ? `Set the status of ${ks[0]}` : `Set the status of ${c.fmt(ks.length)} labels`, [
    A.field('Status', h('select', { class: 'in', name: 'st' }, [['Printed', 'Printed: it\'s on the box'], ['New', 'New: no label yet'], ['Sent', 'Sent: waiting in Box Ctrl'], ['Changed', 'Changed: needs printing again']].map(([v, t]) => h('option', { value: v }, t)))),
    para('Use this when the app can\'t know, such as a label you printed another way.')], (f) => {
    const s = f.st.value, u = L.setStatus(r, ks, s, { now: now(), date: c.isoToday() }); V.ticks.clear(); act(ks, u, `${nOf(ks.length, 'label')} set to ${s}`); if (s === 'Sent') A.sendNow();
  }, 'Set');
}

// ---------- a box's own label (TC-S21) ----------
function groupPick(k, g) {
  const r = rec();
  return h('span', { class: 'pick gpick' }, h('i', { class: 'sq2', style: `background:${g.color}` }), h('select', { 'aria-label': `Group for ${k}`, disabled: A.S.phone, onchange: (e) => { const v = e.target.value; act([k], L.editLabels(r, [k], (l) => { l.group = v; })); } }, L.groupsOf(r).map((x) => h('option', { value: x.id, selected: x.id === g.id }, x.name))));
}
function iconLine(k, side, icon) {
  const r = rec(), t = L.targetOf(r, k), l = side ? t.holder.label?.[side] : t.holder.label, m = L.iconMark(l);
  return row(h('button', { type: 'button', class: 'icbtn', disabled: A.S.phone, onclick: () => openPicker(k, side), 'aria-label': `Icon for ${k}: ${icon ? iconName(icon) : 'none'}. Change it` }, icon ? iconPic(icon, 28) : null, h('span', { class: icon ? '' : 'dim' }, icon ? iconName(icon) : m === 'picked' ? 'No icon' : 'Blank')),
    m === 'suggested' && chip('Suggested', 'sug'), m === 'picked' && chip('Picked'),
    m === 'suggested' && !A.S.phone && key('Keep', () => act([k], L.keepIcons(r, [{ key: k, side }]), 'Icon kept')), !A.S.phone && key(icon ? 'Change' : 'Pick', () => openPicker(k, side)));
}
export function labelPart(k, { head = 'Label' } = {}) {
  if (!on()) return null;
  const r = rec(), t = L.targetOf(r, k), s = L.statusOf(r, k), i = info(k), ph = A.S.phone, rows = L.rowsFrom(i.said);
  if (t.comp && !String(t.comp.name || '').trim()) return h('div', { class: 'stack', style: 'gap:8px' }, h('div', { class: 'sub' }, h('h3', {}, head)), para('Name this drawer and it gets a label of its own.'));
  const top = h('div', { class: 'sub' }, h('h3', { class: head === 'Label' ? '' : 'mono' }, head), statusEl(s.state, s.state === 'Printed' ? day(s.date) : ''), rows.length > 1 ? small('Two labels, left and right, that go together') : s.state === 'Changed' ? small(L.whyChanged(s)) : null);
  if (s.state === 'Off') return h('div', { class: 'stack', style: 'gap:8px' }, top, row(small('This one is in neither list.'), !ph && key('Give it a label', () => act([k], L.setOff(r, [k], false)))));
  const con = L.contentsOf(r, t), typed = con.typed;
  const parts = rows.length > 1
    ? h('div', { class: 'lp wide' }, rows.map((x, n) => h('div', { class: 'stack', style: 'gap:8px' }, small(`${n ? 'Right' : 'Left'} · ${x.name}`), labelPic(x, 300, t), iconLine(k, n ? 'right' : 'left', x.icon))))
    : h('div', { class: 'lp' }, labelPic(rows[0], 270, t), h('div', { class: 'stack', style: 'gap:8px' },
      h('div', { class: 'fr' }, h('span', {}, 'Group'), groupPick(k, i.g)), h('div', { class: 'fr' }, h('span', {}, 'Icon'), iconLine(k, '', rows[0].icon)),
      h('div', { class: 'fr' }, h('span', {}, 'Contents'), ph ? small([con.c1, con.c2].filter(Boolean).join(' · ') || 'Nothing') : seg('Contents', typed ? 'own' : 'auto', [['auto', 'From the tools', () => act([k], L.editLabels(r, [k], (l) => { delete l.text; delete l.ask; }))], ['own', 'Type my own', () => { if (!typed) act([k], L.editLabels(r, [k], (l) => { l.text = { c1: con.c1, c2: con.c2 }; })); }]])),
      typed && !ph && ['c1', 'c2'].map((f, n) => h('input', { class: 'in', value: con[f], maxlength: 40, 'aria-label': `Contents line ${n + 1}`, onchange: (e) => { const v = e.target.value.trim(); act([k], L.editLabels(r, [k], (l) => { l.text = { c1: con.c1, c2: con.c2, [f]: v }; delete l.ask; })); } })),
      !typed && con.left.length > 0 && small(`${nOf(con.left.length, 'tool')} left off, because two lines are full.`)));
  const body = [];
  if (s.state === 'Changed') {
    const was = L.rowsFrom(s.said), moved = s.diff.includes('number');
    body.push(moved && health('bad', `Was ${s.said.id}, now ${s.now.id}`, `The QR code on the box still opens ${s.said.id}, so put the new label on before anyone scans it.`),
      h('div', { class: 'lp wide' }, h('div', { class: 'stack', style: 'gap:5px' }, small(`On the box now, printed ${day(s.date)}`), was.map((x) => labelPic(x, 300, t))), h('div', { class: 'stack', style: 'gap:5px' }, small('What it would say'), rows.map((x) => labelPic(x, 300, t)))));
  }
  const send = (words, cls = 'go') => key(words, () => { const u = L.sendLabels(r, [k], now()); act([k], u, `Sent ${k} to Box Ctrl`); A.sendNow(); }, cls);
  const buttons = ph ? [] : s.state === 'Changed' ? [send('Send again'), key('Keep the one on the box', () => act([k], L.keepLabel(r, [k]), `Kept the label on ${k}`)), sp(), small('Nothing prints by itself')]
    : s.state === 'Sent' ? [key('Take back', () => act([k], L.takeBack(r, [k]), `Took back ${k}`)), key('No label', () => act([k], L.setOff(r, [k], true), `${k} set to No label`)), sp(), small('In Box Ctrl, waiting to print')]
      : s.state === 'Printed' ? [key('Set status', () => statusDialog([k])), key('No label', () => act([k], L.setOff(r, [k], true), `${k} set to No label`)), sp(), small('This is what\'s on the box')]
        : [send('Send to Box Ctrl'), key('No label', () => act([k], L.setOff(r, [k], true), `${k} set to No label`)), key('Set status', () => statusDialog([k]))];
  return h('div', { class: 'stack lpart', style: 'gap:8px' }, top, h('div', { class: 'panel' }, body, s.state === 'Changed' ? h('details', { class: 'more2' }, h('summary', {}, 'Group, icon and contents'), parts) : parts, buttons.length > 0 && row(...buttons)));
}
export const compStatus = (id) => { if (!on()) return null; const k = c.getComp(rec(), id) || c.getC(rec(), id); if (!k || (k.containerId && !String(k.name || '').trim())) return null; return statusEl(L.statusOf(rec(), id).state); };

// ---------- choosing an icon (TC-S25, TC-S26) ----------
export function openPicker(k, side = '') { V.pick = { key: k, side }; V.iq = ''; A.render(); requestAnimationFrame(() => { const p = document.getElementById('picker'); if (p && p.getBoundingClientRect().top > innerHeight * 0.7) p.scrollIntoView({ block: 'start' }); }); }
export function pickerPanel() {
  const { key: k, side } = V.pick, r = rec(), t = L.targetOf(r, k); if (!t) { V.pick = null; return null; }
  const said = L.saidNow(r, k), x = L.rowsFrom(said)[side === 'right' ? 1 : 0], l = side ? t.holder.label?.[side] : t.holder.label, m = L.iconMark(l), offers = L.offersFor(r, k, side, suggestIcon).offers;
  const use = (icon) => { const u = L.pickIcon(r, k, side, icon); if (V.mode === 'icons') V.pick = nextBlank(k, side); else V.pick = null; act([k], u, icon ? `${iconName(icon)} is now on ${k}` : `No icon on ${k}`); };
  const cell = (q) => h('button', { type: 'button', class: 'igc', 'aria-pressed': String(q === x.icon), onclick: () => use(q) }, iconPic(q, 34), h('span', {}, iconName(q)));
  const grid = () => { const q = V.iq.trim(); if (q) { const hits = searchIcons(q); return hits.length ? h('div', { class: 'igrid' }, hits.map((i) => cell(i.key))) : para('No icons match. Try a plainer word, such as saw.'); } return ICON_GROUPS.map((g) => [h('span', { class: 'micro' }, g.group), h('div', { class: 'igrid' }, g.keys.filter((q2) => ICONS[q2]).map(cell))]); };
  const out = h('div', { class: 'iscroll' }, grid());
  const el = A.area(2, 'Choose an icon', nice(x.name), m === 'picked' ? 'Picked' : m === 'suggested' ? 'Suggested' : 'Blank', m === 'suggested' ? 'warn' : m ? 'ok' : 'idle',
    h('div', { class: 'lp wide' }, labelPic(x, 290, t), h('div', { class: 'stack', style: 'gap:8px' }, h('b', { style: 'font-size:var(--t-body)' }, x.name), para(h('span', { class: 'mono' }, x.id), ` · ${L.groupById(r, said.group).name}`), (x.c1 || x.c2) && para('Inside: ', [x.c1, x.c2].filter(Boolean).join(' · ')),
      m === 'picked' && row(chip('Picked'), small('Stays until you change it')), m === 'suggested' && row(chip('Suggested', 'sug'), key('Keep', () => { const u = L.keepIcons(r, [{ key: k, side }]); V.pick = V.mode === 'icons' ? nextBlank(k, side) : null; act([k], u, 'Icon kept'); })))),
    offers.length > 0 && h('div', { class: 'stack', style: 'gap:8px' }, h('div', { class: 'sub' }, h('h3', {}, 'Closest matches'), small('Tap one, or search below')), h('div', { class: 'offers' }, offers.map((q) => h('button', { type: 'button', class: `of${q === x.icon ? ' sel' : ''}`, onclick: () => use(q) }, iconPic(q, 55), iconName(q))))),
    h('div', { class: 'stack', style: 'gap:8px' }, A.searchBox(V.iq, 'Search all icons', (v) => { V.iq = v; out.replaceChildren(...[grid()].flat(3)); }, 'iconQ'), out),
    row(key('No icon', () => use('')), sp(), key('Close', () => { V.pick = null; A.render(); })));
  el.id = 'picker'; return el;
}
const nextBlank = (k, side) => { const left = L.iconsToCheck(rec()).blank.filter((x) => x.key !== k || x.side !== side); return left[0] ? { key: left[0].key, side: left[0].side } : null; };

// ---------- Check icons (TC-S27) ----------
export function checkIconsView() {
  const r = rec(), ck = L.iconsToCheck(r), n = ck.blank.length + ck.suggested.length, picked = L.labelKeys(r).length;
  if (V.pick && !L.targetOf(r, V.pick.key)) V.pick = null;
  if (!V.pick && ck.blank.length) V.pick = { key: ck.blank[0].key, side: ck.blank[0].side };
  const line = (x, right) => { const i = info(x.key), p = i.said.parts[x.side === 'right' ? 1 : 0]; return h('div', { class: `lrow nocb${V.pick?.key === x.key && V.pick.side === x.side ? ' on' : ''}` }, tile(i.g, p.icon), h('button', { type: 'button', class: 't', onclick: () => openPicker(x.key, x.side) }, h('b', {}, x.name), h('small', {}, h('span', { class: 'mono' }, x.key + (x.side ? (x.side === 'left' ? ' <' : ' >') : '')), ` · ${i.g.name}`)), right); };
  const rows = [];
  if (ck.blank.length) { rows.push({ g: true, el: () => gh2('Blank, yours to pick', ck.blank.length) }); for (const x of ck.blank) rows.push({ el: () => { const o = L.offersFor(r, x.key, x.side, suggestIcon).offers.length; return line(x, h('span', { class: 'row nw2' }, small(o ? `${o} to pick from` : 'Nothing close'), key('Pick', () => openPicker(x.key, x.side)))); } }); }
  if (ck.suggested.length) { rows.push({ g: true, el: () => gh2('Suggested', ck.suggested.length) }); for (const x of ck.suggested) rows.push({ el: () => line(x, h('span', { class: 'row nw2' }, chip('Suggested', 'sug'), key('Keep', () => act([x.key], L.keepIcons(r, [x]), 'Icon kept')))) }); }
  const left = A.area(1, 'Check icons', 'Suggested and blank', n ? `${c.fmt(n)} to check` : 'All checked', n ? 'warn' : 'ok',
    row(ck.suggested.length > 0 && key(`Keep all ${c.fmt(ck.suggested.length)}`, () => { const ks = ck.suggested.map((x) => x.key), u = L.keepIcons(r, ck.suggested); act(ks, u, `Kept ${nOf(ck.suggested.length, 'icon')}`); }, 'go'), sp(), key('Done', () => { V.mode = ''; V.pick = null; A.render(); })),
    rows.length ? A.vlist('ci', rows) : h('div', { class: 'empty' }, h('b', {}, 'Every icon is checked'), h('span', {}, 'New boxes show up here when their icon is only a suggestion.')),
    para(`${picked ? 'Icons you picked aren\'t listed' : 'Nothing is listed'}, and they never change by themselves.`));
  return h('div', { class: 'split even' }, left, V.pick ? pickerPanel() : h('div', {}));
}

// ---------- New icons found (TC-S28) ----------
export function newIconsView() {
  const r = rec(), list = L.newIcons(r, suggestIcon), closer = list.filter((x) => x.was && !x.printed), blank = list.filter((x) => !x.was && !x.printed), done = list.filter((x) => x.printed);
  const settle = () => { if (!L.newIcons(r, suggestIcon).some((x) => !x.printed)) r.meta.labels.iconSet = ICON_SET; };
  const take = (l, text) => { const ks = l.map((x) => x.key), u = L.takeIcons(r, l), was = r.meta.labels.iconSet; settle(); A.clearUndo(); A.commit(chOf(ks)); if (r.meta.labels.iconSet === ICON_SET && !done.length) V.mode = 'icons'; A.render(); A.offerUndo(text, () => { L.undoLabels(r, u); r.meta.labels.iconSet = was; A.touch(); }); };
  const line = (x, right) => h('div', { class: 'nw' }, h('span', { class: 't' }, h('b', {}, x.name), h('small', { class: 'mono' }, x.key)), x.was ? h('span', { class: 'flow' }, iconPic(x.was, 34), small(iconName(x.was))) : small('No icon'), h('span', { class: 'dim' }, '→'), h('span', { class: 'flow' }, iconPic(x.icon, 34), h('span', {}, iconName(x.icon))), right);
  const use = (x) => row(key('Use new', () => take([x], `${iconName(x.icon)} is now on ${x.key}`)), key('Keep old', () => { const u = L.pickIcon(r, x.key, x.side, x.was); settle(); act([x.key], u, `Kept ${iconName(x.was)} on ${x.key}`); }));
  const free = closer.length + blank.length, shown = V.all ? blank : blank.slice(0, 8), still = L.iconsToCheck(r).blank.length - blank.length;
  return A.area(1, 'New icons found', 'Your icon set was updated', free ? `${nOf(free, 'label')} to look at` : 'Nothing left to look at', free ? 'warn' : 'ok',
    row(free > 0 && key(`Use all ${c.fmt(free)}`, () => take([...closer, ...blank], `Put ${nOf(free, 'new icon')} on, marked Suggested`), 'go'), key(free ? 'Later' : 'Done', () => { if (!free) { r.meta.labels.iconSet = ICON_SET; A.commit({}); } V.mode = ''; A.render(); }), sp(), small('Only blank and Suggested icons are looked at. The ones you picked stay as they are.')),
    closer.length > 0 && h('div', { class: 'box2' }, gh2('A closer icon than the Suggested one', closer.length), closer.map((x) => line(x, use(x)))),
    blank.length > 0 && h('div', { class: 'box2' }, gh2('Blank before, now Suggested', blank.length), shown.map((x) => line(x, chip('Suggested', 'sug')))),
    done.length > 0 && h('div', { class: 'box2' }, gh2('On labels already printed', done.length), done.map((x) => line(x, row(key('Use new', () => take([x], `${x.key} is Changed, with ${iconName(x.icon)}`)), key('Keep old', () => { const u = L.pickIcon(r, x.key, x.side, x.was); act([x.key], u, `Kept as printed on ${x.key}`); }))))),
    row(blank.length > 8 && key(V.all ? 'Show fewer' : `Show all ${c.fmt(blank.length)}`, () => { V.all = !V.all; A.render(); }), sp(), key('Open Check icons', () => { V.mode = 'icons'; A.render(); scrollTo(0, 0); })),
    still > 0 && para(`${nOf(still, 'label')} ${still === 1 ? 'is' : 'are'} still blank. Pick for ${still === 1 ? 'it' : 'them'} in Check icons.`));
}

// ---------- Labels in Record: turning them on, groups, Bring in (TC-R192, TC-R199, TC-S23) ----------
export function recordArea(n) {
  const r = rec(), isOn = on(), k = isOn && L.labelCounts(r);
  const fileIn = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) startBring(await A.readFile(f), f.name); } });
  const mine = (() => { try { return localStorage.getItem('boxctrl.v1'); } catch { return null; } })();
  const bring = [fileIn, mine && !readBoxList(mine).error && key(isOn ? 'Bring in labels again' : 'Bring in labels from Box Ctrl', () => startBring(mine, 'Box Ctrl in this browser'), isOn ? '' : 'go'), key('Open a Box Ctrl backup', () => fileIn.click())];
  return h('section', { class: 'tier edit', id: 'labelsArea' },
    h('div', { class: 'tier-h' }, h('span', { class: 'n' }, n), h('h2', {}, 'Labels'), h('span', { class: 'tier-d' }, 'Which boxes have one, and what it says'), h('span', { class: `tier-s ${isOn ? 'ok' : 'idle'}` }, isOn ? `${c.fmt(k.has)} of ${c.fmt(k.all)} printed` : 'Off')),
    h('div', { class: 'pad' },
      V.bringNote && health('bad', 'Not brought in', V.bringNote),
      !isOn ? [para('Turn this on to keep each box\'s label here: its group, color, icon, and whether it\'s printed. Box Ctrl then prints from this list.'), row(...bring, key('Start without a list', () => { turnOn(); }))]
        : [row(...bring, sp(), key('Turn labels off', async () => { if (await A.ask('Turn labels off?', 'The label screens go away. What you\'ve set is kept, and comes back if you turn them on again.', 'Turn off')) A.change(() => { r.meta.labels.on = false; V.list = 'all'; }, {}); })), groupsPanel()]));
}
function turnOn() { const r = rec(); A.change(() => { r.meta.labels = r.meta.labels ? { ...r.meta.labels, on: true } : { ...L.startLabels(), iconSet: ICON_SET }; }, 'all'); V.list = 'needs'; A.S.view = 'boxes'; A.render(); }
function groupsPanel() {
  const r = rec(), gs = r.meta.labels.groups, used = new Map(); for (const k of L.labelKeys(r, { off: true })) { const g = L.groupIdOf(r, L.targetOf(r, k)); used.set(g, (used.get(g) || 0) + 1); }
  const save = () => { A.clearUndo(); A.commit({}); A.render(); };
  const line = (g) => h('div', { class: 'grow' }, h('label', { class: 'gcol', title: `Color of ${g.name}` }, h('i', { style: `background:${g.color}` }), h('input', { type: 'color', value: g.color, 'aria-label': `Color of ${g.name}`, onchange: (e) => { g.color = e.target.value.toUpperCase(); save(); } })),
    h('input', { class: 'in', value: g.name, maxlength: LL.group, 'aria-label': `Name of ${g.name}`, onchange: (e) => { const er = groupNameError(gs, e.target.value, g.id); if (er) { V.groupErr = er; e.target.value = g.name; } else { V.groupErr = ''; g.name = e.target.value.trim(); } save(); } }),
    h('span', { class: 'swrow' }, PALETTE.slice(0, 13).map((p) => h('button', { type: 'button', class: 'swq', title: p.name, 'aria-label': `${p.name} for ${g.name}`, 'aria-pressed': String(p.hex.toUpperCase() === g.color.toUpperCase()), onclick: () => { g.color = p.hex; save(); } }, h('i', { style: `background:${p.hex}` })))),
    h('span', { class: 'small mono' }, c.fmt(used.get(g.id) || 0)),
    g.id === OTHER ? h('span') : h('button', { type: 'button', class: 'key sq', 'aria-label': `Remove ${g.name}`, onclick: () => { const was = JSON.parse(JSON.stringify(gs)), ks = L.labelKeys(r, { off: true }).filter((k) => L.targetOf(r, k).holder.label?.group === g.id), u = L.editLabels(r, ks, (l) => { l.group = OTHER; }); r.meta.labels.groups = gs.filter((x) => x !== g); act(ks, u, `Removed ${g.name}. ${nOf(ks.length, 'label')} moved to Other`); A.offerUndo(`Removed ${g.name}. ${nOf(ks.length, 'label')} moved to Other`, () => { L.undoLabels(r, u); r.meta.labels.groups = was; A.touch(); }); } }, A.icon('x')));
  return h('details', { class: 'more2', open: V.groupsOpen, ontoggle: (e) => { V.groupsOpen = e.target.open; } }, h('summary', {}, `Groups and their colors · ${gs.length}`), h('div', { class: 'stack', style: 'gap:5px;padding-top:8px' }, V.groupErr && health('bad', 'Group name', V.groupErr), gs.map(line), row(key('Add group', () => { let n = 1; while (gs.some((g) => g.name === `Group ${n}`)) n++; gs.splice(gs.length - 1, 0, { id: slug(), name: `Group ${n}`, color: nextColour(gs) }); save(); }))));
}
function startBring(text, from) {
  const o = readBoxList(text); V.bringNote = '';
  if (o.error) { V.bringNote = o.error; A.render(); return; }
  const plan = planBring(rec(), o.list); if (!plan.rows.length) { V.bringNote = 'None of the numbers on that list match a box here.'; A.render(); return; }
  V.bring = { plan, from }; V.picks = plan.differ.map(() => 'box'); A.S.view = 'record'; A.render(); scrollTo(0, 0);
}
export function bringView() {
  const { plan: p, from } = V.bring, r = rec(), dr = (a) => a.length > 6 ? `${a.slice(0, 6).join(', ')} and ${a.length - 6} more` : a.join(', ');
  const op = (d, i, who, title, text) => h('label', { class: `op${V.picks[i] === who ? ' on' : ''}` }, h('input', { type: 'radio', name: `d${i}`, checked: V.picks[i] === who, onchange: () => { V.picks[i] = who; A.render(); } }), h('span', {}, h('small', {}, title), text));
  return h('div', { class: 'split even' },
    A.area(1, 'Bring in labels', `From ${from}`, `${c.fmt(p.rows.length)} matched`, 'ok',
      h('div', { class: 'four' }, [['Labels', p.rows.length], ['Groups', p.groups.length], ['Icons', p.icons], ['To choose', p.differ.length]].map(([a, b]) => h('div', { class: 'statc' }, h('span', {}, a), h('b', {}, c.fmt(b))))),
      p.differ.length > 0 && h('div', { class: 'stack', style: 'gap:8px' }, h('div', { class: 'sub' }, h('h3', {}, 'These differ, so pick one'), small('Box Ctrl\'s is picked to start')),
        h('div', { class: 'box2' }, p.differ.map((d, i) => h('div', { class: 'dif' }, h('span', {}, h('b', { style: 'font-weight:600' }, nice(d.title)), h('br'), h('span', { class: 'mono dim' }, d.id), d.field === 'name' && small(' · name')), op(d, i, 'box', 'From Box Ctrl', d.box), op(d, i, 'tool', 'From Tool Ctrl', d.tool))))),
      row(key(`Bring in ${nOf(p.rows.length, 'label')}`, () => {
        const u = applyBring(r, p, V.picks); r.meta.labels.iconSet = ICON_SET; L.fillIcons(r, suggestIcon, { all: true });
        V.bring = null; V.list = 'needs'; A.S.view = 'boxes'; A.S.box = ''; A.clearUndo(); A.commit('all'); A.render(); scrollTo(0, 0);
        A.offerUndo(`Brought in ${nOf(p.rows.length, 'label')}`, () => { undoBring(r, u); V.list = 'all'; A.touch(); });
      }, 'go'), key('Cancel', () => { V.bring = null; A.render(); }), sp(), small('You can undo this'))),
    h('div', { class: 'stack', style: 'gap:21px' },
      A.area(2, 'Not moved', 'And why', nOf(p.noBox.length + p.noLabel.length, 'label'), 'idle',
        p.noBox.length > 0 && para(`${dr(p.noBox)} ${p.noBox.length === 1 ? 'has' : 'have'} no box in Tool Ctrl, so ${p.noBox.length === 1 ? 'it stays' : 'they stay'} in Box Ctrl's old list.`),
        p.noLabel.length > 0 && para(`${dr(p.noLabel.map((k) => { const t = L.targetOf(r, k); return `${k} ${t.comp ? t.comp.name : t.box.name}`; }))} ${p.noLabel.length === 1 ? 'isn\'t' : 'aren\'t'} on Box Ctrl's list, so ${p.noLabel.length === 1 ? 'it starts' : 'they start'} as No label.`),
        !p.noBox.length && !p.noLabel.length && para('Everything matched.')),
      A.area(3, 'Stays in Box Ctrl', 'How a label prints', '', 'idle', para('Label sizes, logo, owner line, QR codes, cut border and paper.'))));
}

// ---------- Reset numbers (TC-S22) ----------
const numRow = (x) => h('div', { class: 'num' }, h('span', { class: 'm dim' }, x.id), h('span', { class: 'dim' }, x.to === x.id ? '' : '→'), x.keeps ? h('span', { class: 'dim' }, 'Stays') : x.to === x.id ? h('span', { class: 'dim' }, 'Same') : h('span', { class: 'm' }, x.to), h('b', {}, x.name || 'No name', x.retired && h('span', { class: 'dim' }, ' · Retired')), h('span', { class: 'dim dr' }, x.first ? `${x.first}${x.last ? ` to ${x.last}` : ''}` : ''), x.retired ? h('span') : on() ? statusEl(x.state) : h('span'));
export function resetButtons() {
  const r = rec(), e = lastReset(r);
  return [row(key('Reset numbers', () => { V.reset = { by: on() ? 'group' : 'order', includePrinted: false }; V.resetNote = ''; V.resetAll = false; A.S.view = 'record'; A.render(); scrollTo(0, 0); }), small('Number every box from the start again, with a preview first.')),
    e && !e.undone && afterReset(e)];
}
function afterReset(e) {
  const r = rec();
  return h('div', { class: 'stack', style: 'gap:8px' }, health('ok', `${nOf(e.map.length, 'box', 'boxes')} renumbered ${day(c.isoToday(new Date(e.at)))}`, canUndoReset(r) ? 'Undo works until you print a label or add a box.' : e.gone?.length ? `${nOf(e.gone.length, 'old box', 'old boxes')} came out in the same step, so this one has no Undo.` : 'Undo has ended, because a label was printed or a box was added.', canUndoReset(r) && key('Undo the reset', () => { if (undoReset(r, now())) { A.S.box = ''; A.clearUndo(); A.commit('all'); A.render(); A.syncSoon(); } })),
    h('details', { class: 'more2', open: V.map, ontoggle: (ev) => { V.map = ev.target.open; } }, h('summary', {}, 'Old and new numbers'), h('div', { class: 'box2 iscroll', style: 'margin-top:8px' }, e.map.map(([a, b]) => h('div', { class: 'num' }, h('span', { class: 'm dim' }, a), h('span', { class: 'dim' }, '→'), h('span', { class: 'm' }, b), h('b', {}, c.getC(r, b)?.name || ''), h('span'), h('span'))))));
}
export function resetView() {
  const r = rec(), p = planReset(r, V.reset), active = p.rows.filter((x) => !x.retired).length, S = A.S, set = (o) => { Object.assign(V.reset, o); V.resetNote = ''; A.render(); };
  const synced = !S.gh || (S.syncState === 'ok' && !A.unsent()), show = V.resetAll ? p.rows : p.rows.slice(0, 14);
  const left = A.area(1, 'Reset numbers', `Every box, from ${c.formatId(p.prefix, 1)}`, 'Preview only', 'warn',
    row(seg('Order', V.reset.by, [['order', 'Same order', () => set({ by: 'order' })], ['group', 'By label group', () => set({ by: 'group' })]]), sp(), h('label', { class: 'small ck' }, h('input', { type: 'checkbox', checked: V.reset.includePrinted, disabled: !p.printed, onchange: (e) => set({ includePrinted: e.target.checked }) }), p.printed ? `Include the ${nOf(p.printed, 'printed box', 'printed boxes')} too` : 'Include printed boxes (none yet)')),
    h('div', { class: 'box2' }, h('div', { class: 'num hd' }, h('span', {}, 'Old'), h('span'), h('span', {}, 'New'), h('span', {}, 'Name'), h('span', { class: 'dr' }, 'Drawers'), h('span', {}, 'Label')), show.map(numRow)),
    row(small(p.kept ? `${nOf(p.changes, 'box gets', 'boxes get')} a new number and ${c.fmt(p.kept)} keep theirs.${' If you include them, they turn to Changed.'}` : `${nOf(p.changes, 'box gets', 'boxes get')} a new number. Drawers keep their D number, and tools stay where they are.`), sp(), p.rows.length > 14 && key(V.resetAll ? 'Show fewer' : `Show all ${c.fmt(p.rows.length)}`, () => { V.resetAll = !V.resetAll; A.render(); })),
    p.others > 0 && para(`${nOf(p.others, 'box', 'boxes')} with another prefix ${p.others === 1 ? 'stays' : 'stay'} as ${p.others === 1 ? 'it is' : 'they are'}.`),
    V.resetNote ? health('bad', 'Nothing changed', V.resetNote) : synced ? health('ok', 'Ready to reset', `${S.gh ? 'Everything is synced. ' : ''}A backup is saved first${p.retired ? `, and your ${nOf(p.retired, 'retired box goes', 'retired boxes go')} last` : ''}.`) : health('warn', 'Not synced yet', 'Reset numbers waits until GitHub has everything, so no box is numbered twice.', key('Sync now', A.syncNow)),
    row(key(V.resetting ? 'Resetting…' : `Reset ${nOf(p.changes, 'number')}`, () => runReset(p), 'go', { disabled: !synced || !p.changes || V.resetting }), key('Cancel', () => { V.reset = null; V.resetNote = ''; A.render(); })));
  const right = A.area(2, 'What it does', '', `${c.fmt(active)} in use`, 'idle', h('dl', { class: 'read two' }, A.rd('Next box', h('span', { class: 'mono' }, p.next)), A.rd('Keep their number', c.fmt(p.kept)), A.rd('Drawers', 'Keep their D number'), A.rd('Tools', 'Stay where they are')), para('A box with a printed label keeps its number, because the label on it carries that number and a QR code that opens it.'));
  return h('div', { class: 'split even' }, left, right);
}
async function runReset(p) {
  const r = rec(), at = now();
  V.resetting = true;
  A.download(c.fileName('tool-ctrl-before-reset', 'json'), c.writeBackup(r), 'application/json'); // TC-R215: the backup comes first
  const next = JSON.parse(JSON.stringify(r)); applyReset(next, p, at); next.meta.changes += 1;
  A.render();
  const fail = A.S.gh ? await A.resetRemote(next) : '';
  V.resetting = false;
  if (fail) { V.resetNote = fail; A.render(); return; }
  await A.replaceRecord(next); V.reset = null; V.resetNote = ''; V.map = false; A.render(); A.offerUndo(`${nOf(p.changes, 'box', 'boxes')} renumbered`, () => { undoReset(rec(), now()); A.S.box = ''; A.touch(); });
}

// ---------- the backup line (TC-R223) ----------
export function backupLine() {
  const { S } = A, m = rec().meta, since = Math.max(0, m.changes - (m.backupAt || 0)), wait = S.gh ? A.unsent() : 0;
  const line = (cls, led, text, ...b) => h('div', { class: 'panel exp' }, h('span', { class: `led ${cls}` }, h('i'), h('span', {}, led)), h('span', { class: 'small', style: 'flex:1 1 180px' }, text), ...b);
  const out = S.phone ? null : S.gh && S.syncState === 'conflict' ? line('on-busy', 'Waiting for your choice', 'Something changed on two devices. Choose which to keep under GitHub, and it syncs.', key('Export backup', A.exportBackup))
    : S.gh && S.syncState === 'error' ? line('on-fault', wait ? `${nOf(wait, 'change')} not on GitHub` : 'Not syncing', 'They\'re safe on this device. Sync again, or save a backup.', key('Sync now', A.syncNow, 'go'), key('Export backup', A.exportBackup))
    : S.gh && S.syncState === 'offline' ? line('on-busy', wait ? `${nOf(wait, 'change')} waiting` : 'Offline', 'They go to GitHub when the connection is back.', key('Export backup', A.exportBackup))
      : S.gh ? line('on-ok', wait ? `${nOf(wait, 'change')} on the way` : 'All on GitHub', 'GitHub has every change. A backup file is an extra copy.', key('Export backup', A.exportBackup))
        : since ? line('on-busy', `${nOf(since, 'change')} to back up`, 'This record lives only in this browser.', key('Export backup', A.exportBackup, since >= c.BACKUP_EVERY ? 'go' : '')) : line('on-ok', m.lastBackup ? `Backed up ${m.lastBackup}` : 'Nothing to back up', 'This record lives only in this browser. A backup keeps it safe if site data is cleared.', key('Export backup', A.exportBackup));
  return [S.low && health('warn', 'Storage is running low', 'This browser says it may clear site data to make room. Export a backup now.', key('Export backup', A.exportBackup)), out];
}

// Two devices changed the same label: what each says, for the choice in GitHub (TC-R66)
export const sayLabel = (l, what) => what.map((w) => {
  if (w === 'group') return L.groupById(rec(), l?.group).name;
  if (w === 'icon') { const k = [l?.icon, l?.left?.icon, l?.right?.icon].filter(Boolean); return k.length ? k.map(iconName).join(' and ') : 'No icon'; }
  if (w === 'off') return l?.off ? 'No label' : 'Has a label';
  return [l?.text?.c1, l?.text?.c2].filter(Boolean).join(' · ') || 'Contents from the tools';
}).join(' · ');
