// Label sizes: the built-in ones, your own, and which label takes which (BX-R180 to BX-R199, BX-R222). In both apps. No page code here.
import { labelType } from './label.js';

export const PROFILES = [
  { id: 'sys-standard', name: 'Systainer standard card', fits: 'Fits Systainer standard card', sticker: [80, 52], card: [80, 52], status: 'Measured' },
  { id: 'sys-s', name: 'Systainer³ S card', fits: 'Fits Systainer³ S card', sticker: [54, 35], card: [54, 35], status: 'Published, not test printed' },
  ...[['tstak', 'DEWALT TSTAK plate', 97, 19], ['packout-s', 'Milwaukee PACKOUT handle, short', 101.5, 18], ['packout-m', 'Milwaukee PACKOUT handle, medium', 117, 18], ['packout-l', 'Milwaukee PACKOUT handle, long', 150, 18]]
    .map(([id, name, w, h]) => ({ id, name, fits: `Fits ${name}, ${w} × ${h}`, sticker: [w, h], card: [w, h], status: 'Untested', untested: true })),
];
export const CUSTOM = { W: { min: 30, max: 166, name: 'Width' }, H: { min: 12, max: 86, name: 'Height' } };
export const INPUTS = { B: { min: 0, max: 3, name: 'Cut border' }, G: { min: 1.5, max: 12, name: 'Space between cuts' } };
export const DEFAULTS = { B: 1.5, G: 1.9 };

// ---------- label sizes (BX-R180 to BX-R190) ----------
// Every label has a size: its own, or the one for its type. The type is read from its ID.
export const TYPES = [
  { id: 'box', name: 'Boxes', one: 'box' },
  { id: 'drawer', name: 'Drawers', one: 'drawer', after: 'box' },
  { id: 'side', name: 'Drawer sides', one: 'drawer side', after: 'drawer' },
];
export const typeOf = (id) => TYPES.find((t) => t.id === id);
export const SIZE_NAME = 24, MAX_SIZES = 12;
export const startSizes = () => ({ sizes: [], sizeFor: { box: PROFILES[0].id, drawer: '', side: '' } });
const built = (p) => ({ id: p.id, name: p.name, w: p.sticker[0], h: p.sticker[1], status: p.status, untested: !!p.untested, own: false });
const mine = (z) => ({ id: z.id, name: z.name, w: z.w, h: z.h, status: z.w && z.h ? (z.checked ? 'Checked on my box' : 'Not test printed') : 'Not measured', untested: false, own: true });
export const allSizes = (s) => [...(s.sizes || []).map(mine), ...PROFILES.map(built)];
export function sizeById(s, id) {
  const z = id && (s.sizes || []).find((x) => x.id === id); if (z) return mine(z);
  const p = id && PROFILES.find((x) => x.id === id); return p ? built(p) : null;
}
export const measured = (z) => !!(z && z.w && z.h);
export const dims = (z) => (measured(z) ? `${z.w} × ${z.h}` : 'Not measured');
// BX-R184: drawer sides follow drawers, and drawers follow boxes, until they have a size
export function typeSizeId(s, type) {
  for (let t = typeOf(type); t; t = typeOf(t.after)) if (sizeById(s, s.sizeFor?.[t.id])) return s.sizeFor[t.id];
  return PROFILES[0].id;
}
export const typeSize = (s, type) => sizeById(s, typeSizeId(s, type));
export const ownSize = (s, b) => sizeById(s, b?.size);
// BX-R222: a kind of box, such as Nanuk, can have a size of its own. It counts for the box's label, not its drawers'.
export const kindSize = (s, b) => (b?.kindOfBox && labelType(b.id) === 'box' ? sizeById(s, s.kindSizes?.[b.kindOfBox]) : null);
export const labelSize = (s, b) => ownSize(s, b) || kindSize(s, b) || typeSize(s, labelType(b?.id));

// BX-R197: a list from before sizes. Its one size becomes the Boxes size, and a custom size is kept as a saved one.
// The ID comes from the numbers, so two devices make the same size.
export const START_CUSTOM = { W: 120, H: 25 };
export function sizesFromOld(profile, custom) {
  const on = profile === 'custom', keep = custom && (on || custom.W !== START_CUSTOM.W || custom.H !== START_CUSTOM.H);
  const z = keep ? { id: `c${custom.W}x${custom.H}`.replace(/\./g, '-'), name: 'My custom size', w: custom.W, h: custom.H, checked: false } : null;
  return { sizes: z ? [z] : [], sizeFor: { box: on && z ? z.id : PROFILES.some((p) => p.id === profile) ? profile : PROFILES[0].id, drawer: '', side: '' } };
}
