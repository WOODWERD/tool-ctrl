// Draws one label on a canvas. The same file is in Box Ctrl and Tool Ctrl, so a label looks the same in both.
import * as c from './label.js';
import { ICONS } from './icons.js';

export function text(ctx, t, x, y, size, weight, colour, spacing = 0, align = 'left') {
  ctx.font = `${weight} ${size}px Inter`; ctx.fillStyle = colour; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  const gaps = t.length * spacing * size;
  if (!spacing) { const w = ctx.measureText(t).width; ctx.fillText(t, align === 'right' ? x - w : x, y); return; }
  let px = align === 'right' ? x - ctx.measureText(t).width - gaps : x;
  for (const ch of t) { ctx.fillText(ch, px, y); px += ctx.measureText(ch).width + spacing * size; }
}

export function paintIcon(ctx, key, x, y, size, colour) {
  const i = ICONS[key]; if (!i) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 24, size / 24);
  ctx.fillStyle = colour; ctx.fill(new Path2D(i.f), 'evenodd'); ctx.restore();
}

function drawMark(ctx, m, l, ox, oy, k, measure, image) {
  const X = (v) => ox + v * k, Y = (v) => oy + v * k, s = l.slot;
  if (m.kind === 'img') {
    const i = image(m.src); if (!i.complete || !i.naturalWidth) return;
    const f = c.fitMark(s, i.naturalWidth, i.naturalHeight); ctx.drawImage(i, X(f.x), Y(f.y), f.w * k, f.h * k);
  } else if (m.kind === 'icon') {
    const size = Math.min(s.w, s.h); paintIcon(ctx, m.icon, X(s.x + s.w - size), Y(s.y + (s.h - size) / 2), size * k, '#000000');
  } else if (m.kind === 'text') {
    const size = Math.min(s.h * 0.5, s.w * 0.86 / (measure(m.text, 700) + 0.04 * m.text.length || 1)), w = size * (measure(m.text, 700) + 0.04 * m.text.length), pad = size * 0.8;
    const framed = m.frame === 'box', right = s.x + s.w - (framed ? pad : 0), cy = s.y + s.h / 2;
    text(ctx, m.text, X(right), Y(cy + size * 0.36), size * k, 700, '#000000', 0.04, 'right');
    ctx.strokeStyle = '#000000'; ctx.lineWidth = Math.max(0.3, size * 0.09) * k;
    if (framed) ctx.strokeRect(X(right - w - pad), Y(cy - size * 0.36 - pad), (w + 2 * pad) * k, (size * 0.73 + 2 * pad) * k);
    if (m.frame === 'rule') { ctx.beginPath(); ctx.moveTo(X(right - w), Y(cy + size * 0.75)); ctx.lineTo(X(right), Y(cy + size * 0.75)); ctx.stroke(); }
  }
}

// Draws a QR code with its quiet zone, its top-left at x, y. Each module is a whole number of device pixels,
// lined up with the pixel grid, so it prints sharp: 4 px a module on a 300 dpi sheet (BX-R171).
function drawQR(ctx, q, x, y, k) {
  const m = ctx.getTransform(), px = Math.max(1, Math.round(q.mod * k)), quiet = (q.side * k - q.n * px) / 2;
  const at = m.transformPoint(new DOMPoint(x + quiet, y + quiet)), snap = m.inverse().transformPoint(new DOMPoint(Math.round(at.x), Math.round(at.y)));
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(x, y, q.side * k, q.side * k);
  ctx.fillStyle = '#000000';
  q.rows.forEach((row, r) => {
    for (let c0 = 0; c0 < q.n; c0++) {
      if (!row[c0]) continue;
      let c1 = c0; while (c1 + 1 < q.n && row[c1 + 1]) c1++;
      ctx.fillRect(snap.x + c0 * px, snap.y + r * px, (c1 - c0 + 1) * px, px); c0 = c1;
    }
  });
}

// Draws one label with its top-left at ox, oy. The artwork stops B short of the cut (BX-R10, BX-R70).
export function paintLabel(ctx, box, ox, oy, k, { z, B, mark: m, owner, qr, group: g, measure, image }) {
  const l = c.layout(box, z.w, z.h, B, measure, m.kind !== 'none', owner, qr);
  const ink = c.bandText(g), X = (v) => ox + v * k, Y = (v) => oy + v * k;
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(X(l.x0), Y(l.y0), l.A * k, l.C * k);
  ctx.fillStyle = g.color; ctx.fillRect(X(l.band.x), Y(l.band.y), l.band.w * k, l.band.h * k);
  if (l.icon) paintIcon(ctx, l.icon.key, X(l.icon.x), Y(l.icon.y), l.icon.size * k, ink);
  text(ctx, l.name, X(l.tx), Y(l.y1), l.s1 * k, 700, ink, 0.02);
  if (l.kind) text(ctx, l.kind, X(l.tx), Y(l.y2), l.s2 * k, 700, ink, 0.06);
  const cc = c.contentsColour(ink, g.color);
  l.contents.forEach((t) => text(ctx, t.t, X(l.tx), Y(t.y), l.s3 * k, 400, cc));
  l.owner.forEach((t) => text(ctx, t.t, X(l.fx), Y(t.y), l.ownSize * k, 600, '#000000', 0.08));
  if (box.id) text(ctx, box.id, X(l.fx), Y(l.y6), l.s4 * k, 700, '#000000', 0.06);
  if (l.qr) drawQR(ctx, l.qr, X(l.qr.x), Y(l.qr.y), k);
  drawMark(ctx, m, l, ox, oy, k, measure, image);
  return l;
}
