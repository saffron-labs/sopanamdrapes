/* Sakhi, the Sopanam Drapes stylist.
   The simple version is on by default: greeting, details, suggestions, ready-made questions, and no AI call at all.
   The AI version below comes back when the server says so (SAKHI_AI=on, sent as rules.sakhiAi).
   Works in two layers: an on-device styling engine (always on, instant) and the AI stylist at /api/chat
   for open questions. If the AI is unreachable, the engine answers on its own. */
(function(){
'use strict';
const $=s=>document.querySelector(s), inr=n=>'₹'+Math.round(n).toLocaleString('en-IN');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const qs=new URLSearchParams(location.search), EMBED=qs.get('embed')==='1', FROM=qs.get('from')||'', ROOM=qs.get('room')==='1', ITEM=/^(SA|OR)\d{5}$/.test(qs.get('item')||'')?qs.get('item'):'';
let stage='';
const roomUrl=L=>'styling-room.html?style='+L.s.id+'&sel='+Object.values(L.sel).filter(Boolean).join(',');
function toStage(L){try{parent.postMessage({type:'sd-look',sid:L.s.id,sel:L.sel},location.origin)}catch(e){}}
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
// The main app serves /api/chat on the same origin. Only the GitHub Pages demo (saffronlabs.in) has no server,
// so it still calls the old stand-alone Vercel route until that project is retired.
const API=/(^|\.)saffronlabs\.in$|github\.io$/.test(location.hostname)?'https://sopanam-drapes.vercel.app/api/chat':'/api/chat';

/* ---------- catalogue ---------- */
const SLOTS=[['necklace','Necklace'],['bangles','Bangles'],['earrings','Earrings'],['ring','Ring'],['anklet','Anklet'],['bracelet','Bracelet'],['waistband','Waistband']];
const SLOT_LABEL=Object.fromEntries(SLOTS);
const ORN={
OR00001:['necklace','Temple Kundan Necklace',2499],OR00002:['necklace','Emerald Drop Necklace',3149],OR00003:['necklace','Polki Choker Necklace',4999],
OR00004:['bangles','Gold Plated Bangles, set of 2',1299],OR00005:['bangles','Kada Bangles Pair',1799],OR00006:['bangles','Pearl Studded Bangles',1869],
OR00007:['earrings','Jhumka Earrings',899],OR00008:['earrings','Chandbali Earrings',934],OR00009:['earrings','Kundan Stud Earrings',799],
OR00010:['ring','Adjustable Kundan Ring',599],OR00011:['ring','Floral Gold Ring',699],OR00012:['ring','Pearl Cluster Ring',849],
OR00013:['anklet','Silver Payal Pair',1199],OR00014:['anklet','Temple Anklet Pair',1499],OR00015:['anklet','Beaded Anklet Pair',799],
OR00016:['bracelet','Gold Chain Bracelet',899],OR00017:['bracelet','Pearl Bracelet',999],OR00018:['bracelet','Charm Bracelet',989],
OR00019:['waistband','Kamarbandh Waist Chain',1599],OR00020:['waistband','Temple Waist Belt',1899],OR00021:['waistband','Oxidised Waistband',1299]};
const SLOT_OPTS={};SLOTS.forEach(([k])=>SLOT_OPTS[k]=Object.keys(ORN).filter(id=>ORN[id][0]===k));
const SAREES=[
{id:'SA00001',name:'Banarasi Silk Saree',tone:'Royal Maroon',col:'maroon',hex:'#7b1e2c',fabric:'Banarasi silk',feel:'heavy',border:'wide',mrp:8999,eff:8099,blouse:'Unstitched blouse piece',stock:17,combo:{necklace:'OR00001',bangles:'OR00004',earrings:'OR00009'}},
{id:'SA00002',name:'Kanjivaram Silk Saree',tone:'Emerald Green',col:'emerald',hex:'#0f5a45',fabric:'Kanjivaram silk',feel:'heavy',border:'wide',mrp:12999,eff:12999,blouse:'Unstitched blouse piece',stock:10,combo:{necklace:'OR00003',bangles:'OR00005',earrings:'OR00008'}},
{id:'SA00003',name:'Chiffon Printed Saree',tone:'Peach',col:'peach',hex:'#efb399',fabric:'Chiffon',feel:'fluid',border:'slim',mrp:2499,eff:2124,blouse:'Stitched blouse',stock:30,combo:{bangles:'OR00004',earrings:'OR00007'}},
{id:'SA00004',name:'Organza Saree',tone:'Royal Blue',col:'blue',hex:'#1f3f8e',fabric:'Organza',feel:'crisp',border:'slim',mrp:4499,eff:4499,blouse:'Saree only, pair any blouse',stock:18,combo:{necklace:'OR00002',earrings:'OR00008'}},
{id:'SA00005',name:'Cotton Handloom Saree',tone:'Mustard',col:'mustard',hex:'#cf9a22',fabric:'Handloom cotton',feel:'crisp',border:'slim',mrp:1899,eff:1899,blouse:'Stitched blouse',stock:40,combo:{}},
{id:'SA00006',name:'Georgette Party Saree',tone:'Wine',col:'wine',hex:'#6c1536',fabric:'Georgette',feel:'fluid',border:'slim',mrp:3599,eff:2879,blouse:'Stitched blouse',stock:16,combo:{necklace:'OR00003',bangles:'OR00006',earrings:'OR00009'}},
{id:'SA00007',name:'Kasavu Cotton Saree',tone:'Ivory & Gold',col:'ivory',hex:'#f2e9d0',fabric:'Kasavu cotton',feel:'crisp',border:'wide',mrp:2999,eff:2999,blouse:'Saree only, pair any blouse',stock:25,combo:{necklace:'OR00001',bangles:'OR00004',earrings:'OR00007',anklet:'OR00014'}},
{id:'SA00008',name:'Tussar Silk Saree',tone:'Rust',col:'rust',hex:'#a24a2a',fabric:'Tussar silk',feel:'medium',border:'slim',mrp:3999,eff:3999,blouse:'Unstitched blouse piece',stock:14,combo:{bangles:'OR00004',earrings:'OR00009'}}];
const S=id=>SAREES.find(s=>s.id===id);

/* ---------- what the shop sells today ---------- */
// The sarees above are the ones Sakhi knows how to style. The owner can take one off sale or change its price in the
// admin, so she reads the live catalogue and suggests only what can be bought. With no answer (the demo has no server)
// every saree counts, and nothing is promised about online payment.
let onSaleIds=null, onlinePay=false, aiOn=false, shopDown=false;
const SHOPRULES={bundlePercent:10,bundleMinPieces:2,returnWindowDays:7,codEnabled:true,codLimitPaise:0,delivery:null};
const CONTACT={email:'hi@sopanamdrapes.com',phone:'+91 99623 56655'};
const waHref=()=>'https://wa.me/'+CONTACT.phone.replace(/\D/g,'');
const onSale=s=>!!s&&(!onSaleIds||onSaleIds.has(s.id));
const SHOP=()=>SAREES.filter(onSale);
const BLOUSE={stitched:'Stitched blouse',unstitched:'Unstitched blouse piece',none:'Saree only, pair any blouse'};
const upload=u=>typeof u==='string'&&/^https?:\/\//.test(u)?u:null;
const PHOTO=(s,v)=>s.photos&&(s.photos[v||'main']||(s.own?s.photos.main:null))||(s.own?'img/bg-lotus-motif.png':`img/${s.id}${v?'-'+v:''}.jpg`);
const SHOTS=s=>['close','back','pallu','detail'].filter(v=>!s.own||s.photos[v]);
const OPIC=id=>ORN[id]&&ORN[id][3]&&ORN[id][3].img||(/^OR000(0\d|1\d|2[01])$/.test(id)?`img/orn/${id}-s.jpg`:'img/bg-lotus-motif.png');
const PAGE=id=>(id[0]==='S'?'saree':'accessory')+'.html?id='+id;
const TOP=EMBED?' target="_top"':'';
// What a fabric is like, from the name the owner typed. Nothing is guessed when it is empty.
const KIND=f=>/kan(j|ch)|banaras|benaras/i.test(f)?'heavy':/chiffon|georgette|crepe/i.test(f)?'fluid':/organza|cotton|kasavu|linen/i.test(f)?'crisp':/silk/i.test(f)?'medium':'';
const HUE=t=>[[/wine|burgundy/i,'wine'],[/maroon|red|crimson/i,'maroon'],[/green|emerald/i,'emerald'],[/peach|coral|pink|blush/i,'peach'],[/blue|navy/i,'blue'],[/mustard|gold|yellow/i,'mustard'],[/ivory|white|cream/i,'ivory'],[/rust|orange|brown/i,'rust']].reduce((a,[re,k])=>a||(re.test(t)?k:null),null);
async function loadShop(){
  shopDown=false;
  const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),6000);
  try{
    const r=await fetch('/api/v1/catalog',{credentials:'omit',signal:ctl.signal});
    const d=r.ok?await r.json():null;
    if(!d||!Array.isArray(d.sarees)){shopDown=true;return}
    const R=d.rules||{};
    for(const k in SHOPRULES)if(R[k]!==undefined)SHOPRULES[k]=R[k];
    onlinePay=!!R.onlinePayments;aiOn=R.sakhiAi===true;
    if(d.support){if(d.support.email)CONTACT.email=d.support.email;if(d.support.phone)CONTACT.phone=d.support.phone}
    (d.ornaments||[]).forEach(x=>{if(!SLOT_LABEL[x.slot])return;
      ORN[x.id]=[x.slot,x.name,x.pricePaise/100,{img:upload((x.images||[])[0]),material:x.material||'',highlights:x.highlights||[],stock:!!x.inStock}];
      if(!ORN_INFO[x.id])ORN_INFO[x.id]=[2,'gold',(x.highlights||[])[0]||'']});
    if(Array.isArray(d.ornaments))SLOTS.forEach(([k])=>SLOT_OPTS[k]=d.ornaments.filter(x=>x.slot===k&&x.inStock).map(x=>x.id));
    onSaleIds=new Set(d.sarees.map(x=>x.id));
    d.sarees.forEach(x=>{
      let s=S(x.id);const f=String(x.fabric||'').trim().replace(/^kan(j|ch)[a-z]*(v|p)[a-z]*m( (pure )?silk)?$/i,'Kanjivaram silk');
      if(!s){s={id:x.id,own:true,hex:'#e9e1d6',feel:KIND(f),border:''};SAREES.push(s)}
      const v=x.views||{};
      Object.assign(s,{name:x.name,tone:String(x.colour||'').replace(/^./,c=>c.toUpperCase()),fabric:f,mrp:x.mrpPaise/100,eff:x.pricePaise/100,stock:x.inStock?(x.left||99):0,blouse:BLOUSE[x.blouseType]||BLOUSE.unstitched,worlds:(x.worlds||[]).map(w=>w==='celebrations'?'festive':w==='parties'?'occasions':w),tags:(x.tags||[]).join(' ').toLowerCase(),
        photos:{main:upload(v.model)||upload((x.images||[])[0]),close:upload(v.close),back:upload(v.back),pallu:upload(v.pallu),detail:upload(v.detail)}});
      const look={};((d.defaultLooks||{})[x.id]||[]).forEach(o=>{if(ORN[o])look[ORN[o][0]]=o});
      if(s.own||Object.keys(look).length)s.combo=look;
      if(s.own){s.col=HUE(s.tone);for(const o in OCC_FIT)OCC_FIT[o][s.id]=inGroup(s,o)?.9:.4;NOTES[s.id]=noteFor(s)}
    });
  }catch(e){shopDown=true}finally{clearTimeout(to)}
}
let shopReady=Promise.resolve();

/* ---------- styling knowledge ---------- */
const TONES=[
 {k:'fair',label:'Fair',hex:'#f2d7c3'},{k:'light',label:'Light',hex:'#e6bf9c'},{k:'wheatish',label:'Wheatish',hex:'#d2a073'},
 {k:'medium',label:'Medium',hex:'#b5804f'},{k:'dusky',label:'Dusky',hex:'#8a5735'},{k:'deep',label:'Deep',hex:'#5a3722'}];
const TONE=k=>TONES.find(t=>t.k===k);
// colour against skin tone, 0..1, plus undertone nudge
const COLOR_FIT={
 maroon:{fair:.95,light:.95,wheatish:.95,medium:.92,dusky:.9,deep:.86,warm:.03,cool:.03},
 emerald:{fair:.86,light:.9,wheatish:.98,medium:.96,dusky:.96,deep:.92,warm:0,cool:.05},
 peach:{fair:.95,light:.95,wheatish:.86,medium:.76,dusky:.66,deep:.64,warm:.05,cool:-.06},
 blue:{fair:.9,light:.86,wheatish:.86,medium:.86,dusky:.93,deep:.96,warm:-.02,cool:.06},
 mustard:{fair:.6,light:.7,wheatish:.86,medium:.92,dusky:.96,deep:.95,warm:.06,cool:-.07},
 wine:{fair:.93,light:.93,wheatish:.95,medium:.94,dusky:.92,deep:.9,warm:0,cool:.04},
 ivory:{fair:.72,light:.78,wheatish:.88,medium:.92,dusky:.98,deep:.98,warm:.03,cool:0},
 rust:{fair:.64,light:.74,wheatish:.9,medium:.93,dusky:.92,deep:.88,warm:.07,cool:-.07}};
const COLOR_WHY={
 maroon:t=>({fair:'Deep maroon gives fair skin warmth and depth without overpowering it.',light:'Maroon adds warmth and makes a light complexion glow.',wheatish:'Maroon and gold is the classic pairing for wheatish skin: rich, never washed out.',medium:'Maroon deepens beautifully against a medium tone.',dusky:'Maroon reads rich and regal on dusky skin, and the gold zari lifts it.',deep:'The gold zari border catches light against deep skin.'}[t]),
 emerald:t=>({fair:'Emerald is a jewel tone that makes fair skin look luminous.',light:'Emerald brightens a light complexion and reads instantly festive.',wheatish:'Emerald is one of the most flattering shades on wheatish skin.',medium:'Emerald makes a medium tone look warm and lit from within.',dusky:'Emerald and gold against dusky skin is a stunning, high-contrast combination.',deep:'Emerald holds its richness against deep skin, and the gold border glows.'}[t]),
 peach:t=>({fair:'Soft peach warms fair skin and keeps the look fresh.',light:'Peach sits close to a light skin tone and gives a soft glow.',wheatish:'Peach keeps wheatish skin looking fresh for daytime.',medium:'Peach is soft on a medium tone; a bold lip keeps it lively.',dusky:'Peach works best in daylight on dusky skin; add gold to lift it.',deep:'Peach on deep skin is a gentle contrast; pair it with gold-tone jewellery.'}[t]),
 blue:t=>({fair:'Royal blue is crisp and striking on fair skin.',light:'Royal blue gives a light complexion clarity and contrast.',wheatish:'Royal blue reads bright and confident on wheatish skin.',medium:'Royal blue suits a medium tone and photographs well in the evening.',dusky:'Royal blue is one of the best shades on dusky skin: vivid and elegant.',deep:'Royal blue against deep skin is rich and luminous.'}[t]),
 mustard:t=>({fair:'Mustard is bolder on fair skin; keep the jewellery gold to tie it together.',light:'Mustard gives a light complexion a sunny warmth.',wheatish:'Mustard brings out the golden warmth in wheatish skin.',medium:'Mustard is a natural match for a medium tone.',dusky:'Mustard glows against dusky skin, one of its best pairings.',deep:'Mustard is vivid and joyful against deep skin.'}[t]),
 wine:t=>({fair:'Wine is a deep, grown-up colour that suits fair skin for evenings.',light:'Wine adds depth and drama to a light complexion.',wheatish:'Wine is almost universally flattering, and especially rich on wheatish skin.',medium:'Wine deepens beautifully on a medium tone under evening light.',dusky:'Wine on dusky skin looks rich and elegant.',deep:'Wine gives deep skin a soft, glowing finish.'}[t]),
 ivory:t=>({fair:'Ivory and gold is gentle on fair skin; a bold border and bindi keep it from looking pale.',light:'The gold kasavu border warms a light complexion.',wheatish:'Ivory and gold kasavu makes wheatish skin look warm and radiant.',medium:'Ivory and gold is a lovely contrast for a medium tone.',dusky:'Ivory and gold against dusky skin is the most striking kasavu look there is.',deep:'Ivory with a gold border is a beautiful high contrast on deep skin.'}[t]),
 rust:t=>({fair:'Rust is earthy on fair skin; it suits warm undertones most.',light:'Rust warms a light complexion for a relaxed festive look.',wheatish:'Rust brings out the warmth in wheatish skin.',medium:'Rust is a natural, earthy match for a medium tone.',dusky:'Rust looks rich and grounded on dusky skin.',deep:'Rust has a quiet richness against deep skin.'}[t])};
const OCC=[
 {k:'bride',label:'My wedding',note:'Muhurtham, reception'},
 {k:'wedding-guest',label:'A wedding I am attending',note:'Guest or family'},
 {k:'onam-vishu',label:'Onam, Vishu, Thiruvathira',note:'Kerala festivals'},
 {k:'festival',label:'Deepavali, Christmas, Perunnal',note:'Festive evenings'},
 {k:'party',label:'Party or reception',note:'Evening, dressy'},
 {k:'temple',label:'Temple or pooja',note:'Traditional, modest'},
 {k:'office',label:'Office or work event',note:'Comfortable, smart'},
 {k:'everyday',label:'Everyday',note:'Easy to wear'}];
const OCC_LABEL=Object.fromEntries(OCC.map(o=>[o.k,o.label]));
const OCC_FIT={
 bride:{SA00002:1,SA00001:.96,SA00007:.6,SA00006:.4,SA00004:.35,SA00008:.3,SA00003:.15,SA00005:.05},
 'wedding-guest':{SA00001:.92,SA00006:.88,SA00004:.86,SA00002:.82,SA00008:.74,SA00003:.68,SA00007:.62,SA00005:.2},
 'onam-vishu':{SA00007:1,SA00004:.72,SA00002:.64,SA00008:.58,SA00005:.52,SA00001:.48,SA00006:.3,SA00003:.3},
 festival:{SA00006:1,SA00004:.9,SA00001:.84,SA00002:.76,SA00008:.7,SA00003:.6,SA00007:.55,SA00005:.3},
 party:{SA00006:.96,SA00004:.92,SA00003:.9,SA00008:.7,SA00001:.6,SA00002:.5,SA00007:.3,SA00005:.25},
 temple:{SA00007:1,SA00005:.72,SA00008:.66,SA00002:.62,SA00001:.55,SA00004:.4,SA00003:.35,SA00006:.2},
 office:{SA00005:1,SA00008:.86,SA00003:.62,SA00007:.55,SA00004:.3,SA00006:.2,SA00001:.12,SA00002:.1},
 everyday:{SA00005:.96,SA00008:.82,SA00003:.82,SA00007:.62,SA00004:.4,SA00006:.35,SA00001:.15,SA00002:.1}};
const BUILDS=[{k:'petite',label:'Petite'},{k:'slim',label:'Slim'},{k:'average',label:'Average'},{k:'athletic',label:'Athletic'},{k:'curvy',label:'Curvy'},{k:'plus',label:'Plus size'}];
const JEWEL=[
 {k:'temple',label:'Temple and antique gold',note:'Traditional Kerala'},
 {k:'kundan-polki',label:'Kundan and polki',note:'Stone-set, festive'},
 {k:'pearl',label:'Pearl',note:'Soft and elegant'},
 {k:'oxidised',label:'Oxidised silver',note:'Earthy, modern'},
 {k:'minimal',label:'Minimal',note:'Just studs and a bangle'},
 {k:'statement',label:'Statement',note:'Go bold'}];
const JEWEL_LABEL=Object.fromEntries(JEWEL.map(j=>[j.k,j.label]));
const STYLE_SET={
 temple:{necklace:'OR00001',bangles:'OR00005',earrings:'OR00007',ring:'OR00011',anklet:'OR00014',bracelet:'OR00016',waistband:'OR00020'},
 'kundan-polki':{necklace:'OR00003',bangles:'OR00004',earrings:'OR00008',ring:'OR00010',anklet:'OR00014',bracelet:'OR00016',waistband:'OR00019'},
 pearl:{necklace:'OR00002',bangles:'OR00006',earrings:'OR00009',ring:'OR00012',anklet:'OR00015',bracelet:'OR00017',waistband:'OR00019'},
 oxidised:{bangles:'OR00005',earrings:'OR00007',ring:'OR00011',anklet:'OR00013',bracelet:'OR00018',waistband:'OR00021'},
 minimal:{bangles:'OR00004',earrings:'OR00009',ring:'OR00010',bracelet:'OR00016'},
 statement:{necklace:'OR00003',bangles:'OR00006',earrings:'OR00008',ring:'OR00010',anklet:'OR00014',bracelet:'OR00018',waistband:'OR00020'}};
const OCC_SLOTS={
 bride:['necklace','bangles','earrings','ring','anklet','bracelet','waistband'],
 'wedding-guest':['necklace','earrings','bangles','ring'],
 'onam-vishu':['necklace','earrings','bangles','anklet'],
 festival:['necklace','earrings','bangles','ring'],
 party:['earrings','bangles','ring'],
 temple:['necklace','earrings','bangles','anklet'],
 office:['earrings','bracelet'],
 everyday:['earrings','bangles']};
const BUDGETS=[{k:3000,label:'Under ₹3,000'},{k:6000,label:'Under ₹6,000'},{k:10000,label:'Under ₹10,000'},{k:20000,label:'Under ₹20,000'},{k:0,label:'No limit'}];

/* ---------- state ---------- */
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let profile=store.get('sd-sakhi-profile',{});
let saved=store.get('sd-sakhi-saved',[]);
let bag=store.get('sd-bag',[]);
let history=[]; // {role, content, image?}
let shown=[];   // saree ids shown so far
let looks={};   // card key -> look object (for swaps)
let quiz=null;  // active guided flow
let aiOK=null;  // null unknown, true/false after first call
const saveProfile=()=>{store.set('sd-sakhi-profile',profile);renderProfile()};

/* ---------- engine ---------- */
function bodyFit(s,p){
  let v=.8,why=null;
  const h=p.heightCm||0,b=p.build;
  if(h&&h<155){
    if(s.feel==='fluid'){v+=.12;why='Light, fluid '+s.fabric.toLowerCase()+' drapes close and adds length to a petite frame.'}
    else if(s.feel==='heavy'){v-=.06;why='A heavy silk on a petite frame looks best with slim pleats, a pleated pallu and a small heel.'}
    else if(s.border==='slim'){v+=.06;why='The slim border keeps the line long on a petite frame.'}
  }else if(h>=168){
    if(s.border==='wide'||s.feel==='heavy'){v+=.1;why=s.own?'Your height carries a rich silk and a full, open pallu beautifully.':'Your height carries a wide border and a full, open pallu beautifully.'}
    else why='At your height you can wear the pallu open and long.';
  }
  if(b==='curvy'||b==='plus'){
    if(s.feel==='fluid'){v+=.1;why='Fluid '+s.fabric.toLowerCase()+' follows your shape softly instead of adding volume.'}
    else if(s.feel==='crisp'){v-=.1;why=why||'Crisp '+s.fabric.toLowerCase()+' holds volume, so keep the pleats narrow and the pallu pinned.'}
  }else if(b==='slim'||b==='petite'&&!h){
    if(s.feel==='crisp'||s.feel==='heavy'){v+=.08;why=why||(s.fabric||'This saree')+' adds body and structure to a slim frame.'}
  }
  return {v:Math.max(0,Math.min(1,v)),why};
}
function colorFit(s,p){
  const fav=Array.isArray(p.colours)&&p.colours.includes(s.col)?.06:0; // colours picked in My Account > Style profile
  const t=COLOR_FIT[s.col];
  if(!p.skinTone||!t)return {v:Math.min(1,.85+fav),why:null};
  let v=(t[p.skinTone]||.85)+fav;
  if(p.undertone==='warm')v+=t.warm;if(p.undertone==='cool')v+=t.cool;
  return {v:Math.max(0,Math.min(1,v)),why:s.own?null:COLOR_WHY[s.col](p.skinTone)};
}
function pickOrnaments(s,p,overrideSlots){
  const occ=p.occasion||'festival';
  const slots=overrideSlots||OCC_SLOTS[occ]||OCC_SLOTS.festival;
  let style=p.jewellery;
  if(!style){
    if(occ==='bride')style=s.id==='SA00002'?'kundan-polki':'temple';
    else if(occ==='onam-vishu'||occ==='temple')style='temple';
    else if(occ==='office'||occ==='everyday')style='minimal';
    else if(p.undertone==='cool')style='pearl';
  }
  const set=style?STYLE_SET[style]:{};
  const out={};
  const useSlots=style==='minimal'&&occ!=='bride'?slots.filter(k=>k!=='necklace'&&k!=='waistband'):slots;
  useSlots.forEach(k=>{
    let id=set[k]||s.combo[k]||null;
    if(!id){id={necklace:'OR00001',bangles:'OR00004',earrings:'OR00009',ring:'OR00010',anklet:'OR00015',bracelet:'OR00016',waistband:'OR00019'}[k]}
    if(!SLOT_OPTS[k].includes(id)&&SLOT_OPTS[k].length===0)return;
    if(k==='necklace'&&style!=='pearl'&&(s.col==='emerald'||s.col==='blue')&&!p.jewellery&&occ!=='bride')id=s.combo.necklace||id;
    if(!SLOT_OPTS[k].includes(id))id=SLOT_OPTS[k][0]; // sold out or taken off sale
    out[k]=id;
  });
  if(style==='oxidised'&&useSlots.includes('necklace')&&!set.necklace)delete out.necklace;
  return {sel:out,style};
}
function totals(s,sel){
  const ids=Object.values(sel),sum=ids.reduce((a,id)=>a+ORN[id][2],0),save=ids.length>=SHOPRULES.bundleMinPieces?Math.round(sum*SHOPRULES.bundlePercent/100):0;
  return {ids,sum,save,total:s.eff+sum-save,mrpSave:s.mrp-s.eff};
}
function fitBudget(s,sel,budget,keep){
  if(!budget)return {sel,trimmed:[]};
  const order=['waistband','bracelet','anklet','ring','necklace','bangles','earrings'];
  const out={...sel},trimmed=[];
  for(const k of order){if(totals(s,out).total<=budget)break;if(out[k]&&out[k]!==keep){trimmed.push(SLOT_LABEL[k].toLowerCase());delete out[k]}}
  // try a cheaper option per slot before giving up
  if(!keep&&totals(s,out).total>budget){Object.keys(out).forEach(k=>{const cheap=SLOT_OPTS[k].slice().sort((a,b)=>ORN[a][2]-ORN[b][2])[0];out[k]=cheap})}
  return {sel:out,trimmed};
}
function drapeTips(s,p){
  const h=p.heightCm||0,b=p.build,occ=p.occasion;const t=[];
  if(occ==='onam-vishu'||occ==='temple'&&s.col==='ivory')t.push('Drape it Kerala style with neat front pleats and the kasavu pallu over the left shoulder.');
  else if(h&&h<155)t.push('Nivi drape with narrow pleats and the pallu pleated and pinned, so the line stays long.');
  else if(h>=168)t.push('Nivi drape with an open, free-flowing pallu to show off the border.');
  else if(b==='curvy'||b==='plus')t.push('Nivi drape with the pallu pleated and pinned at the shoulder, pleats tucked slightly to the left.');
  else if(occ==='party'&&s.feel==='fluid')t.push('Try a butterfly drape: slim pleated pallu, waist on show, very evening.');
  else t.push('Classic Nivi drape, pleats crisp, pallu open to mid-arm.');
  const blouse=s.blouse.startsWith('Saree only')?'Pair it with ':s.blouse.startsWith('Unstitched')?'Have the blouse piece stitched as ':'The stitched blouse works; for a sharper fit consider ';
  if(b==='curvy'||b==='plus')t.push(blouse+'a V or sweetheart neckline with elbow-length sleeves.');
  else if(occ==='bride')t.push(blouse+'a high back with elbow sleeves and latkans, in a contrast colour.');
  else if(occ==='office')t.push(blouse+'a boat neck with three-quarter sleeves, clean and comfortable.');
  else if(h&&h<155)t.push(blouse+'a short-sleeve or sleeveless cut with a deep back to add length.');
  else t.push(blouse+'a classic round neck with elbow sleeves'+(s.col==='ivory'?' in a deep green or maroon for contrast.':'.'));
  const fin={bride:'Jasmine in a low bun, kohl, a red bindi. Block heels if the muhurtham is long.','wedding-guest':'A low bun or soft waves, a small bindi, and heels you can stand in for hours.','onam-vishu':'Jasmine in your hair and a small round bindi. Flats for the sadya.',festival:'Soft waves, a bold lip, and a little shimmer on the lids.',party:'A sleek bun and a bold lip; let the earrings do the talking.',temple:'Hair braided with jasmine, a sandal-paste kuri. Slip-on flats.',office:'A neat low bun and minimal makeup. Comfortable flats or low block heels.',everyday:'Easy open hair or a quick bun; kolhapuris or flats.'}[occ];
  if(fin)t.push(fin);
  return t;
}
let silkOnly=false; // the shopper asked for silk: show nothing else until she asks for something new
const isSilk=s=>/\bsilk\b/i.test(s.fabric);
function recommend(p,opts){
  opts=opts||{};
  const exclude=opts.exclude||[];
  const ranked=SHOP().filter(s=>!exclude.includes(s.id)&&s.stock>0&&(!silkOnly||isSilk(s))).map(s=>{
    const o=p.occasion?(OCC_FIT[p.occasion][s.id]||.3):.7,c=colorFit(s,p),b=bodyFit(s,p);
    let score=.48*o+.34*c.v+.18*b.v;
    if(p.budget&&s.eff>p.budget)score-=.6;
    if(opts.prefer&&opts.prefer.includes(s.id))score+=.3;
    return {s,score,o,c,b};
  }).sort((a,b)=>b.score-a.score);
  return ranked.slice(0,opts.n||3).map((r,i)=>buildLook(r,p,i));
}
function buildLook(r,p,i,forcedSel,keep){
  const s=r.s;let {sel,style}=pickOrnaments(s,p);
  if(forcedSel)sel=forcedSel;
  if(keep)sel={...sel,[ORN[keep][0]]:keep};
  const fb=fitBudget(s,sel,p.budget,keep);sel=fb.sel;
  const why=[];
  if(r.c.why)why.push(r.c.why);
  if(p.occasion&&!aiOn)why.push(groupWhy(s,p.occasion));
  else if(p.occasion){const o=OCC_FIT[p.occasion][s.id]||0;why.push(o>=.9?occWhy(s,p.occasion):o>=.7?'Right for '+OCC_LABEL[p.occasion].toLowerCase()+': dressy without trying too hard.':'A lighter take on '+OCC_LABEL[p.occasion].toLowerCase()+'.')}
  if(r.b.why)why.push(r.b.why);
  if(why.length<2&&s.own)why.push(NOTES[s.id].one);
  else if(why.length<2)why.push(s.fabric+', '+s.tone.toLowerCase()+'. '+(s.feel==='heavy'?'A saree you will keep for years.':'Easy to carry through a long day.'));
  const match=Math.round(Math.min(98,62+r.score*36));
  const notes=[];
  if(fb.trimmed.length)notes.push('Kept to your budget by leaving out the '+fb.trimmed.join(', ')+'.');
  if(p.budget&&s.eff>p.budget)notes.push('This saree alone is above your budget, shown because it suits you so well.');
  return {s,sel,style,why:why.slice(0,3),tips:drapeTips(s,p),match,notes,rank:i};
}
function occWhy(s,occ){return {
 bride:s.id==='SA00002'?'A Kanjivaram is the South Indian bridal saree: heavy silk, temple pallu, made to be the centre of the room.':'Banarasi silk with real zari is a timeless bridal choice, perfect for the reception.',
 'wedding-guest':'Rich enough for a wedding, while leaving the spotlight to the bride.',
 'onam-vishu':s.col==='ivory'?'Kasavu is the Onam saree. Nothing else feels as right at the sadya.':'A festive alternative to kasavu that still feels at home in Kerala.',
 festival:'Built for festive evenings: it catches lamp light and moves well.',
 party:'Light enough to dance in, with a border that sparkles at night.',
 temple:'Traditional and modest, comfortable for a long darshan queue.',
 office:'Breathable and smart. You can wear it from a 9 am meeting to the evening.',
 everyday:'Easy to drape and easy to care for.'}[occ]}

/* ---------- local language understanding ---------- */
function parse(text){
  const t=text.toLowerCase(),up={};
  let m;
  if((m=t.match(/(\d)\s*(?:'|’|ft|feet|foot)\s*(\d{1,2})?/)))up.heightCm=Math.round(+m[1]*30.48+(+(m[2]||0))*2.54);
  else if((m=t.match(/(1[3-9]\d)\s*cm/)))up.heightCm=+m[1];
  if(/\b(fair)\b/.test(t))up.skinTone='fair';
  else if(/\bwheat/.test(t))up.skinTone='wheatish';
  else if(/\b(dusky|duskey|brown skin|tan(ned)?)\b/.test(t))up.skinTone='dusky';
  else if(/\b(deep|dark) (skin|complexion|tone)|\bdark[- ]skinned\b/.test(t))up.skinTone='deep';
  else if(/\b(medium|olive) (skin|complexion|tone)/.test(t))up.skinTone='medium';
  else if(/\blight (skin|complexion|tone)|\blight[- ]skinned\b/.test(t))up.skinTone='light';
  if(/\bwarm (undertone|skin)|undertone.{0,10}warm/.test(t))up.undertone='warm';
  else if(/\bcool (undertone|skin)|undertone.{0,10}cool/.test(t))up.undertone='cool';
  if(/\b(my wedding|my marriage|i am the bride|i'm the bride|bridal|bride|muhurtham|getting married)\b/.test(t))up.occasion='bride';
  else if(/\b(wedding|marriage|reception|engagement|nischayam)\b/.test(t))up.occasion='wedding-guest';
  else if(/\b(onam|vishu|thiruvathira|kasavu|chingam)\b/.test(t))up.occasion='onam-vishu';
  else if(/\b(deepavali|diwali|christmas|perunnal|eid|ramadan|easter|festival|pooram)\b/.test(t))up.occasion='festival';
  else if(/\b(party|cocktail|evening|birthday|anniversary|dinner)\b/.test(t))up.occasion='party';
  else if(/\b(temple|pooja|puja|guruvayur|church)\b/.test(t))up.occasion='temple';
  else if(/\b(office|work|meeting|interview|college|teacher)\b/.test(t))up.occasion='office';
  else if(/\b(daily|everyday|casual)\b/.test(t))up.occasion='everyday';
  if((m=t.match(/(?:under|below|within|budget(?: is| of)?|less than|upto|up to|max|around)\s*(?:rs\.?|₹|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k|thousand)?/))){let n=parseFloat(m[1].replace(/,/g,''));if(m[2])n*=1000;if(n>=500)up.budget=Math.round(n)}
  else if((m=t.match(/₹\s*([\d,]+)/))){const n=+m[1].replace(/,/g,'');if(n>=500)up.budget=n}
  if(/\bpetite\b/.test(t))up.build='petite';else if(/\b(plus[- ]size|plus)\b/.test(t))up.build='plus';else if(/\bcurvy\b/.test(t))up.build='curvy';else if(/\b(slim|thin|lean)\b/.test(t))up.build='slim';else if(/\bathletic\b/.test(t))up.build='athletic';
  if(/\btemple (jewel|necklace|set)|antique gold/.test(t))up.jewellery='temple';else if(/\b(kundan|polki)\b/.test(t))up.jewellery='kundan-polki';else if(/\bpearl/.test(t))up.jewellery='pearl';else if(/\boxidi[sz]ed|silver jewel/.test(t))up.jewellery='oxidised';else if(/\b(minimal|light jewel|simple jewel|less jewel)/.test(t))up.jewellery='minimal';else if(/\b(statement|heavy jewel|bold jewel)/.test(t))up.jewellery='statement';
  return up;
}
const FAQ=[
 [/return|exchange|refund/,'You can request a return within **7 days of delivery**, right from My Orders. The saree and accessories should be unused, with tags and the original packaging. We arrange the pickup, and once it is inspected the refund goes back to your original payment method.'],
 [/\bcod\b|cash on delivery|pay(ment)?|upi|card/,()=>(onlinePay?'You can pay online by card, UPI or netbanking, or choose **Cash on Delivery**.':'You can pay by **Cash on Delivery**. Online payment is coming soon.')+' COD has an order limit that is shown at checkout.'],
 [/cancel/,'Orders can be cancelled free of charge while they are Placed, Confirmed or Packed, from My Orders. Online payments are refunded by our team.'],
 [/deliver|ship|courier|how long|when will/,'We deliver **across India**. Delivery charges and timelines are confirmed at checkout. For an urgent date, write to hi@sopanamdrapes.com before ordering and the team will tell you what is possible.'],
 [/real gold|gold plated|authentic|is it gold|diamond/,'Our accessories are **fashion jewellery**: gold-tone, gold-plated and oxidised pieces, made to be styled with the saree. They are not real gold or diamonds, which keeps a full look affordable.'],
 [/wash|care|dry clean|clean|store/,'**Silks** (Kanjivaram, Banarasi, Tussar): dry clean only, store wrapped in muslin, refold every few months so the zari does not crack. **Cotton and kasavu**: gentle hand wash in cold water the first few times, dry in shade, starch lightly for a crisp drape. **Chiffon, georgette, organza**: dry clean or a very gentle cold hand wash. Keep accessories away from perfume and water and store them in the pouch.'],
 [/blouse|stitch|tailor/,'Each saree says what comes with it: a **stitched blouse** (Chiffon, Cotton Handloom, Georgette), an **unstitched blouse piece** for your tailor (Banarasi, Kanjivaram, Tussar), or **saree only** (Organza, Kasavu). Tell me your build and occasion and I will suggest a blouse cut.'],
 [/how (do|to) (i )?drape|draping|wear a saree/,'For a classic **Nivi drape**: tuck the plain end in at the navel and go round once. Make 5 to 7 pleats of about 5 inches, tuck them in slightly left of centre. Take the rest round once more and bring the pallu over the left shoulder, then pleat and pin it or leave it open. For kasavu, keep the pleats neat and let the gold border fall straight.'],
 [/kanjivaram|banarasi|difference|which fabric|tussar|organza|georgette|chiffon/,'Quick guide: **Kanjivaram** is heavy, structured South Indian silk with temple borders, the bridal saree. **Banarasi** is softer silk with intricate zari, rich and drapey. **Tussar** is a lighter, textured silk for everyday festive wear. **Organza** is crisp and sheer, holds its shape. **Georgette** and **chiffon** are light and fluid, easy to wear for hours.'],
 [/contact|human|call|whatsapp|talk to/,'Our customer care team can help at **hi@sopanamdrapes.com** or on WhatsApp at **+91 99623 56655**. If you like, share your look from any card and send it to them or to family on WhatsApp.'],
 [/size|length|fit/,'Our sarees are free size. The blouse is where fit matters: stitched blouses come in standard sizes, and unstitched pieces can be tailored to your measurements. Exact saree lengths will be listed on each product page.']];
function localFaq(t){t=t.toLowerCase();for(const [re,a] of FAQ)if(re.test(t))return typeof a==='function'?a():a;return null}

/* ---------- rendering ---------- */
const log=$('#log');
function md(s){return esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').split(/\n{2,}/).map(p=>'<p>'+p.replace(/\n/g,'<br>')+'</p>').join('')}
function scrollDown(){requestAnimationFrame(()=>{log.scrollTop=log.scrollHeight})}
function say(text,opts){opts=opts||{};const d=document.createElement('div');d.className='m bot';d.innerHTML=md(text)+(opts.src?`<span class="src">${esc(opts.src)}</span>`:'');log.appendChild(d);scrollDown();if(!opts.noHistory)history.push({role:'assistant',content:text});return d}
function me(text,img){const d=document.createElement('div');d.className='m me';d.innerHTML=md(text)+(img?`<img src="${img}" alt="Photo you shared">`:'');log.appendChild(d);scrollDown();return d}
function typing(){const d=document.createElement('div');d.className='m bot';d.innerHTML='<span class="typing" aria-label="Sakhi is typing"><i></i><i></i><i></i></span>';log.appendChild(d);scrollDown();return d}
const wait=ms=>new Promise(r=>setTimeout(r,reduce?0:ms));
function chips(list){$('#chips').innerHTML=(list||[]).slice(0,4).map(c=>`<button class="chip" data-chip="${esc(c)}">${esc(c)}</button>`).join('')}

function lookCard(L,key){
  const s=L.s,t=totals(s,L.sel);
  looks[key]=L;
  const pieces=SLOTS.filter(([k])=>L.sel[k]).map(([k,l])=>{const id=L.sel[k],o=ORN[id];
    return `<button class="lk-pc" data-swap="${key}|${k}" title="${esc(o[1])} · ${inr(o[2])}. Tap to try another ${l.toLowerCase()}" aria-label="${esc(o[1])}, ${l}, ${inr(o[2])}. Tap to swap"><img src="${esc(OPIC(id))}" alt="" loading="lazy"></button>`}).join('');
  const isSaved=saved.some(x=>x.key===sig(L));
  const saving=t.save+t.mrpSave;
  return `<article class="lk" data-key="${key}">
   <div class="lk-ph"><a href="${PAGE(s.id)}"${TOP} tabindex="-1" aria-hidden="true"><img src="${esc(PHOTO(s))}" alt="" loading="lazy"></a>${L.near?'<span class="lk-badge near">Nearest</span>':L.rank===0?'<span class="lk-badge">Best match</span>':''}</div>
   <div class="lk-head">
    <div class="lk-meta">${aiOn?`<span class="lk-score">${L.match}% match</span>`:''}${s.stock<=14?`<span class="lk-low">Only ${s.stock} left</span>`:''}</div>
    <h4><a href="${PAGE(s.id)}"${TOP}>${esc(s.name)}</a></h4>
    <p class="lk-tone">${esc([s.tone,s.fabric].filter(Boolean).join(' · '))}</p>
    <p class="lk-why">${esc(L.why[0]||'')}</p>
    <div class="lk-views"${SHOTS(s).length?'':' hidden'} role="group" aria-label="More photos of this saree">${[['','Full view'],...[['close','Close-up'],['back','Back'],['pallu','Pallu'],['detail','The weave']].filter(x=>SHOTS(s).includes(x[0]))].map(([k,l],i)=>`<button data-lkview="${key}|${k}" aria-pressed="${i===0}" title="${l}" aria-label="${l}"><img src="${esc(PHOTO(s,k))}" alt="" loading="lazy"></button>`).join('')}</div>
   </div>
   <div class="lk-rest">
    ${pieces?`<div class="lk-orn"><span>Styled with</span><div class="lk-pcs">${pieces}</div></div>`:''}
    <div class="lk-price"><b>${inr(t.total)}</b><span>${t.ids.length?'full look · '+(t.ids.length+1)+' pieces':'saree only'}</span>${saving?`<em>Save ${inr(saving)}</em>`:''}</div>
    <div class="lk-acts">
     ${ROOM?`<button class="btn lk-add" data-stage="${key}">See it on the stage</button>`:aiOn?`<a class="btn lk-add" href="${roomUrl(L)}" target="${EMBED?'_top':'_self'}">Open in the Styling Room</a>`:`<a class="btn lk-add" href="${PAGE(s.id)}"${TOP}>See this saree</a>`}
     <button class="lk-ic" data-addlook="${key}" aria-label="Add look to bag" title="Add look to bag"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 8.5h13l-1 11h-11z"/><path d="M9 8.5V7a3 3 0 016 0v1.5"/></svg></button>
     <button class="lk-ic" data-save="${key}" aria-pressed="${isSaved}" aria-label="${isSaved?'Saved':'Save look'}" title="Save look"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0112 7.4 4.3 4.3 0 0119.5 10c0 5.6-7.5 10-7.5 10z"/></svg></button>
     <button class="lk-ic" data-share="${key}" aria-label="Share on WhatsApp" title="Share on WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1"/></svg></button>
    </div>
    ${aiOn||ROOM?'':`<a class="lk-link" href="${roomUrl(L)}"${TOP}>Try it in the Styling Room</a>`}
    <details class="lk-more"><summary>Why it suits you &amp; how to wear it</summary>
     <div class="lk-more-in">
      <h5>Why it suits you</h5><ul>${L.why.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>
      <h5>How to wear it</h5><ul>${L.tips.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>
      <h5>Price</h5><ul><li>Saree ${inr(s.eff)}${s.mrp>s.eff?' (was '+inr(s.mrp)+')':''} · ${esc(s.blouse)}</li>${t.ids.map(id=>`<li>${esc(ORN[id][1])} ${inr(ORN[id][2])}</li>`).join('')}${t.save?'<li>'+SHOPRULES.bundlePercent+'% off accessories when bought as a look</li>':''}${L.notes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>
     </div>
    </details>
   </div></article>`;
}
let lookSeq=0,topPick=null;
function showLooks(list,intro){
  const first=intro?say(intro):null;
  topPick=list[0].s;
  const wrap=document.createElement('div');wrap.className='looks';
  wrap.innerHTML=list.map(L=>lookCard(L,'L'+(++lookSeq))).join('');
  log.appendChild(wrap);
  if(ROOM&&list[0])toStage(list[0]);
  list.forEach(L=>{if(!shown.includes(L.s.id))shown.push(L.s.id)});
  history.push({role:'assistant',content:'[Showed looks: '+list.map(L=>L.s.name+' '+L.s.tone+' with '+Object.values(L.sel).map(id=>ORN[id][1]).join(', ')+' = '+inr(totals(L.s,L.sel).total)).join(' | ')+']'});
  // stay at the best match, the first look, not at the end of the list
  requestAnimationFrame(()=>{log.scrollTop+=(first||wrap).getBoundingClientRect().top-log.getBoundingClientRect().top-12});
}
const sig=L=>L.s.id+':'+Object.values(L.sel).sort().join(',');

/* ---------- guided flow ---------- */
const STEPS=['occasion','skinTone','heightCm','budget'];
function startQuiz(fromStep){
  quiz={steps:fromStep?[fromStep]:STEPS,i:0,single:!!fromStep};
  nextStep();
}
function curStep(){return log.querySelector('.step.live')}
function nextStep(force){
  if(!quiz)return;
  while(!force&&aiOn&&quiz.i<quiz.steps.length&&!quiz.single&&profile[quiz.steps[quiz.i]]!==undefined)quiz.i++;
  if(quiz.i>=quiz.steps.length){quiz=null;return aiOn?styleNow():suggest()}
  renderStep(quiz.steps[quiz.i]);
}
function stepShell(title,note,body,skip){
  const old=curStep();if(old)old.remove();
  const n=quiz?quiz.steps.length:1,i=quiz?quiz.i:0,single=!quiz||quiz.single;
  const d=document.createElement('div');d.className='step live';
  d.innerHTML=`<div class="step-top">${single?'<span class="step-count">Update your details</span>':`<button class="step-back" data-back="1" ${i===0?'disabled':''} aria-label="Previous question"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg></button><span class="step-count">${i+1} of ${n}</span><span class="step-bar" aria-hidden="true"><i style="width:${Math.round((i+1)/n*100)}%"></i></span>`}${single&&!aiOn&&profile[quiz.steps[0]]?'<button class="step-skip" data-clear="1">Clear</button>':''}${skip||single?`<button class="step-skip" data-skip="1">${single?'Cancel':'Skip'}</button>`:''}</div>
  <h3>${title}</h3>${note?`<p class="q-note">${note}</p>`:''}${body}`;
  const v=quiz?profile[quiz.steps[quiz.i]]:undefined;if(v!==undefined&&v!==null)d.querySelectorAll('[data-ans]').forEach(b=>{if(b.dataset.ans.split('|')[1]===String(v))b.setAttribute('aria-pressed','true')});
  stepAt=Date.now();
  log.appendChild(d);scrollDown();return d;
}
let stepAt=0;
function renderStep(k){
  chips([]);
  if(k==='occasion')stepShell('What are you dressing for?','',`<div class="opts g2">${OCC.map(o=>`<button class="opt" data-ans="occasion|${o.k}">${o.label}<small>${o.note}</small></button>`).join('')}</div>`);
  if(k==='skinTone')stepShell('Which is closest to your skin tone?','So I pick shades that make yours glow.',`<div class="tones">${TONES.map(t=>`<button class="tone" data-ans="skinTone|${t.k}"><span style="background:${t.hex}"></span>${t.label}</button>`).join('')}</div><button class="step-alt" data-photo="skin"${aiOn?'':' hidden'}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="6" width="17" height="13" rx="2.5"/><circle cx="12" cy="12.5" r="3.4"/></svg>Not sure? Read it from a selfie</button>`,true);
  if(k==='undertone')stepShell('Gold or silver: which looks better on you?','',`<div class="opts g3"><button class="opt" data-ans="undertone|warm">Gold<small>Warm</small></button><button class="opt" data-ans="undertone|cool">Silver<small>Cool</small></button><button class="opt" data-ans="undertone|neutral">Both<small>Neutral</small></button></div>`,true);
  if(k==='heightCm'){const v=profile.heightCm||160;const d=stepShell('How tall are you?','It decides the border width and how to wear the pallu.',`<div class="height"><output>${fmtH(v)}</output><input type="range" min="140" max="190" step="1" value="${v}" aria-label="Height in centimetres"><div class="scale"><span>4′7″</span><span>5′3″</span><span>6′3″</span></div></div><button class="btn step-go" data-hset="x">Continue</button>`,true);
    const r=d.querySelector('input[type=range]');r.addEventListener('input',()=>{d.querySelector('output').textContent=fmtH(+r.value)});d._range=r;}
  if(k==='build')stepShell('How would you describe your build?','',`<div class="opts g3">${BUILDS.map(b=>`<button class="opt" data-ans="build|${b.k}">${b.label}</button>`).join('')}</div>`,true);
  if(k==='jewellery')stepShell('What jewellery do you love?','',`<div class="opts g2">${JEWEL.map(j=>`<button class="opt" data-ans="jewellery|${j.k}">${j.label}<small>${j.note}</small></button>`).join('')}<button class="opt" data-ans="jewellery|">Surprise me<small>Sakhi decides</small></button></div>`);
  if(k==='budget')stepShell('Budget for the full look?','Saree and accessories together.',`<div class="opts g2">${BUDGETS.map(b=>`<button class="opt" data-ans="budget|${b.k}">${b.label}</button>`).join('')}</div>`);
}
const fmtH=cm=>{const inch=Math.round(cm/2.54),f=Math.floor(inch/12),i=inch%12;return `${f}′${i}″ · ${cm} cm`};
function labelFor(k,v){
  if(k==='occasion')return OCC_LABEL[v];
  if(k==='skinTone')return TONE(v)?TONE(v).label:v;
  if(k==='undertone')return {warm:'Gold, warm undertone',cool:'Silver, cool undertone',neutral:'Both, neutral'}[v];
  if(k==='heightCm')return fmtH(v);
  if(k==='build')return (BUILDS.find(b=>b.k===v)||{}).label;
  if(k==='jewellery')return v?JEWEL_LABEL[v]:'Surprise me';
  if(k==='budget')return v?'Under '+inr(v):'No limit';
  return v;
}
function answer(k,v,el){
  if(!aiOn)return answerSimple(k,v,el);
  const step=el&&el.closest('.step');if(step)step.remove();
  if(v===null){if(!(quiz&&quiz.single)){profile[k]=null;me('Skip')}}else{profile[k]=v;me(labelFor(k,v))}
  saveProfile();
  if(quiz&&quiz.single){quiz=null;if(v===null){chips(defaultChips());return}return styleNow('Updated. Here is your restyled edit.')}
  if(quiz){quiz.i++;setTimeout(nextStep,reduce?0:200)}
}
function noLooks(){say('I have no saree to style for you right now. Please look through the shop, or ask me anything about fabrics, draping and care.');chips(['How do I drape it?','How do I care for silk?'])}
async function styleNow(intro){
  chips([]);
  const t=typing();await Promise.all([wait(700),shopReady]);t.remove();
  const p={...profile};
  let list=recommend(p);
  if(!list.length&&silkOnly){silkOnly=false;list=recommend(p);if(list.length)intro='We have no silks I can style for you right now. Here is what I would pick instead.'}
  if(!list.length)return noLooks();
  const tone=p.skinTone?TONE(p.skinTone).label.toLowerCase()+' skin':'';
  const bits=[p.occasion?OCC_LABEL[p.occasion].toLowerCase():null,tone,p.heightCm?fmtH(p.heightCm).split(' · ')[0]:null,p.budget?'under '+inr(p.budget):null].filter(Boolean);
  showLooks(list,intro||(`Here are your looks${bits.length?' for '+bits.join(', '):''}. Tap an accessory to swap it.`));
  chips(['Show me other options','Make it cheaper','Lighter jewellery','How do I drape it?']);
}

/* ---------- AI ---------- */
async function askAI(text,image){
  if(!aiOn)return null;
  const payload={messages:history.slice(-14),profile,page:FROM,shown,stage,context:describeHere()};
  const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),20000);
  try{
    const r=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:ctl.signal});
    clearTimeout(to);
    if(!r.ok)throw new Error('status '+r.status);
    const d=await r.json();if(!d||!d.reply)throw new Error('empty');
    aiOK=true;return d;
  }catch(e){clearTimeout(to);aiOK=false;return null}
}
function applyProfile(up){
  if(!up)return false;let changed=false;
  const ok={occasion:OCC_LABEL,skinTone:Object.fromEntries(TONES.map(t=>[t.k,1])),undertone:{warm:1,cool:1,neutral:1},build:Object.fromEntries(BUILDS.map(b=>[b.k,1])),jewellery:JEWEL_LABEL};
  for(const k in up){const v=up[k];if(v===''||v===null||v===undefined||v===0)continue;
    if(k==='heightCm'||k==='budget'){const n=+v;if(n>0&&profile[k]!==n){profile[k]=n;changed=true}continue}
    if(ok[k]&&ok[k][v]&&profile[k]!==v){profile[k]=v;changed=true}}
  if(changed)saveProfile();return changed;
}

/* ---------- main send ---------- */
async function send(text,image){
  if(!aiOn)return;
  text=text.trim();if(!text&&!image)return;
  hideHello();
  quiz=null;chips([]);
  me(text||'Here is a look I like.',image);
  history.push({role:'user',content:text||'Find the closest look to this photo in your collection and explain.',image:image||undefined});
  await shopReady;
  {const tl=(text||'').toLowerCase(),sub=subject();
    if(sub&&sub.room&&/put (my|the|your) pick on|put it on|wear (it|that)/.test(tl)&&lastPick){const t0=typing();await wait(300);t0.remove();act({set:{[ORN[lastPick][0]]:lastPick}});say(`The **${ORN[lastPick][1]}** ${/s$|pair|set of/i.test(ORN[lastPick][1])?'are':'is'} on your look.`);chips(['Show my look','Show me the back','Make it lighter']);return}
    if(sub&&sub.room&&/whole set on|put (the )?set on/.test(tl)&&lastSet){const t0=typing();await wait(300);t0.remove();const set={};lastSet.forEach(id=>set[ORN[id][0]]=id);act({set});say(`Done. ${lastSet.map(id=>ORN[id][1]).join(', ')} are on your look.`);chips(['Show my look','How much is it now?','Make it lighter']);return}
    if(sub&&!sub.room&&/whole set to bag/.test(tl)&&lastSet){lastSet.forEach(id=>bag.push({kind:'orn',oid:id,names:[ORN[id][1]],total:ORN[id][2]}));store.set('sd-bag',bag);renderBag();notifyParent();say(`Added ${lastSet.length} accessories to your bag.`);chips(['Buy now','Open it in the Styling Room']);return}
    if(/^(buy now|checkout|check out)$/.test(tl.trim())){openBag(true);return}
    if(!image&&ornAnswer(text||'')){return}}
  const ab=image?null:aboutHere(text||'');
  if(ab&&ab.cmd){const t0=typing();await wait(350);t0.remove();say(ab.text);chips(ab.chips||ctxQs());return}
  const local=parse(text||'');
  const changed=applyProfile(local),low=(text||'').toLowerCase();
  const wantsSilk=/\bsilks?\b/.test(low)&&!/care|wash|clean|store|difference|versus|\bvs\b|what is|pure|real/.test(low);
  if(wantsSilk)silkOnly=true;else if(changed||/chiffon|georgette|organza|cotton|kasavu|something else/.test(low))silkOnly=false;
  const t=typing();
  const ai=await askAI(text,image);
  t.remove();
  if(ai){
    applyProfile(ai.profile);
    if(ai.stage&&ROOM&&typeof ai.stage==='object'){const a={};const g=ai.stage;if(VIEW_LABEL[g.view])a.view=g.view;if(g.saree&&onSale(S(g.saree)))a.saree=g.saree;if(g.set&&typeof g.set==='object'){a.set={};for(const k in g.set)if(ORN[g.set[k]])a.set[k]=g.set[k]}if(Array.isArray(g.remove))a.remove=g.remove.filter(k=>SLOT_LABEL[k]);if(Object.keys(a).length)act(a)}
    const aiMsg=say(ai.reply,{noHistory:false});
    const pcs=(Array.isArray(ai.pieces)?ai.pieces:[]).filter(id=>ORN[id]).slice(0,7);
    if(pcs.length){const sb=subject();aiMsg.insertAdjacentHTML('beforeend',ornCards(pcs,sb&&sb.kind==='saree'?sb.s.id:''));lastPick=pcs[0];scrollDown()}
    let ids=(ai.sarees||[]).filter(id=>onSale(S(id)));if(wantsSilk&&ids.length)ids=ids.filter(id=>isSilk(S(id))).concat(SHOP().filter(s=>isSilk(s)&&!ids.includes(s.id)).map(s=>s.id));
    ids=ids.slice(0,3);
    if(ids.length){
      const list=ids.map((id,i)=>{const s=S(id);const r={s,score:.8,c:colorFit(s,profile),b:bodyFit(s,profile)};
        r.score=.48*(profile.occasion?(OCC_FIT[profile.occasion][id]||.4):.75)+.34*r.c.v+.18*r.b.v;
        let forced=null;const ao=ai.ornaments&&ai.ornaments[id];
        if(Array.isArray(ao)&&ao.length){forced={};ao.forEach(oid=>{if(ORN[oid])forced[ORN[oid][0]]=oid})}
        return buildLook(r,profile,i,forced)});
      showLooks(list);
    }
    chips((ai.chips&&ai.chips.length?ai.chips:defaultChips()).slice(0,4));
    return;
  }
  // on-device answer
  if(ab){say(ab.text,{src:'Answered on device'});chips(ab.chips||ctxQs().concat(defaultChips()).slice(0,4));return}
  const faq=localFaq(text);
  if(faq&&!changed){say(faq,{src:'Answered on device'});chips(defaultChips());return}
  if(/cheaper|budget|less expensive|lower price/.test(text.toLowerCase())&&!local.budget){return cheaper()}
  if(/other|more options|different|something else/.test(text.toLowerCase())){return moreOptions()}
  if(wantsSilk&&!changed)return styleNow('These are our silks, best match first. Tap an accessory to swap it.');
  if(changed||profile.occasion){
    const missing=['occasion','skinTone','heightCm'].filter(k=>profile[k]===undefined);
    if(missing.length&&!profile.occasion){say('Lovely. Tell me a little more and I will style you.');quiz={i:0};return nextStep()}
    return styleNow(changed?'Noted. Here is what I would style for you.':null);
  }
  say('I can style a complete look for you, or answer anything about sarees, accessories, draping, delivery and returns. Shall we start with the occasion?');
  chips(['Find my look','How do I care for silk?','What is your return policy?','Kanjivaram vs Banarasi?']);
}
const defaultChips=()=>subject()?ctxQs().concat(['Find my look']).slice(0,4):profile.occasion?['Show me other options','Make it cheaper','How do I drape it?','What blouse should I wear?']:['Find my look','Read my skin tone from a selfie','What suits dusky skin?','What is your return policy?'];
function cheaper(){
  const cur=shown.length?Math.min(...shown.map(id=>S(id).eff)):5000;
  const target=profile.budget?Math.round(profile.budget*.7):Math.max(3000,Math.round(cur*1.1+2000));
  profile.budget=target;saveProfile();
  const list=recommend(profile);if(!list.length)return noLooks();
  showLooks(list,`Here is the edit kept under ${inr(target)} for the full look.`);
  chips(['Show me other options','No budget limit','Lighter jewellery']);
}
function moreOptions(){
  const list=recommend(profile,{exclude:shown.slice(-3),n:3});
  if(!list.length){shown=[];silkOnly=false;return styleNow()}
  showLooks(list,'A few more directions you might love.');
  chips(['Go back to my best match','Make it cheaper','Lighter jewellery']);
}

/* ---------- the simple version: greeting, details, suggestions, ready-made questions ---------- */
const hasDetails=()=>Object.keys(profile).some(k=>profile[k]);
const GROUPS={bride:['bridal'],'wedding-guest':['occasions','bridal'],'onam-vishu':['festive'],festival:['festive'],party:['occasions'],temple:['festive'],office:['everyday'],everyday:['everyday']};
const GROUP_LABEL={bridal:'bridal',festive:'festive',occasions:'occasions',everyday:'everyday'};
/** Did the owner put this saree in the group for the occasion? The demo has no groups, so the built-in fit counts there. */
function inGroup(s,occ){
  if(!s.worlds)return (OCC_FIT[occ][s.id]||0)>=.7;
  return (GROUPS[occ]||[]).some(g=>s.worlds.includes(g));
}
function groupWhy(s,occ){
  if(!s.worlds)return 'Right for '+OCC_LABEL[occ].toLowerCase()+'.';
  const g=(GROUPS[occ]||[]).find(x=>s.worlds.includes(x));
  return g?`From the shop’s ${GROUP_LABEL[g]} sarees.`:`The nearest I have for ${OCC_LABEL[occ].toLowerCase().replace(/^my /,'your ')}.`;
}
/** What Sakhi may say about a saree the owner added: only what the fabric he typed tells. */
function noteFor(s){
  const k={heavy:'holds crisp pleats and suits a big day',fluid:'is light and falls close to the body',crisp:'is light and holds its shape',medium:'drapes softly and is easy to carry'}[s.feel];
  const one=s.fabric&&k?s.fabric.replace(/^./,c=>c.toUpperCase())+' '+k+'.':'Open its page for all the photos and details.';
  return {one,feel:one,drape:'',blouse:'',back:'',pallu:'',weave:one,care:'',best:'special days',jewel:''};
}
function helloSimple(back){
  const sub=subject(),d=document.createElement('div');d.className='sk-hello';
  const last=[profile.occasion&&OCC_LABEL[profile.occasion],profile.skinTone&&TONE(profile.skinTone)&&TONE(profile.skinTone).label.toLowerCase()+' skin',profile.heightCm&&fmtH(profile.heightCm).split(' · ')[0],profile.budget&&'under '+inr(profile.budget)].filter(Boolean).join(', ');
  const piece=sub?(sub.kind==='orn'?ORN[sub.id][1]:sub.s.name):'';
  d.innerHTML=`<span class="hello-ic" aria-hidden="true"><i class="sk-mark"></i></span><h1>${back?'Welcome back to Sopanam':'Welcome to Sopanam'}</h1>
   <p>${piece?`You’re looking at <b>${esc(piece)}</b>. `:''}${back?`I still have your drape details${last?': '+esc(last):''}.`:'To help you find your drape, please share your drape details.'}</p>
   <div class="hello-go">${back?'<button class="btn" type="button" data-start="use">Show my suggestions</button><button class="btn ghost" type="button" data-start="change">Change my details</button>':'<button class="btn" type="button" data-start="new">Share my drape details</button>'}</div>`;
  log.appendChild(d);$('#starters').innerHTML='';$('.sk-chat').classList.add('is-empty');
}
let resume=null;
function editDetail(k){
  const was=curStep();if(was)was.remove();
  if(quiz&&!quiz.single)resume=quiz;
  hideHello();chips([]);startQuiz(k);
}
function answerSimple(k,v,el,clear){
  const step=el&&el.closest('.step');if(step)step.remove();
  const single=quiz&&quiz.single;
  if(single){
    quiz=null;
    if(v===null&&!clear){ // left without a change
      if(resume){quiz=resume;resume=null;return nextStep()}
      if(topPick)return renderQs();
      log.innerHTML='';return greet(false)}
    profile[k]=v;me(v===null?`Clear my ${ROW_LABEL[k].toLowerCase()}`:`${ROW_LABEL[k]}: ${labelFor(k,v)}`);saveProfile();
    if(resume){quiz=resume;resume=null;return nextStep()}
    return suggest('Updated. Here is what fits now.')}
  profile[k]=v;me(v===null?'Skip':labelFor(k,v));saveProfile();
  if(quiz){quiz.i++;nextStep()}
}
const ROW_LABEL={occasion:'Occasion',skinTone:'Skin tone',undertone:'Undertone',heightCm:'Height',build:'Build',jewellery:'Jewellery',budget:'Budget'};
/** Sarees on sale, those that fit everything first, then the nearest. `keep` is an accessory every look must hold. */
function pickSarees(p,skip,keep){
  const extra=keep?ORN[keep][2]:0,first=subject()&&subject().kind==='saree'?subject().s.id:'';
  const all=SHOP().filter(s=>s.stock>0&&!skip.includes(s.id)).map(s=>{
    const fitOcc=!p.occasion||inGroup(s,p.occasion),inBudget=!p.budget||s.eff+extra<=p.budget,c=colorFit(s,p),b=bodyFit(s,p);
    const tag=p.occasion==='onam-vishu'&&/onam|vishu|thiruvathira/.test(s.tags||'')||p.occasion==='festival'&&/deepavali|diwali|christmas|perunnal|eid/.test(s.tags||'');
    const o=p.occasion?(fitOcc?.8:.3)+(tag?.2:0)+(s.own?0:.1*(OCC_FIT[p.occasion][s.id]||0)):.7;
    return {s,c,b,fitOcc,inBudget,exact:fitOcc&&inBudget,score:.5*o+.32*c.v+.18*b.v+(s.id===first?.5:0)}}).sort((x,y)=>y.score-x.score);
  const exact=all.filter(r=>r.exact);
  let near=all.filter(r=>!r.exact&&r.inBudget);
  if(!exact.length&&!near.length)near=all.sort((x,y)=>x.s.eff-y.s.eff);
  return {exact,near,over:!!p.budget&&all.length>0&&!all.some(r=>r.inBudget)};
}
const LINKS=()=>`<div class="sk-links"><a class="chip" href="occasions.html"${TOP}>See all sarees</a><a class="chip" href="${esc(waHref())}" target="_blank" rel="noopener">WhatsApp the shop</a></div>`;
async function suggest(intro,others){
  chips([]);hideHello();
  const t=typing();await Promise.all([wait(500),shopReady]);t.remove();
  if(aiOn)return styleNow();
  if(shopDown){say('I can’t open the shop’s list just now, so I have nothing to suggest yet.').insertAdjacentHTML('beforeend',LINKS());
    $('#chips').innerHTML='<button class="chip" type="button" data-retry="1">Try again</button>';return}
  const sub=subject(),keep=sub&&sub.kind==='orn'&&SLOT_OPTS[ORN[sub.id][0]].includes(sub.id)?sub.id:null;
  if(!others)shown=[];
  let pick=pickSarees(profile,shown,keep),again='';
  if(others&&!pick.exact.length&&!pick.near.length){shown=[];pick=pickSarees(profile,shown,keep);again='That was everything in the shop, so here is the first set again.'}
  const rows=pick.exact.slice(0,3);const n=rows.length;rows.push(...pick.near.slice(0,3-n));
  if(!rows.length){
    const ids=['necklace','earrings','bangles'].map(k=>SLOT_OPTS[k][0]).filter(Boolean);
    if(ids.length){say('No saree is on sale just now. These accessories are.').insertAdjacentHTML('beforeend',ornCards(ids,'')+LINKS())}
    else say('Nothing is on sale in the shop just now. Please message us and we will help you.').insertAdjacentHTML('beforeend',LINKS());
    return renderQs()}
  const list=rows.map((r,i)=>{const L=buildLook(r,profile,i,null,keep);L.near=!r.exact;L.notes=L.notes.filter(x=>!/^This saree alone/.test(x));return L});
  let line=again||intro||'Here is what I found for you.';
  if(pick.over)line=`Nothing in the shop is under ${inr(profile.budget)}${keep?' with this piece':''} today. These are the lowest priced.`;
  else if(!n&&others)line=again||'No other saree fits all your details. These are the nearest.';
  else if(!n)line='Nothing in the shop fits all your details today. These are the nearest.';
  else if(n<rows.length)line+=n===1?' One saree fits all your details, and the rest are the nearest.':` ${n===2?'Two':'Three'} sarees fit all your details, and the last is the nearest.`;
  if(keep)line+=` Each look has the ${ORN[keep][1]}.`;
  if(sub&&sub.kind==='saree'&&!sub.room&&!others&&list[0].s.id!==sub.s.id)line+=sub.s.stock>0?` The ${sub.s.name} doesn’t fit all your details, so closer ones come first.`:` The ${sub.s.name} is sold out.`;
  showLooks(list,line);
  const ids=selIds(list[0].sel);
  if(ids.length){const d=document.createElement('div');d.className='m bot';d.innerHTML=md(`Accessories in the first look, if you want them on their own:`)+ornCards(ids,list[0].s.own?'':list[0].s.id);log.appendChild(d)}
  renderQs();
}
/* Ready-made questions. Every answer comes from the shop's own list and rules, or from its published policies. */
let asked=[],qsOpen=false;
const ASK_US=()=>`Please ask our stylist on WhatsApp at **${CONTACT.phone}**.`;
const careOf=f=>/silk|organza|georgette|chiffon/i.test(f)?'Dry clean only. Store folded in muslin, away from direct sunlight, and refold every few months.':f?'Gentle hand wash in cold water, or dry clean. Dry in shade and iron on low heat.':'';
const pieceLine=id=>{const x=ORN[id][3]||{};const bits=[x.material].concat(x.highlights||[]).filter(Boolean);return bits.length?`**${ORN[id][1]}**: ${bits.join(', ')}.`:''};
function readyQs(){
  const sub=subject(),orn=sub&&sub.kind==='orn'?sub.id:null,s=sub&&sub.kind==='saree'?sub.s:topPick,R=SHOPRULES,out=[];
  if(orn){
    out.push(['gold','Is it real gold?',()=>`${pieceLine(orn)||`The page for the ${ORN[orn][1]} doesn’t list its material yet.`} That is all its page says. To be sure about the metal, ${ASK_US().replace(/^P/,'p')}`]);
    out.push(['onecare','How do I look after it?',()=>'Keep dry and store in the pouch it comes in. Put it on after perfume and powder, and wipe with a soft cloth after wearing.']);
  }
  if(s){
    out.push(['blouse','What blouse comes with it?',()=>`**${s.name}**: ${/^Stitched/.test(s.blouse)?'comes with a stitched blouse.':/^Unstitched/.test(s.blouse)?'comes with an unstitched blouse piece, for your tailor.':'comes as the saree only, so any blouse of yours works.'}\n\n${drapeTips(s,profile)[1].replace(/^The stitched blouse works; for a sharper fit consider /,'Another cut to try: ').replace(/^Pair it with /,'Try ')}`]);
    out.push(['drape','How do I drape it?',()=>`For **${s.name}**: ${drapeTips(s,profile)[0]}\n\nTuck the plain end in at the navel and go round once. Make 5 to 7 pleats, tuck them in slightly left of centre, go round once more, and bring the pallu over your left shoulder.`]);
    out.push(['pieces','Which accessories go with it?',()=>{const ids=['necklace','earrings','bangles'].map(k=>rankSlot(s,k)[0]).filter(Boolean);return ids.length?[`With **${s.name}** I would wear these.`,ids]:'No accessories are on sale just now.'}]);
    out.push(['care','How do I care for it?',()=>s.fabric?`**${s.name}**: ${careOf(s.fabric)}`:`The page for **${s.name}** doesn’t list its fabric yet. ${ASK_US()}`]);
    if(profile.occasion)out.push(['occ','Is it right for my occasion?',()=>{const l=OCC_LABEL[profile.occasion].toLowerCase().replace(/^my /,'your ').replace('i am','you are');return inGroup(s,profile.occasion)?`Yes. **${s.name}** is one of the shop’s ${GROUP_LABEL[(GROUPS[profile.occasion]||[]).find(g=>(s.worlds||[]).includes(g))]||'own'} sarees, so it suits ${l}.`:`**${s.name}** isn’t in the shop’s group for ${l}. It is the nearest I have, so please look at its photos first.`}]);
  }
  out.push(['pay','How can I pay?',()=>`${onlinePay?'You can pay online by UPI or card'+(R.codEnabled?', or choose cash on delivery':''):R.codEnabled?'You can pay by **cash on delivery**. UPI and cards are coming soon':'Online payment is coming soon. '+ASK_US().replace(/\.$/,'')}.${R.codEnabled&&R.codLimitPaise?` Cash on delivery is for orders up to **${inr(R.codLimitPaise/100)}**.`:''}`]);
  out.push(['when','When will it reach me?',()=>{const d=R.delivery;return d?`We send orders within **${d.dispatchDays} working ${d.dispatchDays===1?'day':'days'}**. After that it takes ${d.kerala[0]} to ${d.kerala[1]} working days in Kerala and ${d.india[0]} to ${d.india[1]} in the rest of India. Checkout shows any delivery charge before you order.`:'We deliver across India. Checkout shows any delivery charge before you order.'}]);
  out.push(['return','Can I return it?',()=>R.returnWindowDays>0?`Yes, within **${R.returnWindowDays} days of delivery**, if it is unworn, unwashed and unaltered, with all tags and the original packing. Blouses stitched to your measurements and final sale pieces can’t be returned.\n\nAsk from My orders or on WhatsApp. Refunds take 5 to 7 working days after our check, and cash orders are refunded by bank transfer.`:`Returns are closed just now. ${ASK_US()}`]);
  out.push(['cancel','Can I cancel an order?',()=>'Yes, free of charge from My orders, until it is shipped.']);
  if(R.bundlePercent>0)out.push(['save','Do I save on a full look?',()=>`Yes. With ${R.bundleMinPieces} or more accessories in a look, the accessories are **${R.bundlePercent}% off**.`]);
  if(s&&!orn)out.push(['metal','Are the accessories real gold?',()=>{const ids=selIds((Object.values(looks).filter(L=>L.s.id===s.id).pop()||{}).sel).slice(0,4).map(pieceLine).filter(Boolean);return `${ids.length?'This is what their pages say.\n\n'+ids.join('\n')+'\n\n':''}To be sure about the metal, ${ASK_US().replace(/^P/,'p')}`}]);
  out.push(['human','Talk to the shop',()=>`WhatsApp **${CONTACT.phone}** or write to **${CONTACT.email}**.`]);
  return out;
}
function renderQs(){
  const all=readyQs(),left=all.filter(x=>!asked.includes(x[0])).concat(all.filter(x=>asked.includes(x[0])));
  const show=qsOpen?left:left.slice(0,4);
  $('#chips').innerHTML=`<p class="qs-h">Tap a question</p>${show.map(([id,q])=>`<button class="chip" type="button" data-q="${id}">${esc(q)}</button>`).join('')}<button class="chip more" type="button" data-moreq="1" aria-expanded="${qsOpen}">${qsOpen?'Fewer questions':'More questions'}</button>
   <span class="qs-row"><button class="sk-link" type="button" data-others="1">Show other sarees</button><button class="sk-link" type="button" data-ctxedit="1">Change my details</button></span>`;
}
function askReady(id){
  const x=readyQs().find(q=>q[0]===id);if(!x)return;
  if(!asked.includes(id))asked.push(id);
  me(x[1]);const a=x[2]();
  const d=say(Array.isArray(a)?a[0]:a);if(Array.isArray(a))d.insertAdjacentHTML('beforeend',ornCards(a[1],''));
  if(id==='human')d.insertAdjacentHTML('beforeend',LINKS());
  qsOpen=false;renderQs();scrollDown();
}

/* ---------- photo: skin tone from a selfie ---------- */
const pm={mode:null,sample:null};
function openPhoto(mode){
  $('#photoModal').hidden=false;$('#pmPick').hidden=!!mode;$('#pmWork').hidden=true;$('#pmUse').hidden=true;$('#pmResult').hidden=true;$('#pmDot').hidden=true;
  pm.mode=mode||null;
  if(mode){$('#pmFile').click()}else $('#pmPick .pm-opt').focus();
}
function closePhoto(){$('#photoModal').hidden=true;$('#pmFile').value=''}
function toLab(r,g,b){
  [r,g,b]=[r,g,b].map(v=>{v/=255;return v>.04045?Math.pow((v+.055)/1.055,2.4):v/12.92});
  let x=(r*.4124+g*.3576+b*.1805)/.95047,y=r*.2126+g*.7152+b*.0722,z=(r*.0193+g*.1192+b*.9505)/1.08883;
  const f=t=>t>.008856?Math.cbrt(t):7.787*t+16/116;x=f(x);y=f(y);z=f(z);
  return [116*y-16,500*(x-y),200*(y-z)];
}
function sampleAt(cx,cy){
  const c=$('#pmCanvas'),ctx=c.getContext('2d');const r=Math.max(4,Math.round(c.width/60));
  const d=ctx.getImageData(Math.max(0,cx-r),Math.max(0,cy-r),r*2,r*2).data;let R=0,G=0,B=0,n=0;
  for(let i=0;i<d.length;i+=4){R+=d[i];G+=d[i+1];B+=d[i+2];n++}
  return [R/n,G/n,B/n];
}
function readSkin(rgb){
  const [L,a,b]=toLab(...rgb);
  const tone=L>74?'fair':L>67?'light':L>59?'wheatish':L>50?'medium':L>40?'dusky':'deep';
  const hue=Math.atan2(b,a)*180/Math.PI;
  const under=hue>60?'warm':hue<50?'cool':'neutral';
  return {tone,under,hex:'#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join(''),L};
}
$('#pmFile').addEventListener('change',e=>{
  const f=e.target.files[0];if(!f)return closePhoto();
  const img=new Image();img.onload=()=>{
    const max=900,sc=Math.min(1,max/Math.max(img.width,img.height));
    const c=$('#pmCanvas');c.width=Math.round(img.width*sc);c.height=Math.round(img.height*sc);
    c.getContext('2d').drawImage(img,0,0,c.width,c.height);
    $('#pmPick').hidden=true;$('#pmWork').hidden=false;
    $('#pmHint').textContent='Tap a spot on your cheek, away from shadow and makeup. Daylight works best.';
    const s=sampleAt(Math.round(c.width/2),Math.round(c.height*.45));showSkin(s,c.width/2,c.height*.45);
    URL.revokeObjectURL(img.src);
  };img.src=URL.createObjectURL(f);
});
function placeDot(x,y){const c=$('#pmCanvas'),k=c.clientWidth/c.width,dot=$('#pmDot');dot.hidden=false;dot.style.left=(x*k)+'px';dot.style.top=(y*k)+'px'}
function showSkin(rgb,x,y){const r=readSkin(rgb);pm.sample=r;placeDot(x,y);
  $('#pmResult').hidden=false;$('#pmResult').innerHTML=`<span class="sw" style="background:${r.hex}"></span><div><b>${TONE(r.tone).label}, ${r.under} undertone</b>Not quite right? Tap another spot, or pick the swatch yourself after.</div>`;$('#pmUse').hidden=false}
$('#pmCanvas').addEventListener('click',e=>{
  const c=e.currentTarget,rect=c.getBoundingClientRect(),k=c.width/rect.width;
  const x=Math.round((e.clientX-rect.left)*k),y=Math.round((e.clientY-rect.top)*k);
  const rgb=sampleAt(x,y);
  showSkin(rgb,x,y);
});
$('#pmUse').addEventListener('click',()=>{
  closePhoto();
  const r=pm.sample;
  const step=curStep();if(step)step.remove();
  profile.skinTone=r.tone;profile.undertone=r.under;saveProfile();
  me('Read from my selfie: '+TONE(r.tone).label+', '+r.under+' undertone');
  say(`Your skin reads as **${TONE(r.tone).label.toLowerCase()}** with a **${r.under}** undertone. ${r.under==='warm'?'Yellow gold will glow on you.':r.under==='cool'?'Pearl, polki and silver tones will look lovely, and jewel colours suit you.':'You can wear both gold and silver tones.'} You can change this any time in your profile.`);
  if(quiz){quiz.i++;if(quiz.single){quiz=null;styleNow()}else nextStep()}else if(profile.occasion)styleNow();else startQuiz();
});

/* ---------- profile panel ---------- */
function renderCtx(){
  const el=$('#ctx');if(!el)return;
  const bits=[profile.occasion&&OCC_LABEL[profile.occasion],profile.skinTone&&TONE(profile.skinTone)&&TONE(profile.skinTone).label,profile.heightCm&&fmtH(profile.heightCm).split(' · ')[0],profile.budget?'Under '+inr(profile.budget):null].filter(Boolean);
  el.hidden=!bits.length;
  el.innerHTML=bits.length?`<span class="ctx-l">Styling for</span><span class="ctx-v">${bits.map(esc).join(' · ')}</span><button class="ctx-e" data-ctxedit="1">Edit</button>`:'';
}
function renderProfile(){
  renderCtx();
  const rows=[['occasion','Occasion'],['skinTone','Skin tone'],['undertone','Undertone'],['heightCm','Height'],['build','Build'],['jewellery','Jewellery'],['budget','Budget']];
  $('#prof').innerHTML=rows.map(([k,l])=>{const v=profile[k],set=v!==undefined&&v!==null&&v!=='';let txt=!set?'<span style="color:var(--muted)">Not set</span>':esc(labelFor(k,v));
    if(k==='skinTone'&&v)txt=`<span><span class="sw" style="background:${TONE(v).hex}"></span>${txt}</span>`;
    return `<div data-row="${k}"><dt>${l}</dt><dd><span class="pv">${txt}</span><button type="button" data-edit="${k}" aria-label="${set?'Change':'Add'} ${l.toLowerCase()}">${set?'Edit':'Add'}</button></dd></div>`}).join('');
  $('#saved').innerHTML=saved.length?saved.map((x,i)=>`<div class="sl"><img src="${esc(S(x.sid)?PHOTO(S(x.sid)):'img/bg-lotus-motif.png')}" alt=""><div>${esc(x.title)}<small>${inr(x.total)} · ${x.n} pieces</small></div><button data-unsave="${i}">Remove</button></div>`).join(''):'<p class="none">Save a look and it will wait for you here.</p>';
}
function toggleSide(o){const side=$('#skSide');side.classList.toggle('open',o);const pb=$('#profileBtn');if(pb)pb.setAttribute('aria-expanded',o);const sc=$('#sideScrim');if(sc)sc.hidden=!o;const x=$(o?'#sideCloseBtn':'#profileBtn');if(x&&(o||side.contains(document.activeElement)))x.focus({preventScroll:true})}

/* ---------- bag ---------- */
function renderBag(){
  const n=bag.length,c=$('#bagCount');c.textContent=n;c.hidden=!n;
  $('#bagSub').textContent=n?n+(n===1?' item':' items'):'';
  if(!n){$('#bagItems').innerHTML='<div class="empty">Your bag is empty. Ask Sakhi for a look and add it here.</div>';$('#bagFoot').innerHTML='';return}
  $('#bagItems').innerHTML=bag.map((b,i)=>{const s=b.sid?S(b.sid):null;const img=s?PHOTO(s):b.oid?OPIC(b.oid):'img/bg-lotus-motif.png';const title=s?[s.name,s.tone].filter(Boolean).join(', '):(b.names||['Saree'])[0];
    return `<div class="bi"><div><img src="${img}" alt=""></div><div><div class="t">${esc(title)}</div><div class="d">${esc((b.names||[]).join(', ')||'Saree only')}</div><div class="f"><span>${inr(b.total)}</span><button data-remove="${i}">Remove</button></div></div></div>`}).join('');
  $('#bagFoot').innerHTML=`<div class="row total"><span>Subtotal</span><span>${inr(bag.reduce((a,b)=>a+b.total,0))}</span></div><button class="btn" style="width:100%;justify-content:center;margin-top:12px" data-checkout>Buy now →</button><p style="margin:8px 0 0;text-align:center;font-size:12px;color:var(--muted)">You choose how to pay at checkout.</p>`;
}
function openBag(o){$('#bag').hidden=!o;$('#scrim').hidden=!o}
function notifyParent(){try{if(EMBED&&parent!==window)parent.postMessage({type:'sd-bag'},location.origin)}catch(e){}}
function toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toast.h);toast.h=setTimeout(()=>t.hidden=true,2600)}

/* ---------- events ---------- */
document.addEventListener('click',e=>{
  let b=e.target.closest('button');if(!b){const row=e.target.closest('[data-row]');if(!row)return;b=row.querySelector('button')}
  const d=b.dataset;
  if((d.chip||d.photo)&&b.closest('.sk-hello,.sk-starters'))hideHello();
  if((d.ans||d.hset||d.skip)&&!aiOn&&Date.now()-stepAt<300)return; // the second half of a double tap
  if(d.ans){const [k,v]=d.ans.split('|');answer(k,k==='budget'?+v:v===''&&k==='jewellery'?'':v,b);return}
  if(d.skip){if(!quiz){curStep()&&curStep().remove();return}const k=quiz.steps[quiz.i];answer(k,null,b);return}
  if(d.back){if(quiz&&quiz.i>0){quiz.i--;const m=[...log.querySelectorAll('.m.me')].pop();if(m)m.remove();nextStep(true)}return}
  if(d.ctxedit){toggleSide(true);return}
  if(d.hset){const step=b.closest('.step');answer('heightCm',+step._range.value,b);return}
  if(d.clear){const k=quiz&&quiz.steps[quiz.i];if(k)answerSimple(k,null,b,true);return}
  if(d.start){hideHello();if(d.start==='use'){me('Show my suggestions');return suggest()}me(d.start==='change'?'Change my details':'Here are my drape details');return startQuiz()}
  if(d.q){return askReady(d.q)}
  if(d.moreq){qsOpen=!qsOpen;return renderQs()}
  if(d.others){me('Show me others');return suggest('',true)}
  if(d.retry){shopReady=loadShop();me('Try again');return suggest()}
  if(d.photo){openPhoto(d.photo);return}
  if(d.chip){const c=d.chip;
    if(c==='Find my look'){chips([]);me('Style my look');startQuiz();return}
    if(c==='Style a new look'){chips([]);me(c);delete profile.occasion;saveProfile();startQuiz();return}
    if(c==='Read my skin tone from a selfie'){openPhoto('skin');return}
    if(c==='Make it cheaper'&&aiOK===false){me(c);return cheaper()}
    if(c==='Show me other options'&&aiOK!==true){me(c);return moreOptions()}
    if(c==='No budget limit'){me(c);profile.budget=0;saveProfile();return styleNow()}
    if(c==='Lighter jewellery'){me(c);profile.jewellery='minimal';saveProfile();return styleNow('Lighter on the accessories, same sarees.')}
    if(c==='Go full bridal'){me(c);profile.occasion='bride';saveProfile();return styleNow('The full bridal treatment: all seven pieces.')}
    if(c==='Go back to my best match'){me(c);return styleNow()}
    send(c);return}
  if(d.swap){const [key,slot]=d.swap.split('|');const L=looks[key];if(!L)return;const opts=SLOT_OPTS[slot];const next=opts[(opts.indexOf(L.sel[slot])+1)%opts.length];L.sel={...L.sel,[slot]:next};
    const card=b.closest('.lk');const tmp=document.createElement('div');tmp.innerHTML=lookCard(L,key);card.replaceWith(tmp.firstElementChild);if(ROOM)toStage(L);return}
  if(d.lkview!==undefined){const [key,v]=d.lkview.split('|');const L=looks[key];if(!L)return;const card=b.closest('.lk');card.querySelectorAll('[data-lkview]').forEach(x=>x.setAttribute('aria-pressed',x===b));
    if(ROOM){try{parent.postMessage({type:'sd-view',sid:L.s.id,sel:L.sel,view:v||'model'},location.origin)}catch(e){}}else{card.querySelector('.lk-ph img').src=PHOTO(L.s,v)}return}
  if(d.stage){toStage(looks[d.stage]);toast('On the stage');return}
  if(d.puton){act({set:{[ORN[d.puton][0]]:d.puton}});b.closest('.oc-row').querySelectorAll('[data-puton]').forEach(x=>{const on=x===b||(ORN[x.dataset.puton][0]!==ORN[d.puton][0]&&x.classList.contains('on'));x.classList.toggle('on',on);x.textContent=on?'On your look ✓':'Put it on'});return}
  if(d.addorn){const id=d.addorn;bag.push({kind:'orn',oid:id,names:[ORN[id][1]],total:ORN[id][2]});store.set('sd-bag',bag);renderBag();notifyParent();b.textContent='In your bag ✓';b.disabled=true;toast(ORN[id][1]+' added');return}
  if(d.addlook){const L=looks[d.addlook],t=totals(L.s,L.sel);bag.push({sid:L.s.id,oids:t.ids,names:t.ids.map(id=>ORN[id][1]),total:t.total});store.set('sd-bag',bag);renderBag();if(ROOM){try{parent.postMessage({type:'sd-added'},location.origin)}catch(e){}}else{notifyParent();toast('Look added to your bag')}return}
  if(d.save){const L=looks[d.save],k=sig(L),i=saved.findIndex(x=>x.key===k);
    if(i>=0){saved.splice(i,1);b.setAttribute('aria-pressed','false');b.setAttribute('aria-label','Save look')}else{const t=totals(L.s,L.sel);saved.unshift({key:k,sid:L.s.id,title:[L.s.name,L.s.tone].filter(Boolean).join(', '),total:t.total,n:t.ids.length+1,sel:L.sel});b.setAttribute('aria-pressed','true');b.setAttribute('aria-label','Saved');toast('Saved to your profile')}
    store.set('sd-sakhi-saved',saved);renderProfile();return}
  if(d.share){const L=looks[d.share],t=totals(L.s,L.sel);const txt=`My look from Sopanam Drapes, styled by Sakhi:\n${[L.s.name,L.s.tone].filter(Boolean).join(', ')} (${inr(L.s.eff)})\n${t.ids.map(id=>'+ '+ORN[id][1]).join('\n')}\nFull look: ${inr(t.total)}\n${new URL('styling-room.html?style='+L.s.id,location.href).href.replace(/embed=1&?/,'')}`;window.open('https://wa.me/?text='+encodeURIComponent(txt),'_blank','noopener');return}
  if(d.edit&&!aiOn){toggleSide(false);return editDetail(d.edit)}
  if(d.edit){toggleSide(false);me('Change my '+d.edit.replace('Cm','').replace(/([A-Z])/g,' $1').toLowerCase());startQuiz(d.edit);return}
  if(d.unsave){saved.splice(+d.unsave,1);store.set('sd-sakhi-saved',saved);renderProfile();return}
  if(d.remove){bag.splice(+d.remove,1);store.set('sd-bag',bag);renderBag();notifyParent();return}
  if('checkout' in d){if(EMBED&&parent!==window){try{parent.postMessage({type:'sd-checkout'},location.origin)}catch(e){}}else location.href='index.html?checkout=1';return}
  if(d.mode){pm.mode=d.mode;$('#pmFile').click();return}
  switch(b.id){
    case 'restartBtn':case 'newChatBtn':if(b.id==='restartBtn'){b.style.setProperty('--spin',(parseFloat(b.style.getPropertyValue('--spin'))||0)+360+'deg')}toggleSide(false);if(confirmRestart())restart(b.id==='newChatBtn'&&!aiOn);return;
    case 'menuSideBtn':toggleSide(true);return;
    case 'sideCloseBtn':toggleSide(false);return;
    case 'restyleBtn':toggleSide(false);if(!aiOn){hideHello();quiz=null;const st=curStep();if(st)st.remove();if(!hasDetails()){me('Here are my drape details');return startQuiz()}me('Restyle with my details');return suggest()}me('Restyle me');return styleNow();
    case 'profileBtn':toggleSide(!$('#skSide').classList.contains('open'));return;
    case 'pmCancel':closePhoto();return;
    case 'bagBtn':openBag(true);return;
    case 'bagClose':openBag(false);return;
    case 'closeEmbed':if(!EMBED){if(pagesBack()>1)window.history.back();else location.href='index.html';return}try{parent.postMessage({type:'sd-close'},location.origin)}catch(e){}return;
    case 'menuBtn':{const h=b.closest('header'),o=h.classList.toggle('open');b.setAttribute('aria-expanded',o);return}
    case 'themeBtn':{const r=document.documentElement,dark=r.dataset.theme?r.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;r.dataset.theme=dark?'light':'dark';try{localStorage.setItem('sd-theme',r.dataset.theme)}catch(e){}return}
  }
});
function confirmRestart(){return true}
const pagesBack=()=>window.history.length;
$('#scrim').addEventListener('click',()=>openBag(false));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('#photoModal').hidden)closePhoto();else if(!$('#bag').hidden)openBag(false);else if($('#skSide').classList.contains('open'))toggleSide(false);else if(EMBED){try{parent.postMessage({type:'sd-close'},location.origin)}catch(err){}}}});
$('#photoModal').addEventListener('click',e=>{if(e.target.id==='photoModal')closePhoto()});
$('#form').addEventListener('submit',e=>{e.preventDefault();let v=$('#msg').value;if(!v.trim()&&typer.on&&typer.hold)v=TYPE_PROMPTS[typer.i];if(!v.trim())return;$('#msg').value='';$('#sendBtn').disabled=true;fitMsg();send(v)});
$('#msg').addEventListener('input',()=>{$('#sendBtn').disabled=!$('#msg').value.trim();fitMsg()});
// Enter sends, Shift+Enter adds a line
$('#msg').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();$('#form').requestSubmit()}});
function fitMsg(){const t=$('#msg');t.style.height='';t.style.height=Math.min(t.scrollHeight,132)+'px'}

// Composer types example questions on a loop while it is empty and not in use.
const TYPE_PROMPTS=['I’m 5’2”, dusky, cousin’s wedding under ₹7k. What should I wear?','What do I wear to the office for Onam?','Which jewellery goes with a wine georgette?','Style the emerald Kanjivaram for my muhurtham','Is tussar silk comfortable for a full day?'];
const typer={on:false,hold:false,i:0,timer:0};
(function(){
  const t=$('#msg'),form=$('#form'),base=t.getAttribute('placeholder');
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  let i=0,n=0,dir=1;
  function idle(){return aiOn&&!t.value&&document.activeElement!==t&&document.visibilityState==='visible'&&$('.sk-chat').classList.contains('is-empty')}
  function tick(){
    clearTimeout(typer.timer);
    if(!idle()){t.setAttribute('placeholder',base);form.classList.remove('typing','hold');if(typer.on&&!t.value)$('#sendBtn').disabled=true;typer.on=typer.hold=false;typer.timer=setTimeout(tick,800);return}
    typer.on=true;typer.i=i;form.classList.add('typing');
    const p=TYPE_PROMPTS[i];
    if(dir>0){n++;t.setAttribute('placeholder',p.slice(0,n));
      if(n>=p.length){dir=-1;form.classList.add('hold');typer.hold=true;$('#sendBtn').disabled=false;typer.timer=setTimeout(()=>{form.classList.remove('hold');typer.hold=false;if(!t.value)$('#sendBtn').disabled=true;tick()},3200);return}
      typer.timer=setTimeout(tick,46);return}
    n=Math.max(0,n-3);t.setAttribute('placeholder',p.slice(0,n)||base);
    if(!n){dir=1;i=(i+1)%TYPE_PROMPTS.length;typer.timer=setTimeout(tick,900);return}
    typer.timer=setTimeout(tick,16);
  }
  // Tapping the box while a question is typed out takes it over, ready to edit or send.
  t.addEventListener('pointerdown',()=>{if(typer.on&&typer.hold&&!t.value){t.value=TYPE_PROMPTS[i];$('#sendBtn').disabled=false;requestAnimationFrame(()=>{fitMsg();t.setSelectionRange(t.value.length,t.value.length)})}});
  t.addEventListener('focus',tick);t.addEventListener('blur',()=>{typer.timer=setTimeout(tick,1500)});
  typer.timer=setTimeout(tick,1200);
})();

const NOTES={"SA00001": {"one": "Banarasi silk with a soft sheen and gold zari buttas. It has some weight but drapes softly, so it photographs richly at weddings.", "feel": "Banarasi silk: medium-heavy with a soft fall. Comfortable for a wedding or reception of a few hours; warm for a full outdoor day in peak summer.", "drape": "A Nivi drape with 5 to 7 deep pleats suits it best. Leave the pallu open to about knee length so the gold buttas show, or pleat and pin it on the shoulder for a neater, formal look.", "blouse": "It comes with an unstitched blouse piece. A maroon or red blouse with elbow-length sleeves and a boat or sweetheart neck is classic; gold zari edging on the sleeves echoes the border.", "back": "From behind, the gold zari pallu is the hero. A deep-back blouse with a dori tie and small latkans shows it off without competing.", "pallu": "The pallu carries dense gold buttas and a woven zari end panel. Open pallu for photos, pleated and pinned if you will be moving around a lot.", "weave": "Look for the small gold buttas spaced across the body and the solid zari band at the border: that density is what gives Banarasi its richness.", "care": "Dry clean only. Store it folded in a muslin cloth away from damp, and refold it every few months so the zari does not crack along the folds.", "best": "weddings, receptions and festive evenings", "jewel": "Gold-tone temple or kundan pieces: a mid-length necklace, studs or jhumkas and a couple of bangles. Skip silver; it fights the zari."}, "SA00002": {"one": "Kanjivaram silk in emerald with a wide gold border and a temple-motif pallu. It is heavy and structured: the statement bridal saree.", "feel": "Kanjivaram silk is heavy and structured. It holds crisp pleats all day and feels substantial; plan for a light inner layer and comfortable footwear on a long muhurtham day.", "drape": "Nivi drape with fewer, wider pleats (5 is plenty with this weight), pressed flat. The pallu is best pleated and pinned for a bride, or let it fall open for portraits.", "blouse": "It comes with an unstitched blouse piece. Brides usually go for a contrast gold or maroon silk blouse, elbow sleeves, and a high back neck or a deep back with tassels.", "back": "The back is where the temple-motif pallu shows: a high-neck or deep-back blouse frames it. Hair in a braid or bun with jasmine completes the view from behind.", "pallu": "The pallu has a large temple motif woven in gold. Spread it open across the arm for photos; it is the most photographed part of a Kanjivaram.", "weave": "The border is woven separately and interlocked with the body (the korvai join), which is why the contrast is so crisp and the saree feels heavy.", "care": "Dry clean only. Wrap it in muslin, never plastic, and refold every couple of months. Keep perfume and deodorant off the zari.", "best": "bridal looks, muhurtham, and weddings where you want to stand out", "jewel": "This one carries a full set: a polki choker or temple necklace, kada bangles, chandbalis, a ring, temple anklets and a waist belt. Gold-tone throughout."}, "SA00003": {"one": "A light peach chiffon with an all-over floral print. Very soft and flowy, easy to wear for hours.", "feel": "Chiffon is very light and fluid. It falls close to the body and moves with you, so it is comfortable for long afternoon events and warm weather.", "drape": "Nivi drape with narrow pleats; chiffon slips, so pin the pleats at the waist. A free-flowing open pallu suits the print, or a pleated pinned pallu for a neater line.", "blouse": "It comes with a stitched blouse. A sleeveless or cap-sleeve blouse keeps it airy; a pearl or champagne blouse works if you want to swap.", "back": "From behind, the open pallu shows the floral print falling in soft folds. A simple round or V back suits it better than heavy embroidery.", "pallu": "The pallu continues the floral print with no heavy border, so it looks best left open and loose.", "weave": "Chiffon is a sheer, finely twisted fabric; the print sits on the surface, which is why it feels so light and drapes so close.", "care": "Gentle hand wash in cold water or dry clean. Do not wring; roll it in a towel to dry, and iron on low with a cloth on top.", "best": "afternoon events, small celebrations and day parties", "jewel": "Keep it light: pearl or delicate gold-tone pieces, jhumkas or studs and a couple of bangles. A heavy necklace overwhelms chiffon."}, "SA00004": {"one": "Royal blue organza with a fine sequin border. Crisp and light, it holds its shape and adds volume.", "feel": "Organza is crisp and light. It stands away from the body a little, so it adds volume, and it is cool to wear. It can feel slightly stiff at first.", "drape": "Fewer pleats (4 to 5), pressed with a cool iron so they stay sharp. An open pallu shows the sheen; pin it at the shoulder so it does not slip.", "blouse": "It comes as the saree only, so pair any blouse. A silver or gold sequin blouse lifts it for evenings; a contrast blush or ivory blouse feels fresh for day festivals.", "back": "From behind the sheer organza pallu catches the light; a backless or deep-back blouse with a tie looks striking for an evening reception.", "pallu": "The pallu is sheer with the sequin border running along its edge, so it reads best open and spread.", "weave": "Organza is a sheer, tightly twisted weave, which is why it is crisp and holds its shape. The sequins are worked along the border.", "care": "Dry clean only. Do not wring or crush it; hang or fold loosely with tissue between folds so it keeps its crispness.", "best": "festivals like Onam, receptions and evening parties", "jewel": "An emerald drop necklace and chandbalis look regal with the blue. Keep bangles minimal so the sequin border stays the focus."}, "SA00005": {"one": "A mustard handloom cotton with a slim zari-edged border. Breathable and easy for long working days.", "feel": "Handloom cotton is breathable and light. It is the most comfortable saree here for a full working day in Kerala heat.", "drape": "A neat Nivi drape with 5 to 6 pleats, pinned. A light starch keeps the pleats crisp for office; pleat and pin the pallu so it stays out of the way.", "blouse": "It comes with a stitched blouse. A three-quarter sleeve blouse in a contrast colour (rust, maroon or bottle green) looks smart for work.", "back": "From behind the pinned pallu and slim zari edge keep it tidy. A simple round back suits office wear.", "pallu": "The pallu is plain mustard with a thin zari edge; it looks best pleated and pinned.", "weave": "Handloom cotton has a slightly uneven, textured weave that softens with every wash.", "care": "Hand wash in cold water separately for the first few washes (the colour can bleed), dry in shade, and iron on medium while slightly damp.", "best": "office, college and everyday wear", "jewel": "Kundan studs and a single bracelet or bangle. Skip the heavy necklace for work."}, "SA00006": {"one": "Wine georgette with a sequin-and-stone border. Fluid with a slight shimmer, made for evenings.", "feel": "Georgette is fluid and light with a slight grain. It falls close to the body and does not crease easily, so it stays neat through a long party.", "drape": "Nivi drape with narrow pleats pinned well. Pleat and pin the pallu for a sleek line, or leave it open over the arm for photos.", "blouse": "It comes with a stitched blouse. A sleeveless or halter blouse in wine or gold suits an evening; add a deep back for drama.", "back": "From behind the shimmer catches the light; a deep-back blouse with a sparkly tie is the classic party look.", "pallu": "The pallu carries the sequin and stone border, so it shimmers when it moves.", "weave": "Georgette is woven from tightly twisted yarns, which gives it that slight grain and fluid fall.", "care": "Dry clean recommended. If hand washing, use cold water and no wringing. Store folded with the border inside so stones do not snag.", "best": "evening parties, Deepavali, Christmas and Perunnal", "jewel": "Statement chandbalis or a polki choker, with pearl studded bangles. Pick one hero piece rather than both."}, "SA00007": {"one": "An ivory Kerala kasavu with a gold zari border. Crisp handwoven cotton, the classic Onam and temple saree.", "feel": "Kasavu cotton is crisp and breathable, cool to wear even through a long Onam day.", "drape": "Wear it Nivi style with crisp, starched pleats, or in the traditional Kerala style with the pallu over the left shoulder and tucked at the back. Keep the gold border visible at the hem.", "blouse": "It comes as the saree only. Traditional choices are a gold tissue, deep green, maroon or mustard blouse; elbow sleeves look classic.", "back": "From behind the gold kasavu border runs along the pallu; hair in a braid with jasmine is the traditional finish.", "pallu": "The pallu is ivory with the gold kasavu border along its edge, quiet and elegant; pleat and pin it for temple visits.", "weave": "Kasavu is handwoven cotton with a pure zari band woven into the border, which is why the gold has a soft metallic glow.", "care": "Hand wash in cold water separately, dry in shade, and starch lightly. Iron on the reverse to protect the zari.", "best": "Onam, Vishu, temple visits and Kerala weddings as a guest", "jewel": "A temple necklace, jhumkas, gold bangles and temple anklets, with jasmine in the hair."}, "SA00008": {"one": "Rust tussar silk with a hand-printed border. Textured and light, an easy silk for everyday festive wear.", "feel": "Tussar is a light, textured silk, much lighter than Kanjivaram or Banarasi, so it is comfortable for a full day.", "drape": "Nivi drape with 5 to 6 pleats and an open pallu so the printed border shows. It holds pleats well without starch.", "blouse": "It comes with an unstitched blouse piece. A black, deep green or ivory blouse with three-quarter sleeves looks smart; a high neck works for office events.", "back": "From behind the printed border runs along the open pallu; a simple boat-neck back suits the earthy look.", "pallu": "The pallu has the hand-printed border along its edge and the natural slub texture of tussar.", "weave": "Tussar has a natural slubby, uneven texture and a matte golden sheen, which gives it an earthy, handcrafted feel.", "care": "Dry clean for the first few times. Later, a gentle cold hand wash is fine; dry in shade and iron on low.", "best": "everyday festive wear, office events and small functions", "jewel": "Kundan studs and gold plated bangles; oxidised pieces also suit the earthy rust."}};
/* ---------- context: what the shopper is looking at ---------- */
const VIEW_LABEL={model:'Full view',close:'Close-up',back:'Back view',pallu:'Pallu',detail:'The weave',look:'Your look'};
const SLOT_WORDS={necklace:/necklace|choker|haar/,bangles:/bangle|kada|bracelet(?!s? )/,earrings:/earring|jhumka|chandbali|stud/,ring:/\bring\b/,anklet:/anklet|payal/,bracelet:/bracelet/,waistband:/waist|belt|kamarbandh|oddiyanam/};
let here=null, stageSid=null, noted={};
const BRIDAL_SET={...S('SA00002').combo};
try{if(!ROOM){const c=JSON.parse(sessionStorage.getItem('sd-ctx')||'null');if(c&&Date.now()-c.at<30*60e3&&(!FROM||c.page===FROM))here=c}}catch(e){}
const short=s=>s.name.replace(/ Saree$/,'');
function subject(){
  if(!aiOn&&!ROOM)return ITEM&&onSaleIds&&onSale(S(ITEM))?{kind:'saree',s:S(ITEM),sel:S(ITEM).combo}:ITEM&&onSaleIds&&ORN[ITEM]&&ORN[ITEM][3]?{kind:'orn',id:ITEM}:null;
  if(!here)return null;
  if(here.stage&&S(here.stage.sid))return {kind:'saree',s:S(here.stage.sid),sel:here.stage.sel||{},view:here.stage.view||'model',room:true};
  if(here.focus&&here.focus.kind==='saree'&&S(here.focus.id))return {kind:'saree',s:S(here.focus.id),sel:S(here.focus.id).combo};
  if(here.focus&&here.focus.kind==='orn'&&ORN[here.focus.id])return {kind:'orn',id:here.focus.id};
  if(here.lead&&S(here.lead)&&/look|jewellery/.test(here.section))return {kind:'saree',s:S(here.lead),sel:here.leadSel||S(here.lead).combo,lead:true};
  return null;
}
function selIds(sel){return Object.values(sel||{}).filter(id=>ORN[id])}
function describeHere(){
  if(!here)return '';
  const sub=subject(),bits=[];
  if(sub&&sub.room){const s=sub.s;bits.push(`They are in the Styling Room. On the stage: ${s.name}, ${s.tone}, ${s.fabric}, ${inr(s.eff)}. Accessories on the look: ${selIds(sub.sel).map(id=>ORN[id][1]).join(', ')||'none'}. The photo they are viewing: ${VIEW_LABEL[sub.view]||sub.view}. Look total ${inr(here.stage.total||0)}.`)}
  else{
    bits.push(`They are browsing the ${here.page} page${here.label?', currently at '+here.label:''}.`);
    if(sub&&sub.kind==='saree')bits.push(`${sub.lead?'The styled look on this page':'They just pointed at'}: ${sub.s.name}, ${sub.s.tone}, ${inr(sub.s.eff)}${selIds(sub.sel).length?', styled with '+selIds(sub.sel).map(id=>ORN[id][1]).join(', '):''}.`);
    if(sub&&sub.kind==='orn')bits.push(`They just pointed at the accessory ${ORN[sub.id][1]} (${inr(ORN[sub.id][2])}).`);
    const items=(here.items||[]).map(x=>x.split(':')).map(([k,id])=>k==='saree'&&S(id)?S(id).name:k==='orn'&&ORN[id]?ORN[id][1]:null).filter(Boolean);
    if(items.length)bits.push(`On screen: ${items.join(', ')}.`);
  }
  if(here.bag&&here.bag.length)bits.push(`In their bag: ${here.bag.map(id=>S(id)?S(id).name:ORN[id]?ORN[id][1]:'').filter(Boolean).join(', ')}.`);
  return bits.join(' ');
}
function ctxQs(){
  const sub=subject();
  if(sub&&sub.kind==='saree'){
    const v=sub.view;
    if(sub.room){
      if(v==='back')return ['What blouse back suits this?','How do I wear my hair with it?','Show me the pallu'];
      if(v==='pallu')return ['How should I drape the pallu?','Open or pinned pallu?','Show me the weave'];
      if(v==='detail')return ['How do I care for this fabric?','Is it heavy to wear?','Show me the back'];
      if(v==='look')return ['Is this too much jewellery?','Make it lighter','Is this right for my occasion?'];
      return ['Is this right for my occasion?','What blouse goes with it?','Make the jewellery lighter','Show me the back'];
    }
    return [`Is the ${short(sub.s)} right for my occasion?`,'What blouse goes with it?','How do I drape it?','Which accessories suit it?'];
  }
  if(sub&&sub.kind==='orn')return [`Which saree goes with the ${ORN[sub.id][1].replace(/, set of \d/,'')}?`,'Is it real gold?','What else pairs with it?'];
  if(here&&here.section==='jewellery')return ['Which of these suit me?','Can I skip the necklace?','Is it real gold?'];
  if(here&&here.section==='catalogue')return ['Which of these suits me?','Which is lightest to wear?','Kanjivaram vs Banarasi?'];
  if(here&&here.section==='festivals')return ['What do I wear for Onam?','Something for Deepavali','Which saree for a temple visit?'];
  return [];
}
function hereLine(){
  const sub=subject();if(!sub&&!aiOn)return null;if(!sub)return here&&here.label&&here.section!=='hero'?{t:'Looking at',v:here.label.replace(/^the /,'').replace(/^./,c=>c.toUpperCase())}:null;
  if(sub.kind==='orn')return {t:'Looking at',v:ORN[sub.id][1],img:OPIC(sub.id)};
  return {t:sub.room?'On the stage':sub.lead?'This page’s look':'Looking at',v:sub.s.name+(sub.room&&sub.view!=='model'?' · '+(VIEW_LABEL[sub.view]||''):''),img:PHOTO(sub.s,sub.room&&sub.view&&!/model|look/.test(sub.view)?sub.view:'')};
}
function renderHere(){
  let el=$('#here');
  if(!el){el=document.createElement('div');el.id='here';el.className='sk-here';$('#log').before(el)}
  const h=hereLine();el.hidden=!h;if(!h)return;
  el.innerHTML=`${h.img?`<img src="${h.img}" alt="">`:''}<span><small>${esc(h.t)}</small>${esc(h.v)}</span>`;
  const st=$('#starters');
  if(aiOn&&st&&$('.sk-chat').classList.contains('is-empty')){const q=ctxQs();st.querySelectorAll('.starter.q').forEach(b=>b.remove());st.insertAdjacentHTML('beforeend',(q.length?q:['What suits dusky skin?','Kanjivaram vs Banarasi?','How do I care for silk?']).map(x=>`<button class="starter q" data-chip="${esc(x)}" type="button">${esc(x)}</button>`).join(''));
    const p=log.querySelector('.sk-hello p'),hh=hereHello();if(p&&hh)p.textContent=hh}
}
function hereHello(){const sub=subject();if(!sub)return '';
  if(sub.kind==='orn')return `You’re looking at the ${ORN[sub.id][1]}. Ask me what it goes with, or let me style a full look around it.`;
  if(sub.room)return `I’m right here while you style. The ${sub.s.name} is on the stage: ask me anything about it, or tell me to change the jewellery or show you another angle.`;
  return `You’re looking at the ${sub.s.name}. Ask me anything about it, or let me style a full look for you.`}
function act(a){try{parent.postMessage({type:'sd-act',act:a},location.origin)}catch(e){}}
function occVerdict(s,occ){
  occ=occ||profile.occasion;const N=NOTES[s.id];
  if(!occ)return `It is made for ${N.best}. Tell me your occasion and I will tell you honestly if it fits.`;
  const f=(OCC_FIT[occ]&&OCC_FIT[occ][s.id])||.4,lab=OCC_LABEL[occ].toLowerCase();
  if(f>=.8)return `Yes, it is a strong choice for ${lab}. It is made for ${N.best}.`;
  if(f>=.55)return `It works for ${lab}, though it is really made for ${N.best}. Style it ${s.feel==='heavy'?'lighter, with fewer accessories,':'up with a statement piece'} to fit the day.`;
  const alt=SHOP().filter(x=>x.id!==s.id).sort((a,b)=>((OCC_FIT[occ]||{})[b.id]||0)-((OCC_FIT[occ]||{})[a.id]||0))[0];
  const honest=`Honestly, it is not my first pick for ${lab}: it is made for ${N.best}.`;
  if(!alt)return honest;
  return honest+` For ${lab} I would choose the **${alt.name}** in ${alt.tone.toLowerCase()}.`+(subject()&&subject().room?' Want me to put it on the stage?':'');
}
function glowier(s,lead){const x=SHOP().filter(x=>x.id!==s.id).sort((a,b)=>colorFit(b,profile).v-colorFit(a,profile).v)[0];return x?lead+x.name+'.':''}
function aboutHere(text){
  const t=text.toLowerCase(),sub=subject();
  const named=SHOP().find(s=>s.fabric&&t.includes(s.fabric.toLowerCase().split(' ')[0])&&!/ vs |versus|difference|compare/.test(t));
  const s=(named&&(!sub||sub.kind!=='saree'||sub.s.id!==named.id)&&/this|it\b/.test(t)===false)?named:(sub&&sub.kind==='saree'?sub.s:named);
  const room=!!(sub&&sub.room);
  // stage commands in the Styling Room
  if(room){
    const V=[[/\bback\b|behind/, 'back'],[/pallu|pallav/, 'pallu'],[/weave|fabric up close|texture|close[- ]?up of the (fabric|saree)/, 'detail'],[/close[- ]?up|closer|face|neckline/, 'close'],[/full view|full length|whole saree/, 'model'],[/(my|the|whole) look|everything (i|i've)|all (the )?pieces/, 'look']];
    if(/show|see|view|turn|let me|look at/.test(t)){for(const [re,v] of V)if(re.test(t)){const N=NOTES[sub.s.id];act({view:v});
      const say={back:N.back,pallu:N.pallu,detail:N.weave,close:N.blouse,model:N.one,look:`Here is everything on your look: the ${sub.s.name}${selIds(sub.sel).length?' with '+selIds(sub.sel).map(id=>ORN[id][1]).join(', '):''}, ${inr(here.stage.total||sub.s.eff)} in all.`}[v];
      return {text:say,cmd:true}}}
    if(/too much|too heavy|overdone|enough/.test(t)&&/\?|is (it|this)/.test(t)){const n=selIds(sub.sel).length;
      return n>=5&&sub.s.feel!=='heavy'?{text:`A little, yes. ${n} pieces on a ${sub.s.fabric.toLowerCase()} saree competes with it. I would keep earrings and bangles and drop the rest.`,chips:['Make it lighter','Show my look']}
        :n>=5?{text:`Not for this saree. ${sub.s.fabric} is rich enough to carry ${n} pieces; that is a proper ${sub.s.feel==='heavy'?'bridal':'festive'} look.`,chips:['Make it lighter','Show my look']}
        :{text:`No, ${n||'no'} piece${n===1?'':'s'} is balanced. ${n<2?'You could add a necklace for more presence.':''}`,chips:['Add a necklace','Show my look']}}
    if(/lighter|less jewel|less heavy|simpler|minimal|toned? down/.test(t)){
      const keep={};['earrings','bangles'].forEach(k=>{if(sub.sel[k])keep[k]=sub.sel[k]});if(!keep.earrings)keep.earrings=sub.s.combo.earrings||'OR00009';
      act({sel:keep});return {text:`Done. I have kept just ${selIds(keep).map(id=>'the '+ORN[id][1]).join(' and ')}. With ${sub.s.fabric.toLowerCase()} this lets the saree do the talking.`,cmd:true,chips:['Add a necklace back','Show my look','Is this right for my occasion?']}}
    if(/full (set|bridal|look)|heavier|grand|go all out|bridal set/.test(t)){act({sel:{...BRIDAL_SET}});return {text:`I have put the full seven-piece set on: necklace to waist belt. ${sub.s.feel==='heavy'?'This saree carries it well.':'On a lighter saree like this, a full set is a lot; consider skipping the waist belt and anklets.'}`,cmd:true,chips:['Make it lighter','Show my look','How much is it now?']}}
    for(const k in SLOT_WORDS){if(SLOT_WORDS[k].test(t)){
      if(/remove|no |without|skip|take (off|out)|drop/.test(t)&&sub.sel[k]){act({remove:[k]});return {text:`Removed the ${ORN[sub.sel[k]][1]}.`,cmd:true}}
      if(/different|another|swap|change|other|instead|next/.test(t)||(/add|put|give/.test(t))){const opts=SLOT_OPTS[k];const cur=sub.sel[k];const nx=opts[(opts.indexOf(cur)+1)%opts.length];act({set:{[k]:nx}});
        return {text:`Try the **${ORN[nx][1]}** (${inr(ORN[nx][2])}). ${cur?'Say “another” to keep going, or “back” to see it from behind.':'It is on your look now.'}`,cmd:true,chips:[`Another ${SLOT_LABEL[k].toLowerCase()}`,'Show my look','Make it lighter']}}
    }}
    if(/put (it|the|that)|try (it|the|that)|switch to|change (the )?saree/.test(t)&&named&&named.id!==sub.s.id){act({saree:named.id,view:'model'});return {text:`Here is the **${named.name}** in ${named.tone.toLowerCase()}. ${NOTES[named.id].one}`,cmd:true}}
  }
  if(sub&&sub.kind==='orn'&&/saree|go with|pair|match|wear with|suit/.test(t)){
    const k=ORN[sub.id][0];const with_=SHOP().filter(x=>x.combo[k]===sub.id);
    let list=with_.length?with_:SHOP().filter(x=>x.feel===(['OR00003','OR00001','OR00005','OR00020','OR00014'].includes(sub.id)?'heavy':'crisp'));
    if(!list.length)list=SHOP();
    if(!list.length)return null;
    return {text:`The **${ORN[sub.id][1]}** is paired with ${list.slice(0,3).map(x=>'the **'+x.name+'** ('+x.tone.toLowerCase()+')').join(', ')}. ${['OR00003','OR00001','OR00020','OR00014','OR00005'].includes(sub.id)?'It is a statement piece, so it belongs with a rich silk.':'It is light enough for everyday sarees too.'}`,chips:list.slice(0,2).map(x=>'Style the '+short(x))}
  }
  if(!room&&s&&/styling room|open it|try it on|style (it|this|the)/.test(t)){const tgt=/^style the /.test(t)&&named?named:s;const add=sub&&sub.kind==='orn'?{[ORN[sub.id][0]]:sub.id}:{};
    const sel={...tgt.combo,...add};setTimeout(()=>{try{(EMBED?top:window).location.href='styling-room.html?style='+tgt.id+'&sel='+Object.values(sel).join(',')}catch(e){}},500);return {text:`Opening the ${tgt.name} in the Styling Room.`,cmd:true}}
  if(!s)return null;
  const N=NOTES[s.id];
  {const up=parse(text);if(up.skinTone&&text.length<24){applyProfile(up);const c=colorFit(s,profile);return {text:(c.why||'')+(c.v<.7?glowier(s,' For more glow I would look at the '):` The ${s.tone.toLowerCase()} will suit you.`)}}}
  if(/back/.test(t)&&/blouse/.test(t))return {text:N.back};
  if(/drape|wear it|pleat|how (do|to) (i )?(wear|tie)/.test(t))return {text:N.drape};
  if(/blouse|neck|sleeve/.test(t))return {text:N.blouse};
  if(/hair|bun|braid|jasmine/.test(t))return {text:`${/heavy/.test(s.feel)||/Kasavu/.test(s.fabric)?'A low bun or a braid with jasmine suits it':'Soft waves or a sleek low bun suits it'}. ${N.back}`};
  if(/wash|care|dry ?clean|clean|store|iron/.test(t))return {text:N.care};
  if(/heavy|weight|light|comfortable|hot|summer|all day|itchy/.test(t))return {text:N.feel};
  if(/pallu/.test(t))return {text:N.pallu};
  if(/weave|zari|texture|fabric|material|made/.test(t))return {text:N.weave};
  if(/real gold|gold plated|is it gold/.test(t))return null;
  if(/occasion|right for|good for|suit(able)? for|wear (it|this) (to|for)|office|wedding|party|temple|onam|reception|interview/.test(t)&&/\b(this|it|that|right for|good for|occasion)\b/.test(t)){const up=parse(text);return {text:occVerdict(s,up.occasion),chips:['What blouse goes with it?','Which ornaments suit it?','Show me something else']}}
  if(/jewel|ornament|necklace|earring|bangle|match|go with|pair/.test(t)){const ids=selIds(sub&&sub.s.id===s.id?sub.sel:s.combo);return {text:`${N.jewel}${ids.length?' '+(room?'On your look right now':'Our pairing')+': '+ids.map(id=>ORN[id][1]).join(', ')+'.':''}`,chips:room?['Make it lighter','Another necklace','Full bridal set']:['Open it in the Styling Room','Is it real gold?']}}
  if(/price|cost|how much|discount|offer|total|expensive|cheap/.test(t)){const x=room?here.stage.total:s.eff;return {text:`The ${s.name} is ${inr(s.eff)}${s.mrp>s.eff?` (down from ${inr(s.mrp)})`:''}.${room&&selIds(sub.sel).length?` With the accessories on your look, it comes to ${inr(x)}${selIds(sub.sel).length>=2?', including 10% off the accessories':''}.`:''}`}}
  if(/skin|colou?r|complexion|suit me|look good on me/.test(t)){if(!profile.skinTone)return {text:`Tell me your skin tone and I will tell you honestly how the ${s.tone.toLowerCase()} will look on you.`,chips:['Fair','Wheatish','Dusky','Deep']};const c=colorFit(s,profile);return {text:(c.why||'')+(c.v<.7?glowier(s,' If you want more glow, I would look at the '):'')}}
  if(/tall|short|petite|height|curvy|slim|plus/.test(t)){const up=parse(text);applyProfile(up);const b=bodyFit(s,profile);return {text:b.why||N.drape}}
  if(/tell me about|what is this|describe|about this|about it|details/.test(t))return {text:`**${s.name}, ${s.tone}.** ${N.one} ${N.feel.split('. ').slice(1).join('. ')}`};
  return null;
}
/* ---------- ornaments Sakhi can pull up ---------- */
// level: 1 light, 2 medium, 3 statement. look: gold, temple, kundan, pearl, stone, oxidised, bead
const ORN_INFO={
OR00001:[2.6,'temple','Antique-gold temple pendants set with kundan stones; the Kerala classic.'],
OR00002:[2.2,'stone','A gold-tone chain with emerald-green drops; regal against blues and greens.'],
OR00003:[3,'kundan','A close-fitting polki choker; the bridal statement piece.'],
OR00004:[1.2,'gold','A slim pair of gold-plated bangles that goes with everything.'],
OR00005:[2.8,'temple','A broad pair of antique-gold kadas with a carved finish.'],
OR00006:[2,'pearl','Gold bangles studded with small pearls; soft and elegant.'],
OR00007:[2.2,'temple','Bell-shaped gold jhumkas that sway as you move.'],
OR00008:[2.6,'kundan','Crescent chandbalis in kundan and beads; dressy and face-framing.'],
OR00009:[1,'kundan','Small kundan studs: quiet, polished, all-day comfortable.'],
OR00010:[1.2,'kundan','A simple adjustable kundan ring.'],
OR00011:[1.6,'gold','A gold floral ring with a raised bloom.'],
OR00012:[1.8,'pearl','A cluster of small pearls on a gold band.'],
OR00013:[1.4,'oxidised','A light oxidised silver payal with tiny bells.'],
OR00014:[2.8,'temple','Heavy gold temple anklets with coin details.'],
OR00015:[1,'bead','A light beaded anklet pair for daywear.'],
OR00016:[1.2,'gold','A fine gold-tone chain bracelet.'],
OR00017:[1.4,'pearl','A single strand of pearls for the wrist.'],
OR00018:[1.4,'gold','A playful gold charm bracelet.'],
OR00019:[2,'gold','A delicate kamarbandh chain that sits at the waist.'],
OR00020:[3,'temple','A broad temple waist belt (oddiyanam); the bridal finish.'],
OR00021:[2,'oxidised','An oxidised waistband with an earthy, handcrafted look.']};
const SAREE_LEVEL={SA00001:2.6,SA00002:3,SA00003:1.6,SA00004:2.1,SA00005:1,SA00006:2.2,SA00007:2.3,SA00008:1.5};
const SAREE_LOOKS={SA00001:['gold','temple','kundan'],SA00002:['temple','kundan','gold'],SA00003:['pearl','gold'],SA00004:['stone','kundan','pearl'],SA00005:['kundan','gold','oxidised'],SA00006:['kundan','pearl','stone'],SA00007:['temple','gold'],SA00008:['kundan','oxidised','gold']};
const TASTE_LOOKS={temple:['temple','gold'],'kundan-polki':['kundan','stone'],pearl:['pearl'],oxidised:['oxidised'],minimal:['gold','kundan']};
const SLOT_RE={necklace:/neck ?l?ace|necklac|choker|haar|mala/,earrings:/ear ?r?ings?|earing|jhum|chandbal|studs?\b/,bangles:/bang(le|el)s?|kada|valai/,ring:/\brings?\b/,anklet:/ank(le|el)ts?|payal|kolusu|ankle/,bracelet:/bracel+e?ts?|braclet/,waistband:/waist|belt|kamar|oddiyanam|vaddanam|hip chain/};
const slotIn=t=>Object.keys(SLOT_RE).filter(k=>SLOT_RE[k].test(t));
function ornScore(s,id){
  const [lv,look]=ORN_INFO[id];let want=SAREE_LEVEL[s.id]||2;
  const occ=profile.occasion;if(occ==='bride')want+=.6;if(occ==='office'||occ==='everyday')want-=.8;if(occ==='party')want+=.2;
  let v=2-Math.abs(want-lv);
  const fits=SAREE_LOOKS[s.id]||[];if(fits[0]===look)v+=.8;else if(fits.includes(look))v+=.5;
  if(s.combo[ORN[id][0]]===id)v+=.6;
  if(profile.jewellery&&(TASTE_LOOKS[profile.jewellery]||[]).includes(look))v+=.7;
  return v;
}
function rankSlot(s,k){return SLOT_OPTS[k].slice().sort((a,b)=>ornScore(s,b)-ornScore(s,a))}
function ornWhy(s,id){
  const [lv,look]=ORN_INFO[id],fits=SAREE_LOOKS[s.id]||[];
  const bits=[];
  if(s.combo[ORN[id][0]]===id)bits.push('our pairing for this saree');
  if(fits[0]===look)bits.push(`${look==='temple'?'temple gold':look} is what ${s.fabric.toLowerCase()} wants`);
  const want=SAREE_LEVEL[s.id]||2;
  if(lv>=2.6&&want>=2.5)bits.push('a statement piece that matches the saree’s weight');
  else if(lv<=1.4&&want<=1.8)bits.push('light enough not to overpower it');
  else if(lv>=2.6&&want<2)bits.push('bold for this saree, so wear it on its own');
  if(profile.occasion==='office'&&lv<=1.4)bits.push('right for work');
  return bits.length?bits.join('; ').replace(/^./,c=>c.toUpperCase())+'.':'';
}
function ornCards(ids,sid){
  const sub=subject(),room=!!(sub&&sub.room),sel=room?sub.sel:{};
  return `<div class="oc-row">${ids.map((id,i)=>{const o=ORN[id],on=room&&sel[o[0]]===id,s=S(sid);
    return `<div class="oc${i===0&&aiOn?' top':''}">
      <img src="${esc(OPIC(id))}" alt="" loading="lazy">
      ${i===0&&aiOn?'<span class="oc-pick">My pick</span>':''}
      <b>${aiOn?esc(o[1]):`<a href="${PAGE(id)}"${TOP}>${esc(o[1])}</a>`}</b><span class="oc-p">${inr(o[2])}</span>
      <small>${esc(ORN_INFO[id][2])}</small>
      ${s&&ornWhy(s,id)?`<small class="oc-why">${esc(ornWhy(s,id))}</small>`:''}
      ${room?`<button class="oc-go${on?' on':''}" data-puton="${id}" type="button">${on?'On your look ✓':'Put it on'}</button>`
        :`<button class="oc-go" data-addorn="${id}" data-sid="${sid||''}" type="button">Add to bag</button>`}
    </div>`}).join('')}</div>`;
}
function showOrns(text,ids,sid){
  const d=say(text);d.insertAdjacentHTML('beforeend',ornCards(ids,sid));scrollDown();return d;
}
// Answers about accessories for the saree in view. Returns true when it handled the message.
function ornAnswer(text){
  const t=text.toLowerCase(),sub=subject();
  if(/blouse|neckline|sleeve/.test(t)&&!/jewel|ornament|accessor/.test(t)&&!slotIn(t).length)return false; // a blouse question is about the blouse
  const jewelQ=/jewel|ornament|accessor|earr?ing|necklac|bangle|ring|anklet|bracelet|waist|jhumk|chandbal|stud|choker|kada|payal|match|go(es)? with|goes|pair|suits?|best|recommend|which|what/.test(t);
  // a named ornament: "tell me about the jhumka", "is the polki choker heavy"
  const named=Object.keys(ORN).find(id=>{const n=ORN[id][1].toLowerCase().replace(/,.*$/,'');return t.includes(n)||n.split(' ').filter(w=>w.length>4&&!/(earrings|necklace|bangles|bracelet|anklet|pair|plated)/.test(w)).some(w=>t.includes(w))});
  if(named&&!/go(es)? with|which saree/.test(t)){
    const s=sub&&sub.kind==='saree'?sub.s:null;
    showOrns(`**${ORN[named][1]}**, ${inr(ORN[named][2])}. ${ORN_INFO[named][2]}${s?' '+(ornWhy(s,named)||''):''}`,[named],s?s.id:'');
    chips(s?[`Other ${SLOT_LABEL[ORN[named][0]].toLowerCase()} options`,'Show my look','Make it lighter']:['Which saree goes with it?','Is it real gold?']);return true}
  if(!sub||sub.kind!=='saree'||!jewelQ)return false;
  const s=sub.s,slots=slotIn(t.replace(/earr?ings?/g,'earrings ')).filter((k,i,a)=>!(k==='ring'&&a.includes('earrings')&&!/\bring\b/.test(t.replace(/earr?ings?/g,''))));
  if(slots.length){
    const k=slots[0];if(!/jewel|best|go(es)? with|suit|match|pair|which|what|recommend|option|show|other|more|choose|pick|good/.test(t))return false;
    const ids=rankSlot(s,k);
    showOrns(`For the ${s.name}, my pick is the **${ORN[ids[0]][1]}**. ${ornWhy(s,ids[0])} Here are all three ${SLOT_LABEL[k].toLowerCase()} options, best first.`,ids,s.id);
    chips(sub.room?['Put my pick on','Show my look','Make it lighter']:['Open it in the Styling Room','Is it real gold?']);
    lastPick=ids[0];return true}
  if(/jewel|ornament|accessor|go(es)? with|what to wear with|complete (the|my) look|style (it|this)/.test(t)){
    const want=profile.occasion==='bride'?['necklace','earrings','bangles','ring','anklet','bracelet','waistband']:profile.occasion==='office'||profile.occasion==='everyday'?['earrings','bangles','bracelet']:['necklace','earrings','bangles'];
    const ids=want.map(k=>rankSlot(s,k)[0]);
    showOrns(`For the ${s.name}${profile.occasion?' for '+OCC_LABEL[profile.occasion].toLowerCase().replace(/^my /,'your '):''}, this is the set I would build. ${NOTES[s.id].jewel}`,ids,s.id);
    lastSet=ids;
    chips(sub.room?['Put the whole set on','Show my look','Make it lighter']:['Add the whole set to bag','Open it in the Styling Room']);return true}
  return false;
}
let lastPick=null,lastSet=null;

function stageNote(){
  const sub=subject();if(!sub||!sub.room||!aiOn)return;
  const sid=sub.s.id;if(sid===stageSid)return;const first=stageSid===null;stageSid=sid;
  if(first||noted[sid])return;
  if($('.sk-chat').classList.contains('is-empty'))return;
  noted[sid]=1;
  const c=profile.skinTone?colorFit(sub.s,profile):null;
  const occ=profile.occasion,f=occ&&OCC_FIT[occ]?OCC_FIT[occ][sid]||.4:null;
  const fit=f===null?'':f>=.8?` A strong pick for ${OCC_LABEL[occ].toLowerCase()}.`:f<.55?` Honestly, not my first pick for ${OCC_LABEL[occ].toLowerCase()}.`:'';
  say(`**${sub.s.name}, ${sub.s.tone}.** ${NOTES[sid].one}${fit}${c&&c.why?' '+c.why:''}`,{noHistory:true}).classList.add('note');
  chips(ctxQs());
}
addEventListener('message',e=>{
  if(e.origin!==location.origin||!e.data)return;
  if(e.data.type==='sd-context'&&!ROOM){here=e.data.ctx;renderHere()}
  if(e.data.type==='sd-stage'&&ROOM&&e.data.stage){here={section:'room',page:'styling-room',stage:e.data.stage};renderHere();stageNote()}
});

/* ---------- start ---------- */
const OPENERS={bridal:'Planning a wedding look? I can style the full seven-piece bridal set around your skin tone and height.',festive:'Getting ready for Onam or Vishu? Tell me a little about you and I will style a kasavu look that suits you.',celebrations:'Deepavali, Christmas or Perunnal? Let me find the evening saree that suits you best.',occasions:'Going to a party or reception? I will find something light, dressy and right for you.',everyday:'Looking for something for work or everyday? I will keep it comfortable and smart.',ornaments:'Choosing accessories? Tell me the saree and the occasion, and I will style the pieces for you.'};
const OCC_FROM={bridal:'bride',festive:'onam-vishu',celebrations:'festival',occasions:'party',everyday:'office'};
function restart(keep){
  log.innerHTML='';history=[];shown=[];looks={};quiz=null;resume=null;topPick=null;asked=[];qsOpen=false;
  if(keep)return greet(false);
  profile={};store.set('sd-sakhi-profile',profile);renderProfile();greet(true);
}
const HELLO={bridal:'Planning your wedding look? I will style the full bridal set around you.',festive:'Getting ready for Onam or Vishu? Let me style a kasavu look for you.',celebrations:'Deepavali, Christmas or Perunnal? I will find your evening saree.',occasions:'Party or reception? I will find something light, dressy and right for you.',everyday:'Something for work or everyday? I will keep it comfortable and smart.',ornaments:'Choosing accessories? Tell me the saree and occasion and I will style them.'};
const I_SPARK='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>';
const I_FACE='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M9 14.5c.8.9 1.8 1.4 3 1.4s2.2-.5 3-1.4"/><path d="M9.2 10h.01M14.8 10h.01" stroke-width="2.4" stroke-linecap="round"/></svg>';
function hideHello(){const h=log.querySelector('.sk-hello');if(h)h.remove();const st=$('#starters');if(st)st.innerHTML='';const c=$('.sk-chat');if(c)c.classList.remove('is-empty')}
function hello(back){
  if(!aiOn)return helloSimple(back);
  const d=document.createElement('div');d.className='sk-hello';
  const summary=[profile.occasion&&OCC_LABEL[profile.occasion],profile.skinTone&&TONE(profile.skinTone)&&TONE(profile.skinTone).label.toLowerCase()+' skin'].filter(Boolean).join(', ');
  d.innerHTML=`<span class="hello-ic" aria-hidden="true"><i class="sk-mark"></i></span><h1>${back?'Welcome back':'What are we dressing for?'}</h1>
   <p>${!back&&hereHello()?esc(hereHello()):back?(summary?'Last time: '+esc(summary)+'. Pick up there, or start something new.':'Pick up where we left off, or start something new.'):esc(HELLO[FROM]||'I’m Sakhi, your personal stylist. I’ll put together the saree, the accessories and how to wear it.')}</p>`;
  log.appendChild(d);
  const acts=back
    ?[['Restyle me','Show my looks again',I_SPARK],['Style a new look','Style a new look',I_SPARK],['Read my skin tone from a selfie','Find my colours',I_FACE]]
    :[['Find my look','Style my look',I_SPARK],['Read my skin tone from a selfie','Find my colours',I_FACE]];
  const qs=ctxQs().length?ctxQs():['What suits dusky skin?','Kanjivaram vs Banarasi?','How do I care for silk?'];
  $('#starters').innerHTML=acts.map(([c,l,i])=>`<button class="starter" data-chip="${esc(c)}" type="button">${i}${esc(l)}</button>`).join('')
    +qs.map(q=>`<button class="starter q" data-chip="${esc(q)}" type="button">${esc(q)}</button>`).join('');
  $('.sk-chat').classList.add('is-empty');
}
function greet(fresh){
  const back=!fresh&&Object.keys(profile).some(k=>profile[k]);
  if(aiOn&&!back&&OCC_FROM[FROM]&&!profile.occasion){profile.occasion=OCC_FROM[FROM];saveProfile()}
  hello(back);chips([]);
  history.push({role:'assistant',content:back?'Welcome back. Shall I restyle you, or is there something new?':"Hello, I'm Sakhi, your Sopanam stylist. I can style a complete look or answer anything about sarees."});
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-chip="Restyle me"]');if(b){e.stopImmediatePropagation();hideHello();chips([]);me('Show my looks');styleNow()}},true);
if(!ROOM){$('#closeEmbed').hidden=false} // on a phone her page is opened from the shop, so X goes back there
if(ROOM){document.documentElement.classList.add('room');addEventListener('message',e=>{if(e.origin===location.origin&&e.data&&e.data.type==='sd-stage')stage=String(e.data.text||'')})}
document.body.classList.add('sk-page');
{const sc=document.createElement('div');sc.id='sideScrim';sc.className='sk-side-scrim';sc.hidden=true;sc.addEventListener('click',()=>toggleSide(false));$('.sk').prepend(sc)}
function setHH(){const h=document.querySelector('.site-head');document.documentElement.style.setProperty('--hh',(EMBED||!h?0:h.getBoundingClientRect().height)+'px')}
setHH();addEventListener('resize',setHH);
document.documentElement.classList.add('simple');
renderProfile();renderBag();greet(false);renderHere();
if(API[0]==='/')shopReady=loadShop().then(()=>{
  renderProfile();renderBag();renderHere();
  document.documentElement.classList.toggle('simple',!aiOn);
  // The greeting names the piece in view once the shop's list is here. Nothing she has started is touched.
  if($('.sk-chat').classList.contains('is-empty')){log.innerHTML='';history=[];greet(false);renderHere()}
});
})();
