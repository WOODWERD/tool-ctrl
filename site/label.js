// How a label is laid out, coloured and grouped. The same file is in Box Ctrl and Tool Ctrl, so a label looks the same in both.
// Change both copies together; a test compares them. No page code here.
import { ICONS } from './icons.js';
import { qrcode } from './vendor/qrcode.mjs';

export const PHI = 1.6180339887;
export const PT = 0.3528;
export const NAME_FLOOR_PT = 9, TEXT_FLOOR_PT = 4.5; // provisional (BX-R22, Q7)
export const OWNER_LINES = 3;
export const LIMITS = { id: 12, name: 20, kind: 28, c: 40, owner: 32, prefix: 8, group: 16, textMark: 16 };

// BX-R183: WW-016-D2 is a drawer, tray or bin in WW-016, and the same with < or > is one side of it
export function labelType(id) {
  const m = String(id || '').trim().match(/\d-[DTB]\d+\s*([<>])?$/i);
  return !m ? 'box' : m[1] ? 'side' : 'drawer';
}
// ---------- colour (BX-R23 to BX-R25) ----------
export const PALETTE = [
  { name: 'Green', hex: '#6CB33F' }, { name: 'Red', hex: '#DB011C' }, { name: 'Gold', hex: '#FEBD17' }, { name: 'Blue', hex: '#3A93C9' }, { name: 'Teal', hex: '#00909E' },
  { name: 'Forest', hex: '#1F6B3F' }, { name: 'Purple', hex: '#7A4FA0' }, { name: 'Charcoal', hex: '#2B2D31' }, { name: 'Black', hex: '#000000' },
  { name: 'Steel', hex: '#9AA3AB' }, { name: 'Sand', hex: '#D8C59A' }, { name: 'Clay', hex: '#C8A58C' }, { name: 'Stone', hex: '#D6D2C8' },
];
export const hex = (n) => PALETTE.find((p) => p.name === n).hex;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export function luminance(h) {
  const c = rgb(h).map((v) => v / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export const autoText = (band) => (contrast(band, '#000000') >= contrast(band, '#FFFFFF') ? '#000000' : '#FFFFFF');
export const bandText = (g) => g.text || autoText(g.color);
const mix = (fg, bg, t) => '#' + rgb(fg).map((v, i) => Math.round(v * t + rgb(bg)[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
export const contentsColour = (ink, band) => { const m = mix(ink, band, 0.85); return contrast(m, band) >= 4.5 ? m : ink; };

export const OTHER = 'other';
// Spelled as each maker writes its name online (BX-R39)
export const MAKERS = [['festool', 'Festool', 'Green', '#002B49'], ['milwaukee', 'Milwaukee', 'Red'], ['dewalt', 'DEWALT', 'Gold'], ['bosch', 'Bosch', 'Blue'], ['makita', 'Makita', 'Teal']];
const HAND_MAKERS = [{ id: 'wera', name: 'Wera', color: hex('Black'), text: '#00A884' }, { id: 'knipex', name: 'Knipex', color: '#E2001A' }];
// Fasteners get used up and restocked by size; Hardware is bought for a job (BX-R39)
export const ADDED_GROUPS = [['fastener', 'Fasteners', 'Purple'], ['hardware', 'Hardware', 'Forest']];
export const makerGroup = ([id, name, colour, text]) => ({ id, name, color: hex(colour), ...(text ? { text } : {}) });
export const startGroups = () => [
  ...MAKERS.map(makerGroup), ...HAND_MAKERS.map((g) => ({ ...g })),
  { id: 'power', name: 'Power tools', color: hex('Steel') }, { id: 'hand', name: 'Hand tools', color: hex('Black') },
  { id: 'consumable', name: 'Consumables', color: hex('Sand') }, ...ADDED_GROUPS.map(([id, name, colour]) => ({ id, name, color: hex(colour) })),
  { id: 'kit', name: 'Kits', color: hex('Charcoal') },
  { id: OTHER, name: 'Other', color: hex('Stone') },
];

export const slug = () => 'g' + Math.random().toString(36).slice(2, 9);
export function nextColour(groups) {
  const used = new Set(groups.map((g) => g.color.toUpperCase()));
  return (PALETTE.find((p) => !used.has(p.hex)) || PALETTE[7]).hex;
}
export const groupNameError = (groups, name, id) => {
  const n = String(name).trim();
  if (!n) return 'A group needs a name.';
  if (n.length > LIMITS.group) return `A group name holds up to ${LIMITS.group} characters.`;
  if (groups.some((g) => g.id !== id && g.name.toLowerCase() === n.toLowerCase())) return `There's already a group called ${n}.`;
  return '';
};

// ---------- label layout, all mm (BX-R10 to BX-R22) ----------
// measure(text, weight) gives width in ems, using the real font.
// Up to three lines of up to 32 characters. Keeps blank lines, so Return works while typing (BX-R49)
export const clipOwner = (v) => String(v ?? '').split(/\r?\n/).slice(0, OWNER_LINES).map((t) => t.slice(0, LIMITS.owner)).join('\n');
export const ownerLines = (v) => clipOwner(v).split('\n').map((t) => t.trim()).filter(Boolean);

// ---------- QR codes (BX-R168 to BX-R176) ----------
// The code holds only the link to the box in Tool Ctrl, error correction M, the smallest version that holds it.
// Each module is 4 print pixels at 300 dpi, with a 2-module quiet zone.
export const QR_BASE = 'https://woodwerd.github.io/tool-ctrl/#';
export const QR_MOD = 4 / 300 * 25.4, QR_QUIET = 2;
export const qrLink = (id) => QR_BASE + encodeURIComponent(String(id || '').trim());
const qrCache = new Map();
export function qrMatrix(id) {
  const link = qrLink(id);
  if (!qrCache.has(link)) {
    const q = qrcode(0, 'M'); q.addData(link); q.make();
    const n = q.getModuleCount(), rows = [];
    for (let r = 0; r < n; r++) { const row = []; for (let col = 0; col < n; col++) row.push(q.isDark(r, col)); rows.push(row); }
    if (qrCache.size > 600) qrCache.clear();
    qrCache.set(link, { link, n, rows });
  }
  return qrCache.get(link);
}

export function layout(box, stickerW, stickerH, B, measure, hasMark = false, owner = '', qrOn = false) {
  const A = stickerW - 2 * B, C = stickerH - 2 * B, s = Math.min(1, C / 49), inset = Math.max(1.5, 4 * s), strip = A / C >= 2.2;
  const x0 = B, y0 = B, name = String(box.name || '').toUpperCase(), kind = String(box.kind || '').toUpperCase();
  const widthAt = (t, w, ls) => measure(t, w) + ls * t.length;
  const fit = (t, w, max, room, ls = 0) => Math.min(max, room / (widthAt(t, w, ls) || 1));
  const iconKey = box.icon && ICONS[box.icon] ? box.icon : '';
  const out = { A, C, s, inset, strip, x0, y0, name, kind, contents: [], dropped: [], small: [], qr: null };
  const own = ownerLines(owner).map((t) => t.toUpperCase());
  const id = String(box.id || '').trim(), code = qrOn && id ? qrMatrix(id) : null, side = code ? (code.n + 2 * QR_QUIET) * QR_MOD : 0;

  if (!strip) {
    const bh = C / PHI, fh = C - bh, iconCol = A / (PHI * PHI), room = (iconKey ? A - iconCol : A) - 1.5 * inset;
    const s1 = fit(name, 700, 19 * PT * s, room, 0.02), s2 = fit(kind, 700, 7.5 * PT * s, room, 0.06), maxC = 6.5 * PT * s;
    const lines = [box.c1, box.c2].map((t) => String(t || '').trim());
    const s3 = Math.max(TEXT_FLOOR_PT * PT, Math.min(maxC, ...lines.filter(Boolean).map((t) => room / (measure(t, 400) || 1)), maxC));
    const lead = s3 * 1.4, gap = 1.7 * s, cap = 0.73;
    let [c1, c2] = lines;
    const block = () => s1 * cap + (kind ? gap + s2 * cap : 0) + (c1 || c2 ? gap * 0.8 + s3 * cap : 0) + (c1 && c2 ? lead : 0);
    if (block() > bh - 2 * inset) { if (c2) { c2 = ''; out.dropped.push('contents line 2'); } }
    if (block() > bh - 2 * inset) { if (c1) { c1 = ''; out.dropped.push('contents line 1'); } }
    const top = y0 + (bh - block()) / 2, y1 = top + s1 * cap, y2 = y1 + (kind ? gap + s2 * cap : 0);
    let y = y2 + gap * 0.8 + s3 * cap;
    [c1, c2].filter(Boolean).forEach((t) => { out.contents.push({ t, y }); y += lead; });
    const ib = 22.7 * s, slotH = fh / PHI, slotW = 27 * s, foot = { x: x0, y: y0 + bh, w: A, h: fh };
    const slot = { x: x0 + A - inset - slotW, y: y0 + bh + (fh - slotH) / 2, w: slotW, h: slotH };
    // The code sits at the footer's left on the bottom inset, at least 1.5 under the band (BX-R172), or drops (BX-R174)
    if (code && side <= fh - inset - 1.5) out.qr = { x: x0 + inset, y: y0 + C - inset - side, side, mod: QR_MOD, n: code.n, rows: code.rows, link: code.link };
    else if (code) out.dropped.push('QR code');
    const fx = out.qr ? out.qr.x + side + inset : x0 + inset, right = hasMark ? slot.x - inset / 2 : x0 + A - inset;
    Object.assign(out, footerText(own, id, fx, right - fx, foot, s, inset, measure));
    Object.assign(out, {
      band: { x: x0, y: y0, w: A, h: bh }, foot, tx: x0 + inset, s1, s2, s3, y1, y2,
      icon: iconKey ? { key: iconKey, x: x0 + A - iconCol + (iconCol - ib) / 2, y: y0 + (bh - ib) / 2, size: ib } : null, fx, slot,
    });
  } else {
    // A long strip leads with the code on its own white square, full height, before the band (BX-R173).
    // The quiet zone is white, so it may share the inset; the dark modules stay inside it.
    const pad = Math.max(inset, QR_QUIET * QR_MOD), dark = code ? code.n * QR_MOD : 0, fits = code && dark + 2 * pad <= C, tile = fits ? dark + 2 * pad : 0;
    const A2 = A - tile, bx = x0 + tile;
    const bw = A2 / PHI, ib = C - 2 * inset, showIcon = !!iconKey && bw >= 3 * C, room = (showIcon ? bw - ib - inset : bw) - 2 * inset;
    const s1 = fit(name, 700, C * 0.36, room, 0.02), s2 = fit(kind, 700, C * 0.13, room, 0.06), gap = C * 0.09, cap = 0.73;
    const blk = s1 * cap + (kind ? gap + s2 * cap : 0), top = y0 + (C - blk) / 2, y1 = top + s1 * cap, y2 = y1 + gap + s2 * cap;
    const s4 = Math.max(1.6, C * 0.1), fx = bx + bw + inset, slotH = C - 2 * inset - s4 * 1.6;
    if (box.c1 || box.c2) out.dropped.push('contents');
    if (fits) out.qr = { x: x0 + pad - QR_QUIET * QR_MOD, y: y0 + (C - dark) / 2 - QR_QUIET * QR_MOD, side: dark + 2 * QR_QUIET * QR_MOD, mod: QR_MOD, n: code.n, rows: code.rows, link: code.link };
    else if (code) out.dropped.push('QR code');
    if (own.length) out.dropped.push('owner line');
    if (iconKey && !showIcon) out.dropped.push('icon');
    const idSize = id ? Math.min(s4, (x0 + A - inset - fx) / ((measure(id, 700) + 0.06 * id.length) || 1)) : s4;
    Object.assign(out, {
      band: { x: bx, y: y0, w: bw, h: C }, foot: { x: bx + bw, y: y0, w: A2 - bw, h: C }, tx: bx + inset, s1, s2, s3: 0, y1, y2,
      icon: showIcon ? { key: iconKey, x: bx + bw - inset - ib, y: y0 + inset, size: ib } : null,
      s4: idSize, fx, y6: y0 + C - inset, owner: [], ownSize: 0, slot: { x: fx, y: y0 + inset, w: A2 - bw - 2 * inset, h: slotH },
    });
    if (id && idSize / PT < TEXT_FLOOR_PT) out.small.push('ID');
  }
  if (name && out.s1 / PT < Math.min(NAME_FLOOR_PT, 19 * s)) out.small.push('name');
  if (kind && out.s2 / PT < TEXT_FLOOR_PT) out.small.push('kind');
  if (out.footSmall) { out.small.push(...out.footSmall); delete out.footSmall; }
  return out;
}

// Card footer text (BX-R177, BX-R178): the owner line 6.5 pt 600 caps, the ID 9 pt 700 under it, both black.
// An owner line first shrinks, no lower than 5.5 pt, to stay on its line; past that it wraps by word at 6.5 pt.
// Three printed lines at most. A line that still won't fit shrinks to fit and is flagged when under the floor.
export function footerText(own, id, fx, col, foot, s, inset, measure) {
  const full = 6.5 * PT * s, least = 5.5 * PT * s, idFull = 9 * PT * s, lsO = 0.08, lsI = 0.06, small = [];
  const wide = (t, w, ls) => measure(t, w) + ls * t.length;
  const longest = (lines) => Math.max(0, ...lines.map((t) => wide(t, 600, lsO)));
  let lines = own, size = full;
  if (own.length && longest(own) * full > col) {
    if (longest(own) * least <= col) size = col / longest(own);
    else {
      const wrapped = [];
      for (const line of own) {
        let cur = '';
        for (const w of line.split(/\s+/).filter(Boolean)) { const t = cur ? cur + ' ' + w : w; if (!cur || wide(t, 600, lsO) * full <= col) cur = t; else { wrapped.push(cur); cur = w; } }
        if (cur) wrapped.push(cur);
      }
      if (wrapped.length <= OWNER_LINES && longest(wrapped) * full <= col) lines = wrapped;
      else size = Math.max(0, col / (longest(own) || 1));
    }
  }
  if (own.length && size / PT < TEXT_FLOOR_PT) small.push('owner line');
  const idSize = id ? Math.min(idFull, col / (wide(id, 700, lsI) || 1)) : idFull;
  if (id && idSize / PT < TEXT_FLOOR_PT) small.push('ID');
  const cap = 0.73, lead = size * 1.2, gap = 1.2 * s, n = lines.length;
  const h = (n ? size * cap + (n - 1) * lead + gap : 0) + idSize * cap, top = foot.y + (foot.h - h) / 2;
  const owner = lines.map((t, i) => ({ t, y: top + size * cap + i * lead }));
  return { owner, ownSize: size, s4: idSize, y6: top + h, col, footSmall: small };
}

// Where a mark sits in its slot, with its proportions kept (BX-R18)
export function fitMark(slot, w, h) {
  const k = Math.min(slot.w / w, slot.h / h), mw = w * k, mh = h * k;
  return { x: slot.x + slot.w - mw, y: slot.y + (slot.h - mh) / 2, w: mw, h: mh };
}

