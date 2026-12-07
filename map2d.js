/* The 2D map's own script (office/map2d.py says what is cut), then the office system's bridge. */
const D=JSON.parse(document.getElementById('data').textContent),R=D.rules,LOC=D.locations;
D.xGrid=D.xGrid||[];D.areas=D.areas||{};
// extra zones = anything that is not rack / P / L / D (BG shelves, Storage, Wall, Office, temporary …).
// D.xGrid entry: [zone, "shelf"|"spots", irregular?, bays|cells, oddCodes] — built by the pipeline (build_map.py / buildData)
const xFam=z=>(/^[A-Za-z]+/.exec(z)||[z])[0];
function xCells(x){const out=[];
  if(x[1]==="shelf"){for(const b of x[3])for(const l of b[1])for(const c of l[1])out.push(c);}else for(const c of x[3])out.push(c);
  for(const c of x[4]||[])out.push(c);return out;}
const XZONE=new Map();                           // location code -> its extra zone
function indexXzones(){XZONE.clear();for(const x of D.xGrid)for(const c of xCells(x))XZONE.set(c,x[0]);}
indexXzones();
const XLABEL=new Map([["BG","BG (level A of P)"],["S","Storage"],["W","Wall"],["O","办公室 office"],["R","临时库位 temporary"]]);
const xArea=z=>Object.prototype.hasOwnProperty.call(D.areas,z)?String(D.areas[z]||""):"";   // WMS 库区 name of a zone
const xName=z=>XLABEL.get(xFam(z))||xArea(z).replace(/\(.*\)$/,"")||z;
const xHost=z=>/^BG\d+$/.test(z)?"P"+z.slice(2):null;   // BG1 = level A (the floor level) of P1, BG6 of P6 — user 2026-12-02; same 29-bay × 6 footprint
// floor position of the other extra zones (user 2026-12-02): S between docks D25-27 and the L lanes · W on the
// front wall below L, left of the entrance · O and R right of the entrance. per = spots drawn per row (0 = one row).
// A zone family not listed here lands in the "OTHER ZONES" block until its place is known.
const XPLACE=new Map([["S",{at:"sArea",per:7}],["W",{at:"wArea",per:0}],["O",{at:"orArea",per:0}],["R",{at:"orArea",per:0}]]);
const FRONT_DOCKS=25;                            // left docks from this number on (D25-D27) sit beside the S zone, at the front
const cubePct=c=>D.cube[c]==null?"":(D.cube[c]*100).toFixed(0);   // blank where the zone has no size model
const pad2=n=>String(n).padStart(2,"0"),pad3=n=>String(n).padStart(3,"0");
const isWalk=b=>R.walkwayBays.includes(b),levelsFor=b=>isWalk(b)?["D","E"]:R.levels;
const baysFor=a=>{const all=[...Array(66)].map((_,i)=>i+1);return R.halfAisles[a]?all.filter(b=>(b%2===0)===(R.halfAisles[a]==="even")):all;};
const code=(a,b,lv,d)=>`${a}-${pad2(b)}${lv}-${pad3(d)}`;
const slotSkus=c=>{const it=LOC[c];return it?it.length:0;};
function bayOcc(a,b){let f=0,n=0;for(const lv of levelsFor(b))for(const d of R.depths){n++;if(LOC[code(a,b,lv,d)])f++;}return[f,n];}
function aisleTot(a){let f=0,n=0;for(const b of baysFor(a)){const[x,y]=bayOcc(a,b);f+=x;n+=y;}return[f,n];}
function bayFill(a,b){let cap=0,val=0;for(const lv of levelsFor(b))for(const d of R.depths){cap++;const c=code(a,b,lv,d);if(MODE==="cube")val+=Math.min(D.cube[c]||0,1);else if(LOC[c])val++;}return cap?val/cap:0;}
const RACK_AISLES=["906","907","908","909","910","911","912","913","914","915","916"];
const colKey=(a,b,d)=>`${a}-${pad2(b)}-${pad3(d)}`;
// user-CONFIRMED structural 柱子 (pillars) — permanent, always blocked regardless of inventory
const CONFIRMED_PILLARS=new Set(["913-11-001","913-21-002","913-45-001"]);
// PILLARS = confirmed ∪ any normal-bay column (levels A–E) currently ALL empty (auto-flagged candidate, user rule 2026-06)
const PILLARS=new Set();
function recomputePillars(){PILLARS.clear();for(const k of CONFIRMED_PILLARS)PILLARS.add(k);
  for(const a of RACK_AISLES)for(const b of baysFor(a)){if(isWalk(b))continue;
  for(const d of R.depths)if(levelsFor(b).every(lv=>!LOC[code(a,b,lv,d)]))PILLARS.add(colKey(a,b,d));}}
recomputePillars();
const isPillar=(a,b,d)=>PILLARS.has(colKey(a,b,d));
const isConfirmedPillar=(a,b,d)=>CONFIRMED_PILLARS.has(colKey(a,b,d));
function csvCell(x){x=(x==null?"":String(x));return /[",\n\r]/.test(x)?'"'+x.replace(/"/g,'""')+'"':x;}
function downloadCSV(fn,header,rows){const lines=[header,...rows].map(r=>r.map(csvCell).join(","));
  const blob=new Blob(["﻿"+lines.join("\r\n")],{type:"text/csv;charset=utf-8"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=fn;document.body.appendChild(a);a.click();a.remove();}
// UNITS ON SCREEN, ON PAPER AND IN THE CSVs: cm and kg (the user's choice, 2026-12-03). D.dims - and every rule - stays in
// inches / lb with 3 decimals, which loses the last decimal of a metric figure. So toCm / toKg do not just multiply: they
// return the SHORTEST metric number (0 to 3 decimals) that lands on the stored figure when converted the way the pipeline
// converts it - in practice the number the WMS itself shows (30, 35.7, 31.115). Works the same whether the product file
// came in cm / kg or in inches / lb.
const KG_LB=2.2046226218,rnd3=x=>Math.floor(x*1000+0.5)/1000;
const shortest=(v,fwd,back)=>{const m=back(v);for(const p of [1,10,100,1000]){const c=Math.round(m*p)/p;if(Math.abs(rnd3(fwd(c))-v)<1e-9)return c;}
  return Math.round(m*1000)/1000;};
const toCm=v=>v==null||v===""?"":shortest(v,c=>c/2.54,x=>x*2.54);
const toKg=v=>v==null||v===""?"":shortest(v,c=>c*KG_LB,x=>x/KG_LB);
function dimOf(s){const d=D.dims[s]||{};return[toCm(d.l),toCm(d.w),toCm(d.h),toKg(d.wt)];}
const SKUCOLS=["L_cm","W_cm","H_cm","Wt_kg"];
// The measuring worksheet (No-size SKUs) is the one place that follows the unit of the WMS product FILE rather than the
// user's choice: what gets written on that sheet is typed into the WMS, so it must be the unit the WMS is showing.
const wmsUnit=()=>D.unit&&D.unit!=="in"?[D.unit,"kg"]:["in","lb"];
// ===== printable lists =====
// Every list button opens the same print view (#pv): a white sheet over the map, split into one block per rack
// aisle and one per zone in floor order — print it, save it as a PDF, or download the same rows as a CSV (pvCSV).
// The empty-location list draws bare codes (emptySections). Every other list is a table: its rows, columns and CSV
// are described in LISTS (further down, after the rules it relies on) and listSections() files each row under its
// aisle / zone.
// Putaway rules of the empty list, unchanged: never listed = ALL pillar columns (confirmed + auto-detected all-empty
// candidates), the safety-path walkway bays (17-20 / 47-50 overhead D/E slots), irregular P rows, L overflow
// positions, and zones without a fixed grid (temporary / office).
// PV: list = id of the open list · off = un-ticked block keys · koff = un-ticked row types · sort[list] = "rank"
// when that list is shown ranked instead of in walk order
const PV={open:false,list:"empty",off:new Set(),koff:new Set(),kcount:new Map(),byLevel:false,perPage:false,size:"m",sort:{},secs:[],stale:false,title0:document.title};
try{const s=JSON.parse(localStorage.getItem("wmap.pv")||"{}");PV.byLevel=!!s.byLevel;PV.perPage=!!s.perPage;if(/^[sml]$/.test(s.size||""))PV.size=s.size;
  if(s.sort&&typeof s.sort==="object")for(const k in s.sort)if(s.sort[k]==="rank")PV.sort[k]="rank";}catch(e){}
const lastSeg=c=>c.slice(c.lastIndexOf("-")+1),numCmp=(x,y)=>x.localeCompare(y,undefined,{numeric:true});
// -> [{key, short, group, title, name, hint, kind:"rack"|"p"|"flat", items:[{c, lv, bay, pos, sub}]}] in list order.
// Items are in walk order: racks bay 01→66 (then level A→E, position 001→002) · P level by level, position ascending.
function emptySections(){
  const out=[];
  for(const a of RACK_AISLES){const items=[];
    for(const b of baysFor(a)){if(isWalk(b))continue;                 // safety path — never offered for putaway
      for(const lv of levelsFor(b))for(const d of R.depths){const c=code(a,b,lv,d);
        if(!LOC[c]&&!isPillar(a,b,d))items.push({c,lv,bay:pad2(b),pos:pad3(d)});}}
    out.push({key:a,short:a,group:"Racks",title:"AISLE "+a,name:"Aisle "+a,hint:R.halfAisles[a]?R.halfAisles[a]+" bays only":"",kind:"rack",items});}
  // new P: one block per zone. Level A is the zone's BG shelf (user 2026-12-02), then the letter levels upward.
  const pz=new Map(),oldP=[],hosted=new Set(),pOf=z=>{if(!pz.has(z))pz.set(z,{items:[],bg:[],rows:[]});return pz.get(z);};
  for(const x of D.xGrid){const h=x[1]==="shelf"&&!x[2]?xHost(x[0]):null;if(!h)continue;hosted.add(x);pOf(h).bg.push(x[0]);
    for(const [bay,lvls] of x[3])for(const [lv,cells] of lvls)for(const c of cells)
      if(!LOC[c])pOf(h).items.push({c,lv:"A",sub:x[0],bay,pos:lastSeg(c)});}
  for(const z in D.pGrid)for(const [row,cells,irr] of D.pGrid[z]){if(irr)continue;
    const nw=/[A-Za-z]/.test(row);if(nw)pOf(z).rows.push(row);
    for(const c of cells)if(!LOC[c])(nw?pOf(z).items:oldP).push({c,lv:nw?row:"",pos:lastSeg(c)});}
  for(const z of [...pz.keys()].sort(numCmp)){const p=pz.get(z),r=p.rows;
    out.push({key:z,short:z,group:"P zones",title:"ZONE "+z,name:z,kind:"p",items:p.items,
      hint:[r.length?"levels "+(p.bg.length?"A":r[0])+"–"+r[r.length-1]:"",p.bg.length?"level A = "+p.bg.join(", ")+" (floor)":""].filter(Boolean).join(" · ")});}
  if(oldP.length)out.push({key:"oldP",short:"old P",group:"P zones",title:"OLD P",name:"Old P",hint:"斜口纸箱 · being emptied into new P",kind:"flat",items:oldP});
  const li=[],di=[];
  for(const [z,cells] of D.lGrid)for(const c of cells)if(!LOC[c])li.push({c,lv:"",pos:lastSeg(c)});
  for(const [z,cells] of D.dGrid)for(const c of cells)if(!LOC[c])di.push({c,lv:"",pos:lastSeg(c)});
  out.push({key:"L",short:"L",group:"Other zones",title:"ZONE L",name:"L lanes",kind:"flat",items:li,
    hint:"floor lanes 地推"+(D.lGrid.length?` ${D.lGrid[0][0]}–${D.lGrid[D.lGrid.length-1][0]}`:"")+" · positions 1–"+(R.lMax||36)});
  out.push({key:"D",short:"D",group:"Other zones",title:"ZONE D",name:"Docks",hint:"dock locations",kind:"flat",items:di});
  // any other zone with a known grid (Storage, Wall …). Irregular zones and temporary / office zones never list empties.
  for(const x of D.xGrid){if(x[2]||hosted.has(x))continue;const items=[];
    if(x[1]==="shelf"){for(const [bay,lvls] of x[3])for(const [lv,cells] of lvls)for(const c of cells)if(!LOC[c])items.push({c,lv,bay,pos:lastSeg(c)});}
    else for(const c of x[3])if(!LOC[c])items.push({c,lv:"",pos:lastSeg(c)});
    out.push({key:"x:"+x[0],short:x[0],group:"Other zones",title:"ZONE "+x[0],name:x[0]+" "+xName(x[0]),hint:xName(x[0]),kind:"flat",items});}
  return out;
}
function emptyExcluded(){
  let walk=0;for(const a of RACK_AISLES)for(const b of baysFor(a))if(isWalk(b))for(const lv of levelsFor(b))for(const d of R.depths)if(!LOC[code(a,b,lv,d)])walk++;
  const runs=[];for(const b of [...R.walkwayBays].sort((x,y)=>x-y)){const r=runs[runs.length-1];if(r&&b===r[1]+1)r[1]=b;else runs.push([b,b]);}
  return {walk,bays:runs.map(r=>r[0]===r[1]?""+r[0]:r[0]+"–"+r[1]).join(" / "),conf:[...CONFIRMED_PILLARS].sort(),
    cand:[...PILLARS].filter(k=>!CONFIRMED_PILLARS.has(k)).sort(),irr:D.xGrid.filter(x=>x[2]).map(x=>x[0])};
}
const fmtDT=t=>`${t.getFullYear()}-${pad2(t.getMonth()+1)}-${pad2(t.getDate())} ${pad2(t.getHours())}:${pad2(t.getMinutes())}`;
// the export's own timestamp is in its file name, in China time (UTC+8) — shown in this computer's local time
function srcStamp(){const m=/(20\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/.exec(D.src||"");if(!m||+m[2]<1||+m[2]>12||+m[3]<1||+m[3]>31||+m[4]>23||+m[5]>59)return"";
  return fmtDT(new Date(Date.UTC(+m[1],+m[2]-1,+m[3],+m[4]-8,+m[5],+m[6])));}
function pvGrid(items,rack){
  const w=items.reduce((m,i)=>Math.max(m,i.c.length),4);
  return `<div class="pvg" style="--w:${w}">`+items.map(i=>`<span>${rack?`${esc(i.c.slice(0,6))}<b>${esc(i.lv)}</b>${esc(i.c.slice(7))}`:esc(i.c)}</span>`).join("")+`</div>`;
}
function pvBands(s){
  const m=new Map();
  for(const it of s.items){const k=it.lv+"|"+(it.sub||"");if(!m.has(k))m.set(k,{lv:it.lv,sub:it.sub||"",items:[]});m.get(k).items.push(it);}
  const bands=[...m.values()];
  if(s.kind==="rack")bands.sort((x,y)=>R.levels.indexOf(x.lv)-R.levels.indexOf(y.lv));
  return bands;
}
// ---- the aisle / zone blocks of the table lists ----
// The same blocks as the empty list, in the same floor order (a BG shelf = level A of its P zone), plus the zones
// that never list empties (office / temporary) and a last block for codes that are not on the floor plan.
// -> {order:[{key,short,group,title,name,hint}], of: location code -> block key}
function listSections(){
  const order=[],seen=new Set(),of=new Map(),add=s=>{if(!seen.has(s.key)){seen.add(s.key);order.push(s);}};
  for(const a of RACK_AISLES)add({key:a,short:a,group:"Racks",title:"AISLE "+a,name:"Aisle "+a,hint:R.halfAisles[a]?R.halfAisles[a]+" bays only":""});
  const pz=new Map(),pOf=z=>{if(!pz.has(z))pz.set(z,{bg:[],rows:[]});return pz.get(z);};let oldP=false;
  for(const x of D.xGrid){const h=x[1]==="shelf"?xHost(x[0]):null;if(!h)continue;pOf(h).bg.push(x[0]);for(const c of xCells(x))of.set(c,h);}
  for(const z in D.pGrid)for(const [row,cells] of D.pGrid[z]){const nw=/[A-Za-z]/.test(row);if(nw)pOf(z).rows.push(row);else oldP=true;
    for(const c of cells)of.set(c,nw?z:"oldP");}
  for(const z of [...pz.keys()].sort(numCmp)){const p=pz.get(z),r=p.rows;
    add({key:z,short:z,group:"P zones",title:"ZONE "+z,name:z,
      hint:[r.length?"levels "+(p.bg.length?"A":r[0])+"–"+r[r.length-1]:"",p.bg.length?"level A = "+p.bg.join(", ")+" (floor)":""].filter(Boolean).join(" · ")});}
  if(oldP)add({key:"oldP",short:"old P",group:"P zones",title:"OLD P",name:"Old P",hint:"斜口纸箱 · being emptied into new P"});
  for(const [z,cells,extra] of D.lGrid){for(const c of cells)of.set(c,"L");for(const c of extra||[])of.set(c,"L");}
  for(const [z,cells] of D.dGrid)for(const c of cells)of.set(c,"D");
  add({key:"L",short:"L",group:"Other zones",title:"ZONE L",name:"L lanes",hint:"floor lanes 地推"+(D.lGrid.length?` ${D.lGrid[0][0]}–${D.lGrid[D.lGrid.length-1][0]}`:"")});
  add({key:"D",short:"D",group:"Other zones",title:"ZONE D",name:"Docks",hint:"dock locations"});
  for(const x of D.xGrid){if(x[1]==="shelf"&&xHost(x[0]))continue;const k="x:"+x[0];
    add({key:k,short:x[0],group:"Other zones",title:"ZONE "+x[0],name:x[0]+" "+xName(x[0]),hint:xName(x[0])});for(const c of xCells(x))of.set(c,k);}
  add({key:"other",short:"other",group:"Other codes",title:"OTHER CODES",name:"Other codes",hint:"not on the floor plan — staging / virtual codes, removed aisles"});
  const rack=new Set(RACK_AISLES);
  return {order,of:c=>of.get(c)||(c[3]==="-"&&rack.has(c.slice(0,3))?c.slice(0,3):"other")};
}
const natKey=c=>c.replace(/\d+/g,d=>d.padStart(6,"0"));   // sort key = walk order: 906-01A-001 < 906-01A-002 … L2-9 < L2-10 · BG (level A) before P
// of several locations, the one with the largest value (ties: first in walk order) — the block a SKU-level row is filed under
function mainLoc(locs,val){let best=null,bv=-Infinity,bk="";for(const l of locs){const v=val(l),k=natKey(l);if(v>bv||(v===bv&&k<bk)){best=l;bv=v;bk=k;}}return best;}
// blocks of the open list, in floor order: [{key,short,group,title,name,hint,kind,items}]. Table lists: items = the
// list's rows (LISTS[id].build()), each filed under the block of its .loc, minus the un-ticked row types, and
// ordered inside a block in walk order or — when the list is shown ranked — in the list's own order (.rank).
// A list marked flat (a summary table) is not split: it comes back as one block.
function listSecs(){
  if(PV.list==="empty")return emptySections();
  const L=LISTS[PV.list],kc=PV.kcount=new Map(),rows=[];
  L.build().forEach((r,i)=>{if(r.rank==null)r.rank=i;r.nk=natKey(r.loc);
    if(L.kinds){kc.set(r.kind,(kc.get(r.kind)||0)+1);if(PV.koff.has(r.kind))return;}
    rows.push(r);});
  if(L.flat)return [Object.assign({key:"all",short:"all",group:"All",name:"All",kind:"table",items:rows},L.flat)];   // a summary: one block, the list's own order
  const S=listSections(),by=new Map(S.order.map(s=>[s.key,Object.assign({kind:"table",items:[]},s)]));
  for(const r of rows)(by.get(S.of(r.loc))||by.get("other")).items.push(r);
  const ranked=!!L.rank&&PV.sort[PV.list]==="rank";
  for(const s of by.values())s.items.sort(ranked?(x,y)=>x.rank-y.rank:(x,y)=>x.nk<y.nk?-1:x.nk>y.nk?1:x.rank-y.rank);
  return [...by.values()];
}
const escA=x=>esc(x).replace(/"/g,"&quot;");
const fmtN=n=>typeof n==="number"?(Number.isInteger(n)?n.toLocaleString():String(n)):esc(String(n==null?"":n));
// one block of a table list. A row of the list may print as several lines (a location and its SKUs, a merge group):
// those stay together on a page. head = the block title, repeated with the column names on every printed page.
function pvTable(L,s,head){
  const C=L.cols,tr=(cells,cont)=>`<tr${cont?' class="c"':""}>`+cells.map((x,j)=>`<td${C[j][2]?` class="${C[j][2]}"`:""}>${x==null?"":x}</td>`).join("")+`</tr>`;
  let h=`<table class="pvt"><colgroup>${C.map(c=>`<col${c[1]?` style="width:${c[1]}"`:""}>`).join("")}</colgroup>`
    +`<thead><tr><th class="sh" colspan="${C.length}">${head}</th></tr>`
    +(L.bands?`<tr class="gh">${L.bands.map(b=>`<th colspan="${b[1]}"${b[0]?' class="on"':""}>${b[0]}</th>`).join("")}</tr>`:"")
    +`<tr>${C.map(c=>`<th${c[2]?` class="${c[2]}"`:""}>${c[0]}</th>`).join("")}</tr></thead>`,open=false;
  for(const r of s.items){const ls=L.lines(r);
    if(ls.length>1){if(open){h+=`</tbody>`;open=false;}h+=`<tbody class="pvr">`+ls.map((c,i)=>tr(c,i>0)).join("")+`</tbody>`;}
    else{if(!open){h+=`<tbody>`;open=true;}h+=tr(ls[0],false);}}
  h+=open?`</tbody>`:"";
  if(L.foot&&s.items.length)h+=`<tbody class="ft">`+tr(L.foot(s.items).cells,false)+`</tbody>`;   // a totals line
  return h+`</table>`;
}
// one block of a code + value list (cube fill): the same run of codes as the empty list, each with its value
function pvKV(L,items){
  const cells=items.map(r=>L.cell(r)),w=cells.reduce((m,c)=>Math.max(m,c[0].length+c[1].length+2),6);
  return `<div class="pvg kv" style="--w:${w}">`+cells.map(c=>`<span${c[2]?' class="hi"':""}><i>${esc(c[0])}</i><b>${esc(c[1])}</b></span>`).join("")+`</div>`;
}
function renderList(){
  const $=x=>document.getElementById(x),id=PV.list,E=id==="empty",L=LISTS[id],why=L.why?L.why():"",flat=!!L.flat;
  PV.stale=false;
  const secs=PV.secs=why?[]:listSecs(),all=secs.filter(s=>s.items.length),on=all.filter(s=>!PV.off.has(s.key));
  const recs=E?[]:on.flatMap(s=>s.items),total=on.reduce((n,s)=>n+s.items.length,0),stamp=srcStamp(),paper=$('pvPaper');
  const sub=!why&&L.sub?L.sub():"",title=L.title+(sub?" — "+sub:""),cnt=n=>n.toLocaleString()+" "+(E?"empty":n===1?L.unit[0]:L.unit[1]);
  const kOff=L.kinds?L.kinds.filter(k=>PV.koff.has(k[0])):[],partial=on.length<all.length||kOff.length>0;
  paper.className="pvpaper "+PV.size+(PV.perPage?" pp":"");
  // the bar: which controls this list has
  $('pvList').value=id;$('pvLevel').checked=PV.byLevel;$('pvBreak').checked=PV.perPage;$('pvSize').value=PV.size;
  $('pvLevelW').style.display=E?"":"none";$('pvSortW').style.display=L.rank?"":"none";$('pvParamW').style.display=L.param?"":"none";
  $('pvBreakW').style.display=flat?"none":"";
  if(L.rank){$('pvSort').options[1].textContent=L.rank;$('pvSort').value=PV.sort[id]==="rank"?"rank":"walk";}
  if(L.param){const src=$(L.param.id),inp=$('pvParam');$('pvParamPre').textContent=L.param.pre;$('pvParamPost').textContent=L.param.post;
    for(const a of ["min","max","step"])inp[a]=src[a];if(document.activeElement!==inp)inp.value=src.value;}
  $('pvCsv').title=E?"The same list as a spreadsheet file: one column per aisle / zone with its name on top, codes listed down each column"
    :"The same rows as a spreadsheet file, in the order shown here: the first column names the aisle / zone, the rest are the full columns of this list";
  // chips: what to include
  const row=(box,label)=>{box.textContent="";if(label){const lab=document.createElement('span');lab.className="sub";lab.textContent=label;box.appendChild(lab);}
    return (txt,cls,fn,tip)=>{const b=document.createElement('button');b.className="pvchip "+cls;b.textContent=txt;b.title=tip||"";b.onclick=fn;box.appendChild(b);};};
  let chip=row($('pvKinds'),L.kinds&&!why?"Show:":"");
  if(L.kinds&&!why){chip("All types",kOff.length?"pre":"pre on",()=>{PV.koff.clear();renderList();},"Every type of line");
    for(const [k,t] of L.kinds){const n=PV.kcount.get(k)||0,off=PV.koff.has(k);if(!n&&!off)continue;
      chip(t+" · "+n.toLocaleString(),off?"":"on",()=>{off?PV.koff.delete(k):PV.koff.add(k);renderList();},(off?"Add ":"Leave out ")+t+" ("+n.toLocaleString()+")");}}
  chip=row($('pvChips'),why||flat?"":"Include:");
  if(!why&&!flat){chip("All",on.length===all.length?"pre on":"pre",()=>{PV.off.clear();renderList();},"Every aisle and zone");
    const groups=[...new Set(all.map(s=>s.group))];
    if(groups.length>1)for(const g of groups){const only=on.length>0&&on.every(s=>s.group===g)&&on.length===all.filter(s=>s.group===g).length;
      chip(g+" only",only?"pre on":"pre",()=>{PV.off=new Set(all.filter(s=>s.group!==g).map(s=>s.key));renderList();},"Only the "+g.toLowerCase());}
    for(const s of all)chip(s.short+" · "+s.items.length.toLocaleString(),PV.off.has(s.key)?"":"on",()=>{PV.off.has(s.key)?PV.off.delete(s.key):PV.off.add(s.key);renderList();},
      (PV.off.has(s.key)?"Add ":"Leave out ")+s.name+" ("+cnt(s.items.length)+")");}
  // the sheet
  const head=`JCRNJ05 · ${title}`+(stamp?` · inventory as of ${stamp}`:"");
  let h=`<div class="pvh"><span class="t">JCRNJ05 · ${esc(L.title)} ${esc(L.zh)}${sub?`<small> — ${esc(sub)}</small>`:""}</span><span class="n">${cnt(total)}</span></div>`
    +`<div class="pvmeta">`+(stamp?`Inventory as of <b>${stamp}</b> · `:"")+`${esc(D.src)} · printed <span id="pvNow">${fmtDT(new Date())}</span>`
    +(partial&&!why?` · <b>PARTIAL LIST — ${on.length} of ${all.length} aisles / zones`+(kOff.length?` · without ${kOff.map(k=>esc(k[1])).join(", ")}`:"")+`</b>`:"")+`</div>`;
  if(why)h+=`<div class="pvnone">${esc(why)}</div>`;
  else if(!on.length)h+=`<div class="pvnone">${all.length||kOff.length?"Nothing selected — pick at least one "+(all.length?"aisle or zone":"type")+" in the bar above.":"Nothing to list — no location matches right now."}</div>`;
  else{
    h+=`<table class="pvsum">`;
    if(L.kinds)h+=`<tr><td class="g">By type</td><td class="gn"></td><td>`
      +L.kinds.filter(k=>!PV.koff.has(k[0])&&PV.kcount.get(k[0])).map(k=>`<span>${esc(k[1])} <b>${recs.filter(r=>r.kind===k[0]).length.toLocaleString()}</b></span>`).join("")+`</td></tr>`;
    const tot=!E&&L.totals?L.totals(recs):[];
    if(tot.length)h+=`<tr><td class="g">${flat&&L.flat.sum?esc(L.flat.sum):"In all"}</td><td class="gn">${flat?"":total.toLocaleString()}</td><td>`+tot.map(x=>`<span>${esc(x[0])} <b>${x[1].toLocaleString()}</b></span>`).join("")+`</td></tr>`;
    if(!flat)for(const g of [...new Set(secs.map(s=>s.group))]){const ss=secs.filter(s=>s.group===g&&!PV.off.has(s.key)&&(E||s.items.length));if(!ss.some(s=>s.items.length))continue;
      h+=`<tr><td class="g">${esc(g)}</td><td class="gn">${ss.reduce((n,s)=>n+s.items.length,0).toLocaleString()}</td><td>`
        +ss.map(s=>`<span>${esc(s.short)} <b>${s.items.length.toLocaleString()}</b></span>`).join("")+`</td></tr>`;}
    h+=`</table>`;
    if(E){const ex=emptyExcluded();
      h+=`<div class="pvnote">Not listed — not for putaway: safety-path bays ${esc(ex.bays)} (${ex.walk} empty slots there)`
        +` · pillar columns 柱子 ${ex.conf.map(esc).join(", ")}`
        +(ex.cand.length?` · suspected pillars, empty on every level: ${ex.cand.slice(0,10).map(esc).join(", ")}${ex.cand.length>10?` +${ex.cand.length-10} more`:""}`:"")
        +(ex.irr.length?` · zones without a fixed grid: ${ex.irr.map(z=>esc(z+" "+xName(z))).join(", ")}`:"")+`.</div>`;}
    else h+=`<div class="pvnote">${esc(typeof L.note==="function"?L.note():L.note)}</div>`;
    for(const s of on){
      if(E){const banded=s.kind==="p"||(s.kind==="rack"&&PV.byLevel);
        let per="";
        if(s.kind==="rack"&&!banded)per=`<small>${R.levels.map(lv=>`${lv} ${s.items.filter(i=>i.lv===lv).length}`).join(" · ")}</small>`;
        h+=`<div class="pvsec"><h2><span>${esc(s.title)}${s.hint?`<small>${esc(s.hint)}</small>`:""}</span><span class="n">${per}${s.items.length} empty</span></h2>`;
        if(banded)for(const b of pvBands(s))
          h+=`<div class="pvb"><div class="pvbl">${esc(b.lv)}<small>${b.items.length} empty${b.sub?"<br>"+esc(b.sub):""}</small></div>${pvGrid(b.items,false)}</div>`;
        else h+=pvGrid(s.items,s.kind==="rack");
        h+=`</div>`;continue;}
      const tally=L.tally?L.tally(s.items):"",n=`<span class="n">${cnt(s.items.length)}${tally?" · "+esc(tally):""}</span>`,
        ti=`<span>${esc(s.title)}${s.hint?`<small>${esc(s.hint)}</small>`:""}</span>`;
      h+=`<div class="pvsec">`+(L.grid?`<h2>${ti}${n}</h2>`+pvKV(L,s.items):pvTable(L,s,`<div class="pvsh">${ti}${n}</div>`))+`</div>`;}
  }
  paper.innerHTML=h;
  // page breaks: an aisle / zone that fits on one sheet is never split across two; a longer one may break between
  // its level rows (and inside a level only when that level alone is long). Measured on the sheet as drawn.
  const page=96*(11-25/25.4),sheet=page*0.92;      // px of a Letter page inside the 12 + 13 mm margins · the same with some slack
  const blocks=[...paper.querySelectorAll('.pvsec')];
  for(const el of blocks)el.classList.toggle("keep",el.offsetHeight<=sheet);
  for(const el of paper.querySelectorAll('.pvb'))el.classList.toggle("keep",el.offsetHeight<=sheet*0.45);
  // roughly how many sheets this is, before anyone prints 200 of them (Letter, portrait; a table repeats its head on every page)
  let pages=0;
  if(blocks.length){const cs=getComputedStyle(paper),th=paper.querySelector('.pvt thead'),use=page-(th?th.offsetHeight:0);
    if(PV.perPage){const top=paper.getBoundingClientRect().top+parseFloat(cs.paddingTop);
      blocks.forEach((el,i)=>{pages+=Math.max(1,Math.ceil((i?el.offsetHeight:el.getBoundingClientRect().bottom-top)/use));});}
    else pages=Math.max(1,Math.ceil((paper.scrollHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom))/use));}
  PV.pages=pages;
  $('pvInfo').textContent=why?"":(E?total.toLocaleString()+" empty locations":cnt(total))+(flat?"":` · ${on.length} of ${all.length} aisles / zones`)
    +(pages?` · about ${pages.toLocaleString()} page${pages===1?"":"s"}`:"");
  // running header / page numbers on the printed sheets, and a sensible name for "Save as PDF"
  const q=x=>'"'+String(x).replace(/[\\"]/g,"\\$&").replace(/[\n\r\f]/g," ")+'"',mb="font:7.5pt -apple-system,'Segoe UI',Roboto,sans-serif;color:#333";
  $('pvPage').textContent=`@page pvlist{margin:12mm 10mm 13mm;`
    +`@top-left{content:${q(head)};${mb};vertical-align:bottom;padding-bottom:2mm}`
    +`@bottom-left{content:${q(D.src||"")};${mb};vertical-align:top;padding-top:2mm}`
    +`@bottom-right{content:"page " counter(page) " of " counter(pages);${mb};vertical-align:top;padding-top:2mm}}`
    +`@page pvlist:first{@top-left{content:""}}`;
  document.title="JCRNJ05 "+L.slug+(sub?" "+sub:"")+(stamp?" "+stamp.replace(":",""):"");
}
// open a list. From the toolbar, a list that cannot be built yet (nothing typed in Search, no threshold) points at
// the missing input instead of opening; inside the view it opens with a line saying what is missing.
function showList(id){
  const L=LISTS[id];if(!L)return;
  if(!PV.open&&L.why&&L.why()){const el=document.getElementById(L.focus);if(el){el.focus();if(el.select)el.select();}return;}
  PV.list=id;PV.open=true;PV.off.clear();PV.koff.clear();document.body.classList.add("pvopen");renderList();document.getElementById('pv').scrollTop=0;}
function closeList(){PV.open=false;document.body.classList.remove("pvopen");document.title=PV.title0;}
const showEmptyList=()=>showList("empty"),closeEmptyList=closeList,renderEmptyList=renderList;
function pvOpt(){const $=x=>document.getElementById(x);PV.byLevel=$('pvLevel').checked;PV.perPage=$('pvBreak').checked;PV.size=$('pvSize').value;
  if(LISTS[PV.list].rank)PV.sort[PV.list]=$('pvSort').value==="rank"?"rank":"walk";
  try{localStorage.setItem("wmap.pv",JSON.stringify({byLevel:PV.byLevel,perPage:PV.perPage,size:PV.size,sort:PV.sort}));}catch(e){}
  renderList();}
for(const id of ["pvLevel","pvBreak","pvSize","pvSort"])document.getElementById(id).addEventListener("change",pvOpt);
// the threshold box in the bar is the toolbar's own input (cube %, units, SKUs per pallet), shown here as well
document.getElementById('pvParam').addEventListener("input",e=>{const L=LISTS[PV.list];if(!PV.open||!L.param)return;
  const src=document.getElementById(L.param.id);src.value=e.target.value;PV.stale=true;src.dispatchEvent(new Event("input"));if(PV.stale)renderList();});
addEventListener("keydown",e=>{if(e.key==="Escape"&&PV.open)closeList();});
addEventListener("beforeprint",()=>{const e=document.getElementById('pvNow');if(PV.open&&e)e.textContent=fmtDT(new Date());});
// the open list as a spreadsheet. Table lists: the rows as shown (blocks in floor order, the chosen order inside a
// block, only the ticked blocks / types), the full columns of the list, and a first column naming the aisle / zone
// (a summary list has no such column).
function pvCSV(){
  if(PV.list==="empty")return exportEmpty();
  const L=LISTS[PV.list];if(L.why&&L.why())return;
  const rows=[],recs=[];
  for(const s of listSecs()){if(!s.items.length||PV.off.has(s.key))continue;
    for(const r of s.items){recs.push(r);for(const x of L.rows(r))rows.push(L.flat?x:[s.name,...x]);}}
  if(L.foot&&recs.length)rows.push(L.foot(recs).row);
  downloadCSV(L.file(recs),L.flat?L.head:["Aisle_zone",...L.head],rows);}
// the same list as a spreadsheet, in the grid shape of the user's own sheet (2026-07-05): one column per aisle / zone,
// codes listed down each column in list order — now with a header row naming every column and one column per P zone
// (its BG level A first). Every aisle / zone gets its column; while some are un-ticked in the open print view, only
// the ticked ones are written.
function exportEmpty(){
  const part=PV.open&&PV.list==="empty"&&PV.off.size>0,secs=emptySections().filter(s=>part?s.items.length&&!PV.off.has(s.key):true);
  const mx=Math.max(0,...secs.map(s=>s.items.length)),rows=[];
  for(let i=0;i<mx;i++)rows.push(secs.map(s=>s.items[i]?s.items[i].c:""));
  downloadCSV("empty_locations.csv",secs.map(s=>s.name),rows);}
function areaBasis(c){return /^9\d\d-/.test(c)?"rack(vs pallet)":/^P\d/.test(c)?"carton(vs box)":/^L\d/.test(c)?"floor(vs 2m)":/^D\d/.test(c)?"dock(vs 20-pallet)":XZONE.has(c)?xName(XZONE.get(c))+"(no size model)":"other";}
const locQty=c=>LOC[c].reduce((x,it)=>x+it.qty,0);
// SKU -> {name,cust, locs:{loc:qty}} across all occupied locations
function skuLocs(){const m={};for(const c in LOC)for(const it of LOC[c]){const s=it.sku;
  m[s]=m[s]||{name:it.name,cust:it.cust,locs:{}};m[s].locs[c]=(m[s].locs[c]||0)+it.qty;}return m;}
// (2)+(3) merge plan: same-SKU rack pallets consolidated to fewest pallets (perfect-nest upper bound)
function mergePlan(){const m=skuLocs(),plan=[];
  for(const s in m){const rl=Object.keys(m[s].locs).filter(l=>/^9\d\d-/.test(l));
    if(rl.length<2)continue;
    const totCube=rl.reduce((x,l)=>x+(D.cube[l]||0),0),minP=Math.max(1,Math.ceil(totCube)),freed=rl.length-minP;
    if(freed>=1)plan.push({sku:s,name:m[s].name,cust:m[s].cust,locs:rl,n:rl.length,
      qty:rl.reduce((x,l)=>x+m[s].locs[l],0),totCube,minP,freed});}
  plan.sort((a,b)=>b.freed-a.freed||a.totCube-b.totCube);return plan;}
// (3) slots-freed projection, shown in the side panel (no download needed)
function showMergeSummary(){const plan=mergePlan(),totalFreed=plan.reduce((x,p)=>x+p.freed,0);
  const byA={};for(const p of plan){const a=p.locs[0].slice(0,3);byA[a]=(byA[a]||0)+p.freed;}
  const aisles=Object.keys(byA).sort((x,y)=>byA[y]-byA[x]);
  const racks=Object.keys(LOC).filter(k=>/^9\d\d-/.test(k)).length;
  let h=`<div class="det"><h2>Slots-freed estimate</h2>`;
  h+=`<div class="sub">Same-SKU rack pallets consolidated to the fewest pallets that hold the cube (perfect-nest upper bound).</div>`;
  h+=`<div class="slot"><span class="qty">${totalFreed}</span> rack pallet positions freeable <span class="meta">(${(100*totalFreed/racks).toFixed(1)}% of ${racks.toLocaleString()} occupied rack slots)</span></div>`;
  h+=`<div class="slot"><span class="qty">${plan.length}</span> SKUs split across 2+ rack pallets</div>`;
  h+=`<div class="slot m"><span class="tag">freed by aisle</span>`;
  for(const a of aisles)h+=`<div class="meta">${a} — ${byA[a]} slot(s)</div>`;
  h+=`</div><div class="slot m"><span class="tag">top SKUs by slots freed</span>`;
  for(const p of plan.slice(0,12))h+=`<div class="meta">${esc(p.sku)} — frees ${p.freed} (${p.n}→${p.minP} pallets, ${Math.round(p.totCube*100)}% total cube)</div>`;
  h+=`</div><div class="sub">Upper bound — real merges limited by per-case packing, weight & customer mixing. Use “Merge plan” export for the line-by-line list.</div></div>`;
  document.getElementById('side').innerHTML=h;}
// ===== Rack space-recovery rule (move tiny rack SKUs to P; merge same-SKU pallets) =====
const BOX_IN=[30,38,60].map(c=>c/2.54), BOX_VOL=0.60*0.38*0.30, PALLET_M3=1.2*1.0*1.6, IN3_M3=Math.pow(0.0254,3); // box 60×38×30 cm → in; vol 0.0684 m³
function fitsBox(d){if(!d||!d.l||!d.w||!d.h)return null;const s=[d.l,d.w,d.h].sort((a,b)=>a-b);
  return s[0]<=BOX_IN[0]&&s[1]<=BOX_IN[1]&&s[2]<=BOX_IN[2];}
function rackRecovery(){const m=skuLocs(),out=[];
  for(const s in m){
    const rl=Object.keys(m[s].locs).filter(l=>/^9\d\d-/.test(l));
    if(!rl.length)continue;
    const d=D.dims[s],fb=fitsBox(d),uv=(d&&d.l)?d.l*d.w*d.h*IN3_M3:null;
    const totQty=rl.reduce((x,l)=>x+m[s].locs[l],0);
    const totVol=uv!=null?uv*totQty:null;
    const n=rl.length,sole=rl.filter(l=>LOC[l].length===1).length;
    const cube=totVol!=null?totVol/PALLET_M3:null;
    const boxes=totVol!=null?Math.max(1,Math.ceil(totVol/BOX_VOL)):null;
    let action,freed=0,target=null,pr;
    if(uv==null){action="NO_DIMS";pr=5;}
    else if(fb&&boxes<=3){action="MOVE_TO_P";freed=sole;pr=0;}            // Rule A (+ multi-loc generalization); ≤3 boxes of 60×38×30
    else if(n>=2){target=Math.max(1,Math.ceil(cube));freed=Math.max(0,Math.min(n-target,sole)); // Rule B
      action="MERGE→"+target+" pallet"+(target>1?"s":"");pr=target===1?1:2;}
    else if(cube!=null&&cube<=0.5){action="CROSS_SKU_MERGE?";pr=3;}       // single half-empty pallet
    else {action="KEEP";pr=4;}
    out.push({sku:s,name:m[s].name,cust:m[s].cust,ql:m[s].locs,locs:rl,n,sole,shared:n-sole,
      totQty,uv,totVol,cube,boxes,fb,action,freed,pr});}
  out.sort((a,b)=>a.pr-b.pr||b.freed-a.freed||(a.cube??9)-(b.cube??9));return out;}
// ===== Cross-SKU pairing: pack different SKUs (each alone on an under-filled pallet) onto fewer pallets =====
// candidates = SKU on exactly ONE rack pallet, sole occupant, not P-bound, under-filled
function crossItems(){const m=skuLocs(),items=[];
  for(const s in m){const rl=Object.keys(m[s].locs).filter(l=>/^9\d\d-/.test(l));
    if(rl.length!==1)continue;const loc=rl[0];if(LOC[loc].length!==1)continue;
    const d=D.dims[s],uv=(d&&d.l)?d.l*d.w*d.h*IN3_M3:null;if(uv==null)continue;
    const vol=uv*m[s].locs[loc],cube=vol/PALLET_M3;
    if(fitsBox(d)&&Math.ceil(vol/BOX_VOL)<=3)continue;   // tiny → those go to P (≤3 boxes), not here
    if(cube<=0||cube>=0.95)continue;                     // under-filled only
    items.push({sku:s,name:m[s].name,cust:m[s].cust,loc,aisle:loc.slice(0,3),qty:m[s].locs[loc],cube});}
  return items;}
// First-Fit-Decreasing, cap = max combined cube, maxN = max SKUs per pallet, same-aisle bins tried first
function crossMerge(maxN,cap){
  const its=crossItems().sort((a,b)=>b.cube-a.cube),bins=[];
  for(const it of its){
    let b=bins.find(x=>x.aisle===it.aisle&&x.items.length<maxN&&x.sum+it.cube<=cap)
         ||bins.find(x=>x.items.length<maxN&&x.sum+it.cube<=cap);
    if(b){b.items.push(it);b.sum+=it.cube;}else bins.push({aisle:it.aisle,sum:it.cube,items:[it]});}
  const merged=bins.filter(b=>b.items.length>=2);
  for(const b of merged){b.items.sort((x,y)=>y.cube-x.cube);b.keeper=b.items[0];   // keeper = fullest (least to move)
    b.sameAisle=b.items.every(i=>i.aisle===b.items[0].aisle);}
  merged.sort((a,b)=>b.items.length-a.items.length||b.sum-a.sum);return merged;}
function maxPer(){return Math.max(2,parseInt((document.getElementById('maxPer')||{}).value)||3);}
// currently-empty P pick-faces (derived grid cells with no stock), in zone/row/position order
function emptyPslots(){const out=[];for(const z in D.pGrid)for(const [row,cells,irr] of D.pGrid[z]){if(irr)continue;
  for(const c of cells)if(!LOC[c])out.push(c);}return out;}
// names that suggest bulky/long goods whose packed WMS dims understate real size → picker verifies before boxing
const BULKY=/软管|水管|气管|油管|风管|管材|锯|梯子|爬梯|人字梯|伸缩梯|折叠梯|拐杖|手杖|拖把|扫把|地毯|地垫|爬行垫|瑜伽垫|落地灯|落地扇|球拍|船桨|画布|背景布|横幅|窗帘|圣诞树|增高桌|折叠桌|餐桌|课桌|桌子|晾衣|三脚架|穿衣镜|全身镜|伸缩杆|延长杆|高枝|雨伞|遮阳伞|帐篷|泳圈|浮板|滑板|围栏|栅栏/;
// ===== the lists (see "printable lists" above) =====
// title / zh / slug (PDF file name) / unit [one, many] · build() -> rows {loc, rank?, kind?, …}: loc files the row
// under an aisle / zone and gives its place in walk order, rank is the list's own order · cols [header, width, class]
// and lines(row) -> printed lines · head + rows(row) -> the CSV, same columns as the downloads always had ·
// optional: rank (label of the ranked order) · kinds [[key, label]] (row types that can be left out) · param (the
// toolbar input the list depends on) · sub() · why() / focus (cannot be built yet) · totals() · tally() · note ·
// flat {title, hint} (a summary: one block, no aisle / zone column) with bands (a row of column-group names) and foot()
const TH=()=>parseFloat(document.getElementById('cubeThresh').value),QTH=()=>parseInt(document.getElementById('qtyThresh').value);
// The free P pick-faces handed out to the →P SKUs in the order of the by-SKU plan (easiest first; 1 pick-face = 1 box).
// -> Map sku -> {dest, wait}: wait = no pick-face left, so the move has to wait for the next wave.
const P_WAIT="P — no free pick-face yet (next wave)";
function pAssign(rr){const pq=emptyPslots(),out=new Map();let pi=0;
  for(const r of rr||rackRecovery()){if(r.action!=="MOVE_TO_P")continue;
    let dest=P_WAIT,wait=true;
    if(pi<pq.length){const take=Math.min(r.boxes||1,pq.length-pi);
      dest=pq.slice(pi,pi+take).join(" + ");pi+=take;wait=false;
      if(take<(r.boxes||1))dest+=` (+${(r.boxes||1)-take} box short)`;}
    out.set(r.sku,{dest,wait});}
  return out;}
// Same SKU alone in 2 or more P pick-faces whose whole quantity would fit in fewer boxes (60 × 38 × 30 cm each).
// per = whole units that fit one box by cube. Left out: pick-faces shared with another SKU, SKUs with no size and
// SKUs whose unit does not fit the box at all. keep = the fullest pick-faces, which stay; move = the ones to bring in.
function pMergePlan(){const m=skuLocs(),plan=[];
  for(const s in m){const d=D.dims[s];if(!fitsBox(d))continue;
    const ql=m[s].locs,pl=Object.keys(ql).filter(l=>/^P\d/.test(l)&&LOC[l].length===1);
    if(pl.length<2)continue;
    const uf=d.l*d.w*d.h*IN3_M3/BOX_VOL,per=Math.max(1,Math.floor(1/uf+1e-9)),qty=pl.reduce((x,l)=>x+ql[l],0);
    const minP=Math.ceil(qty/per),freed=pl.length-minP;
    if(freed<1)continue;
    pl.sort((x,y)=>ql[y]-ql[x]||(natKey(x)<natKey(y)?-1:1));
    plan.push({sku:s,name:m[s].name,cust:m[s].cust,ql,per,keep:pl.slice(0,minP),move:pl.slice(minP).reverse(),n:pl.length,minP,freed,tot:uf*qty,qty});}
  plan.sort((a,b)=>b.freed-a.freed||a.tot-b.tot||(a.sku<b.sku?-1:1));return plan;}
const areaName=c=>/^9\d\d-/.test(c)?"rack":/^P\d/.test(c)?"carton":/^L\d/.test(c)?"floor":/^D\d/.test(c)?"dock":XZONE.has(c)?xName(XZONE.get(c)):"other";
const nLines=its=>its.reduce((n,r)=>n+r.items.length,0),sumOf=(its,f)=>its.reduce((n,r)=>n+f(r),0);
const linesTally=its=>{const n=nLines(its);return n===its.length?"":n.toLocaleString()+" SKU lines";};
const cNm=name=>`<span title="${escA(name)}">${esc(name)}</span>`;
const cName=it=>(it.prop&&it.prop!=="正品"?`<b class="tg">${esc(it.prop)}</b> `:"")+cNm(it.name);
const cLocs=(locs,val,main)=>locs.map(l=>`<span class="lq">${l===main?"<b>"+esc(l)+"</b>":esc(l)} <i>${val(l)}</i></span>`).join("");
const cBox=`<i></i>`;                             // a box to tick on paper
const actLabel=a=>a==="MOVE_TO_P"?"→ P":a==="KEEP"?"keep":a==="NO_DIMS"?"no size":a==="CROSS_SKU_MERGE?"?"cross-SKU?":a.replace("MERGE→","merge → ").replace(/ pallets?/,"");
const C_LOC=["Location","14.5ch","m"],C_SKU=["SKU","21%","m w"],C_SKU20=["SKU","20%","m w"],C_NAME=["Name","","t"],C_QTY=["Qty","7ch","r"],C_QTY6=["Qty","6ch","r"],C_CUST=["Customer","17.5%","t"];
const LISTS={
 empty:{title:"Empty locations",zh:"空库位",slug:"empty locations",unit:["empty location","empty locations"]},
 occ:{title:"Occupied locations",zh:"有货库位",slug:"occupied locations",unit:["location","locations"],
  note:"Every location that holds stock, with each SKU in it, in walk order. The SKU sizes (L × W × H, weight) are in the CSV.",
  build(){const o=[];for(const c in LOC)o.push({loc:c,items:LOC[c]});return o;},
  cols:[C_LOC,C_SKU,C_NAME,C_QTY,C_CUST],
  lines:r=>r.items.map((it,i)=>[i?"":esc(r.loc),esc(it.sku),cName(it),fmtN(it.qty),esc(it.cust)]),
  totals:its=>[["SKU lines",nLines(its)]],tally:linesTally,
  file:()=>"occupied_locations.csv",head:["Location","SKU","Name","Qty","Customer","Property",...SKUCOLS],
  rows:r=>r.items.map(it=>[r.loc,it.sku,it.name,it.qty,it.cust,it.prop,...dimOf(it.sku)])},
 multi:{title:"Multi-SKU locations",zh:"混放库位",slug:"multi-SKU locations",unit:["location","locations"],rank:"most SKUs first",
  note:"Locations that hold 2 or more different SKUs.",
  build(){const o=[];for(const c in LOC)if(LOC[c].length>1)o.push({loc:c,items:LOC[c],nk0:natKey(c)});
    [...o].sort((x,y)=>y.items.length-x.items.length||(x.nk0<y.nk0?-1:1)).forEach((r,i)=>r.rank=i);return o;},
  cols:[C_LOC,["SKUs","5ch","r"],C_SKU,C_NAME,C_QTY,C_CUST],
  lines:r=>r.items.map((it,i)=>[i?"":esc(r.loc),i?"":r.items.length,esc(it.sku),cName(it),fmtN(it.qty),esc(it.cust)]),
  totals:its=>[["SKU lines",nLines(its)]],tally:linesTally,
  file:()=>"multi_sku_slots.csv",head:["Location","SKUs_in_slot","SKU","Name","Qty","Customer","Property",...SKUCOLS],
  rows:r=>r.items.map(it=>[r.loc,r.items.length,it.sku,it.name,it.qty,it.cust,it.prop,...dimOf(it.sku)])},
 hits:{title:"Search results",zh:"搜索结果",slug:"search results",unit:["location","locations"],
  q:()=>document.getElementById('q').value.trim(),
  sub(){const q=this.q();return "“"+(q.length>40?q.slice(0,40)+"…":q)+"”";},
  why:()=>HITS.size?"":"Nothing to list yet — type a SKU or a product name in the Search box on the map, then open this list.",focus:"q",
  note:"Every location holding a SKU whose code or name contains the search text. The matching lines are in bold; any other SKU in the same location is listed with them.",
  build(){const o=[];for(const c of HITS)if(LOC[c])o.push({loc:c,items:LOC[c]});return o;},
  cols:[C_LOC,C_SKU,C_NAME,C_QTY,C_CUST],
  lines(r){const q=this.q().toLowerCase(),hit=it=>!!q&&(it.sku.toLowerCase().includes(q)||(it.name||"").toLowerCase().includes(q));
    return r.items.map((it,i)=>{const b=hit(it),w=x=>b?"<b>"+x+"</b>":x;return [i?"":esc(r.loc),w(esc(it.sku)),w(cName(it)),w(fmtN(it.qty)),esc(it.cust)];});},
  totals:its=>[["SKU lines",nLines(its)]],tally:linesTally,
  file:()=>"search_results.csv",head:["Location","SKU","Name","Qty","Customer","Property",...SKUCOLS],
  rows:r=>r.items.map(it=>[r.loc,it.sku,it.name,it.qty,it.cust,it.prop,...dimOf(it.sku)])},
 cube:{title:"Cube fill %",zh:"容积占用率",slug:"cube fill",unit:["location","locations"],rank:"fullest first",grid:true,
  note:"Gross volume of the stock against its slot: a rack slot = one pallet 1.2 × 1.0 × 1.6 m · P = one box 60 × 38 × 30 cm · L = a 2 m stack · a dock = a 20-pallet line. Over 100 % (bold) usually means the size on file is per case, not per unit; 0 % can mean no size on file. Zones without a size model (BG, Storage, Wall, office, temporary) are not listed.",
  build(){const o=[];for(const c in D.cube)o.push({loc:c,pct:(D.cube[c]*100).toFixed(0),n:LOC[c]?LOC[c].length:0});
    [...o].sort((x,y)=>y.pct-x.pct).forEach((r,i)=>r.rank=i);return o;},
  cell:r=>[r.loc,r.pct+"%",+r.pct>=100],
  file:()=>"cube_fill.csv",head:["Location","Area_basis","CubeFill_pct","SKUs_in_slot"],rows:r=>[[r.loc,areaBasis(r.loc),r.pct,r.n]]},
 lowcube:{title:"Under-filled locations",zh:"低容积库位",slug:"under-filled locations",unit:["location","locations"],rank:"easiest first",
  param:{id:"cubeThresh",pre:"below",post:"% full"},sub:()=>`below ${TH()}% full`,why:()=>isNaN(TH())?"Enter a fill threshold (%) first.":"",focus:"cubeThresh",
  note:"Occupied locations filled below the threshold, by cube — the stock's gross volume against its slot: a rack slot = one pallet 1.2 × 1.0 × 1.6 m · P = one box 60 × 38 × 30 cm · L = a 2 m stack · a dock = a 20-pallet line. 0 % can mean no size on file (🖨 No-size SKUs lists those). Ease # ranks the whole warehouse — 1 is the quickest win: fewest SKUs in the location, then lowest fill, then smallest quantity.",
  build(){const frac=TH()/100;
    return Object.keys(D.cube).filter(c=>LOC[c]&&D.cube[c]<frac).sort((a,b)=>(LOC[a].length-LOC[b].length)||(D.cube[a]-D.cube[b])||(locQty(a)-locQty(b)))
      .map((c,i)=>({loc:c,rank:i,pct:(D.cube[c]*100).toFixed(0),q:locQty(c),items:LOC[c]}));},
  cols:[["Ease #","7ch","r"],C_LOC,["Fill","6ch","r"],C_SKU,C_NAME,C_QTY,C_CUST],
  lines:r=>r.items.map((it,i)=>[i?"":(r.rank+1).toLocaleString(),i?"":esc(r.loc),i?"":r.pct+"%",esc(it.sku),cName(it),fmtN(it.qty),esc(it.cust)]),
  totals:its=>[["SKU lines",nLines(its)]],tally:linesTally,
  file:()=>`merge_candidates_under_${TH()}pct.csv`,
  head:["EaseRank","Location","Area_basis","CubeFill_pct","SKUs_in_loc","LocTotalQty","SKU","Name","QtyHere","Customer",...SKUCOLS],
  rows:r=>r.items.map(it=>[r.rank+1,r.loc,areaBasis(r.loc),r.pct,r.items.length,r.q,it.sku,it.name,it.qty,it.cust,...dimOf(it.sku)])},
 lowstock:{title:"Low-stock locations",zh:"低库存库位",slug:"low-stock locations",unit:["location","locations"],rank:"lowest quantity first",
  param:{id:"qtyThresh",pre:"under",post:"units"},sub:()=>`under ${QTH()} units`,why:()=>isNaN(QTH())?"Enter a quantity threshold first.":"",focus:"qtyThresh",
  note:"Occupied locations whose total quantity — all SKUs in the location together — is below the threshold, in every zone. “Loc total” is filled in where a location holds more than one SKU.",
  build(){const th=QTH();
    return Object.keys(LOC).filter(c=>locQty(c)<th).sort((a,b)=>locQty(a)-locQty(b)||(a<b?-1:1)).map((c,i)=>({loc:c,rank:i,q:locQty(c),items:LOC[c]}));},
  cols:[C_LOC,C_SKU,C_NAME,C_QTY,["Loc total","8ch","r"],C_CUST,["Fill","6ch","r"]],
  lines:r=>{const f=cubePct(r.loc);return r.items.map((it,i)=>[i?"":esc(r.loc),esc(it.sku),cName(it),fmtN(it.qty),i||r.items.length<2?"":fmtN(r.q),esc(it.cust),i||f===""?"":f+"%"]);},
  totals:its=>[["SKU lines",nLines(its)]],tally:linesTally,
  file:()=>`low_stock_under_${QTH()}u.csv`,head:["Location","Area","LocTotalQty","SKUs_in_loc","SKU","Name","QtyHere","Customer","CubeFill_pct"],
  rows:r=>r.items.map(it=>[r.loc,areaName(r.loc),r.q,r.items.length,it.sku,it.name,it.qty,it.cust,cubePct(r.loc)])},
 // ONE combined picker-ready list: every recommended move / merge with explicit From → To
 action:{title:"Action list",zh:"移库 / 合并清单",slug:"action list",unit:["move","moves"],
  kinds:[["P","→ P, pick-face assigned"],["PW","→ P, waiting for a pick-face"],["SAME","same-SKU merge"],["MIX","cross-SKU merge"]],
  note:()=>`Every recommended move, filed under the aisle of the FROM location and listed in walk order — tick the box when it is done. →P = a small SKU into new-P pick-faces (boxes of 60 × 38 × 30 cm). The free pick-faces go to the easiest SKUs first; the others read “next wave” until P has room · “bulky?” = the name suggests long or bulky goods, check before boxing · same = onto another pallet of the same SKU · mix = onto a pallet of a different SKU (up to ${maxPer()} SKUs per pallet, set in the toolbar; the note names the SKU already there and the fill after the move). “shared slot” = other SKUs stay in the FROM location, so it is not freed.`,
  build(){const m=skuLocs(),rows=[];
    const ucube=(s,loc)=>{const d=D.dims[s];return(d&&d.l)?d.l*d.w*d.h*IN3_M3*m[s].locs[loc]/PALLET_M3:0;};
    const rr=rackRecovery(),pa=pAssign(rr);   // free P pick-faces go to the easiest SKUs first
    for(const r of rr){
      if(r.action==="MOVE_TO_P"){
        const {dest,wait}=pa.get(r.sku);
        const wt=D.dims[r.sku]&&D.dims[r.sku].wt,boxW=wt!=null?wt*r.totQty/(r.boxes||1):null;
        const heavy=boxW!=null&&boxW>50?`; ⚠ heavy ≈${Math.round(boxW/KG_LB)} kg/box`:"",bulky=BULKY.test(r.name||"")?"; ⚠ bulky? verify":"";
        for(const loc of r.locs)rows.push({kind:wait?"PW":"P",act:"MOVE_TO_P",sku:r.sku,name:r.name,cust:r.cust,qty:r.ql[loc],loc,to:dest,
          cube:(ucube(r.sku,loc)*100).toFixed(0),note:r.boxes+" box"+(r.boxes>1?"es":"")+heavy+bulky+(LOC[loc].length>1?"; shared slot — won't fully free":"")});
      }else if(r.action.indexOf("MERGE→")===0){           // same-SKU: pack its locations, keep fullest, move rest in
        const locs=r.locs.map(l=>({loc:l,c:ucube(r.sku,l)})).sort((x,y)=>y.c-x.c),bins=[];
        for(const it of locs){let b=bins.find(x=>x.sum+it.c<=1.0);if(b){b.sum+=it.c;b.locs.push(it.loc);}else bins.push({sum:it.c,locs:[it.loc]});}
        for(const b of bins){const keep=b.locs[0];
          for(const loc of b.locs.slice(1))rows.push({kind:"SAME",act:"MERGE_SAME_SKU",sku:r.sku,name:r.name,cust:r.cust,qty:r.ql[loc],loc,to:keep,
            cube:(ucube(r.sku,loc)*100).toFixed(0),note:LOC[loc].length>1?"shared slot — won't fully free":"same SKU → "+keep});}
      }
    }
    for(const b of crossMerge(maxPer(),0.95))for(const it of b.items){if(it===b.keeper)continue;
      rows.push({kind:"MIX",act:"MERGE_CROSS_SKU",sku:it.sku,name:it.name,cust:it.cust,qty:it.qty,loc:it.loc,to:b.keeper.loc,cube:(it.cube*100).toFixed(0),
        note:"onto "+b.keeper.sku+" — combined "+Math.round(b.sum*100)+"%"+(LOC[it.loc].length>1?"; shared slot":"")});}
    rows.sort((x,y)=>x.loc<y.loc?-1:x.loc>y.loc?1:0);          // walk order by From location
    rows.forEach((r,i)=>r.rank=i);return rows;},
  cols:[["","3ch","cb"],["From","14.5ch","m"],C_QTY6,C_SKU20,C_NAME,["","5ch","k"],["To","13%","m w"],["Note","19%","n"]],
  lines:r=>[[cBox,esc(r.loc),fmtN(r.qty),esc(r.sku),cNm(r.name),{MOVE_TO_P:"→P",MERGE_SAME_SKU:"same",MERGE_CROSS_SKU:"mix"}[r.act],
    esc(r.to.replace(P_WAIT,"next wave")).replace(/ \+ /g,"<br>"),
    esc(r.note.indexOf("same SKU → ")===0?"":r.note.replace(/shared slot — won't fully free/,"shared slot").replace(" — combined "," · ").replace(/; /g," · "))]],
  file:()=>"action_list_move_and_merge.csv",head:["Action","SKU","Name","Customer","Qty","FromLocation","ToLocation","SKUcube_pct","Note"],
  rows:r=>[[r.act,r.sku,r.name,r.cust,r.qty,r.loc,r.to,r.cube,r.note]]},
 // Focused list: SKUs whose ONLY location is one rack slot AND are small enough for new P (Rule A, single-location only)
 movep:{title:"Move to P — single-location SKUs",zh:"移入P区",slug:"move to P single-location SKUs",unit:["SKU","SKUs"],
  kinds:[["P","pick-face assigned"],["PW","waiting for a pick-face"]],
  note:"SKUs whose ONLY location is one rack slot and that are small enough for new P: one unit fits a 60 × 38 × 30 cm box and the whole quantity needs at most 3 boxes. In walk order — tick the box when it is moved. To = the free pick-face(s) the Action list gives the SKU (the free pick-faces go to the easiest SKUs first); “next wave” = none left for it yet. Review: “bulky?” = the name suggests long or bulky goods, check before boxing · “heavy” = estimated box weight over 22.7 kg (50 lb) · “shared” = other SKUs stay on the pallet, so the slot is not freed.",
  build(){const m=skuLocs(),o=[],pa=pAssign();
    for(const s in m){const all=Object.keys(m[s].locs),rack=all.filter(l=>/^9\d\d-/.test(l));
      if(all.length!==1||rack.length!==1)continue;          // exactly one location, and it's a rack slot
      const d=D.dims[s];if(!d||!d.l)continue;
      const loc=all[0],qty=m[s].locs[loc],uv=d.l*d.w*d.h*IN3_M3,boxes=Math.max(1,Math.ceil(uv*qty/BOX_VOL));
      if(!(fitsBox(d)&&boxes<=3))continue;                   // small: fits a 60×38×30 box and ≤3 boxes total
      const flags=[];
      if(BULKY.test(m[s].name||""))flags.push("⚠ bulky? verify");
      if(d.wt!=null&&d.wt*qty/boxes>50)flags.push(`⚠ heavy ≈${Math.round(d.wt*qty/boxes/KG_LB)} kg/box`);
      const a=pa.get(s)||{dest:P_WAIT,wait:true};
      o.push({loc,sku:s,name:m[s].name,cust:m[s].cust,qty,boxes,d,cube:Math.round(uv*qty/PALLET_M3*100),sole:LOC[loc].length===1,flags,to:a.dest,kind:a.wait?"PW":"P"});}
    o.sort((a,b)=>a.loc<b.loc?-1:a.loc>b.loc?1:0);            // walk order by rack location
    o.forEach((r,i)=>r.rank=i);return o;},
  cols:[["","3ch","cb"],["Rack location","14.5ch","m"],C_QTY6,C_SKU20,C_NAME,["Boxes","6ch","r"],["L × W × H cm","16ch","r"],["To","10.5ch","m w"],["Review","13%","n"]],
  lines:r=>[[cBox,esc(r.loc),fmtN(r.qty),esc(r.sku),cNm(r.name),r.boxes,[r.d.l,r.d.w,r.d.h].map(v=>Math.round(v*25.4)/10).join(" × "),
    esc(r.to.replace(P_WAIT,"next wave")).replace(/ \+ /g,"<br>"),esc([...r.flags.map(f=>f.replace("⚠ bulky? verify","⚠ bulky?")),...(r.sole?[]:["shared"])].join(" · "))]],
  totals:its=>[["boxes",sumOf(its,r=>r.boxes)]],
  file:()=>"move_to_P_single_loc.csv",
  head:["RackLocation","SKU","Name","Customer","Qty","BoxesNeeded","L_cm","W_cm","H_cm","CubeFill_pct","SoleOnPallet","MoveTo","Review"],
  rows:r=>[[r.loc,r.sku,r.name,r.cust,r.qty,r.boxes,toCm(r.d.l),toCm(r.d.w),toCm(r.d.h),r.cube,r.sole?"yes":"no",r.to,r.flags.join("; ")]]},
 bysku:{title:"By-SKU plan",zh:"按SKU方案",slug:"by-SKU plan",unit:["SKU","SKUs"],rank:"by priority (action, then most slots freed)",
  kinds:[["MOVE_TO_P","move to P"],["MERGE","same-SKU merge"],["CROSS","cross-SKU candidate"],["KEEP","keep"],["NO_DIMS","no size on file"]],
  note:"One line per SKU stored in the racks, with what the rules recommend for it and the rack slots that would free. Each SKU is filed under the aisle of its fullest pallet (bold); “Locations” lists every rack location of the SKU with the quantity there, lowest fill first.",
  build(){return rackRecovery().map((r,i)=>{r.locs.sort((x,y)=>(D.cube[x]||0)-(D.cube[y]||0));
    return {loc:mainLoc(r.locs,l=>D.cube[l]||0),rank:i,kind:r.action.indexOf("MERGE→")===0?"MERGE":r.action==="CROSS_SKU_MERGE?"?"CROSS":r.action,r};});},
  cols:[C_SKU20,C_NAME,["Action","11ch",""],["Frees","6ch","r"],C_QTY,["Cube","6ch","r"],["Locations (qty)","32%","m w"]],
  lines:({r,loc})=>[[esc(r.sku),cNm(r.name),esc(actLabel(r.action)),r.freed||"",fmtN(r.totQty),r.cube!=null?(r.cube*100).toFixed(0)+"%":"",cLocs(r.locs,l=>fmtN(r.ql[l]),loc)]],
  totals:its=>[["rack slots freed (estimate)",sumOf(its,x=>x.r.freed)]],
  file:its=>"rack_recovery_plan_"+sumOf(its,x=>x.r.freed)+"slots.csv",
  head:["SKU","Name","Customer","Action","RackLocs","SoleSlots","SharedSlots","TotalQty","UnitVol_m3","TotalVol_m3","SKUcube_pct_vs_pallet","BoxesNeeded","FitsBox","EstSlotsFreed","Locations(qty)"],
  rows:({r})=>[[r.sku,r.name,r.cust,r.action,r.n,r.sole,r.shared,r.totQty,r.uv!=null?r.uv.toFixed(5):"",r.totVol!=null?r.totVol.toFixed(4):"",
    r.cube!=null?(r.cube*100).toFixed(0):"",r.boxes??"",r.fb==null?"?":(r.fb?"yes":"no"),r.freed,r.locs.map(l=>l+"("+r.ql[l]+")").join(" + ")]]},
 merge:{title:"Same-SKU merge plan",zh:"同SKU合并",slug:"same-SKU merge plan",unit:["SKU","SKUs"],rank:"most slots freed first",
  kinds:[["MERGE","merge on pallets"],["P","going to P instead"],["PW","small enough for P, waiting for a pick-face"],["NOSIZE","no size on file"]],
  note:"SKUs sitting on 2 or more rack pallets that would fit on fewer — a best case by cube; real merges are limited by case packing and weight. Each SKU is filed under the aisle of its fullest pallet (bold), the one that stays; the pallets to bring to it are listed lowest fill first. Tick the box when the SKU is done. Marked →P = small enough for P and a pick-face is free, so the Action list sends it there instead · P wait = small enough for P but no pick-face is free yet: merging its pallets meanwhile still frees rack slots · size? = no size on file, so its fill reads 0 % and “→ 1” is only a guess.",
  build(){const rr=rackRecovery(),act=new Map(rr.map(r=>[r.sku,r.action])),pa=pAssign(rr);
    return mergePlan().map((p,i)=>{p.locs.sort((x,y)=>(D.cube[x]||0)-(D.cube[y]||0));const a=act.get(p.sku);
      return {loc:mainLoc(p.locs,l=>D.cube[l]||0),rank:i,kind:a==="MOVE_TO_P"?(pa.get(p.sku).wait?"PW":"P"):a==="NO_DIMS"?"NOSIZE":"MERGE",p};});},
  cols:[["","3ch","cb"],C_SKU20,C_NAME,["","6.5ch","k"],["Pallets","8ch","r"],["Frees","6ch","r"],C_QTY,["Cube","6ch","r"],["Locations (fill %)","32%","m w"]],
  lines:({p,loc,kind})=>[[cBox,esc(p.sku),cNm(p.name),kind==="P"?"→P":kind==="PW"?"P wait":kind==="NOSIZE"?"size?":"",p.n+" → "+p.minP,p.freed,fmtN(p.qty),(p.totCube*100).toFixed(0)+"%",
    cLocs(p.locs,l=>Math.round((D.cube[l]||0)*100)+"%",loc)]],
  totals:its=>[["pallet positions freed",sumOf(its,x=>x.p.freed)]],
  file:its=>`merge_plan_${sumOf(its,x=>x.p.freed)}slots_freed.csv`,
  head:["SKU","Name","Customer","CurrentLocs","TotalQty","TotalCube_pct","MinPalletsNeeded","SlotsFreed","Locations(cube%)"],
  rows:({p})=>[[p.sku,p.name,p.cust,p.n,p.qty,(p.totCube*100).toFixed(0),p.minP,p.freed,p.locs.map(l=>`${l}(${Math.round((D.cube[l]||0)*100)}%)`).join(" + ")]]},
 cross:{title:"Cross-SKU merge",zh:"跨SKU拼托",slug:"cross-SKU merge",unit:["pallet","pallets"],rank:"most slots freed first",
  param:{id:"maxPer",pre:"up to",post:"SKUs per pallet"},sub:()=>`up to ${maxPer()} SKUs per pallet`,
  note:"Different SKUs, each alone on an under-filled rack pallet, packed together onto one pallet (combined cube up to 95 %). Each group is filed under the aisle of the pallet that stays — the KEEP line, the fullest of the group, with the combined fill in the last column. The MOVE lines are the pallets to bring to it; each one frees a rack slot — tick it when done.",
  build(){return crossMerge(maxPer(),0.95).map((b,i)=>({loc:b.keeper.loc,rank:i,b}));},
  cols:[["","3ch","cb"],["","6ch","k"],C_LOC,C_SKU20,C_NAME,C_QTY6,["Cube","6ch","r"],C_CUST,["Combined","9ch","r"]],
  lines:({b})=>b.items.map(it=>{const k=it===b.keeper;
    return [k?"":cBox,k?"KEEP":"MOVE",k?"<b>"+esc(it.loc)+"</b>":esc(it.loc),esc(it.sku),cNm(it.name),fmtN(it.qty),(it.cube*100).toFixed(0)+"%",esc(it.cust),k?(b.sum*100).toFixed(0)+"%":""];}),
  totals:its=>[["rack slots freed",sumOf(its,x=>x.b.items.length-1)],["SKUs",sumOf(its,x=>x.b.items.length)]],
  tally:its=>"frees "+sumOf(its,x=>x.b.items.length-1).toLocaleString(),
  file:its=>`cross_sku_pairs_${sumOf(its,x=>x.b.items.length-1)}slots.csv`,
  head:["Group","SKUsInGroup","SlotsFreed","CombinedCube_pct","SameAisle","Role","SKU","Name","Customer","Cube_pct","Qty","FromLocation","ToLocation"],
  rows:({b,rank})=>b.items.map(it=>[rank+1,b.items.length,b.items.length-1,(b.sum*100).toFixed(0),b.sameAisle?"yes":"no",it===b.keeper?"KEEP (target)":"MOVE",
    it.sku,it.name,it.cust,(it.cube*100).toFixed(0),it.qty,it.loc,b.keeper.loc])},
 // the SKUs no rule can judge: a worksheet for measuring them
 nosize:{title:"SKUs with no size on file",zh:"无尺寸SKU",slug:"SKUs with no size",unit:["SKU","SKUs"],rank:"most rack locations first",
  kinds:[["BLANK","blank in the WMS — measure and enter"],["ABSENT","not in the product file — newer SKU"],["UNKNOWN","no size known here — product file not loaded"]],
  note:()=>"SKUs in stock with no L × W × H on file. Cube fill and every consolidation rule skip them, so their pallets are never offered for a move or a merge. Each SKU is filed under the aisle / zone of the location holding most of its units (“Where”); write the measured size of ONE unit in the boxes — in "+wmsUnit().join(" and ")+", the units "+(D.prod||"the product file")+" uses — and enter it in the WMS."
    +(D.absent?" “Not in the product file” = the SKU is newer than "+(D.prod||"the product file")+" — a fresh WMS_PRODUCT export may already have its size, so check that before measuring.":" This inventory was loaded without its WMS_PRODUCT file, so the sizes are the ones this page had seen before: a SKU listed here may simply be newer than those — load the product file as well (⟳ Load newest reads both) before measuring anything."),
  build(){const m=skuLocs(),ab=D.absent?new Set(D.absent):null,o=[];
    for(const s in m){const d=D.dims[s];if(d&&d.l)continue;
      const ql=m[s].locs,locs=Object.keys(ql).map(l=>[natKey(l),l]).sort((x,y)=>x[0]<y[0]?-1:1).map(x=>x[1]);
      o.push({loc:mainLoc(locs,l=>ql[l]),sku:s,name:m[s].name,cust:m[s].cust,ql,locs,tot:locs.reduce((x,l)=>x+ql[l],0),nr:locs.filter(l=>/^9\d\d-/.test(l)).length,
        kind:!ab?"UNKNOWN":ab.has(s)?"ABSENT":"BLANK"});}
    [...o].sort((x,y)=>y.nr-x.nr||y.locs.length-x.locs.length||y.tot-x.tot||(x.sku<y.sku?-1:1)).forEach((r,i)=>r.rank=i);return o;},
  get cols(){const [u,w]=wmsUnit();return [["","3ch","cb"],C_SKU,C_NAME,C_QTY,["Where","14.5ch","m"],["Locs","5ch","r"],["L "+u,"7ch","wr"],["W "+u,"7ch","wr"],["H "+u,"7ch","wr"],[w,"7ch","wr"]];},
  lines:r=>[[cBox,esc(r.sku),cNm(r.name),fmtN(r.tot),esc(r.loc),r.locs.length>1?r.locs.length:"","","","",""]],
  totals:its=>{const a=new Set(),k=new Set();for(const r of its)for(const l of r.locs){a.add(l);if(/^9\d\d-/.test(l))k.add(l);}
    return [["locations they sit in",a.size],["of which rack slots",k.size]];},
  file:()=>"skus_without_size.csv",
  get head(){const [u,w]=wmsUnit();return ["SKU","Name","Customer","TotalQty","NumLocations","RackLocations","MainLocation","Locations(qty)","Status","L_"+u,"W_"+u,"H_"+u,"Wt_"+w];},
  rows:r=>[[r.sku,r.name,r.cust,r.tot,r.locs.length,r.nr,r.loc,r.locs.map(l=>l+"("+r.ql[l]+")").join(" + "),r.kind==="ABSENT"?"not in product file":r.kind==="BLANK"?"blank in WMS":"no size known (product file not loaded)","","","",""]]},
 // one line per rack aisle: how full it is now, what the Action list takes out of it, and what is left afterwards
 aisles:{title:"Aisle summary",zh:"巷道汇总",slug:"aisle summary",unit:["aisle","aisles"],
  flat:{title:"RACK AISLES",hint:"906 (back) → 916 (front)",sum:"Racks"},
  note:()=>`One line per rack aisle. NOW — positions (pillar columns left out), how many hold stock, the empty ones that are free for putaway (safety-path bays left out) and the average cube fill of the occupied ones. MOVES OUT — what the Action list takes out of the aisle: → P into a pick-face that is free today, → P later (small enough for P, but no pick-face is free yet), onto another pallet of the same SKU (same), onto a pallet of a different SKU (mix, up to ${maxPer()} SKUs per pallet). SLOTS FREED — locations that end up empty: by the moves that can be done now, and the further ones once the waiting → P moves have a pick-face. AFTER ALL MOVES — locations still occupied: the pallets that would have to be relocated to clear the aisle. No size — occupied locations holding a SKU with no size on file, which no rule can judge.`,
  build(){const now=new Map(),all=new Map(),out={},add=(m,r)=>{if(!m.has(r.loc))m.set(r.loc,new Set());m.get(r.loc).add(r.sku);};
    for(const r of LISTS.action.build()){add(all,r);if(r.kind!=="PW")add(now,r);
      const a=r.loc.slice(0,3);out[a]=out[a]||{P:0,PW:0,SAME:0,MIX:0};out[a][r.kind]++;}
    const gone=(m,c)=>{const s=m.get(c);return !!s&&LOC[c].every(it=>s.has(it.sku));};
    return RACK_AISLES.map(a=>{const o=Object.assign({loc:a+"-",a,pos:0,occ:0,free:0,f1:0,f2:0,nosize:0,cs:0,cn:0,P:0,PW:0,SAME:0,MIX:0},out[a]||{});
      for(const b of baysFor(a))for(const lv of levelsFor(b))for(const d of R.depths){const c=code(a,b,lv,d),its=LOC[c],pil=isPillar(a,b,d);
        if(its||!pil)o.pos++;
        if(!its){if(!pil&&!isWalk(b))o.free++;continue;}
        o.occ++;if(gone(now,c))o.f1++;else if(gone(all,c))o.f2++;
        if(its.some(x=>{const dm=D.dims[x.sku];return !dm||!dm.l;}))o.nosize++;else if(D.cube[c]!=null){o.cs+=Math.min(D.cube[c],1);o.cn++;}}
      return o;});},
  bands:[["",1],["NOW",5],["MOVES OUT",4],["SLOTS FREED",2],["AFTER ALL MOVES",2],["",1]],
  cols:[["Aisle","",""],["Positions","6.5%","r hw"],["Occupied","6.5%","r hw"],["%","5%","r hw"],["Free for putaway","6.7%","r hw"],["Cube fill","5.6%","r hw"],
    ["→ P","5.8%","r hw"],["→ P later","5.8%","r hw"],["same","5.8%","r hw"],["mix","5.8%","r hw"],["now","6.3%","r hw"],["when P has room","7.2%","r hw"],
    ["Occupied","7.2%","r hw"],["%","5.4%","r hw"],["No size","5.8%","r hw"]],
  vals(r){const pc=(n,d)=>d?Math.round(100*n/d):"",left=r.occ-r.f1-r.f2;
    return [r.pos,r.occ,pc(r.occ,r.pos),r.free,r.cn?Math.round(100*r.cs/r.cn):"",r.P,r.PW,r.SAME,r.MIX,r.f1,r.f2,left,pc(left,r.pos),r.nosize];},
  cells(r,name){const v=this.vals(r),pct=new Set([2,4,12]);return [name,...v.map((x,i)=>x===""?"":pct.has(i)?x+"%":fmtN(x))];},
  lines(r){return [this.cells(r,esc(r.a)+(R.halfAisles[r.a]?` <small>${esc(R.halfAisles[r.a])} bays</small>`:""))];},
  foot(its){const t={};for(const k of ["pos","occ","free","f1","f2","nosize","cs","cn","P","PW","SAME","MIX"])t[k]=sumOf(its,r=>r[k]);
    return {cells:this.cells(t,"All"),row:["All",...this.vals(t)]};},
  totals:its=>[["occupied locations",sumOf(its,r=>r.occ)],["freed by the moves that can be done now",sumOf(its,r=>r.f1)],["more when P has room",sumOf(its,r=>r.f2)],
    ["left after all moves",sumOf(its,r=>r.occ-r.f1-r.f2)]],
  file:()=>"aisle_summary.csv",
  head:["Aisle","Positions","Occupied","Occupied_pct","FreeForPutaway","CubeFill_pct","MovesOut_toP","MovesOut_toP_waiting","MovesOut_sameSKU","MovesOut_crossSKU","SlotsFreed_now","SlotsFreed_whenPhasRoom","OccupiedAfter","OccupiedAfter_pct","NoSizeLocations"],
  rows(r){return [[r.a,...this.vals(r)]];}},
 // same SKU in several P pick-faces: every pick-face it gives back makes room for one more box from the racks
 pmerge:{title:"P pick-face merge",zh:"P区同SKU合并",slug:"P pick-face merge",unit:["SKU","SKUs"],rank:"most pick-faces freed first",
  note(){let w=0;for(const v of pAssign().values())if(v.wait)w++;
    return "SKUs sitting alone in 2 or more P pick-faces whose whole quantity would fit in fewer boxes (60 × 38 × 30 cm each). Per box = whole units that fit one box by cube — a best case; a size on file that is really a case size makes it read too low, never too high. Bold = the pick-face(s) that stay, the fullest; bring the others to them and tick the box. Each SKU is filed under the zone of the first pick-face that stays."
      +(w?` Every pick-face freed makes room for one more box from the racks: ${w.toLocaleString()} SKUs on the Action list are small enough for P and waiting for one.`:"");},
  build(){return pMergePlan().map((p,i)=>({loc:p.keep[0],rank:i,p}));},
  cols:[["","3ch","cb"],C_SKU20,C_NAME,["Pick-faces","10ch","r"],["Frees","6ch","r"],C_QTY,["Per box","8ch","r"],["Pick-faces (qty)","33%","m w"]],
  lines:({p})=>{const kp=new Set(p.keep);
    return [[cBox,esc(p.sku),cNm(p.name),p.n+" → "+p.minP,p.freed,fmtN(p.qty),fmtN(p.per),
      [...p.keep,...p.move].map(l=>`<span class="lq">${kp.has(l)?"<b>"+esc(l)+"</b>":esc(l)} <i>${fmtN(p.ql[l])}</i></span>`).join("")]];},
  totals:its=>[["pick-faces freed",sumOf(its,r=>r.p.freed)]],
  file:its=>`P_pickface_merge_${sumOf(its,r=>r.p.freed)}freed.csv`,
  head:["SKU","Name","Customer","PickFacesNow","PickFacesAfter","Freed","TotalQty","UnitsPerBox","Fill_pct_of_one_box","Keep(qty)","MoveIn(qty)"],
  rows:({p})=>{const f=ls=>ls.map(l=>l+"("+p.ql[l]+")").join(" + ");
    return [[p.sku,p.name,p.cust,p.n,p.minP,p.freed,p.qty,p.per,Math.round(p.tot*100),f(p.keep),f(p.move)]];}},
 spread:{title:"SKU spread",zh:"SKU分散库位",slug:"SKU spread",unit:["SKU","SKUs"],rank:"most locations first",
  note:"SKUs stored in 2 or more locations, in any zone. Each SKU is filed under the aisle / zone of the location holding most of its units (bold); every location is listed with the quantity there, lowest fill first.",
  build(){const m=skuLocs();
    return Object.keys(m).filter(s=>Object.keys(m[s].locs).length>=2).sort((a,b)=>Object.keys(m[b].locs).length-Object.keys(m[a].locs).length||(a<b?-1:1))
      .map((s,i)=>{const ql=m[s].locs,locs=Object.keys(ql),tot=locs.reduce((x,l)=>x+ql[l],0);locs.sort((x,y)=>(D.cube[x]||0)-(D.cube[y]||0));
        return {loc:mainLoc(locs,l=>ql[l]),rank:i,sku:s,name:m[s].name,cust:m[s].cust,ql,locs,tot};});},
  cols:[C_SKU20,C_NAME,["Customer","16%","t"],["Locs","5ch","r"],["Total","8ch","r"],["Locations (qty)","33%","m w"]],
  lines:r=>[[esc(r.sku),cNm(r.name),esc(r.cust),r.locs.length,fmtN(r.tot),cLocs(r.locs,l=>fmtN(r.ql[l]),r.loc)]],
  totals:its=>[["locations",sumOf(its,r=>r.locs.length)]],
  file:()=>"same_sku_locations.csv",head:["SKU","Name","Customer","NumLocations","TotalQty","Location","QtyHere","CubeFill_pct","Area_basis"],
  rows:r=>r.locs.map(l=>[r.sku,r.name,r.cust,r.locs.length,r.tot,l,r.ql[l],cubePct(l),areaBasis(l)])}
};
// the list picker in the bar of the print view: the first three groups mirror the toolbar; the last one holds the lists
// that have no toolbar button (taken off on 2026-12-03 to shorten the toolbar - they still work, from here only)
const LIST_MENU=[["① Inventory — what's where",["occ","empty","multi","hits","nosize"]],["② Fill analysis — how full",["lowcube","lowstock"]],
  ["③ Consolidation — what to move",["action","aisles","movep","merge","cross","pmerge","spread"]],
  ["More lists — not on the toolbar",["cube","bysku"]]];
(function(){const sel=document.getElementById('pvList');
  for(const [g,ids] of LIST_MENU){const og=document.createElement('optgroup');og.label=g;
    for(const id of ids){const o=document.createElement('option');o.value=id;o.textContent=LISTS[id].title;og.appendChild(o);}sel.appendChild(og);}
  sel.addEventListener("change",()=>showList(sel.value));})();
function showRecovery(){const a=rackRecovery();
  const racks=Object.keys(LOC).filter(k=>/^9\d\d-/.test(k)).length;
  const move=a.filter(r=>r.action==="MOVE_TO_P"),moveF=move.reduce((x,r)=>x+r.freed,0);
  const mergeSk=a.filter(r=>r.action.indexOf("MERGE→")===0),mergeF=mergeSk.reduce((x,r)=>x+r.freed,0);
  const N=maxPer(),xm=crossMerge(N,0.95),xFreed=xm.reduce((x,b)=>x+b.items.length-1,0),
        xSk=xm.reduce((x,b)=>x+b.items.length,0),xSame=xm.filter(b=>b.sameAisle).length;
  const grand=moveF+mergeF+xFreed;
  let h=`<div class="det"><h2>Rack space recovery</h2>`;
  h+=`<div class="slot"><span class="qty">${grand}</span> rack slots freeable total <span class="meta">(${(100*grand/racks).toFixed(1)}% of ${racks.toLocaleString()} occupied)</span></div>`;
  h+=`<div class="slot m"><span class="tag">three strategies (disjoint SKUs)</span>`;
  h+=`<div class="meta">① Move to P — ${move.length} SKUs → <b>${moveF}</b> slots</div>`;
  h+=`<div class="meta">② Same-SKU merge — ${mergeSk.length} SKUs → <b>${mergeF}</b> slots</div>`;
  h+=`<div class="meta">③ Cross-SKU pack (≤${N}/pallet) — ${xSk} SKUs → ${xm.length} pallets → <b>${xFreed}</b> slots <span style="color:#9aa">(${xSame} same-aisle)</span></div>`;
  const pFree=emptyPslots().length,boxWant=move.reduce((x,r)=>x+(r.boxes||1),0);
  h+=`<div class="meta" style="margin-top:4px">P pick-faces free now: <b>${pFree}</b> of ${boxWant} boxes wanted — ★ Action list assigns them to the easiest SKUs first; the rest wait for the next wave</div>`;
  h+=`</div><div class="slot m"><span class="tag">top cross-SKU merge pallets → target</span>`;
  for(const b of xm.slice(0,10))h+=`<div class="meta">→ ${b.keeper.loc} (${Math.round(b.sum*100)}%): ${b.items.map(i=>esc(i.sku)).join(" + ")}</div>`;
  h+=`</div><div class="slot m"><span class="tag">top P-move / same-SKU by slots freed</span>`;
  for(const r of a.filter(r=>r.freed>0).slice(0,8))
    h+=`<div class="meta">${esc(r.sku)} — ${esc(r.action)}, frees ${r.freed}</div>`;
  h+=`</div><div class="sub">Estimates — cube is gross volume vs gross pallet; packing counts assume good nesting; some WMS dims are per-case (inflates volume). Use the lists in group ③ for the line-by-line moves. Set max SKUs/pallet in the toolbar.</div></div>`;
  document.getElementById('side').innerHTML=h;}
let MODE="cube",EMPTY=false,HITS=new Set(),MERGEHI=false,MERGE_FRAC=0.3,LOWHI=false,LOW_QTY=10;
function heatColor(p){if(p>=.98)return"#b3261e";if(p>=.9)return"#d9663d";if(p>=.75)return"#e0a13a";if(p>=.5)return"#9a8b3a";if(p>0)return"#3f7d4f";return"#1d6b4f";}
function cubeColor(fr){if(fr>=1)return"#7c5cd6";if(fr>=.6)return"#b3261e";if(fr>=.4)return"#e0a13a";if(fr>=.2)return"#9a8b3a";if(fr>0)return"#3f7d4f";return"#22303f";}
function cellStyle(a,b,lv,d){
  const c=code(a,b,lv,d),occ=!!LOC[c],ns=slotSkus(c);
  if(EMPTY)return[occ?"#1c2430":(isWalk(b)?"#2b6f8a":"#2a9d6a"),false];   // walkway empty = teal (not for putaway)
  if(MODE==="plain")return[occ?"#3a4a63":"#1c2430",false];
  if(MODE==="cube"){if(!occ)return["#22303f",false];return[cubeColor(D.cube[c]||0),ns>=2];}
  if(MODE==="multi"){if(!occ)return["#1c2430",false];return[ns>=3?"#b3261e":ns===2?"#e0a13a":"#33506e",ns>=2];}
  if(MODE==="prop"){if(!occ)return["#1c2430",false];const def=LOC[c].some(x=>x.prop&&x.prop!=="正品");return[def?"#b3261e":"#3f6d9c",ns>=2];}
  const[f,n]=bayOcc(a,b);return[occ?heatColor(f/n):"#22303f",ns>=2];
}
function render(){
  MERGE_FRAC=(parseFloat(document.getElementById('cubeThresh').value)||30)/100;
  LOW_QTY=parseInt(document.getElementById('qtyThresh').value)||10;
  const z=document.getElementById('zones');z.innerHTML="";
  let pc=0,lc=0,dc=0,rc=Object.keys(LOC).filter(k=>/^9\d\d-/.test(k)).length;
  for(const k in D.zones){const t=k[0];const v=D.zones[k].length;if(t==="P")pc+=v;else if(t==="L")lc+=v;else if(t==="D")dc+=v;}
  const cards=[["Rack hall",rc,"aisles 906-916"],["Carton P",pc,"斜口纸箱"],["Floor L1-12",lc,"地推"],["Dock D",dc,"库位"]];
  const xfam=new Map();                          // one card per extra-zone family (BG, S, W, O, R …)
  for(const x of D.xGrid){const f=xFam(x[0]);if(!xfam.has(f))xfam.set(f,{n:0,zs:[]});const o=xfam.get(f);
    o.n+=xCells(x).filter(c=>LOC[c]).length;if(!o.zs.includes(x[0]))o.zs.push(x[0]);}
  for(const o of xfam.values())cards.push([xName(o.zs[0]),o.n,o.zs.join(" · ")]);
  cards.forEach(([t,v,s])=>{
    const e=document.createElement('div');e.className="zc";e.innerHTML=`<div class="b">${v.toLocaleString()}</div><div class="s">${esc(t)}</div><div class="s">${esc(s)}</div>`;z.appendChild(e);});
  document.getElementById('legend').innerHTML =
    EMPTY?`<span><i class="sw" style="background:#2a9d6a"></i>empty (usable)</span><span><i class="sw" style="background:#2b6f8a"></i>walkway empty — no putaway</span><span><i class="sw" style="background:#1c2430"></i>occupied</span>`
    :MODE==="cube"?`volume fill (goods ÷ space): <span><i class="sw" style="background:#3f7d4f"></i>&lt;20%</span><span><i class="sw" style="background:#9a8b3a"></i>20-40</span><span><i class="sw" style="background:#e0a13a"></i>40-60</span><span><i class="sw" style="background:#b3261e"></i>60-100 (full)</span><span><i class="sw" style="background:#7c5cd6"></i>over 100%: check size</span><span><i class="sw" style="background:#56617a"></i>no size model yet (BG / S / W / O / R)</span> &nbsp;|&nbsp; rack vs pallet · P vs box · D vs 20-pallet line · L vs 2 m`
    :MODE==="multi"?`<span><i class="sw" style="background:#33506e"></i>1 SKU</span><span><i class="sw" style="background:#e0a13a"></i>2 SKUs</span><span><i class="sw" style="background:#b3261e"></i>3+ SKUs</span>`
    :MODE==="prop"?`<span><i class="sw" style="background:#3f6d9c"></i>正品</span><span><i class="sw" style="background:#b3261e"></i>次品/other</span>`
    :MODE==="plain"?`<span><i class="sw" style="background:#3a4a63"></i>occupied</span><span><i class="sw" style="background:#1c2430"></i>empty</span>`
    :`positions in use per bay (not volume; see volume fill %): <span><i class="sw" style="background:#1d6b4f"></i>0</span><span><i class="sw" style="background:#3f7d4f"></i>low</span><span><i class="sw" style="background:#e0a13a"></i>75%</span><span><i class="sw" style="background:#d9663d"></i>90%</span><span><i class="sw" style="background:#b3261e"></i>full</span> &nbsp;|&nbsp; <span style="color:#ffd24d">◣</span> multi-SKU slot`;
  renderDocks();renderMiddle();renderOldP();renderL();renderFront();
  updateStat();
  if(PV.open)renderList();   // a data load while a list is open
}
function wall(a,label,bays){
  const w=document.createElement('div');w.className="wall";w.innerHTML=`<div class="wlab">${label}</div>`;
  const bb=document.createElement('div');bb.className="bays";
  for(const b of bays){
    const col=document.createElement('div');col.className="bay";col.onclick=()=>inspect(a,b);
    const bf=bayFill(a,b);col.title=`aisle ${a} bay ${pad2(b)} — ${Math.round(bf*100)}% ${MODE==="cube"?"cube":"full"}`;
    const exists=levelsFor(b);
    for(const lv of [...R.levels].reverse()){
      const row=document.createElement('div');row.className="lvl";
      for(const d of R.depths){
        const c=document.createElement('div');c.className="cell";
        if(!exists.includes(lv)){c.style.background="transparent";row.appendChild(c);continue;}
        const cd=code(a,b,lv,d),[color,multi]=cellStyle(a,b,lv,d);
        c.style.background=color;if(multi)c.classList.add("multi");
        if(isPillar(a,b,d)){c.classList.add("pillar");if(isConfirmedPillar(a,b,d))c.classList.add("pillarC");
          c.title=`${a}-${pad2(b)} pos ${pad3(d)} — ${isConfirmedPillar(a,b,d)?"柱子 (pillar) — CONFIRMED, blocked for putaway":"likely 柱子: column all empty, verify"}`;}
        else c.title=`${cd} · pos ${pad3(d)} — ${LOC[cd]?LOC[cd].length+" SKU(s)":"empty"}`;
        if(MERGEHI){c.classList.add(LOC[cd]&&D.cube[cd]<MERGE_FRAC?"hit":"mut");}
        else if(LOWHI){c.classList.add(LOC[cd]&&locQty(cd)<LOW_QTY?"hit":"mut");}
        else if(HITS.size){if(HITS.has(cd))c.classList.add("hit");else c.classList.add("mut");}
        row.appendChild(c);
      }
      col.appendChild(row);
    }
    const bn=document.createElement('div');bn.className="bn";bn.textContent=b;col.appendChild(bn);
    const g=document.createElement('div');g.className="gauge";const lit=Math.round(bf*5),gc=(MODE==="cube"?cubeColor:heatColor)(bf);
    for(let i=0;i<5;i++){const p=document.createElement('div');p.className="pip";if(i<lit)p.style.background=gc;g.appendChild(p);}
    col.appendChild(g);
    bb.appendChild(col);
  }
  w.appendChild(bb);return w;
}
// ---- P / L / D zones ----
function zoneCell(c){
  const occ=!!LOC[c],ns=occ?LOC[c].length:0;
  if(EMPTY)return[occ?"#1c2430":"#2a9d6a",false];
  if(!occ)return["#10151d",false];
  if(MODE==="cube")return[D.cube[c]==null?"#56617a":cubeColor(D.cube[c]||0),ns>=2];   // grey = zone has no size model
  if(MODE==="multi")return[ns>=3?"#b3261e":ns===2?"#e0a13a":"#33506e",ns>=2];
  if(MODE==="prop"){const def=LOC[c].some(x=>x.prop&&x.prop!=="正品");return[def?"#b3261e":"#3f6d9c",ns>=2];}
  return["#33506e",ns>=2];
}
function zCell(c,w){
  const el=document.createElement('div');el.className="cell";el.style.width=(w||9)+"px";
  const[col,multi]=zoneCell(c);el.style.background=col;if(multi)el.classList.add("multi");
  if(MERGEHI){el.classList.add(LOC[c]&&D.cube[c]<MERGE_FRAC?"hit":"mut");}
  else if(LOWHI){el.classList.add(LOC[c]&&locQty(c)<LOW_QTY?"hit":"mut");}
  else if(HITS.size){HITS.has(c)?el.classList.add("hit"):el.classList.add("mut");}
  el.title=c+` — ${LOC[c]?LOC[c].length+" SKU(s)":"empty (derived)"}`;el.style.cursor="pointer";el.onclick=()=>inspectLoc(c);
  return el;
}
function strip(label,cells){const w=document.createElement('div');w.className="wall";
  w.innerHTML=`<div class="wlab">${label}</div>`;const bb=document.createElement('div');bb.className="bays";
  cells.forEach(c=>bb.appendChild(c));w.appendChild(bb);return w;}
function zoneBox(title,sub){const d=document.createElement('div');d.className="aisle";d.innerHTML=`<h3>${title} — ${sub}</h3>`;return d;}
// ---- extra zones (BG shelves, Storage, Wall, Office, temporary …) ----
function inspectGroup(title,sub,codes){
  let h=`<div class="det"><h2>${esc(title)}</h2><div class="sub">${esc(sub)}</div>`;
  for(const [c,label] of codes)h+=slotHTML(c,`${esc(label)} <span class="meta">${esc(c)}</span>`);
  document.getElementById('side').innerHTML=h+`</div>`;}
// the drawing of one extra zone, without its box.
//   shelf: one column per bay, levels stacked (top = highest), positions side by side. Slots an irregular
//          zone has never shown are left blank rather than drawn as empties.
//   spots: numbered cells; o.per = cells per drawn row (0 = a single row).
// o.label = left caption (true = the default caption, falsy = none) · o.al = copy the P rows' geometry (7px
// cells, 2px gaps, same shrink-to-fit) so bay n sits exactly under P positions 6n-5 … 6n
function xWall(x,o){
  o=o||{};const [z,kind,irr,body]=x;
  const w=document.createElement('div');w.className="wall";
  const bb=document.createElement('div');bb.className="bays";let cap=esc(z)+"-#";
  if(kind==="shelf"){
    const posOf=c=>+c.split("-").pop();
    const lvAll=[...new Set(body.flatMap(b=>b[1].map(l=>l[0])))].sort((p,q)=>(+p)-(+q));
    let maxPos=0;for(const b of body)for(const l of b[1])for(const c of l[1])maxPos=Math.max(maxPos,posOf(c));
    cap=`bay →<br>${lvAll.length>1?lvAll.length+" levels":"1 level"} × ${maxPos} pos`;
    const al=!!o.al;bb.style.gap=al?"2px":"3px";bb.style.alignItems="flex-end";
    const base=maxPos*7+(maxPos-1)*2;
    for(const [b,lv] of body){
      const col=document.createElement('div');col.className="bay";const list=[];
      if(al){col.style.flex=`0 ${(maxPos*7/base).toFixed(4)} ${base}px`;col.style.minWidth="0";
        col.style.boxShadow="-1px 0 0 #46566e";}                  // thin tick between bays
      const byL=new Map(lv.map(([l,cs])=>[l,new Map(cs.map(c=>[posOf(c),c]))]));
      for(const l of [...lvAll].reverse()){
        const row=document.createElement('div');row.className="lvl";if(al)row.style.gap="2px";const m=byL.get(l);
        for(let p=1;p<=maxPos;p++){const c=m&&m.get(p);let el;
          if(c){el=zCell(c,7);el.onclick=null;list.push([c,`level ${l} · pos ${c.split("-").pop()}`]);}
          else{el=document.createElement('div');el.className="cell";el.style.width="7px";el.style.background="transparent";}
          row.appendChild(el);}
        col.appendChild(row);}
      col.onclick=()=>inspectGroup(`${z} · Bay ${b}`,`${xName(z)} · ${list.length} location${list.length===1?"":"s"}`,list);
      const bn=document.createElement('div');bn.className="bn";bn.textContent=b;col.appendChild(bn);
      bb.appendChild(col);}
  }else{
    bb.style.gap="2px";
    if(o.per){bb.style.flexWrap="wrap";bb.style.rowGap="3px";bb.style.width=(o.per*14-2)+"px";}
    for(const c of body){const col=document.createElement('div');col.className="bay";
      const el=zCell(c,12);el.style.height="11px";col.appendChild(el);
      const bn=document.createElement('div');bn.className="bn";bn.textContent=c.slice(z.length+1);col.appendChild(bn);
      bb.appendChild(col);}
  }
  if(o.label){const lab=document.createElement('div');lab.className="wlab";lab.innerHTML=o.label===true?cap:o.label;w.appendChild(lab);}
  w.appendChild(bb);return w;}
function oddStrip(odd){return strip("odd codes",odd.map(c=>{const el=zCell(c,11);el.classList.add("oddc");
  el.title+=" · non-standard code for this zone — check the WMS location setup";return el;}));}
// a zone in a box of its own. o.compact = the small box used for a zone placed on the floor plan
// (title, one stats line, no left caption); otherwise the full-width box of the "OTHER ZONES" block
function xBox(x,o){
  o=o||{};const [z,kind,irr,body,odd]=x,cells=xCells(x),occ=cells.filter(c=>LOC[c]).length,area=xArea(z);
  let box;
  if(o.compact){
    box=document.createElement('div');box.className="aisle xz";
    box.innerHTML=`<h3>${esc(z)} · ${esc(xName(z))}</h3><div class="xs">${irr?`${occ} occupied · no fixed grid`:`${cells.length} slots · ${occ} occupied · ${cells.length-occ} empty`}</div>`;
    box.firstChild.title=(area?`WMS area ${area}`:z)+(irr?" · layout not fixed, so empties are not derived":" · empties are derived (grid minus occupied)");
    box.appendChild(xWall(x,{per:o.per}));
  }else{
    box=zoneBox(esc(z)+" · "+esc(xName(z)),
      (irr?`${occ} occupied · layout not fixed, empties not derived`:`${cells.length} slots · ${occ} occupied · ${cells.length-occ} empty (derived)`)
      +(area?` · WMS area ${esc(area)}`:""));
    box.appendChild(xWall(x,{label:true}));
  }
  if(odd&&odd.length)box.appendChild(oddStrip(odd));
  return box;}
function dockCapMap(){const m={};for(const [z,cells] of D.dGrid)m[parseInt(z.slice(1))]=cells;return m;}
const SPECIAL={25:["001-1"],27:["CP-linshi","CP-ZANCUN"]};   // named staging / 次品区 codes parked beside a dock
const SPECIAL_LEGACY=new Set(["001-1"]);   // superseded by the R zone (same WMS area 临时库位): drawn only while it still holds stock
function renderDock(n,cap){
  const spec=(SPECIAL[n]||[]).filter(sc=>LOC[sc]||!SPECIAL_LEGACY.has(sc));
  const frag=document.createDocumentFragment();
  const row=document.createElement('div');row.className="dock"+(cap||spec.length?"":" none");
  row.innerHTML=`<span class="dl2">D${n}</span>`;
  if(cap)cap.forEach(c=>row.appendChild(zCell(c,12)));
  else{const e=document.createElement('span');e.className="sub";e.textContent="—";row.appendChild(e);}
  frag.appendChild(row);
  for(const sc of spec){                          // named location parked beside this dock, on its own line
    const g=document.createElement('div');g.className="dock sp";
    const cell=zCell(sc,14);cell.classList.add("speccell");g.appendChild(cell);
    const lbl=document.createElement('span');lbl.className="speclbl";
    lbl.textContent=sc+(LOC[sc]?` · ${LOC[sc].length} SKU`:" · empty");g.appendChild(lbl);
    frag.appendChild(g);
  }
  return frag;
}
// docks are spread along their wall, back (top) → front (bottom); the spacing is schematic. A dock and the
// named codes parked beside it stay together in one group. The last left docks (D25-D27) get their own
// short rail beside the S zone.
function renderDocks(){
  const cap=dockCapMap();
  const rail=(id,head,nums)=>{const el=document.getElementById(id);el.innerHTML=head?`<div class="railh">${head}</div>`:"";
    const r=document.createElement('div');r.className="rail";
    for(const n of nums){const g=document.createElement('div');g.className="dgrp";g.appendChild(renderDock(n,cap[n]));r.appendChild(g);}
    el.appendChild(r);};
  const seq=(a,b)=>{const o=[];for(let n=a;a<=b?n<=b:n>=b;n+=a<=b?1:-1)o.push(n);return o;};
  rail('dockLeft','◀ LEFT DOCKS · 南 South<br>back 11 → front 27',seq(11,FRONT_DOCKS-1));
  rail('dockLeftFront','',seq(FRONT_DOCKS,27));
  rail('dockRight','RIGHT DOCKS · 北 North ▶<br>back 54 → front 28',seq(54,28));
}
function pRowsByType(){
  const nw={},od={};
  for(const z in D.pGrid)for(const r of D.pGrid[z]){
    (/[A-Za-z]/.test(r[0])?(nw[z]=nw[z]||[]):(od[z]=od[z]||[])).push(r);}
  return {nw,od};
}
const EXMAP={P1:"ex-919",P2:"ex-918 odd",P3:"ex-918 even",P4:"ex-917 odd",P5:"ex-917 even",P6:"ex-916 odd"};
function aisleRow(a){
  const d=document.createElement('div');d.className="aisle";const[tf,tn]=aisleTot(a);
  d.innerHTML=`<h3>AISLE ${a} — ${tf}/${tn} positions in use (${Math.round(100*tf/tn)}%)${R.halfAisles[a]?" · "+R.halfAisles[a]+"-only":""}</h3>`;
  const odd=baysFor(a).filter(b=>b%2===1),even=baysFor(a).filter(b=>b%2===0);
  if(odd.length)d.appendChild(wall(a,"REC-B (odd)",odd));
  if(even.length)d.appendChild(wall(a,"REC-A (even)",even));
  return d;
}
function renderMiddle(){
  const {nw}=pRowsByType();const wrap=document.getElementById('racks');wrap.innerHTML="";
  // racks at the back (top): 906 -> 916
  const ab=document.createElement('div');
  ab.innerHTML='<div class="regionlab">RACKS · 906 (back) → 916 even (toward front)</div>';
  for(const a of ["906","907","908","909","910","911","912","913","914","915","916"]) ab.appendChild(aisleRow(a));
  wrap.appendChild(ab);
  // new P at the front (bottom): P6 -> P1, P1 nearest entrance. Each zone is drawn as a side view: the
  // letter rows are levels (top level first) and level A, the floor level, is its BG shelf (user 2026-12-02).
  const nb=document.createElement('div');
  nb.innerHTML='<div class="regionlab" style="margin-top:10px">◆ NEW P — P6 … P1 (P1 nearest the entrance); the shelving between them is TikTok T1 / T2, not drawn · side view: top level first, level A = BG on the floor</div>';
  const placed=new Set();
  for(const z of ["P6","P5","P4","P3","P2","P1"]){
    const rows=nw[z]||[],bg=D.xGrid.filter(x=>x[1]==="shelf"&&xHost(x[0])===z);
    const slots=rows.reduce((s,r)=>s+r[1].length,0),pocc=rows.reduce((s,r)=>s+r[1].filter(c=>LOC[c]).length,0);
    let sub=EXMAP[z];
    if(rows.length)sub+=` · levels ${esc(rows[0][0])}–${esc(rows[rows.length-1][0])}: ${slots} slots · ${pocc} occupied · ${slots-pocc} empty`;
    for(const x of bg){const cs=xCells(x),o=cs.filter(c=>LOC[c]).length;
      sub+=` · level A (${esc(x[0])}): ${cs.length} slots · ${o} occupied · ${cs.length-o} empty`;}
    const box=zoneBox(z+" ◆new",sub);
    for(const [row,cells,irr] of [...rows].reverse())box.appendChild(strip("level "+esc(row)+(irr?" *":""),cells.map(c=>zCell(c,7))));
    for(const x of bg){box.appendChild(xWall(x,{al:true,label:"level A · "+esc(x[0])}));placed.add(x);
      if(x[4]&&x[4].length)box.appendChild(oddStrip(x[4]));}
    if(!rows.length&&!bg.length)continue;   // office system: P2-P5 are TikTok T1 / T2 shelving (user, 2026-12-08); a P zone without stock is not drawn
    nb.appendChild(box);
  }
  wrap.appendChild(nb);
  // an extra zone with no known place yet (a new zone family, or a BG shelf whose P zone is not drawn): parked here
  const rest=D.xGrid.filter(x=>!placed.has(x)&&!XPLACE.has(xFam(x[0])));
  if(rest.length){
    const ob=document.createElement('div');
    ob.innerHTML='<div class="regionlab" style="margin-top:10px">◇ OTHER ZONES — parked here until their place on the floor is set</div>';
    for(const x of rest)ob.appendChild(xBox(x));
    wrap.appendChild(ob);
  }
}
function renderOldP(){
  const {od}=pRowsByType();const wrap=document.getElementById('pArea');
  wrap.innerHTML='<div class="regionlab">FRONT-RIGHT · OLD P 斜口纸箱 (P#-digit-2dig) — emptying into new P</div>';
  for(const z of Object.keys(od)){
    const box=zoneBox(z,`${od[z].reduce((s,r)=>s+r[1].length,0)} slots`);
    for(const [row,cells,irr] of od[z])box.appendChild(strip("row "+row+(irr?" *":""),cells.map(c=>zCell(c,7))));
    wrap.appendChild(box);
  }
}
function renderL(){
  const wrap=document.getElementById('lArea');if(!wrap)return;
  wrap.innerHTML='<div class="regionlab">◣ FRONT-LEFT · L 地推 floor-stack</div>';
  const lbox=document.createElement('div');
  let over=0;
  for(const [z,cells,extra] of D.lGrid){const els=cells.map(c=>zCell(c,9));
    for(const c of extra||[]){const el=zCell(c,9);el.classList.add("virt");over++;   // occupied code beyond the last putaway position
      el.title+=` · beyond position ${R.lMax||36} — overflow code, not a putaway slot`;els.push(el);}
    lbox.appendChild(strip(z,els));}
  if(over){const n=document.createElement('div');n.className="sub";n.textContent=`dashed = occupied overflow code beyond position ${R.lMax||36} (${over})`;lbox.appendChild(n);}
  wrap.appendChild(lbox);
}
// extra zones with a known place on the floor plan (XPLACE): S beside the L lanes, W on the front wall, O / R right of the entrance
function renderFront(){
  for(const id of new Set([...XPLACE.values()].map(p=>p.at)))document.getElementById(id).innerHTML="";
  for(const x of D.xGrid){const p=XPLACE.get(xFam(x[0]));if(p)document.getElementById(p.at).appendChild(xBox(x,{compact:true,per:p.per}));}
}
function esc(x){return(x||"").replace(/[&<>]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;"}[c]));}
function slotHTML(c,label){
  const items=LOC[c],multi=items&&items.length>1;
  const cf=D.cube[c];let cftag="";
  if(cf!=null)cftag=c[0]==="L"?` <span class="meta">· ≈${(cf*2).toFixed(1)} m stack</span>`:` <span class="meta">· cube ${Math.round(cf*100)}%</span>`;
  let h=`<div class="slot${multi?' m':''}"><span class="loc">${label}</span>${cftag}${multi?`<span class="tag">${items.length} SKUs share this slot</span>`:""}`;
  if(!items)return h+` <span class="meta">— empty —</span></div>`;
  for(const it of items){const dm=D.dims[it.sku],ds=dm&&dm.l?`${toCm(dm.l)}×${toCm(dm.w)}×${toCm(dm.h)} cm · ${dm.wt==null?"?":toKg(dm.wt)} kg`:`<span style="color:#c66">no size on file</span>`;
    h+=`<div style="margin-top:4px"><span class="qty">${it.qty}</span><span class="sku">${esc(it.sku)}</span><div class="meta">${esc(it.name)} · ${esc(it.cust)} · ${esc(it.prop)}</div><div class="meta" style="color:#7fb">📐 ${ds}</div></div>`;}
  return h+`</div>`;
}
function inspect(a,b){
  let h=`<div class="det"><h2>Aisle ${a} · Bay ${pad2(b)}</h2><div class="sub">${isWalk(b)?"walkway bay — levels D/E only":"levels A–E"} · ${b%2?"REC-B (odd)":"REC-A (even)"} · 001/002 = side-by-side positions</div>`;
  for(const lv of [...R.levels].reverse()){if(!levelsFor(b).includes(lv))continue;
    for(const d of R.depths)h+=slotHTML(code(a,b,lv,d),`${lv} · pos ${pad3(d)}`);}
  document.getElementById('side').innerHTML=h+`</div>`;
}
function inspectLoc(c){document.getElementById('side').innerHTML=`<div class="det"><h2>${c}</h2><div class="sub">single location</div>`+slotHTML(c,c)+`</div>`;}
function updateStat(){
  const tot=Object.keys(LOC).length,skuSet=new Set(Object.values(LOC).flat().map(i=>i.sku)),skus=skuSet.size;
  let noSize=0;for(const s of skuSet){const d=D.dims[s];if(!d||!d.l)noSize++;}
  let nAbs=0;if(D.absent){const ab=new Set(D.absent);for(const s of skuSet){const d=D.dims[s];if((!d||!d.l)&&ab.has(s))nAbs++;}}
  document.getElementById('warn').textContent=skus&&noSize/skus>0.1?`⚠ ${Math.round(100*noSize/skus)}% of SKUs have no size on file`
    +(D.absent?` (${nAbs} newer than the product file · ${noSize-nAbs} blank in the WMS)`:"")+` — cube fill and the consolidation lists skip them · 🖨 No-size SKUs is the worksheet for measuring them`:"";
  let multi=0;for(const k in LOC)if(LOC[k].length>1)multi++;
  document.getElementById('stat').textContent=`${tot.toLocaleString()} occupied · ${skus.toLocaleString()} SKUs · ${multi} multi-SKU slots`+(PILLARS.size?` · ${PILLARS.size} pillar col(s) (${CONFIRMED_PILLARS.size} confirmed)`:"")+(HITS.size?` · ${HITS.size} match`:"")+` · data: ${D.src}`;
}
document.getElementById('q').addEventListener('input',e=>{const q=e.target.value.trim().toLowerCase();HITS=new Set();
  if(q)for(const c in LOC)for(const it of LOC[c]){if(it.sku.toLowerCase().includes(q)||(it.name||"").toLowerCase().includes(q)){HITS.add(c);break;}}
  render();});
document.getElementById('mode').addEventListener('change',e=>{MODE=e.target.value;render();});
document.getElementById('emptyOnly').addEventListener('change',e=>{EMPTY=e.target.checked;render();});
document.getElementById('mergeHi').addEventListener('change',e=>{MERGEHI=e.target.checked;
  if(MERGEHI){LOWHI=false;document.getElementById('lowHi').checked=false;}render();});
document.getElementById('cubeThresh').addEventListener('input',()=>{if(MERGEHI)render();});
document.getElementById('lowHi').addEventListener('change',e=>{LOWHI=e.target.checked;
  if(LOWHI){MERGEHI=false;document.getElementById('mergeHi').checked=false;}render();});
document.getElementById('qtyThresh').addEventListener('input',()=>{if(LOWHI)render();});
// ===== data health: hygiene items surfaced from the current snapshot =====
function drawnSet(){
  const s=new Set();
  for(const a of RACK_AISLES)for(const b of baysFor(a))for(const lv of levelsFor(b))for(const d of R.depths)s.add(code(a,b,lv,d));
  for(const z in D.pGrid)for(const [row,cells] of D.pGrid[z])for(const c of cells)s.add(c);
  for(const [z,cells,extra] of D.lGrid){for(const c of cells)s.add(c);for(const c of extra||[])s.add(c);}
  for(const [z,cells] of D.dGrid)for(const c of cells)s.add(c);
  for(const x of D.xGrid)for(const c of xCells(x))s.add(c);
  for(const k in SPECIAL)for(const c of SPECIAL[k])s.add(c);
  return s;
}
function showHealth(){
  const drawn=drawnSet();
  const stranded=[],walkOcc=[],over=[],noDims=new Set();
  for(const c in LOC){
    if(!drawn.has(c))stranded.push(c);
    const m=c.match(/^(9\d\d)-(\d\d)([A-E])-(\d\d\d)$/);
    if(m&&R.walkwayBays.includes(+m[2]))walkOcc.push(c);
    for(const it of LOC[c]){const d=D.dims[it.sku];if(!d||!d.l)noDims.add(it.sku);}
  }
  for(const c in D.cube)if(/^9\d\d-/.test(c)&&D.cube[c]>1&&LOC[c])over.push(c);
  over.sort((x,y)=>D.cube[y]-D.cube[x]);
  const cand=[...PILLARS].filter(k=>!CONFIRMED_PILLARS.has(k));
  const lst=(arr,fmt)=>arr.slice(0,12).map(fmt||(x=>esc(x))).join(", ")+(arr.length>12?` … +${arr.length-12} more`:"");
  let h=`<div class="det"><h2>Data health</h2><div class="sub">Hygiene items worth clearing — none block daily use.</div>`;
  const sec=(n,title,body,hint)=>{h+=`<div class="slot"><span class="qty">${n}</span><b>${title}</b>`;
    if(n)h+=`<div class="meta">${body}</div><div class="meta" style="color:#8fa0b8">→ ${hint}</div>`;h+=`</div>`;};
  sec(stranded.length,"stock in demolition / virtual codes (not on map)",lst(stranded),"move out or relabel — these slots are invisible on the map");
  sec(walkOcc.length,"occupied safety-path slots (walkway bays)",lst(walkOcc),"clear when possible — walkway storage is emergency overflow only");
  const ab=D.absent?new Set(D.absent):null,nAbs=ab?[...noDims].filter(s=>ab.has(s)).length:0;
  sec(noDims.size,"SKUs with no dimensions on file",
    (ab?`<b>${nAbs}</b> not in ${esc(D.prod||"the product file")} (SKUs newer than that export) · <b>${noDims.size-nAbs}</b> listed there with blank L×W×H<br>`:"")+lst([...noDims]),
    "newer SKUs: drop a fresh WMS_PRODUCT export into the folder · blank ones: enter L×W×H in the WMS — until then they're invisible to cube fill and the →P rule · 🖨 No-size SKUs prints them all as a measuring worksheet");
  sec(over.length,"rack pallets over 100% cube (physically impossible)",lst(over,c=>`${esc(c)} (${Math.round(D.cube[c]*100)}%)`),"their WMS dims are per-case, not per-unit — fix in master or read their cube% as unreliable");
  sec(cand.length,"unconfirmed pillar candidates (column all empty)",lst(cand),"verify on the floor; confirmed real ones get hardcoded like the 913 three");
  const oddAll=[],lOver=[];
  for(const x of D.xGrid)for(const c of x[4]||[])oddAll.push(c);
  for(const [z,cells,extra] of D.lGrid)for(const c of extra||[])lOver.push(c);
  sec(oddAll.length,"non-standard codes inside a zone",lst(oddAll),"probably a typo in the WMS location setup — rename to the zone's normal pattern");
  sec(lOver.length,`L positions beyond ${R.lMax||36} in use`,lst(lOver),"overflow codes — drawn dashed on the map, never offered as empties");
  h+=`<div class="sub">Confirmed pillars (excluded everywhere): ${[...CONFIRMED_PILLARS].join(", ")}</div></div>`;
  document.getElementById('side').innerHTML=h;
}
// ===== trend: one snapshot per data load, stored in this browser =====
function computeSnapshot(){
  const zn={rack:0,P:0,L:0,D:0};let multi=0;
  for(const c in LOC){const k=/^9\d\d-/.test(c)?"rack":/^P\d/.test(c)?"P":/^L\d/.test(c)?"L":/^D\d/.test(c)?"D":null;
    if(k)zn[k]++;if(LOC[c].length>1)multi++;}
  let rackEmpty=0;
  for(const a of RACK_AISLES)for(const b of baysFor(a)){if(isWalk(b))continue;
    for(const lv of levelsFor(b))for(const d of R.depths){const c=code(a,b,lv,d);if(!LOC[c]&&!isPillar(a,b,d))rackEmpty++;}}
  const rec=rackRecovery();
  return {when:Date.now(),src:D.src,rack:zn.rack,P:zn.P,L:zn.L,D:zn.D,multi,rackEmpty,
    pEmpty:emptyPslots().length,
    moveF:rec.filter(r=>r.action==="MOVE_TO_P").reduce((x,r)=>x+r.freed,0),
    mergeF:rec.filter(r=>r.action.indexOf("MERGE→")===0).reduce((x,r)=>x+r.freed,0)};
}
async function recordSnapshot(){try{
  let arr=await idbKV("get","trend")||[];
  arr=arr.filter(s=>s.src!==D.src);arr.push(computeSnapshot());
  arr.sort((x,y)=>x.when-y.when);if(arr.length>40)arr=arr.slice(-40);
  await idbKV("set","trend",arr);
}catch(e){console.warn("trend",e);}}
async function showTrend(){
  let arr=[];try{arr=(await idbKV("get","trend"))||[];}catch(e){}
  if(!arr.some(s=>s.src===D.src))arr=arr.concat([computeSnapshot()]);
  const lbl=s=>esc((s.src||"").replace(/^ProductInventory_?/,"").replace(/\.xlsx$/,"")||"embedded");
  let h=`<div class="det"><h2>Consolidation trend</h2><div class="sub">One row per data load. Winning looks like: rack occupied ↓ · usable empties ↑ · freeable ↓.</div>`;
  h+=`<div class="slot" style="overflow-x:auto"><table style="border-collapse:collapse;font-size:11px;white-space:nowrap"><tr>${
    ["date","file","rack occ","rack empty*","P occ","P empty","→P freeable","merge freeable","multi-SKU"]
    .map(x=>`<th style="text-align:right;padding:2px 6px;color:#8fa0b8;font-weight:600">${x}</th>`).join("")}</tr>`;
  let prev=null;
  for(const s of arr){
    const dt=new Date(s.when),ds=(dt.getMonth()+1)+"/"+dt.getDate();
    const dd=(v,p)=>(p==null||v===p||p===undefined)?"":` <span class="meta">(${v>p?"+":""}${v-p})</span>`;
    h+=`<tr><td style="padding:2px 6px">${ds}</td><td style="padding:2px 6px" class="meta">${lbl(s)}</td>`+
      ["rack","rackEmpty","P","pEmpty","moveF","mergeF","multi"]
      .map(k=>`<td style="text-align:right;padding:2px 6px">${s[k]??""}${dd(s[k],prev&&prev[k])}</td>`).join("")+`</tr>`;
    prev=s;
  }
  h+=`</table></div><div class="sub">* usable rack empties (walkways &amp; pillars excluded). Snapshots live in this browser's storage.</div></div>`;
  document.getElementById('side').innerHTML=h;
}
// ===== in-page inventory loader: reads ProductInventory*.xlsx (+WMS_PRODUCT*.xlsx) and redraws =====
// zip reader (xlsx = zip). Uses the browser's native DecompressionStream — no libraries.
const PIPE_V=4;   // bump whenever buildData's output changes shape or meaning: a dataset saved by an older page is then ignored
                  // (4 = product sizes are converted from the file's own unit; a v3 page read a cm / kg export as inches / lb)
let LOADS=0;      // data loads started since the page opened (button, drop or auto-refresh)
// every SKU size seen by this page (embedded data + each load). An inventory-only drop then keeps the size of
// SKUs that were missing from the previous snapshot instead of losing a few more on every load.
const DIMCACHE=new Map();
function cacheDims(dm){for(const s in dm){const d=dm[s];if(d&&d.l)DIMCACHE.set(s,d);}}
cacheDims(D.dims);
function lstat(t){document.getElementById('loadStat').textContent=t;}
async function zipEntries(buf){
  const u=new Uint8Array(buf),dv=new DataView(buf);let e=-1;
  for(let i=u.length-22;i>=Math.max(0,u.length-22-65536);i--){if(dv.getUint32(i,true)===0x06054b50){e=i;break;}}
  if(e<0)throw new Error("not an xlsx (zip) file");
  const n=dv.getUint16(e+10,true);let off=dv.getUint32(e+16,true);const entries={};
  for(let i=0;i<n;i++){
    if(dv.getUint32(off,true)!==0x02014b50)throw new Error("bad zip directory");
    const method=dv.getUint16(off+10,true),csz=dv.getUint32(off+20,true),
          nlen=dv.getUint16(off+28,true),xlen=dv.getUint16(off+30,true),clen=dv.getUint16(off+32,true),
          lho=dv.getUint32(off+42,true);
    entries[new TextDecoder().decode(u.subarray(off+46,off+46+nlen))]={method,csz,lho};
    off+=46+nlen+xlen+clen;
  }
  return {u,dv,entries};
}
async function zipRead(z,name){
  const ent=z.entries[name];if(!ent)return null;
  const lho=ent.lho;
  if(z.dv.getUint32(lho,true)!==0x04034b50)throw new Error("bad zip entry");
  const nlen=z.dv.getUint16(lho+26,true),xlen=z.dv.getUint16(lho+28,true);
  const data=z.u.subarray(lho+30+nlen+xlen,lho+30+nlen+xlen+ent.csz);
  if(ent.method===0)return new TextDecoder().decode(data);
  const ab=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
  return new TextDecoder().decode(ab);
}
// minimal sheet XML parsing (mirrors the Python generator: inline strings AND shared strings)
const ENT={"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"};
function unent(s){return s.indexOf("&")<0?s:s.replace(/&(?:amp|lt|gt|quot|apos|#x?[0-9a-fA-F]+);/g,m=>ENT[m]??String.fromCodePoint(m[2]==="x"||m[2]==="X"?parseInt(m.slice(3,-1),16):parseInt(m.slice(2,-1),10)));}
function colIdx(ref){let n=0;for(let i=0;i<ref.length;i++){const c=ref.charCodeAt(i);if(c>=65&&c<=90)n=n*26+(c-64);else break;}return n-1;}
function parseShared(xml){const out=[];if(!xml)return out;const parts=xml.split("</si>");
  for(let i=0;i<parts.length-1;i++){let s="";const re=/<t[^>]*>([\s\S]*?)<\/t>/g;let m;while(m=re.exec(parts[i]))s+=m[1];out.push(unent(s));}
  return out;}
function parseSheet(xml,ss){const rows=[];const chunks=xml.split("</row>");
  for(let i=0;i<chunks.length-1;i++){
    const d={};const re=/<c ([^>]*?)\/>|<c ([^>]*?)>([\s\S]*?)<\/c>/g;let m;
    while(m=re.exec(chunks[i])){
      if(m[1]!==undefined)continue;                               // self-closing = empty cell
      const attrs=m[2],body=m[3];
      const rm=/r="([A-Z]+)\d*"/.exec(attrs);if(!rm)continue;
      const t=(/t="([^"]+)"/.exec(attrs)||[])[1]||"";
      let val="";
      if(t==="inlineStr"||body.indexOf("<is>")>=0){let s="";const tre=/<t[^>]*>([\s\S]*?)<\/t>/g;let x;while(x=tre.exec(body))s+=x[1];val=unent(s);}
      else{const vm=/<v>([\s\S]*?)<\/v>/.exec(body);val=vm?vm[1]:"";val=(t==="s"&&val!=="")?(ss[+val]??""):unent(val);}
      d[colIdx(rm[1])]=val;
    }
    rows.push(d);
  }
  return rows;}
async function parseXlsx(file){
  const z=await zipEntries(await file.arrayBuffer());
  const ss=parseShared(await zipRead(z,"xl/sharedStrings.xml"));
  const sheet=await zipRead(z,"xl/worksheets/sheet1.xml");
  if(!sheet)throw new Error(file.name+": sheet1 not found");
  return parseSheet(sheet,ss);
}
// data pipeline — a faithful port of build_map.py (locations, dims, cube, zones, P/L/D grids)
function hcol(hdr,pred,what){for(const k in hdr)if(pred(hdr[k]))return +k;throw new Error("column not found: "+what);}
function buildData(invRows,prodRows,srcName,prodName){
  const ih=invRows[0];
  const cS=hcol(ih,h=>h.trim().toLowerCase()==="sku","sku"),cN=hcol(ih,h=>h.startsWith("productName"),"productName"),
        cC=hcol(ih,h=>h.startsWith("Customer"),"Customer"),cL=hcol(ih,h=>h.startsWith("Location"),"Location"),
        cP=hcol(ih,h=>h.startsWith("Stock Property"),"Stock Property"),cQ=hcol(ih,h=>h.startsWith("Total Stock"),"Total Stock");
  let cA=null;for(const k in ih)if(ih[k].startsWith("Area")){cA=+k;break;}   // WMS 库区 name: labels the extra zones
  const locs={},areaOf=new Map();
  for(let i=1;i<invRows.length;i++){const r=invRows[i];
    const loc=(r[cL]||"").trim(),sku=(r[cS]||"").trim();
    if(!loc||!sku)continue;
    (locs[loc]=locs[loc]||[]).push({sku,name:(r[cN]||"").trim(),cust:(r[cC]||"").trim(),
      qty:parseFloat(r[cQ])||0,prop:(r[cP]||"").trim()});
    if(cA!==null&&!areaOf.has(loc))areaOf.set(loc,(r[cA]||"").trim());}
  const need=new Set();for(const c in locs)for(const it of locs[c])need.add(it.sku);
  const dims={};let absent=null;                                   // absent = inventory SKUs the product master does not list at all
  let unit=D.unit||"in";                                           // size unit of the product file the sizes came from
  if(prodRows){
    const ph=prodRows[0];
    const pS=hcol(ph,h=>h.trim()==="SKU","SKU"),pL=hcol(ph,h=>h.startsWith("WMS Length"),"WMS Length"),
          pW=hcol(ph,h=>h.startsWith("WMS Width"),"WMS Width"),pH=hcol(ph,h=>h.startsWith("WMS Height"),"WMS Height"),
          pWt=hcol(ph,h=>h.startsWith("WMS Weight"),"WMS Weight");
    const f=x=>{x=(x||"").trim();if(!x)return null;const v=parseFloat(x);return isNaN(v)?null:v;};
    // UNITS. The export follows the WMS display setting: inches + lb ("in" / "英制 (inch/lb)") or - first seen 2026-12-03 -
    // cm + kg ("cm" / "公制 (cm/kg)"), stated on every row in the two WMS ... UNIT columns. Everything downstream works in
    // inches / lb, so metric rows are converted here, to 3 decimals like the WMS's own inch figures - the same constants
    // and the same rounding as build_map.py. An unknown unit stops the load: a silently wrong unit is a 16x error in every volume.
    let pSU=null,pWU=null;
    for(const k in ph){const h=ph[k];if(pSU===null&&h.startsWith("WMS SIZE UNIT"))pSU=+k;if(pWU===null&&h.startsWith("WMS WEIGHT UNIT"))pWU=+k;}
    const sdiv=u=>{u=(u||"").trim().toLowerCase();if(!u)return null;if(u==="in"||u==="inch"||u==="inches")return 1;if(u==="cm")return 2.54;if(u==="mm")return 25.4;
      throw new Error(`the product file has an unknown size unit "${u}" in its WMS SIZE UNIT column (expected in / cm / mm) — nothing was loaded`);};
    const wmul=u=>{u=(u||"").trim().toLowerCase();if(!u)return null;if(u.includes("kg"))return 2.2046226218;if(u.includes("lb"))return 1;
      throw new Error(`the product file has an unknown weight unit "${u}" in its WMS WEIGHT UNIT column (expected lb / kg) — nothing was loaded`);};
    const r3=x=>Math.floor(x*1000+0.5)/1000;
    let fdiv=1,fmul=1;unit="in";                       // the file's own unit = the first one stated; a row with a blank unit cell uses it
    if(pSU!==null)for(let i=1;i<prodRows.length;i++){const d=sdiv(prodRows[i][pSU]);if(d!==null){fdiv=d;unit=d===1?"in":prodRows[i][pSU].trim().toLowerCase();break;}}
    if(pWU!==null)for(let i=1;i<prodRows.length;i++){const m=wmul(prodRows[i][pWU]);if(m!==null){fmul=m;break;}}
    const cSize=(v,d)=>v===null||d===1?v:r3(v/d),cWt=(v,m)=>v===null||m===1?v:r3(v*m);
    for(let i=1;i<prodRows.length;i++){const r=prodRows[i];const s=(r[pS]||"").trim();
      if(s&&need.has(s)&&!(s in dims)){
        let d=pSU===null?null:sdiv(r[pSU]),m=pWU===null?null:wmul(r[pWU]);if(d===null)d=fdiv;if(m===null)m=fmul;
        dims[s]={l:cSize(f(r[pL]),d),w:cSize(f(r[pW]),d),h:cSize(f(r[pH]),d),wt:cWt(f(r[pWt]),m)};}}
    absent=[];for(const s of need)if(!(s in dims))absent.push(s);absent.sort();
    // a SKU this master lacks or lists blank keeps a size the page has seen before (embedded data, an earlier load)
    for(const s of need){const d=dims[s];if((!d||!d.l)&&DIMCACHE.has(s))dims[s]=DIMCACHE.get(s);}
  }else{for(const s of need){const d=DIMCACHE.get(s)||D.dims[s];if(d)dims[s]=d;}}   // no master given → reuse every size seen so far
  for(const s of need)if(!(s in dims))dims[s]={l:null,w:null,h:null,wt:null};
  // strict zone patterns: a malformed code stays out of the grids and shows up in the Health panel
  const RE_P=/^P\d+-[0-9A-Za-z]+-\d+$/,RE_L=/^L\d+-\d+$/,RE_D=/^D\d+-[A-Za-z]$/;
  const M3=61023.74,CABR=1.2*1.0*1.6*M3,CABP=0.60*0.38*0.30*M3,CABD=20*1.2*1.0*1.6*M3,CABL=1.2*1.0*2.0*M3;
  const cube={};
  for(const loc in locs){
    let cab;
    if(/^9\d\d-\d/.test(loc))cab=CABR;else if(RE_P.test(loc))cab=CABP;
    else if(RE_D.test(loc))cab=CABD;else if(RE_L.test(loc))cab=CABL;else continue;   // extra zones: no slot size defined yet
    let v=0;for(const it of locs[loc]){const d=dims[it.sku];if(d&&d.l)v+=d.l*d.w*d.h*it.qty;}
    cube[loc]=Math.round(v/cab*1000)/1000;
  }
  const zones={};
  for(const loc in locs){if(RE_P.test(loc)||RE_L.test(loc)||RE_D.test(loc)){const k=/^[A-Z]\d+/.exec(loc)[0];(zones[k]=zones[k]||[]).push(loc);}}
  for(const z in zones)zones[z].sort();
  const PW=R.pRowWidth||0,pGrid={};                               // new-P letter rows: fixed width (29 bays × 6)
  for(const z of Object.keys(zones).filter(k=>k[0]==="P").sort((a,b)=>+a.slice(1)-+b.slice(1))){
    const byrow={};
    for(const c of zones[z]){const p=c.split("-");(byrow[p[1]]=byrow[p[1]]||{})[+p[2]]=c;}
    const rl=[];
    for(const r of Object.keys(byrow).sort()){
      const occ=Object.keys(byrow[r]).map(Number).sort((a,b)=>a-b),mx=occ[occ.length-1],dens=mx?occ.length/mx:0;
      const ws=new Set(occ.map(p=>byrow[r][p].split("-")[2].length));
      let w=ws.size===1?[...ws][0]:0;                              // row's position width (new-P is 0-padded)
      const newRow=/^[A-Za-z]+$/.test(r);if(newRow&&!w)w=3;
      const codeFor=p=>byrow[r][p]||(w?`${z}-${r}-${String(p).padStart(w,"0")}`:`${z}-${r}-${p}`);
      let cells,irr;
      if(newRow&&PW){cells=[];for(let p=1;p<=Math.max(mx,PW);p++)cells.push(codeFor(p));irr=false;}
      else if(dens>=0.6){cells=[];for(let p=1;p<=mx;p++)cells.push(codeFor(p));irr=false;}
      else{cells=occ.map(p=>byrow[r][p]);irr=true;}
      rl.push([r,cells,irr]);
    }
    pGrid[z]=rl;
  }
  const L_MAX=R.lMax||36,lGrid=[],dGrid=[];                       // L: every lane has putaway positions 1..lMax; occupied codes beyond ride along as "extra"
  for(const z of Object.keys(zones).filter(k=>k[0]==="L").sort((a,b)=>+a.slice(1)-+b.slice(1))){
    const pos=new Map();
    for(const c of zones[z]){const n=+c.split("-")[1];if(!pos.has(n))pos.set(n,c);}
    const cells=[];for(let p=1;p<=L_MAX;p++)cells.push(pos.get(p)||`${z}-${p}`);
    lGrid.push([z,cells,[...pos.keys()].filter(n=>n>L_MAX).sort((a,b)=>a-b).map(n=>pos.get(n))]);}
  for(const z of Object.keys(zones).filter(k=>k[0]==="D").sort((a,b)=>+a.slice(1)-+b.slice(1))){
    const Ls=zones[z].map(c=>c.split("-")[1]).sort();
    const lo=Ls[0].charCodeAt(0),hi=Ls[Ls.length-1].charCodeAt(0);
    const cells=[];for(let x=lo;x<=hi;x++)cells.push(`${z}-${String.fromCharCode(x)}`);dGrid.push([z,cells]);}
  // ---- extra zones: everything that is not rack / P / L / D (mirror of build_map.py) ----
  // shelf "Z-bay-level-pos" (BG1-07-01-003, O-02-01-001) and numbered spots "Z-n" (S-04, W-12, R-2).
  // Full grid when the shape is known (R.xz) or the zone is >=60% occupied; otherwise occupied-only.
  const XZ=R.xz||{},own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const fam=z=>/^[A-Za-z]+/.exec(z)[0];
  const natkey=z=>{const m=/^([A-Za-z]+)(\d*)$/.exec(z);return[m[1],m[2]?+m[2]:-1];};
  const padw=a=>a.some(s=>s.length>1&&s[0]==="0")?Math.max(...a.map(s=>s.length)):0;   // 0 = unpadded
  const zp=(n,w)=>w?String(n).padStart(w,"0"):String(n);
  const RE_SHELF=/^([A-Za-z]+\d*)-(\d+)-(\d+)-(\d+)$/,RE_SPOT=/^([A-Za-z]+\d*)-(\d+)$/,RE_PLD=/^[PLD]\d+$/;
  const inzone=new Set();for(const z in zones)for(const c of zones[z])inzone.add(c);
  const shelf=new Map(),spots=new Map(),xodd=new Map(),rest=[];
  const push=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v);};
  for(const loc in locs){
    if(inzone.has(loc))continue;
    let m=RE_SHELF.exec(loc);
    if(m&&!RE_PLD.test(m[1])){const k=(+m[2])+"|"+(+m[3])+"|"+(+m[4]);
      if(!shelf.has(m[1]))shelf.set(m[1],new Map());const d=shelf.get(m[1]);
      if(d.has(k))push(xodd,m[1],loc);else d.set(k,{b:+m[2],l:+m[3],p:+m[4],c:loc});continue;}   // dup = same slot, different padding
    m=RE_SPOT.exec(loc);
    if(m&&!RE_PLD.test(m[1])){const k=+m[2];
      if(!spots.has(m[1]))spots.set(m[1],new Map());const d=spots.get(m[1]);
      if(d.has(k))push(xodd,m[1],loc);else d.set(k,loc);continue;}
    rest.push(loc);
  }
  for(const loc of rest){const pre=loc.split("-")[0];if(shelf.has(pre)||spots.has(pre))push(xodd,pre,loc);}   // e.g. "O-12-01-01-001"
  const xGrid=[];                                                  // [zone, "shelf"|"spots", irregular?, bays|cells, odd codes]
  const zs=[...new Set([...shelf.keys(),...spots.keys()])].sort((a,b)=>{const x=natkey(a),y=natkey(b);return x[0]<y[0]?-1:x[0]>y[0]?1:x[1]-y[1];});
  for(const z of zs){
    const f=fam(z),cfg=own(XZ,f)?XZ[f]:{};let odd=(xodd.get(z)||[]).slice().sort();
    if(shelf.has(z)){
      const d=shelf.get(z),vals=[...d.values()],seg=vals.map(v=>v.c.split("-"));
      const wb=padw(seg.map(s=>s[1])),wl=padw(seg.map(s=>s[2])),wp=padw(seg.map(s=>s[3]));
      let mb=0,ml=0,mp=0,reg;for(const v of vals){mb=Math.max(mb,v.b);ml=Math.max(ml,v.l);mp=Math.max(mp,v.p);}
      if(cfg.bays){mb=Math.max(mb,cfg.bays);ml=Math.max(ml,cfg.levels||1);mp=Math.max(mp,cfg.pos);reg=true;}
      else reg=!cfg.noEmpty&&mb*ml*mp>0&&vals.length/(mb*ml*mp)>=0.6;
      const bays=[];                                               // [bay label, [[level label, [codes]], ...]]
      if(reg){const drawn=new Set();
        for(let b=1;b<=mb;b++){const lv=[];
          for(let l=1;l<=ml;l++){const cs=[];
            for(let p=1;p<=mp;p++){const v=d.get(b+"|"+l+"|"+p),c=v?v.c:`${z}-${zp(b,wb)}-${zp(l,wl)}-${zp(p,wp)}`;cs.push(c);drawn.add(c);}
            lv.push([zp(l,wl),cs]);}
          bays.push([zp(b,wb),lv]);}
        odd=odd.concat(vals.filter(v=>!drawn.has(v.c)).map(v=>v.c)).sort();   // e.g. a "00" index
      }else{
        for(const b of [...new Set(vals.map(v=>v.b))].sort((p,q)=>p-q)){const lv=[];
          for(const l of [...new Set(vals.filter(v=>v.b===b).map(v=>v.l))].sort((p,q)=>p-q))
            lv.push([zp(l,wl),vals.filter(v=>v.b===b&&v.l===l).sort((p,q)=>p.p-q.p).map(v=>v.c)]);
          bays.push([zp(b,wb),lv]);}
      }
      xGrid.push([z,"shelf",!reg,bays,odd]);odd=[];
    }
    if(spots.has(z)){
      const d=spots.get(z),vals=[...d.values()],w=padw(vals.map(c=>c.split("-")[1]));
      let mx=0;for(const k of d.keys())mx=Math.max(mx,k);
      const reg=!cfg.noEmpty&&mx>0&&d.size/mx>=0.6;let cells;
      if(reg){cells=[];for(let p=1;p<=mx;p++)cells.push(d.get(p)||`${z}-${zp(p,w)}`);
        const drawn=new Set(cells);odd=odd.concat(vals.filter(c=>!drawn.has(c))).sort();}
      else cells=[...d.keys()].sort((p,q)=>p-q).map(k=>d.get(k));
      xGrid.push([z,"spots",!reg,cells,odd]);
    }
  }
  const areas={},gotArea=new Set();                                // zone -> WMS area name (most common; first seen wins ties)
  for(const x of xGrid){
    const cells=[];
    if(x[1]==="shelf"){for(const b of x[3])for(const l of b[1])for(const c of l[1])cells.push(c);}else for(const c of x[3])cells.push(c);
    for(const c of x[4])cells.push(c);
    const cnt=new Map();for(const c of cells){const a=areaOf.get(c);if(a)cnt.set(a,(cnt.get(a)||0)+1);}
    if(cnt.size&&!gotArea.has(x[0])){let best=null,bn=0;for(const [a,n] of cnt)if(n>bn){best=a;bn=n;}areas[x[0]]=best;gotArea.add(x[0]);}
  }
  return {src:srcName,prod:prodName||null,unit,locations:locs,dims,absent,cube,zones,pGrid,lGrid,dGrid,xGrid,areas};
}
function swapData(nd){
  for(const k of Object.keys(LOC))delete LOC[k];Object.assign(LOC,nd.locations);
  D.dims=nd.dims;D.cube=nd.cube;D.zones=nd.zones;D.pGrid=nd.pGrid;D.lGrid=nd.lGrid;D.dGrid=nd.dGrid;D.xGrid=nd.xGrid||[];D.areas=nd.areas||{};D.src=nd.src;
  D.absent=nd.absent||null;if(nd.prod)D.prod=nd.prod;D.unit=nd.unit||"in";
  cacheDims(D.dims);indexXzones();recomputePillars();HITS=new Set();document.getElementById('q').value="";render();
}
async function rebuildFrom(invFile,prodFile){
  LOADS++;
  lstat("parsing "+invFile.name+" …");
  const invRows=await parseXlsx(invFile);
  let prodRows=null;
  if(prodFile){lstat("parsing "+prodFile.name+" …");prodRows=await parseXlsx(prodFile);}
  const nd=buildData(invRows,prodRows,invFile.name,prodFile?prodFile.name:null);
  swapData(nd);
  try{await idbKV("set","dataset",{src:nd.src,when:Date.now(),v:PIPE_V,data:nd});}catch(e){}  // survive reopen
  recordSnapshot();
  lstat("✓ "+invFile.name+(prodFile?" + dims master":" (kept current dims)")+" · "+new Date().toLocaleTimeString());
}
// folder access: pick the nj05 folder ONCE, then one click re-reads the newest exports
function idbKV(mode,k,v){const op=new Promise((res,rej)=>{const o=indexedDB.open("wmap",1);
  o.onupgradeneeded=()=>o.result.createObjectStore("kv");
  o.onerror=()=>rej(o.error);o.onblocked=()=>rej(new Error("idb blocked"));
  o.onsuccess=()=>{const db=o.result,t=db.transaction("kv",mode==="get"?"readonly":"readwrite").objectStore("kv");
    const r=mode==="get"?t.get(k):t.put(v,k);
    r.onsuccess=()=>{db.close();res(r.result);};r.onerror=()=>{db.close();rej(r.error);};};});
  return Promise.race([op,new Promise((_,rej)=>setTimeout(()=>rej(new Error("idb timeout")),1500))]);}
async function loadNewest(){
  try{
    if(!window.showDirectoryPicker){document.getElementById('pickFiles').click();return;}
    let dir=null;
    try{dir=await idbKV("get","dir");}catch(e){}
    if(dir){try{
      let p=await dir.queryPermission({mode:"read"});
      if(p!=="granted")p=await dir.requestPermission({mode:"read"});
      if(p!=="granted")dir=null;
    }catch(e){dir=null;}}
    if(!dir){dir=await showDirectoryPicker({id:"nj05"});try{await idbKV("set","dir",dir);}catch(e){}}
    let inv=null,prod=null,invT=0,prodT=0;
    for await(const h of dir.values()){
      if(h.kind!=="file"||!/\.xlsx$/i.test(h.name))continue;
      if(/^ProductInventory/i.test(h.name)){const f=await h.getFile();if(f.lastModified>invT){invT=f.lastModified;inv=f;}}
      else if(/^WMS_PRODUCT/i.test(h.name)){const f=await h.getFile();if(f.lastModified>prodT){prodT=f.lastModified;prod=f;}}
    }
    if(!inv){lstat("no ProductInventory*.xlsx in that folder");return;}
    await rebuildFrom(inv,prod);
  }catch(e){if(e&&e.name==="AbortError")return;lstat("✗ "+(e&&e.message||e));console.error(e);}
}
function routeFiles(files){
  const xs=[...files].filter(f=>/\.xlsx$/i.test(f.name));
  const inv=xs.find(f=>/ProductInventory/i.test(f.name)),prod=xs.find(f=>/WMS_PRODUCT/i.test(f.name));
  if(!inv){lstat(xs.length?"need the ProductInventory export (WMS_PRODUCT alone isn't enough)":"drop the .xlsx export file");return;}
  rebuildFrom(inv,prod||null).catch(e=>{lstat("✗ "+e.message);console.error(e);});
}
render();
(async function(){recordSnapshot();})();   // office system: the stock is its own (office/map2d.py)

/* ---- the office system's bridge (office/map2d/bridge.js; appended after the 2D map's own script by office/map2d.py) ----
   1. The buttons: data-act / data-arg in place of onclick="…", calling the same functions (only these).
   2. What the address asks for: ?find=<location, SKU or name> marks and opens it; ?client=<code> marks that client's locations.
   3. On a phone: the detail panel slides up from the bottom and has a close button; the floor plan can be zoomed. */
(function () {
  'use strict';
  const ACTS = { showList: 1, showHealth: 1, showRecovery: 1, showTrend: 1, pvCSV: 1, closeList: 1, print: 1 };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-act]');
    if (!b || !ACTS[b.dataset.act]) return;
    if (b.dataset.act === 'print') { window.print(); return; }
    const fn = window[b.dataset.act];
    if (typeof fn === 'function') { if (b.dataset.arg !== undefined) fn(b.dataset.arg); else fn(); }
  });

  // ---- the detail panel on a phone: a sheet from the bottom while it shows a bay or a location
  const side = document.getElementById('side'), body = document.body;
  const PHONE = window.matchMedia('(max-width:760px)');
  const shut = document.createElement('button');
  shut.type = 'button'; shut.className = 'x sideclose'; shut.textContent = '✕ Close'; shut.setAttribute('aria-label', 'Close the detail panel');
  shut.addEventListener('click', () => body.classList.remove('sideopen'));
  new MutationObserver(() => {                       // each click fills the panel anew: the close button goes back on top
    if (!side.contains(shut)) side.insertBefore(shut, side.firstChild);
    if (PHONE.matches && side.querySelector('.det')) body.classList.add('sideopen');
  }).observe(side, { childList: true });

  // ---- zoom for the floor plan (its cells are 7 px; on a phone the plan keeps its laptop layout and pans sideways)
  const floor = document.querySelector('.floorin'), pan = document.querySelector('.floorscroll');
  let z = 1;
  try { z = parseFloat(localStorage.getItem('omp.map2d.zoom')) || 1; } catch (e) { z = 1; }
  const zbox = document.createElement('div');
  zbox.className = 'zbox';
  zbox.innerHTML = '<span class="sub">map size</span><button type="button" class="x" data-z="-" aria-label="Smaller">−</button><span class="sub" id="zval"></span>'
    + '<button type="button" class="x" data-z="+" aria-label="Bigger">+</button><button type="button" class="x" data-z="fit">Whole width</button>';
  const setZ = (v, down) => {
    z = Math.max(0.15, Math.min(4, (down ? Math.floor : Math.round)(v * 20) / 20));
    if (floor) floor.style.zoom = z;
    document.getElementById('zval').textContent = Math.round(z * 100) + '%';
    try { localStorage.setItem('omp.map2d.zoom', String(z)); } catch (e) { /* this browser keeps nothing: fine */ }
  };
  zbox.addEventListener('click', (e) => {
    const b = e.target.closest('[data-z]');
    if (!b) return;
    if (b.dataset.z === 'fit') { if (floor && pan) setZ(z * pan.clientWidth / Math.max(1, floor.getBoundingClientRect().width), true); }
    else setZ(z + (b.dataset.z === '+' ? 0.25 : -0.25));
  });
  const legend = document.getElementById('legend');
  if (legend && legend.parentNode) legend.parentNode.insertBefore(zbox, legend);
  setZ(z);

  // ---- what the address asks for
  const q = new URLSearchParams(location.search);
  const cellOf = (c) => [...document.querySelectorAll('.cell')].find((el) => (el.title || '').startsWith(c + ' ') || el.title === c);
  const find = (q.get('find') || '').trim().slice(0, 80);
  const client = (q.get('client') || '').trim().slice(0, 40);
  if (client) {
    const codes = new Set(Object.keys(LOC).filter((c) => LOC[c].some((it) => {
      const cu = String(it.cust || '');
      return cu === client || cu.endsWith('(' + client + ')') || cu.endsWith('（' + client + '）');
    })));
    HITS = codes; render();
    const name = q.get('name') || client;
    side.innerHTML = '';
    const det = document.createElement('div'); det.className = 'det';
    const h = document.createElement('h2'); h.textContent = name; det.appendChild(h);
    const s = document.createElement('div'); s.className = 'sub';
    s.textContent = codes.size ? codes.size + ' location' + (codes.size === 1 ? '' : 's') + ' hold this client\'s stock: marked on the map. Click one for its lines.'
      : 'No stock of this client is on the map.';
    det.appendChild(s); side.appendChild(det);
    const first = [...codes].sort()[0];
    if (first) { const el = cellOf(first); if (el) el.scrollIntoView({ block: 'center', inline: 'center' }); }
  } else if (find) {
    const code = Object.keys(LOC).find((c) => c.toLowerCase() === find.toLowerCase()) || (cellOf(find) ? find : '');
    if (code) {
      HITS = new Set([code]); render(); inspectLoc(code);
      const el = cellOf(code); if (el) el.scrollIntoView({ block: 'center', inline: 'center' });
    } else {
      const box = document.getElementById('q'); box.value = find; box.dispatchEvent(new Event('input'));
    }
  }
})();
