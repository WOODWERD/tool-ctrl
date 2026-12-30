// Finds a label's icon from its name, kind and contents (IC-1 to IC-8). The same file is in Box Ctrl and Tool Ctrl,
// so both give the same answer. No page code and no network: it works offline.
import { ICONS, ICON_GROUPS } from './icons.js';
import { CATALOG } from './catalog.js';
import { ALSO } from './names.js';

const sing=w=>w.length>3&&/(ches|shes|xes|sses)$/.test(w)?w.slice(0,-2):w.length>3&&/[^s]s$/.test(w)?w.slice(0,-1):w;
const toks=t=>String(t||'').toLowerCase().replace(/[“”"]/g,' ').replace(/[^a-z0-9/.+]+/g,' ').split(' ').filter(Boolean).map(w=>w.replace(/^[/.+]+|[/.+]+$/g,'')).filter(Boolean).map(sing);
const join=a=>a.join('');const parts=t=>String(t||'').split(/\s*[|·,&]\s*/).filter(Boolean);
// Groups where one ordinary word is enough. Desk, health, radio and electronics icons need more (IC-7)
const SHOP=new Set(['Power, cutting','Power, shaping','Power, drill and drive','Shop and site','Plumbing and electrical','Test and measure','Outdoor','Hand tools','Hardware','Consumables','Automotive']);
const EVERYDAY_KIND=/^(hand tools?|power tools?|consumables?|fasteners?|hardware|kits?|automotive|photography|overlanding|other|festool|milwaukee|dewalt|bosch|makita|wera|knipex)$/i;
const LOOSE=new Set(['kit','hardware','organizer','tool-bag','cardboard-box','bench','wall','cart','shelf','cabinet','van']);
const FLUFF=new Set('set tool kit store sort sorted box case bin drawer bag stuff misc sys systainer sortainer packout tstak size asst assorted large small d1 d2 d3 jobsite accessory access acc part'.split(' '));
const ACC=/\b(accessor(y|ies)|access|acc|parts?)\b\.?/i;
const FAMILY={cxs:'drill',txs:'drill',tdc:'drill',quadrive:'drill',pdc:'hammer-drill',tpc:'hammer-drill',tid:'impact-driver',carvex:'jigsaw',kapex:'miter-saw',symmetric:'miter-saw',hkc:'circular-saw',tsc:'track-saw',tsv:'track-saw',rotex:'sander-geared',planex:'drywall-sander',vecturo:'multi-tool',syslite:'light',sysrock:'radio',shinex:'polisher'};
function phraseList(icons,extra,groupOf){
  const P=[];
  for(const i of Object.values(icons)){
    const seen=new Set();
    for(const t of [i.key.replace(/-/g,' '),i.name,...(extra[i.key]||[])]){const w=toks(t);const j=join(w);if(!j||seen.has(j))continue;seen.add(j);P.push({key:i.key,j,n:w.length,head:w[w.length-1],group:groupOf[i.key]});}
  }
  return P;
}
// find phrases in a text; best = longest, then furthest right
function phrases(P,text){
  const hits=[];
  for(const seg of parts(text)){const w=toks(seg);
    for(let a=0;a<w.length;a++)for(let b=a+1;b<=Math.min(w.length,a+4);b++){const j=join(w.slice(a,b));for(const p of P)if(p.j===j)hits.push({...p,a,b,len:w.length,span:b-a,chars:j.length});}}
  // drop hits inside a longer hit
  return hits.filter(h=>!hits.some(x=>x!==h&&x.a<=h.a&&x.b>=h.b&&(x.b-x.a)>(h.b-h.a)&&x.len===h.len)).sort((x,y)=>y.chars-x.chars||y.b-x.b);
}
export function setup(icons=ICONS){
  const groupOf=Object.fromEntries(ICON_GROUPS.flatMap(g=>g.keys.map(k=>[k,g.group])));
  const extra=Object.fromEntries(Object.entries(ALSO).filter(([k])=>icons[k]).map(([k,v])=>[k,v.split(',')]));
  const P=phraseList(icons,extra,groupOf);
  const M=[];for(const e of CATALOG){if(/^(SYSTAINER|SORTAINER|SYS3 ORG|SYS TOOLBOX|PACKOUT (ORGANIZER|TOOL BOX|TOOL BAG))$/.test(e.name))continue;
    const w=toks(e.name),icon=icons[e.icon]?e.icon:'';M.push({j:join(w),icon,name:e.name});
    if(/^[A-Z]{5,}$/.test(e.name.split(' ')[0])&&e.brand==='Festool'&&/\d/.test(join(w.slice(1)))&&join(w.slice(1)).length>=4)M.push({j:join(w.slice(1)),icon,name:e.name});}
  return {P,M};
}
function modelIn(M,text){let best=null;for(const seg of parts(text)){const w=toks(seg);for(let a=0;a<w.length;a++)for(let b=a+1;b<=w.length;b++){const j=join(w.slice(a,b));if(j.length<3)continue;for(const m of M)if(m.j===j&&(!best||j.length>best.j.length))best=m;}}return best;}
const famIn=t=>{for(const w of toks(t)){const f=FAMILY[w]||FAMILY[w.replace(/\d+$/,'')];if(f&&w.length>=3)return f;}return '';};
function find(row,{P,M,parents=new Set(),group=''}){
  const name=row.name||'',con=[row.c1,row.c2].filter(Boolean).join(' · ').split(/\s*[·|]\s*/).filter(Boolean);
  const kind=EVERYDAY_KIND.test((row.kind||'').trim())||parents.has((row.kind||'').toUpperCase())?'':row.kind||'';
  const res=(icon,how,sure,c=[])=>({icon,how,sure,cands:[...new Set([icon,...c].filter(Boolean))].slice(0,3)});
  // a one-word match must be what the thing is (the last word that counts), and outside the shop groups it needs the label's group behind it
  const fits=(t)=>{const accs=ACC.test(t);return h=>{
    if(LOOSE.has(h.key))return false;
    const seg=parts(t).map(toks).find(w=>w.length===h.len&&join(w.slice(h.a,h.b))===h.j)||[];
    let last=seg.length;while(last>0&&(FLUFF.has(seg[last-1])||/^\d+(\.\d+)?$/.test(seg[last-1])))last--;
    if(h.span===1&&accs)return false;
    if(h.span===1&&h.b!==last)return false;
    return h.span>1||SHOP.has(h.group)||h.n>1||h.key==='pen'||/photo/i.test(group)&&/Photo/.test(h.group)||(seg.length===1&&/^(baofeng|esp32|nikon)$/.test(h.j));};};
  const sharpen=h=>{if(h.span>1)return h.key;const same=con.filter(c=>toks(c).at(-1)===h.head);const longer=[...new Set(same.flatMap(c=>phrases(P,c)).filter(x=>x.span>1&&x.b===x.len).map(x=>x.key))];return same.length===1&&longer.length===1?longer[0]:h.key;};
  if(/\|/.test(name)){const c=phrases(P,name).filter(fits(name)).map(x=>x.key);return res(c[0]||'','two halves',false,c);}
  const m=modelIn(M,name);if(m)return res(m.icon,'model',true);
  const f=famIn(name);if(f)return res(f,'model',true);
  const pn=phrases(P,name).filter(fits(name));if(pn.length)return res(sharpen(pn[0]),'name',true,pn.map(x=>x.key));
  const pk=phrases(P,kind).filter(fits(kind));if(pk.length)return res(sharpen(pk[0]),'kind',true,pk.map(x=>x.key));
  const inside=con.map(c=>{const mm=modelIn(M,c);if(mm)return mm.icon;const g=famIn(c);if(g)return g;return phrases(P,c).filter(fits(c))[0]?.key;}).filter(Boolean);
  const n={};inside.forEach(k=>n[k]=(n[k]||0)+1);const s=Object.entries(n).sort((a,b)=>b[1]-a[1]);
  if(s.length){const all=s.length===1&&s[0][1]>=2,most=s[0][1]>=2&&s[0][1]>=2*s[1]?.[1];return res(s[0][0],all||most?'inside, agree':'inside, not sure',all||most,s.map(x=>x[0]));}
  return res('','nothing',false,[]);
}

let ready = null;
// row: { name, kind, c1, c2 }. group is the group's name; parents are the box names in capitals, since a drawer's kind often repeats its box's name.
// Returns { icon, sure, offers }: icon only when it's sure, and up to three to pick from (IC-13, Q41).
export function suggestIcon(row, { group = '', parents = new Set() } = {}) {
  ready ||= setup();
  const r = find(row, { ...ready, parents, group });
  const offers = r.cands.filter((k) => ICONS[k]);
  return { icon: r.sure && ICONS[r.icon] ? r.icon : '', sure: !!(r.sure && ICONS[r.icon]), offers };
}
