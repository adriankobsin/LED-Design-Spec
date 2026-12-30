
window.startEditor=async function(cfg){
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const CATS=['Ceiling','Low level','Cabinet','Wall / vertical','Sauna / steam','Other'];
function decks(){return(typeof S!=='undefined'&&S&&S.decks&&S.decks.length)?S.decks.map(d=>d.name):DECKS0}
const DECKS0=['Sun Deck','Bridge Deck',"Owner's Deck",'Main Deck','Lower Deck','Tank Deck'];
const PT=0.0254/72;
const PID=cfg.projectId;
const DEFAULT_STATE={v:1,allowance:0.1,next:1,cal:{},lines:[],types:[{id:'T1',code:'INT-COB-TW',name:'COB tunable white 24 V',area:'Interior',wpm:12,ip:'IP20',cct:'2700-6500 K',color:'#ff4f00',ctrl:'Tunable',v:24,maxRun:5},{id:'T2',code:'INT-COB-3000',name:'COB 3000 K CRI 95 24 V',area:'Interior',wpm:10,ip:'IP20',cct:'3000 K',color:'#d99a00',ctrl:'Single',v:24,maxRun:5},{id:'T3',code:'EXT-NEON-TW',name:'Neon flex tunable white 24 V',area:'Exterior',wpm:10,ip:'IP67',cct:'2700-6500 K',color:'#0a7cff',ctrl:'Tunable',v:24,maxRun:5},{id:'T4',code:'EXT-NEON-3000',name:'Neon flex 3000 K 24 V',area:'Exterior',wpm:8.3,ip:'IP67',cct:'3000 K',color:'#00a37a',ctrl:'Single',v:24,maxRun:5},{id:'T5',code:'WET-NEON-RGBW',name:'RGBW neon flex 24 V, IP68 sauna / steam rated',area:'Interior',wpm:14.4,lmpm:420,ip:'IP68',cct:'RGB + 3000 K',color:'#c2255c',ctrl:'RGBW',v:24,maxRun:5,note:'High-temperature silicone neon rated for sauna use; mount drivers outside the hot room'}]};
let PROJ;{const r=await fetch(`/api/projects/${PID}`);if(!r.ok){document.querySelector('#loadTxt').textContent=r.status===404||r.status===403?'You do not have access to this project, or it no longer exists.':'Could not load the project ('+r.status+').';return}PROJ=await r.json()}
PROJ.sheets=PROJ.sheets||[];
let S=PROJ.state&&PROJ.state.lines?PROJ.state:JSON.parse(JSON.stringify(DEFAULT_STATE));if(!S.cal)S.cal={};
let BASE=PROJ.version;let EMB_STAMP=BASE;const ROLE=PROJ.role;const CAN=ROLE!=='viewer';
let META={sheets:[],snaps:{},ref:{}}, view={x:0,y:0,z:1}, rv=null, page=null, pdf=null, sheet=0, renderTask=null, rTimer=null;
let tool='draw', ortho=false, arcNext=false, showRef=true;
let draft=null;          // {pts:[], arcs:{}, pendingMid:null}
let selId=null, selV=-1, hover=null, cur=null, calPts=null;
let undo=[], redo=[], dirty=false;
const stage=$('#stage'), cv=$('#cv'), ov=$('#ov');
const HK={};

/* ---------- persistence (browser draft) ---------- */
const LSK='ledtakeoff-draft-'+PID;
function lsGet(){try{return JSON.parse(localStorage.getItem(LSK)||'null')}catch(e){return null}}
function lsSet(o){try{if(o===null)localStorage.removeItem(LSK);else localStorage.setItem(LSK,JSON.stringify(o))}catch(e){}}
const d0=lsGet();
let restored=false;
if(CAN&&d0&&d0.base===EMB_STAMP&&d0.dirty&&d0.state){S=d0.state;if(d0.sheets)PROJ.sheets=d0.sheets;restored=true;dirty=true}
function touch(){dirty=true;lsSet({base:EMB_STAMP,dirty:true,state:S,sheets:PROJ.sheets});saveUI()}
function snapshot(){undo.push(JSON.stringify(S));if(undo.length>120)undo.shift();redo=[]}
function change(fn){snapshot();fn();touch();draw();panel()}

/* ---------- geometry ---------- */
const mpp=si=>S.cal[si]?S.cal[si]:((META.sheets[si]&&META.sheets[si].scale)?META.sheets[si].scale*PT:PT);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]], add=(a,b)=>[a[0]+b[0],a[1]+b[1]], mul=(a,k)=>[a[0]*k,a[1]*k];
const len=a=>Math.hypot(a[0],a[1]), unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l]};
function circ(a,m,b){const ax=a[0],ay=a[1],bx=m[0],by=m[1],cx=b[0],cy=b[1];const d=2*(ax*(by-cy)+bx*(cy-ay)+cx*(ay-by));if(Math.abs(d)<1e-9)return null;
 const ux=((ax*ax+ay*ay)*(by-cy)+(bx*bx+by*by)*(cy-ay)+(cx*cx+cy*cy)*(ay-by))/d, uy=((ax*ax+ay*ay)*(cx-bx)+(bx*bx+by*by)*(ax-cx)+(cx*cx+cy*cy)*(bx-ax))/d;
 const r=Math.hypot(ax-ux,ay-uy);const t0=Math.atan2(ay-uy,ax-ux),tm=Math.atan2(by-uy,bx-ux),t1=Math.atan2(cy-uy,cx-ux);
 const norm=t=>{while(t<0)t+=2*Math.PI;while(t>=2*Math.PI)t-=2*Math.PI;return t};
 let ccw=norm(t1-t0), mm=norm(tm-t0); let dt= mm<=ccw? ccw : ccw-2*Math.PI;
 return{c:[ux,uy],r,t0,dt}}
// Build geometry pieces for a line: [{k:'L',a,b,len}|{k:'A',a,b,c,r,t0,dt,len}]
function pieces(L,si){
 const P=L.pts, n=P.length, out=[]; if(n<2)return out;
 const scale=mpp(si); const tin=new Array(n).fill(null), tout=new Array(n).fill(null), fil=new Array(n).fill(null);
 for(let j=1;j<n-1;j++){const r=(L.rad&&L.rad[j])||0;if(!r||L.arcs[j-1]||L.arcs[j])continue;
  const u1=unit(sub(P[j],P[j-1])),u2=unit(sub(P[j+1],P[j]));const dot=Math.max(-1,Math.min(1,u1[0]*u2[0]+u1[1]*u2[1]));const phi=Math.acos(dot);if(phi<1e-4)continue;
  let rp=r/1000/scale;let t=rp*Math.tan(phi/2);const lim=Math.min(len(sub(P[j],P[j-1])),len(sub(P[j+1],P[j])))/2;if(t>lim){t=lim;rp=t/Math.tan(phi/2)}
  const A=sub(P[j],mul(u1,t)),B=add(P[j],mul(u2,t));tin[j]=A;tout[j]=B;const cr=u1[0]*u2[1]-u1[1]*u2[0];fil[j]={a:A,b:B,r:rp,sw:cr>0?1:0,len:rp*phi}}
 for(let i=0;i<n-1;i++){
  const a=tout[i]||P[i], b=tin[i+1]||P[i+1];
  if(L.arcs[i]){const c=circ(P[i],L.arcs[i],P[i+1]);if(c){out.push({k:'A',a:P[i],b:P[i+1],c:c.c,r:c.r,t0:c.t0,dt:c.dt,len:c.r*Math.abs(c.dt),seg:i});}else out.push({k:'L',a:P[i],b:P[i+1],len:len(sub(P[i+1],P[i])),seg:i})}
  else out.push({k:'L',a,b,len:len(sub(b,a)),seg:i});
  if(fil[i+1])out.push({k:'F',...fil[i+1],seg:i,v:i+1});
 }
 return out}
function lineLen(L){const pcs=pieces(L,L.sheet);return pcs.reduce((s,p)=>s+p.len,0)*mpp(L.sheet)}
function segLens(L){const pcs=pieces(L,L.sheet),k=mpp(L.sheet),o=new Array(Math.max(0,L.pts.length-1)).fill(0);for(const p of pcs){if(p.k==='F'){o[p.seg]+=p.len*k/2;if(p.seg+1<o.length)o[p.seg+1]+=p.len*k/2}else o[p.seg]+=p.len*k}return o}
const total=L=>lineLen(L)*(+L.mult||1)+(+L.extra||0);
const typ=id=>S.types.find(t=>t.id===id)||{code:'—',name:'No type',color:'#888',wpm:0,area:''};
const fmt=(v,d=2)=>(+v).toLocaleString('en-GB',{minimumFractionDigits:d,maximumFractionDigits:d});

/* ---------- view & render ---------- */
const W2S=p=>[(p[0]-view.x)*view.z,(p[1]-view.y)*view.z];
const S2W=p=>[p[0]/view.z+view.x,p[1]/view.z+view.y];
function fit(){const s=META.sheets[sheet];if(!s)return;const _=0,r=stage.getBoundingClientRect();const z=Math.min(r.width/s.w,r.height/s.h)*0.96;view={z,x:-(r.width/z-s.w)/2,y:-(r.height/z-s.h)/2};queue();draw()}
function cssCanvas(){if(!rv)return;const k=view.z/rv.z;cv.style.transform=`translate(${(rv.x-view.x)*view.z}px,${(rv.y-view.y)*view.z}px) scale(${k})`}
function queue(){cssCanvas();clearTimeout(rTimer);rTimer=setTimeout(render,140)}
async function render(){if(!page)return;const r=stage.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
 if(renderTask){try{renderTask.cancel()}catch(e){}}
 const off=document.createElement('canvas');off.width=Math.max(1,Math.round(r.width*dpr));off.height=Math.max(1,Math.round(r.height*dpr));
 const ctx=off.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,off.width,off.height);
 const v={...view};const vp=page.getViewport({scale:v.z*dpr});
 renderTask=page.render({canvasContext:ctx,viewport:vp,transform:[1,0,0,1,-v.x*v.z*dpr,-v.y*v.z*dpr],background:'#fff'});
 try{await renderTask.promise}catch(e){return}
 cv.width=off.width;cv.height=off.height;cv.style.width=r.width+'px';cv.style.height=r.height+'px';cv.getContext('2d').drawImage(off,0,0);rv=v;cssCanvas()}
const pdfDocs={};
async function openSheet(i){if(!META.sheets[+i])return;sheet=+i;selId=null;selV=-1;draft=null;calPts=null;$('#sheetSel').value=sheet;page=null;rv=null;
 const ctx=cv.getContext('2d');ctx.clearRect(0,0,cv.width,cv.height);
 const s=META.sheets[sheet];$('#load').hidden=false;$('#loadTxt').textContent='Loading '+s.label+'…';
 try{if(!pdfDocs[s.file]){const task=pdfjsLib.getDocument(fileBytes[s.file]?{data:new Uint8Array(fileBytes[s.file].slice(0))}:{url:'/api/files/'+s.file});
  task.onProgress=p=>{$('#loadTxt').textContent=`Loading ${s.label}… ${Math.round(p.loaded/1e6*10)/10} MB`};pdfDocs[s.file]=task.promise}
  pdf=await pdfDocs[s.file];if(sheet!==+i)return;page=await pdf.getPage(s.page||1);$('#load').hidden=true;fit();render();
 }catch(e){$('#loadTxt').textContent='Could not load this sheet: '+e.message}
 panel();draw()}

/* ---------- overlay ---------- */
function pathD(L,si,extra){const pcs=pieces(L,si);if(!pcs.length)return'';let d='';let first=true;
 for(const p of pcs){const a=W2S(p.a),b=W2S(p.b);if(first){d+=`M${a[0]},${a[1]}`;first=false}else d+=`L${a[0]},${a[1]}`;
  if(p.k==='L')d+=`L${b[0]},${b[1]}`;
  else if(p.k==='F')d+=`A${p.r*view.z},${p.r*view.z} 0 0 ${p.sw} ${b[0]},${b[1]}`;
  else{const big=Math.abs(p.dt)>Math.PI?1:0,sw=p.dt>0?1:0;d+=`A${p.r*view.z},${p.r*view.z} 0 ${big} ${sw} ${b[0]},${b[1]}`}}
 return d}
function draw(){if(!META||!META.sheets[sheet]){ov.innerHTML='';$('#hScale').textContent='';$('#hZoom').textContent='';return}
 const r=stage.getBoundingClientRect();let h='';
 if(showRef&&META.ref&&META.ref[sheet]){for(const g of META.ref[sheet]){let pts='';for(const p of g.p){const s=W2S(p);pts+=`<circle cx="${s[0]}" cy="${s[1]}" r="${Math.max(2,Math.min(5,view.z*1.6))}"/>`}
   const s0=W2S(g.p[0]);h+=`<g fill="#ffb800" fill-opacity=".45" stroke="#c77d00" stroke-width=".6">${pts}</g><text x="${s0[0]+6}" y="${s0[1]-6}" fill="#8a5300" style="font-size:11px">${esc(g.l)}</text>`}}
 let schTop='';if(showSch){const sv=schemSVG();const i=sv.indexOf('<g data-eq');h+=i<0?sv:sv.slice(0,i);schTop=i<0?'':sv.slice(i)}
 for(const L of S.lines.filter(l=>l.sheet===sheet)){const t=typ(L.type),sel=L.id===selId;const d=pathD(L,sheet);
  h+=`<path d="${d}" fill="none" stroke="#fff" stroke-width="${sel?9:7}" stroke-linejoin="round" stroke-linecap="round" opacity=".85"/><path d="${d}" fill="none" stroke="${esc(t.color)}" stroke-width="${sel?5:3.5}" stroke-linejoin="round" stroke-linecap="round"/>`;
  const e=W2S(L.pts[L.pts.length-1]);h+=`<text x="${e[0]+8}" y="${e[1]+4}" fill="${esc(t.color)}">${esc(L.ref)} ${fmt(lineLen(L))} m${(+L.mult||1)!==1?' ×'+esc(L.mult):''}</text>`;
  if(sel){L.pts.forEach((p,i)=>{const s=W2S(p);h+=`<rect data-v="${i}" x="${s[0]-4.5}" y="${s[1]-4.5}" width="9" height="9" fill="${i===selV?'#ff4f00':'#fff'}" stroke="#111" stroke-width="1.3" style="cursor:move"/>`;
    if(i<L.pts.length-1){const q=W2S(L.pts[i+1]);let m=[(s[0]+q[0])/2,(s[1]+q[1])/2];if(L.arcs[i])m=W2S(L.arcs[i]);
     if(L.arcs[i])h+=`<circle data-m="${i}" cx="${m[0]}" cy="${m[1]}" r="7" fill="#fff" stroke="#ff4f00" stroke-width="2" style="cursor:move"/>`;
     }});{const k=Math.floor((L.pts.length-1)/2);const a=W2S(L.pts[k]),b=W2S(L.pts[Math.min(k+1,L.pts.length-1)]);const c=[(a[0]+b[0])/2,(a[1]+b[1])/2];const t=`${L.ref} · ${fmt(total(L),2)} m total`;const w=t.length*7.2+16;
     h+=`<g style="pointer-events:none"><rect x="${c[0]-w/2}" y="${c[1]-30}" width="${w}" height="22" rx="11" fill="#ff4f00"/><text x="${c[0]}" y="${c[1]-15}" text-anchor="middle" fill="#fff" style="stroke:none;font-size:13px">${esc(t)}</text></g>`}}}
 if(draft&&draft.pts.length){const L={pts:draft.pts.concat(cur?[cur]:[]),arcs:{...draft.arcs},rad:{}};if(draft.pendingMid&&cur){L.arcs[draft.pts.length-1]=draft.pendingMid}
  const d=pathD(L,sheet);h+=`<path d="${d}" fill="none" stroke="#ff4f00" stroke-width="3" stroke-dasharray="8 5"/>`;
  draft.pts.forEach(p=>{const s=W2S(p);h+=`<circle cx="${s[0]}" cy="${s[1]}" r="4" fill="#ff4f00"/>`});
  if(draft.pendingMid){const s=W2S(draft.pendingMid);h+=`<circle cx="${s[0]}" cy="${s[1]}" r="5" fill="none" stroke="#ff4f00" stroke-width="2"/>`}
  if(cur){const s=W2S(cur);const lt=pieces(L,sheet).reduce((a,p)=>a+p.len,0)*mpp(sheet);const last=draft.pts[draft.pts.length-1];const seg=len(sub(cur,last))*mpp(sheet);
   h+=`<text x="${s[0]+14}" y="${s[1]+22}" fill="#ff4f00">${draft.pendingMid?'curve':'segment '+fmt(seg,3)+' m'} · total ${fmt(lt,3)} m</text>`}}
 if(calPts){calPts.forEach(p=>{const s=W2S(p);h+=`<circle cx="${s[0]}" cy="${s[1]}" r="5" fill="#0a7cff"/>`});if(calPts.length===1&&cur){const a=W2S(calPts[0]),b=W2S(cur);h+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#0a7cff" stroke-width="2"/>`}}
 if(hover){const s=W2S(hover);h+=`<circle cx="${s[0]}" cy="${s[1]}" r="9" fill="none" stroke="#00c27a" stroke-width="2"/>`}
 if(HK.overlay)h+=HK.overlay();h+=schTop;if(HK.overlayTop)h+=HK.overlayTop();ov.innerHTML=h;
 $('#drawBar').hidden=!((tool==='draw'&&draft&&draft.pts.length)||(HK.barOn&&HK.barOn()));$('#dFin').disabled=HK.barOn&&HK.barOn()?!HK.barFin():!(draft&&draft.pts.length>=2);
 const sc=META.sheets[sheet];$('#hScale').textContent=!sc?'':S.cal[sheet]?`Calibrated 1:${fmt(S.cal[sheet]/PT,1)}`:(sc.scale?`Scale 1:${fmt(sc.scale,sc.scale%1?2:0)}`:'Scale not set – calibrate');
 $('#hZoom').textContent=`Zoom ${fmt(view.z/ (stage.getBoundingClientRect().width/sc.w),1)}×`;
 $('#hCur').textContent=cur?`x ${fmt(cur[0]*mpp(sheet),3)} m · y ${fmt(cur[1]*mpp(sheet),3)} m`:'';
 tipUI()}
function tipUI(){const t=$('#tip');let s='';if(HK.tip){const x=HK.tip(tool);if(x){t.textContent=x;return}}
 if(tool==='draw')s=draft&&draft.pts.length?(draft.pendingMid?'Curve: tap the end point':(arcNext?'Curve: tap a point on the curve':'Tap the next corner, then press Finish line')):'Tap the start of a new LED line';
 else if(tool==='cal')s=calPts&&calPts.length?'Click the other end of the known dimension':'Calibrate: click one end of a known dimension';
 else s='Click a line to select · drag handles to edit';
 t.textContent=s}

/* ---------- snapping ---------- */
function snap(w,ev,from){let p=w;hover=null;
 if(from&&(ortho||ev.shiftKey)){const d=sub(w,from),a=Math.atan2(d[1],d[0]),st=Math.PI/4,q=Math.round(a/st)*st,l=len(d);p=[from[0]+Math.cos(q)*l,from[1]+Math.sin(q)*l]}
 if(ev.altKey)return p;
 const tol=10/view.z;let best=null,bd=tol;
 const cand=[];for(const L of S.lines)if(L.sheet===sheet&&!(L.id===selId&&selV>=0))cand.push(...L.pts);if(draft)cand.push(...draft.pts);if(HK.cands)cand.push(...HK.cands());
 const sn=META.snaps[sheet]||[];
 for(const c of cand){const d=Math.hypot(c[0]-p[0],c[1]-p[1]);if(d<bd){bd=d;best=c}}
 if(!best)for(const c of sn){const d=Math.hypot(c[0]-p[0],c[1]-p[1]);if(d<bd){bd=d;best=c}}
 if(best){hover=best;if(from&&(ortho||ev.shiftKey)){const d=sub(best,from);if(Math.abs(d[0])<tol)return[from[0],best[1]];if(Math.abs(d[1])<tol)return[best[0],from[1]];return p}return[best[0],best[1]]}
 return p}

/* ---------- pointer handling ---------- */
const ptrs=new Map();let drag=null,pinch=null,lastTap=0;
function local(ev){const r=stage.getBoundingClientRect();return[ev.clientX-r.left,ev.clientY-r.top]}
stage.addEventListener('pointerdown',ev=>{if(ev.target.closest&&ev.target.closest('.ovl'))return;stage.setPointerCapture(ev.pointerId);ptrs.set(ev.pointerId,local(ev));
 if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d:len(sub(a,b)),z:view.z,c:S2W(mul(add(a,b),.5))};drag=null;return}
 const s=local(ev),w=S2W(s);const t=ev.target;
 if(HK.down){const r=HK.down(ev,w,s,t,tool);if(r){drag=r;return}}
 const eqEl=t.closest&&t.closest('[data-eq]');if(eqEl&&CAN&&tool==='sel'&&SCH){const dd=SCH.drivers.find(x=>x.id===eqEl.dataset.eq);if(dd){snapshot();drag={k:'eq',id:dd.id,off:sub(w,[dd.x,dd.y]),moved:false};return}}
 if(tool==='sel'&&t.dataset&&t.dataset.v!==undefined){selV=+t.dataset.v;snapshot();drag={k:'v',moved:false};draw();panel();return}
 if(tool==='sel'&&t.dataset&&t.dataset.m!==undefined){snapshot();drag={k:'m',i:+t.dataset.m,moved:false};return}
 drag={k:'pan',s,v:{...view},moved:false,btn:ev.button}});
stage.addEventListener('pointermove',ev=>{if(ev.target.closest&&ev.target.closest('.ovl'))return;const s=local(ev);if(ptrs.has(ev.pointerId))ptrs.set(ev.pointerId,s);
 if(pinch&&ptrs.size===2){const [a,b]=[...ptrs.values()];const z=Math.max(0.05,Math.min(60,pinch.z*len(sub(a,b))/pinch.d));const m=mul(add(a,b),.5);view={z,x:pinch.c[0]-m[0]/z,y:pinch.c[1]-m[1]/z};queue();draw();return}
 const w=S2W(s);
 if(drag&&drag.k==='pan'&&ptrs.size){const d=sub(s,drag.s);if(len(d)>4)drag.moved=true;if(drag.moved){view={...drag.v,x:drag.v.x-d[0]/view.z,y:drag.v.y-d[1]/view.z};queue()}}
 if(drag&&drag.k==='v'){const L=S.lines.find(l=>l.id===selId);const prev=selV>0?L.pts[selV-1]:null;const p=snap(w,ev,prev);L.pts[selV]=p;drag.moved=true;dirtyLive()}
 if(drag&&drag.k==='eq'){const p=sub(w,drag.off);if(!S.equip)S.equip={};S.equip[drag.id]={sheet,x:p[0],y:p[1],v:2};drag.moved=true;dirtyLive()}
 if(drag&&drag.k==='ext'){drag.move(w,ev);drag.moved=true;touch();draw();return}
 if(drag&&drag.k==='m'){const L=S.lines.find(l=>l.id===selId);L.arcs[drag.i]=w;drag.moved=true;dirtyLive()}
 if(tool==='draw'&&draft){const last=draft.pts[draft.pts.length-1];cur=snap(w,ev,draft.pendingMid?null:last)}
 else if(HK.moveTool&&HK.moveTool(tool,w,ev)){}
 else if(tool==='draw'||tool==='cal'){cur=snap(w,ev,calPts&&calPts[0])}else{cur=w;hover=null}
 draw()});
function dirtyLive(){touch();draw()}
stage.addEventListener('pointerup',ev=>{if(ev.target.closest&&ev.target.closest('.ovl'))return;ptrs.delete(ev.pointerId);if(pinch){if(ptrs.size<2)pinch=null;return}
 const d=drag;drag=null;if(!d)return;
 if(d.k==='ext'){if(!d.moved)undo.pop();if(d.up)d.up(d.moved);panel();draw();return}
 if(d.k==='v'||d.k==='m'||d.k==='eq'){if(!d.moved){undo.pop();selDrv=selDrv===d.id?null:d.id;const dv=selDrv&&SCH&&SCH.drivers.find(x=>x.id===selDrv);if(dv)toast(`${dv.tag} · ${dv.unitShort}: its ${dv.circuits.length} LED circuit${dv.circuits.length===1?'':'s'} are highlighted. Tap the driver again or the plan to clear.`)}panel();draw();return}
 if(d.moved||d.btn===2)return;
 const s=local(ev),w=S2W(s),now=Date.now(),dbl=now-lastTap<320;lastTap=now;
 if(tool==='draw'){
  if(dbl&&draft&&draft.pts.length>=2){finish();return}
  if(!draft)draft={pts:[],arcs:{},pendingMid:null};
  const last=draft.pts[draft.pts.length-1];const p=snap(w,ev,draft.pendingMid?null:last);
  if(arcNext&&draft.pts.length&&!draft.pendingMid){draft.pendingMid=p;draw();return}
  if(draft.pendingMid){draft.arcs[draft.pts.length-1]=draft.pendingMid;draft.pendingMid=null;arcNext=false;toolsUI()}
  draft.pts.push(p);draw();return}
 if(tool==='cal'){const p=snap(w,ev);calPts=(calPts||[]).concat([p]);if(calPts.length===2)askCal();draw();return}
 if(selDrv){selDrv=null;draw()}
 if(HK.tap&&HK.tap(tool,w,ev,s,dbl))return;
 if(tool==='sel'){
  const hit=pick(s);
  if(dbl&&hit&&hit.id===selId&&hit.seg>=0){change(()=>{const L=S.lines.find(l=>l.id===selId);delete L.arcs[hit.seg];shiftKeys(L,hit.seg+1,1);L.pts.splice(hit.seg+1,0,w);selV=hit.seg+1});return}
  selId=hit?hit.id:null;selV=-1;draw();panel();if(hit)tab('line')}});
stage.addEventListener('dblclick',ev=>ev.preventDefault());
stage.addEventListener('contextmenu',ev=>ev.preventDefault());
stage.addEventListener('wheel',ev=>{ev.preventDefault();const s=local(ev),w=S2W(s);const z=Math.max(0.05,Math.min(60,view.z*Math.exp(-ev.deltaY*0.0016)));view={z,x:w[0]-s[0]/z,y:w[1]-s[1]/z};queue();draw()},{passive:false});
function distSeg(p,a,b){const ab=sub(b,a),t=Math.max(0,Math.min(1,((p[0]-a[0])*ab[0]+(p[1]-a[1])*ab[1])/((ab[0]**2+ab[1]**2)||1)));return len(sub(p,add(a,mul(ab,t))))}
function pick(s){let best=null,bd=9;for(const L of S.lines){if(L.sheet!==sheet)continue;for(let i=0;i<L.pts.length-1;i++){let a=W2S(L.pts[i]),b=W2S(L.pts[i+1]);let d;
  if(L.arcs[i]){const m=W2S(L.arcs[i]);d=Math.min(distSeg(s,a,m),distSeg(s,m,b))}else d=distSeg(s,a,b);if(d<bd){bd=d;best={id:L.id,seg:i}}}}return best}
function shiftKeys(L,from,by){const re=o=>{const n={};for(const k in o){const i=+k;n[i>=from?i+by:i]=o[k]}return n};L.arcs=re(L.arcs);L.rad=re(L.rad)}

/* ---------- drawing lifecycle ---------- */
let last={type:null,cat:'Ceiling',room:'',mult:1};
function finish(){if(HK.finish&&HK.finish())return;if(!CAN){draft=null;return}if(!draft||draft.pts.length<2){draft=null;draw();return}
 const s=META.sheets[sheet];const t=last.type||defaultType(s);const ty=typ(t);
 const L={id:'L'+(S.next),ref:refFor(s),sheet,pts:draft.pts,arcs:draft.arcs,rad:{},type:t,area:ty.area||'Interior',cat:last.cat,deck:s.deck==='All decks'?deckFromY():s.deck,room:last.room||roomFromLabel(s),mult:1,extra:0,note:''};
 change(()=>{S.next++;S.lines.push(L);selId=null;selV=-1});draft=null;cur=null;hover=null;draw();toast(`${L.ref} finished · ${fmt(lineLen(L),2)} m. Tap the drawing to start the next line, or tap the line to edit it.`)}
let tT=null;function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(tT);tT=setTimeout(()=>t.hidden=true,4000)}
function defaultType(s){const ext=/Sun deck|exterior/i.test(s.label);return(S.types.find(t=>t.area===(ext?'Exterior':'Interior'))||S.types[0]||{}).id}
function refFor(s){const pre={'Sun Deck':'SD','Bridge Deck':'BD',"Owner's Deck":'OD','Main Deck':'MD','Lower Deck':'LD','Tank Deck':'TD'}[s.deck]||'GA';const n=S.lines.filter(l=>l.ref.startsWith(pre+'-')).length+1;return pre+'-'+String(n).padStart(2,'0')}
function roomFromLabel(s){return s.label.replace(/ – .*$/,'')}
function deckFromY(){if(!draft)return '';const y=draft.pts[0][1];const B=[[648,'Sun Deck'],[1033,'Bridge Deck'],[1474,"Owner's Deck"],[1900,'Main Deck'],[2335,'Lower Deck'],[2775,'Tank Deck']];let d='';for(const [t,n] of B)if(y>t)d=n;return d}
function askCal(){const a=calPts[0],b=calPts[1];const dpt=len(sub(b,a));const cur=dpt*mpp(sheet)*1000;
 dialog(`<h2 style="margin-top:0">Calibrate this sheet</h2><p class="note">Measured on the drawing at the current scale: <b>${fmt(cur,0)} mm</b>. Enter the real dimension.</p>
 <div class="fld"><label for="calMM">Real length (mm)</label><input id="calMM" type="number" step="1" min="1" value="${Math.round(cur)}"></div>
 <div class="row2"><button value="ok" class="pri">Apply</button><button value="reset" type="submit">Reset to drawing scale</button><button value="cancel">Cancel</button></div>`,v=>{
  if(v==='ok'){const mm=+$('#calMM').value;if(mm>0)change(()=>{S.cal[sheet]=mm/1000/dpt})}
  if(v==='reset')change(()=>{delete S.cal[sheet]});calPts=null;setTool('sel');draw()})}
function dialog(html,cb){const d=$('#dlg');$('#dlgF').innerHTML=html;d.onclose=()=>cb(d.returnValue);d.showModal()}

/* ---------- keys ---------- */
window.addEventListener('keydown',ev=>{if(/INPUT|SELECT|TEXTAREA/.test(ev.target.tagName))return;
 const k=ev.key.toLowerCase();
 if(HK.key&&HK.key(k,ev))return;
 if((ev.ctrlKey||ev.metaKey)&&k==='z'){ev.preventDefault();doUndo();return}
 if((ev.ctrlKey||ev.metaKey)&&(k==='y'||(ev.shiftKey&&k==='z'))){ev.preventDefault();doRedo();return}
 if(k==='escape'){draft=null;calPts=null;arcNext=false;toolsUI();draw()}
 else if(k==='enter'){finish()}
 else if(k==='backspace'&&draft){ev.preventDefault();draft.pts.pop();delete draft.arcs[draft.pts.length-1];if(!draft.pts.length)draft=null;draw()}
 else if((k==='delete'||k==='backspace')&&selId){ev.preventDefault();const L=S.lines.find(l=>l.id===selId);if(selV>=0&&L.pts.length>2){change(()=>{L.pts.splice(selV,1);delete L.arcs[selV];delete L.arcs[selV-1];delete L.rad[selV];shiftKeys(L,selV+1,-1);selV=-1})}}
 else if(k==='l')setTool('draw');else if(k==='v')setTool('sel');else if(k==='a'){arcNext=!arcNext;toolsUI();draw()}else if(k==='f')fit()});
function doUndo(){if(!undo.length)return;redo.push(JSON.stringify(S));S=JSON.parse(undo.pop());touch();draw();panel()}
function doRedo(){if(!redo.length)return;undo.push(JSON.stringify(S));S=JSON.parse(redo.pop());touch();draw();panel()}

/* ---------- toolbar ---------- */
const db=$('#drawBar');['pointerdown','pointerup','pointermove','wheel','dblclick'].forEach(e=>db.addEventListener(e,ev=>ev.stopPropagation()));
$('#dFin').onclick=()=>finish();
$('#dBack').onclick=()=>{if(HK.back&&HK.back())return;if(!draft)return;if(draft.pendingMid){draft.pendingMid=null}else{draft.pts.pop();delete draft.arcs[draft.pts.length-1]}if(!draft.pts.length)draft=null;draw()};
$('#dCan').onclick=()=>{if(HK.cancel)HK.cancel();draft=null;arcNext=false;toolsUI();draw()};
function setTool(t){if(!CAN&&t!=='sel')t='sel';tool=t;if(t!=='draw'){draft=null;arcNext=false}if(t!=='cal')calPts=null;stage.classList.toggle('sel',t==='sel');toolsUI();draw()}
function toolsUI(){$('#tSel').classList.toggle('on',tool==='sel');$('#tDraw').classList.toggle('on',tool==='draw');$('#tCal').classList.toggle('on',tool==='cal');$('#tArc').classList.toggle('on',arcNext);$('#tOrtho').classList.toggle('on',ortho);$('#tRef').classList.toggle('on',showRef);$('#tSch').classList.toggle('on',showSch);if(HK.toolsUI)HK.toolsUI(tool)}
$('#tSel').onclick=()=>setTool('sel');$('#tDraw').onclick=()=>setTool('draw');$('#tCal').onclick=()=>setTool('cal');
$('#tArc').onclick=()=>{if(tool!=='draw')setTool('draw');arcNext=!arcNext;toolsUI();draw()};$('#tOrtho').onclick=()=>{ortho=!ortho;toolsUI()};
$('#tRef').onclick=()=>{showRef=!showRef;toolsUI();draw()};$('#tSch').onclick=()=>{showSch=!showSch;toolsUI();draw();if(showSch){setTool('sel');toast('Schematic on: drivers, feed cables and DALI bus. Drag a driver box to its real location.')}};$('#tFit').onclick=fit;$('#bUndo').onclick=doUndo;$('#bRedo').onclick=doRedo;
$('#sheetSel').onchange=e=>openSheet(e.target.value);
$('#tabSel').onchange=e=>tab(e.target.value);
function tab(t){$('#tabSel').value=t;document.querySelectorAll('.pane').forEach(p=>p.hidden=p.id!=='p-'+t);panel();document.dispatchEvent(new CustomEvent('lt:tab',{detail:t}))}
const curTab=()=>$('#tabSel').value;

/* ---------- panels ---------- */
function opts(list,v){return list.map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('')}
function typeOpts(v){return S.types.map(t=>`<option value="${esc(t.id)}"${t.id===v?' selected':''}>${esc(t.code)} · ${esc(t.area)}</option>`).join('')}
function panel(){if(!META)return;const t=curTab();
 if(HK.panelPre&&HK.panelPre(t))return;if(t==='line')paneLine();if(t==='lines')paneLines();if(t==='types')paneTypes();if(t==='sum')paneSum();if(t==='dw')paneDrawings();if(t==='power')panePower();if(HK.panel)HK.panel(t)}
function paneLine(){const el=$('#p-line');const L=S.lines.find(l=>l.id===selId);
 const ban='';
 if(!L){const s=META.sheets[sheet];el.innerHTML=ban+`<div class="sub">${esc(s?s.label:'')}</div><div class="sub">${s?`${esc(s.src||'')} · page ${s.srcPage||s.page||1} · ${S.cal[s.i]?'calibrated':(s.scale?'scale 1:'+fmt(s.scale,s.scale%1?2:0):'scale not set')}${s.note?' · '+esc(s.note):''}`:'No drawing open'}</div>
  <h2>Next line</h2><p class="note">New lines take these settings. Press <b>Draw strip</b> (L) and tap along the strip.</p>
  <div class="fld"><label for="nT">LED type</label><select id="nT">${typeOpts(last.type||defaultType(s))}</select><label for="nC">Category</label><select id="nC">${opts(CATS,last.cat)}</select><label for="nR">Room</label><input id="nR" value="${esc(last.room)}" placeholder="${esc(roomFromLabel(s))}"></div>
  <h2>On this sheet</h2>${sheetList()}`;
  $('#nT').onchange=e=>last.type=e.target.value;$('#nC').onchange=e=>last.cat=e.target.value;$('#nR').oninput=e=>last.room=e.target.value;bindRows(el);return}
 const sl=segLens(L),tl=lineLen(L),ty=typ(L.type);
 el.innerHTML=ban+`<div class="sub">${esc(L.ref)} · ${esc((META.sheets[L.sheet]||{}).label||'')}</div><div class="big">${fmt(total(L),2)} m</div>
 <div class="sub">plan length ${fmt(tl,3)} m${(+L.mult||1)!==1?' × '+esc(L.mult):''}${+L.extra?' + '+fmt(L.extra,2)+' m extra':''} · ${fmt(total(L)*(+ty.wpm||0),0)} W at ${esc(ty.wpm)} W/m</div>
 <div class="fld">
 <label for="fRef">Ref</label><input id="fRef" value="${esc(L.ref)}">
 <label for="fType">LED type</label><select id="fType">${typeOpts(L.type)}</select>
 <label for="fArea">Location</label><select id="fArea">${opts(['Interior','Exterior'],L.area)}</select>
 <label for="fCat">Category</label><select id="fCat">${opts(CATS,L.cat)}</select>
 <label for="fDeck">Deck</label><select id="fDeck">${opts(decks(),L.deck)}</select>
 <label for="fRoom">Room / area</label><input id="fRoom" value="${esc(L.room)}">
 <label for="fMult">Multiplier</label><input id="fMult" type="number" min="0" step="1" value="${esc(L.mult)}">
 <label for="fExtra">Extra (m)</label><input id="fExtra" type="number" step="0.01" value="${esc(L.extra)}">
 <label for="fCir">Circuit</label>${HK.cirSelect?HK.cirSelect(L,'fCir'):''}
 <label for="fNote">Notes</label><textarea id="fNote">${esc(L.note)}</textarea></div>
 <p class="note">Multiplier: identical runs or levels (e.g. 3 treads, 2 bar levels). Extra: vertical drops or lengths not visible on a plan.</p>
 <details class="xs"><summary>Corners and segments (${L.pts.length} points) · bend radii</summary><table class="segs"><thead><tr><th>#</th><th class="n">Length m</th><th class="n">Bend radius at end (mm)</th></tr></thead><tbody>
 ${sl.map((v,i)=>`<tr class="${i+1===selV?'cur':''}"><td>${i+1}${L.arcs[i]?' curve':''}</td><td class="n">${fmt(v,3)}</td><td class="n">${i<sl.length-1?`<input data-r="${i+1}" type="number" min="0" step="5" value="${esc(L.rad[i+1]||'')}" placeholder="0" aria-label="Bend radius at corner ${i+1}">`:''}</td></tr>`).join('')}</tbody></table></details>
 <div class="row2"><button id="bZoom">Zoom to line</button><button id="bClose">Close loop</button><button id="bDup">Duplicate</button><button id="bDesel">Done</button><button id="bDel">Delete line</button></div>`;
 const up=(k,f)=>{const e=$('#'+k);e.onchange=()=>change(()=>{L[f]=e.type==='number'?+e.value:e.value;if(f==='type'){L.area=typ(L.type).area||L.area}});};
 up('fRef','ref');up('fType','type');up('fArea','area');up('fCat','cat');up('fDeck','deck');up('fRoom','room');up('fMult','mult');up('fExtra','extra');up('fNote','note');if(HK.cirBind)HK.cirBind(L,'fCir');
 el.querySelectorAll('[data-r]').forEach(i=>i.onchange=()=>change(()=>{const v=+i.value;if(v>0)L.rad[i.dataset.r]=v;else delete L.rad[i.dataset.r]}));
 $('#bDel').onclick=()=>change(()=>{S.lines=S.lines.filter(l=>l.id!==L.id);selId=null});
 $('#bDup').onclick=()=>change(()=>{const c=JSON.parse(JSON.stringify(L));c.id='L'+S.next++;c.ref=L.ref+'b';c.pts=c.pts.map(p=>[p[0]+10,p[1]+10]);for(const k in c.arcs)c.arcs[k]=[c.arcs[k][0]+10,c.arcs[k][1]+10];S.lines.push(c);selId=c.id});
 $('#bClose').onclick=()=>{const a=L.pts[0],b=L.pts[L.pts.length-1];if(a[0]!==b[0]||a[1]!==b[1])change(()=>L.pts.push([a[0],a[1]]))};
 $('#bDesel').onclick=()=>{selId=null;selV=-1;draw();panel()};$('#bZoom').onclick=()=>zoomTo(L)}
function sheetList(){const ls=S.lines.filter(l=>l.sheet===sheet);if(!ls.length)return`<div class="empty">No LED lines on this sheet yet.</div>`;
 return`<table><thead><tr><th></th><th>Ref</th><th>Room</th><th class="n">m</th></tr></thead><tbody>${ls.map(L=>`<tr class="pick" data-id="${esc(L.id)}"><td><span class="sw" style="background:${esc(typ(L.type).color)}"></span></td><td>${esc(L.ref)}</td><td>${esc(L.room)}</td><td class="n">${fmt(total(L))}</td></tr>`).join('')}</tbody></table>`}
function bindRows(el){el.querySelectorAll('tr.pick').forEach(r=>r.onclick=()=>{const L=S.lines.find(l=>l.id===r.dataset.id);go(L)})}
async function go(L){if(L.sheet!==sheet)await openSheet(L.sheet);selId=L.id;selV=-1;setTool('sel');zoomTo(L);tab('line')}
function zoomTo(L){const xs=L.pts.map(p=>p[0]),ys=L.pts.map(p=>p[1]);const r=stage.getBoundingClientRect();const w=Math.max(20,Math.max(...xs)-Math.min(...xs)),h=Math.max(20,Math.max(...ys)-Math.min(...ys));const z=Math.min(r.width/w,r.height/h)*0.7;view={z,x:(Math.min(...xs)+Math.max(...xs))/2-r.width/2/z,y:(Math.min(...ys)+Math.max(...ys))/2-r.height/2/z};queue();draw()}
let linesFilter='all';
function paneLines(){const el=$('#p-lines');const ls=S.lines.filter(l=>linesFilter==='all'||l.sheet===sheet).slice().sort((a,b)=>a.ref.localeCompare(b.ref));
 el.innerHTML=`<div class="row2"><button id="fa" class="${linesFilter==='all'?'on':''}">All sheets</button><button id="fs" class="${linesFilter==='sheet'?'on':''}">This sheet</button></div>
 ${ls.length?`<div class="scroll"><table><thead><tr><th></th><th>Ref</th><th>Room</th><th>Type</th><th>Cat.</th><th class="n">Total m</th></tr></thead><tbody>${ls.map(L=>`<tr class="pick${L.id===selId?' cur':''}" data-id="${esc(L.id)}"><td><span class="sw" style="background:${esc(typ(L.type).color)}"></span></td><td>${esc(L.ref)}</td><td>${esc(L.room)}<div class="sub">${esc(L.deck)}</div></td><td>${esc(typ(L.type).code)}</td><td>${esc(L.cat)}</td><td class="n">${fmt(total(L))}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No lines yet. Pick a sheet and press Draw line.</div>'}`;
 $('#fa').onclick=()=>{linesFilter='all';paneLines()};$('#fs').onclick=()=>{linesFilter='sheet';paneLines()};bindRows(el)}
function paneTypes(){ensurePower();const el=$('#p-types');const showT=t=>!HK.stripShow||HK.stripShow(t);
 el.innerHTML=`<div id="tyHead"></div><h2 style="margin-top:6px">LED strips</h2><p class="note">Your LED library. Each line takes one type; the colour is how it shows on the drawing. The four starting types follow your current specs (COB tunable white inside, IP67 neon flex outside); W/m values are typical figures, so replace them with your supplier's data.</p>
 <div class="scroll"><table class="ty"><thead><tr><th></th><th>Code</th><th>Description</th><th>Loc.</th><th class="n">W/m</th><th>IP</th><th>CCT</th><th>Control</th><th class="n">V</th><th class="n">Max run m</th><th class="n">lm/m</th><th></th></tr></thead><tbody>
 ${S.types.map((t,i)=>!showT(t)?'':`<tr><td><input type="color" data-i="${i}" data-f="color" value="${esc(t.color)}" aria-label="Colour"></td><td><input data-i="${i}" data-f="code" value="${esc(t.code)}" aria-label="Code"></td><td><input data-i="${i}" data-f="name" value="${esc(t.name)}" aria-label="Description"></td><td><select data-i="${i}" data-f="area" aria-label="Location">${opts(['Interior','Exterior'],t.area)}</select></td><td><input data-i="${i}" data-f="wpm" type="number" step="0.1" value="${esc(t.wpm)}" aria-label="Watts per metre"></td><td><input data-i="${i}" data-f="ip" value="${esc(t.ip)}" aria-label="IP rating"></td><td><input data-i="${i}" data-f="cct" value="${esc(t.cct)}" aria-label="Colour temperature"></td><td><select data-i="${i}" data-f="ctrl" aria-label="Control">${opts(CTRL,t.ctrl)}</select></td><td><input data-i="${i}" data-f="v" type="number" step="1" value="${esc(t.v)}" aria-label="Voltage"></td><td><input data-i="${i}" data-f="maxRun" type="number" step="0.5" value="${esc(t.maxRun)}" aria-label="Max run per feed"></td><td><input data-i="${i}" data-f="lmpm" type="number" step="10" value="${esc(t.lmpm||Math.round((+t.wpm||0)*90))}" aria-label="Lumens per metre"></td><td><button data-del="${i}" title="Remove type" aria-label="Remove type">×</button></td></tr>`).join('')}
 </tbody></table></div><div class="row2"><button id="tAddI">Add interior type</button><button id="tAddE">Add exterior type</button></div><div id="tyFx"></div>`;
 el.querySelectorAll('[data-f]').forEach(i=>i.onchange=()=>change(()=>{const t=S.types[+i.dataset.i];t[i.dataset.f]=i.type==='number'?+i.value:i.value}));
 el.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{const t=S.types[+b.dataset.del];const used=S.lines.filter(l=>l.type===t.id).length;if(used){b.textContent='In use';return}change(()=>S.types.splice(+b.dataset.del,1))});
 const addT=a=>change(()=>{let n=1;while(S.types.some(t=>t.id==='T'+n))n++;S.types.push({id:'T'+n,code:(a==='Interior'?'INT-':'EXT-')+'NEW'+n,name:'',area:a,wpm:10,ip:a==='Interior'?'IP20':'IP67',cct:'',color:a==='Interior'?'#b0418d':'#3b5bdb',ctrl:'Single',v:24,maxRun:5})});
 $('#tAddI').onclick=()=>addT('Interior');$('#tAddE').onclick=()=>addT('Exterior')}
/* ---------- power, PSU & DALI ---------- */
const CTRL=['Single','Tunable','RGBW'];const CHN={Single:1,Tunable:2,RGBW:4};
const LTECH_LM={
 'Single|75':{part:'LM-75-24-G1D2',dt:'DALI-2 DT6',ch:1,iout:'3.13 A',size:'293×43×30 mm'},'Single|100':{part:'LM-100-24-G1D2',dt:'DALI-2 DT6',ch:1,iout:'4.17 A',size:'293×43×30 mm'},
 'Single|150':{part:'LM-150-24-G1D2',dt:'DALI-2 DT6',ch:1,iout:'6.25 A',size:'352×43×30 mm'},'Single|240':{part:'LM-240-24-G1D2',dt:'DALI-2 DT6',ch:1,iout:'10 A',size:'380×49.5×30 mm'},'Single|36':{part:'LM-36-24-G1D2',dt:'DALI-2 DT6',ch:1,iout:'1.5 A',size:'210×43×30 mm'},
 'Tunable|75':{part:'LM-75-24-G2D2',dt:'DALI-2 DT8 Tc',ch:2,iout:'3.13 A',size:'292×43×30 mm'},'Tunable|100':{part:'LM-100-24-G2D2',dt:'DALI-2 DT8 Tc',ch:2,iout:'4.17 A',size:'293×43×30 mm'},
 'Tunable|150':{part:'LM-150-24-G2D2',dt:'DALI-2 DT8 Tc',ch:2,iout:'6.25 A',size:'352×43×30 mm'},'Tunable|240':{part:'LM-240-24-G2D2',dt:'DALI-2 DT8 Tc',ch:2,iout:'10 A',size:''},
 'RGBW|150':{part:'LM-150-24-G4K3',dt:'DALI-2 DT8 RGBW / DMX',ch:4,iout:'1.56 A/ch',size:'352×43×30 mm'}};
function drvInfo(d){if(!d)return{};const k=(d.kind||'Single')+'|'+(+d.w||0);const L=+d.v===24?LTECH_LM[k]:null;return{maker:d.maker||(L?'LTECH':''),part:d.part||(L?L.part:''),dt:d.dt||(L?L.dt:(d.kind==='Tunable'?'DALI DT8 Tc':d.kind==='RGBW'?'DALI DT8 RGBW':'DALI DT6')),ch:d.ch||(L?L.ch:(d.kind==='RGBW'?4:d.kind==='Tunable'?2:1)),iout:d.iout||(L?L.iout:(d.v&&d.w?fmt(d.w/d.v,2)+' A':'')),size:d.size||(L?L.size:''),ip:d.ip||'IP20',vin:d.vin||'220–240 V AC',v:+d.v||24,w:+d.w||0}}
function ensurePower(){
 const dflt={Tunable:{T1:1,T3:1}};
 if(!S.presetRGBW){S.presetRGBW=1;if(!S.types.some(t=>t.code==='WET-NEON-RGBW')){let n=1;while(S.types.some(t=>t.id==='T'+n))n++;S.types.push(Object.assign({id:'T5',code:'WET-NEON-RGBW',name:'RGBW neon flex 24 V, IP68 sauna / steam rated',area:'Interior',wpm:14.4,lmpm:420,ip:'IP68',cct:'RGB + 3000 K',color:'#c2255c',ctrl:'RGBW',v:24,maxRun:5,note:'High-temperature silicone neon rated for sauna use; mount drivers outside the hot room'},{id:'T'+n}))}}
 for(const t of S.types){if(!t.ctrl)t.ctrl=(/TW|tunable/i.test(t.code+t.name))?'Tunable':(/RGB/i.test(t.code+t.name)?'RGBW':'Single');if(!t.v)t.v=24;if(!t.maxRun)t.maxRun=5}
 if(S.power&&!S.power.makerMig){S.power.makerMig=1;for(const d of S.power.drivers||[]){const I=drvInfo(d);if(!d.maker&&I.maker){d.maker=I.maker;d.part=I.part}}}
 if(!S.power)S.power={mode:'driver',makerMig:1,derate:0.8,perBus:64,
  drivers:[
   {name:'DALI DT6 CV driver 24V 1ch 75W',kind:'Single',v:24,w:75,maker:'LTECH',part:'LM-75-24-G1D2'},{name:'DALI DT6 CV driver 24V 1ch 100W',kind:'Single',v:24,w:100,maker:'LTECH',part:'LM-100-24-G1D2'},{name:'DALI DT6 CV driver 24V 1ch 150W',kind:'Single',v:24,w:150},{name:'DALI DT6 CV driver 24V 1ch 240W',kind:'Single',v:24,w:240},
   {name:'DALI DT8 Tc CV driver 24V 2ch 75W',kind:'Tunable',v:24,w:75},{name:'DALI DT8 Tc CV driver 24V 2ch 150W',kind:'Tunable',v:24,w:150},{name:'DALI DT8 Tc CV driver 24V 2ch 240W',kind:'Tunable',v:24,w:240},
   {name:'DALI DT8 RGBW CV driver 24V 4ch 150W',kind:'RGBW',v:24,w:150},{name:'DALI DT8 RGBW CV driver 24V 4ch 240W',kind:'RGBW',v:24,w:240}],
  psus:[{name:'PSU 24V 60W',v:24,w:60},{name:'PSU 24V 100W',v:24,w:100},{name:'PSU 24V 150W',v:24,w:150},{name:'PSU 24V 240W',v:24,w:240},{name:'PSU 24V 320W',v:24,w:320},{name:'PSU 24V 480W',v:24,w:480}],
  decoders:[{name:'DALI DT6 CV decoder 1ch 8A',kind:'Single',apc:8},{name:'DALI DT8 Tc CV decoder 2ch 5A/ch',kind:'Tunable',apc:5},{name:'DALI DT8 RGBW CV decoder 4ch 5A/ch',kind:'RGBW',apc:5}]};
}
function cirOf(it){return it&&it.cir?(S.circuits||[]).find(c=>c.id===it.cir)||null:null}
function zoneOf(L){const c=cirOf(L);if(c)return (c.area||L.room||'No room')+' | '+c.name;return (L.zone&&L.zone.trim())||((L.room||'No room')+' | '+typ(L.type).code)}
/* circuits: each strip is split into feed sections (by max run per feed and by the largest unit's capacity); sections are packed into drivers/PSUs */
function polyLenPt(L){let a=0;for(let i=0;i<L.pts.length-1;i++)a+=len(sub(L.pts[i+1],L.pts[i]));return a}
function pointAlong(L,dist){const P=L.pts;let acc=0;for(let i=0;i<P.length-1;i++){const s=len(sub(P[i+1],P[i]));if(acc+s>=dist){const t=(dist-acc)/(s||1);return add(P[i],mul(sub(P[i+1],P[i]),t))}acc+=s}return P[P.length-1]}
function unitsFor(kind,V){const PW=S.power;return(PW.mode==='driver'?PW.drivers.filter(d=>d.kind===kind&&+d.v===V):PW.psus.filter(p=>+p.v===V)).slice().sort((a,b)=>a.w-b.w)}
function circuitsOf(L,capW){const t=typ(L.type),wpm=+t.wpm||0,mr=+t.maxRun||5,pl=lineLen(L),mult=Math.max(1,Math.round(+L.mult||1)),extra=+L.extra||0;
 let n=Math.max(1,Math.ceil(pl/mr));if(capW>0&&wpm>0)n=Math.max(n,Math.ceil((pl+extra)*wpm/capW));
 if(capW>0&&wpm>0){const kd=Math.ceil((pl+extra)*wpm*mult/capW-1e-9);if(kd>1){let g=0;while((n*mult)%kd!==0&&g++<64)n++}}
 const tot=polyLenPt(L),out=[];for(let c=0;c<mult;c++)for(let k=0;k<n;k++){const m=pl/n+(c===0&&k===0?extra:0);out.push({L,copy:c,copies:mult,k,n,m,W:m*wpm,fp:pointAlong(L,tot*k/n),fp2:pointAlong(L,tot*(k+1)/n)})}return out}
/* group circuits into drivers by location: each driver takes the strips nearest to it,
   within its capacity; drivers the user has dragged stay put and pull the nearest strips */
function packSpatial(z,cs,cap){if(!cs.length)return[];
 const pos=c=>{const m=mpp(c.L.sheet);return{s:c.L.sheet,p:[(c.fp[0]+c.fp2[0])/2*m,(c.fp[1]+c.fp2[1])/2*m]}};const P=cs.map(pos);
 const dist=(a,b)=>a.s!==b.s?1e6+Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1]):Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1]);
 const ffd=[];for(const c of cs.slice().sort((a,b)=>b.W-a.W)){let b=ffd.find(b=>b.W+c.W<=cap+1e-9);if(!b){b={W:0};ffd.push(b)}b.W+=c.W}
 const C=(z.pins||[]).map(q=>({idx:q.idx,pin:true,s:q.s,p:q.p.slice()}));
 const N=Math.max(ffd.length,1);
 while(C.length<N){let best=-1,bd=-1;P.forEach((q,i)=>{const d=C.length?Math.min(...C.map(k=>dist(q,k))):cs[i].W;if(d>bd){bd=d;best=i}});C.push({pin:false,s:P[best].s,p:P[best].p.slice()})}
 let who=[];
 for(let it=0;it<10;it++){const pairs=[];P.forEach((q,i)=>C.forEach((k,j)=>pairs.push([dist(q,k),i,j])));pairs.sort((a,b)=>a[0]-b[0]);const load=C.map(()=>0);who=new Array(cs.length).fill(-1);
  for(const[,i,j]of pairs){if(who[i]>=0)continue;if(load[j]+cs[i].W<=cap+1e-9){who[i]=j;load[j]+=cs[i].W}}
  const left=who.findIndex(j=>j<0);if(left>=0){C.push({pin:false,s:P[left].s,p:P[left].p.slice()});continue}
  let moved=0;C.forEach((k,j)=>{if(k.pin)return;const mem=cs.map((c,i)=>i).filter(i=>who[i]===j);if(!mem.length)return;const s0=P[mem[0]].s;const ms=mem.filter(i=>P[i].s===s0);let w=0,x=0,y=0;for(const i of ms){const ww=Math.max(cs[i].W,1);w+=ww;x+=P[i].p[0]*ww;y+=P[i].p[1]*ww}const nx=x/w,ny=y/w;moved+=Math.hypot(nx-k.p[0],ny-k.p[1]);k.s=s0;k.p=[nx,ny]});
  if(moved<0.05&&it>1)break}
 const bins=C.map((k,j)=>({k,W:0,cs:cs.filter((c,i)=>who[i]===j)})).filter(b=>b.cs.length);for(const b of bins)b.W=b.cs.reduce((a,c)=>a+c.W,0);
 return bins}
/* circuit groups: each drawn run is its own group; parallel short straight runs close together
   (steps, slats) form one family; very small runs join the nearest group of the same category */
function lineGroups(lines,cap){const info=lines.map(L=>{const m=mpp(L.sheet);const P=L.pts.map(q=>[q[0]*m,q[1]*m]);let len=0;for(let i=1;i<P.length;i++)len+=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);
  const a=P[0],b=P[P.length-1];const ang=Math.atan2(b[1]-a[1],b[0]-a[0]);const W=total(L)*(+typ(L.type).wpm||0)*Math.max(1,+L.mult||1);return{L,P,len,ang,W,simple:L.pts.length<=3&&!(L.arcs&&L.arcs.length)}});
 const segD=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1];const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/((dx*dx+dy*dy)||1)));return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)};
 const samp=P=>{const o=[];for(let i=0;i<P.length-1;i++){const n=Math.max(1,Math.ceil(Math.hypot(P[i+1][0]-P[i][0],P[i+1][1]-P[i][1])/0.15));for(let k=0;k<=n;k++)o.push([P[i][0]+(P[i+1][0]-P[i][0])*k/n,P[i][1]+(P[i+1][1]-P[i][1])*k/n])}return o};
 const dist=(A,B)=>{if(A.L.sheet!==B.L.sheet)return 1e9;let d=1e9;for(const p of samp(A.P))for(let i=0;i<B.P.length-1;i++)d=Math.min(d,segD(p,B.P[i],B.P[i+1]));for(const p of samp(B.P))for(let i=0;i<A.P.length-1;i++)d=Math.min(d,segD(p,A.P[i],A.P[i+1]));return d};
 const par=info.map((_,i)=>i);const find=i=>par[i]===i?i:(par[i]=find(par[i]));const uni=(a,b)=>{par[find(a)]=find(b)};
 for(let i=0;i<info.length;i++)for(let j=i+1;j<info.length;j++){const A=info[i],B=info[j];if(A.L.cat!==B.L.cat)continue;
  if(A.L.grp&&B.L.grp){if(A.L.grp===B.L.grp)uni(i,j);continue}
  if(A.simple&&B.simple){let da=Math.abs(A.ang-B.ang)%Math.PI;da=Math.min(da,Math.PI-da);const lr=Math.max(A.len,B.len)/Math.max(0.05,Math.min(A.len,B.len));if(da<0.26&&lr<2.2&&dist(A,B)<0.9)uni(i,j)}}
 let groups=()=>{const g={};info.forEach((x,i)=>{const r=find(i);(g[r]=g[r]||[]).push(i)});return Object.values(g)};
 for(const g of groups()){const W=g.reduce((s,i)=>s+info[i].W,0);if(W>=cap*0.1||g.some(i=>info[i].L.grp))continue;let best=-1,bd=1.2;for(let j=0;j<info.length;j++){if(g.includes(j)||info[j].L.cat!==info[g[0]].L.cat)continue;const d=Math.min(...g.map(i=>dist(info[i],info[j])));if(d<bd){bd=d;best=j}}if(best>=0)uni(g[0],best)}
 return groups().map(g=>new Set(g.map(i=>info[i].L)))}
/* keep each run whole on one driver when it fits; runs bigger than one driver are cut into
   equal contiguous parts so every part gets the same driver model */
function packGroup(pins,gcs,cap){const mk=arr=>({W:arr.reduce((s,c)=>s+c.W,0),L:arr[0].L,fp:arr[0].fp,fp2:arr[arr.length-1].fp2,members:arr});
 const byL=new Map();for(const c of gcs){if(!byL.has(c.L))byL.set(c.L,[]);byL.get(c.L).push(c)}const items=[];
 for(const[,arr]of byL){arr.sort((a,b)=>a.k-b.k||a.copy-b.copy);const W=arr.reduce((s,c)=>s+c.W,0);if(W<=cap+1e-9){items.push(mk(arr));continue}
  const secs=[];for(const c of arr){let x=secs.find(q=>q.k===c.k);if(!x){x={k:c.k,cs:[],W:0};secs.push(x)}x.cs.push(c);x.W+=c.W}
  if(secs.some(x=>x.W>cap+1e-9)){for(const x of secs)for(const c of x.cs)items.push(mk([c]));continue}
  const parts=lim=>{const o=[];let cur=[],cw=0;for(const x of secs){if(cur.length&&cw+x.W>lim+1e-9){o.push(cur);cur=[];cw=0}cur.push(x);cw+=x.W}if(cur.length)o.push(cur);return o};
  let k=Math.ceil(W/cap-1e-9),best=null;
  for(;k<=secs.length&&!best;k++){let lo=Math.max(...secs.map(x=>x.W)),hi=cap;if(parts(hi).length>k)continue;for(let it=0;it<30;it++){const mid=(lo+hi)/2;if(parts(mid).length<=k)hi=mid;else lo=mid}best=parts(hi)}
  for(const g of best||parts(cap))items.push(mk(g.flatMap(x=>x.cs)))}
 const bins=packSpatial({pins},items,cap);for(const b of bins){b.cs=b.cs.flatMap(i=>i.members);b.W=b.cs.reduce((a,c)=>a+c.W,0)}return bins}
function numberBins(bins){const usedIdx=new Set(bins.filter(b=>b.k.pin).map(b=>b.k.idx));let nx=1;
 for(const b of bins.filter(b=>!b.k.pin).sort((a,c)=>(a.k.s-c.k.s)||(a.k.p[1]-c.k.p[1])||(a.k.p[0]-c.k.p[0]))){while(usedIdx.has(nx))nx++;b.idx=nx;usedIdx.add(nx)}
 for(const b of bins)if(b.k.pin)b.idx=b.k.idx;return bins.sort((a,c)=>a.idx-c.idx)}
function powerCalc(){ensurePower();const PW=S.power,der=+PW.derate||0.8;const Z={};
 for(const L of S.lines){const t=typ(L.type);const k=zoneOf(L)+'\u0000'+L.type;const z=Z[k]=Z[k]||{zone:zoneOf(L),key:zoneOf(L)+'|'+L.type,t,lines:[],m:0,W:0,deck:L.deck,warn:[]};z.lines.push(L);z.m+=total(L);z.W+=total(L)*(+t.wpm||0)}
 const zones=Object.values(Z).sort((a,b)=>(decks().indexOf(a.deck)-decks().indexOf(b.deck))||a.zone.localeCompare(b.zone));let addr=0,cid=0;const bom={};const add=(n,q)=>{bom[n]=(bom[n]||0)+q};const per=+PW.perBus||64;
 for(const z of zones){const t=z.t,V=+t.v||24,kind=t.ctrl||'Single';z.A=z.W/V;z.units=[];z.drivers=[];z.addr=[];z.circuits=[];
  const cands=unitsFor(kind,V);if(!cands.length){z.warn.push(PW.mode==='driver'?`No ${kind} ${V} V DALI driver in the library`:`No ${V} V PSU in the library`);continue}
  const big=cands[cands.length-1],cap=big.w*der;
  const cs=z.lines.flatMap(L=>circuitsOf(L,cap));for(const c of cs)c.id='C'+(++cid);z.circuits=cs;
  const split=z.lines.filter(L=>{const n=cs.filter(c=>c.L===L&&c.copy===0).length;return n>1}).map(L=>`${L.ref} (${cs.filter(c=>c.L===L&&c.copy===0).length})`);if(split.length)z.warn.push(`Fed in sections (max ${+t.maxRun||5} m per feed): ${split.join(', ')}`);
  const pins=[];for(const[k,e]of Object.entries(S.equip||{})){if(k.slice(0,z.key.length+1)!==z.key+'#')continue;const i=+k.slice(z.key.length+1);if(!(i>0)||!e||e.v!==2||e.sheet==null)continue;const m=mpp(e.sheet);pins.push({idx:i,s:e.sheet,p:[e.x*m,e.y*m]})}
  const grps=lineGroups(z.lines,cap);const gp=grps.map(()=>[]);
  for(const q of pins){let best=-1,bd=1e18;grps.forEach((g,gi)=>{for(const c of cs){if(!g.has(c.L)||c.L.sheet!==q.s)continue;const m=mpp(c.L.sheet);const d=Math.hypot((c.fp[0]+c.fp2[0])/2*m-q.p[0],(c.fp[1]+c.fp2[1])/2*m-q.p[1]);if(d<bd){bd=d;best=gi}}});if(best>=0)gp[best].push(q)}
  let bins=[];grps.forEach((g,gi)=>{bins=bins.concat(packGroup(gp[gi],cs.filter(c=>g.has(c.L)),cap))});bins=numberBins(bins);
  const dec=PW.mode==='driver'?null:PW.decoders.find(d=>d.kind===kind);if(PW.mode!=='driver'&&!dec)z.warn.push(`No ${kind} DALI decoder in the library`);
  const stdU=PW.pref==='std'?(cands.find(u=>u.w*der>=Math.max(0,...bins.map(b=>b.W))-1e-9)||big):null;
  bins.forEach((b,i)=>{const u=stdU||cands.find(u=>u.w*der>=b.W-1e-9)||big;const d={id:z.key+'#'+b.idx,zone:z,u,unit:u.name,unitW:u.w,W:b.W,load:b.W/u.w,circuits:b.cs.sort((a,c)=>a.L.ref.localeCompare(c.L.ref,undefined,{numeric:true})||a.copy-c.copy||a.k-c.k)};
   add(u.name,1);if(dec){const ich=b.W/V/(CHN[kind]||1);d.dec=dec;d.decN=Math.max(1,Math.ceil(ich/(+dec.apc||5)));add(dec.name,d.decN)}
   const na=dec?d.decN:1;d.addr=[];for(let j=0;j<na;j++){const a={bus:Math.floor(addr/per)+1,a:addr%per};d.addr.push(a);z.addr.push(a);addr++}
   for(const c of d.circuits)c.d=d;z.drivers.push(d)});
  const agg={};for(const d of z.drivers){agg[d.unit]=(agg[d.unit]||0)+1;if(d.dec)agg[d.dec.name]=(agg[d.dec.name]||0)+d.decN}z.units=Object.entries(agg).map(([name,q])=>({name,q}));
  z.load=z.drivers.length?Math.max(...z.drivers.map(d=>d.load)):0;if(z.drivers.length>1)z.warn.push(`${z.drivers.length} units for this zone: put their DALI addresses in one group so it dims together`)}
 const buses=Math.ceil(addr/per);if(buses)add('DALI bus power supply',buses);
 return{zones,bom,addr,buses,W:zones.reduce((s,z)=>s+z.W,0),circuits:zones.reduce((s,z)=>s+z.circuits.length,0)}}
const addrTxt=z=>{if(!z.addr.length)return'—';const g={};for(const x of z.addr)(g[x.bus]=g[x.bus]||[]).push(x.a);return Object.entries(g).map(([b,a])=>`Bus ${b} · A${a[0]}${a.length>1?'–A'+a[a.length-1]:''}`).join(', ')};
function panePower(){const el=$('#p-power');const R=powerCalc(),PW=S.power;
 el.innerHTML=`<div class="sub">Connected LED load, all lines</div><div class="big">${fmt(R.W/1000,2)} kW</div><div class="sub">${R.zones.length} zones · ${R.circuits} circuits · ${R.addr} DALI addresses · ${R.buses} DALI bus${R.buses===1?'':'es'}</div>
 <div class="fld"><label for="pwM">System</label><select id="pwM"><option value="driver"${PW.mode==='driver'?' selected':''}>DALI CV drivers (PSU built in)</option><option value="psu"${PW.mode==='psu'?' selected':''}>24 V PSU + DALI decoders</option></select>
 <label for="pwD">Max loading %</label><input id="pwD" type="number" min="50" max="100" step="5" value="${Math.round((+PW.derate||0.8)*100)}">
 <label for="pwB">Addresses per bus</label><input id="pwB" type="number" min="1" max="64" step="1" value="${esc(PW.perBus)}">
 <label for="pwV">Max cable drop %</label><input id="pwV" type="number" min="1" max="10" step="0.5" value="${esc(PW.maxVd||3)}">
 <label for="pwP">Driver size</label><select id="pwP"><option value="fit"${PW.pref!=='std'?' selected':''}>Smallest that fits each driver</option><option value="std"${PW.pref==='std'?' selected':''}>One size for all drivers in a zone</option></select></div>
 <p class="note">Each LED run is kept whole on one driver when it fits. A run too long for one driver is split into equal parts so the drivers match.</p>
 <p class="note">Each zone is one DALI-controlled group. A zone is the room plus LED type unless you type a <b>DALI zone</b> name on the line (LED strips › Selected strip). Units are sized so no driver or PSU runs above the max loading. Lines longer than the type's max run per feed are flagged for extra feeds.</p>
 <h2>Bill of materials</h2><table><tbody>${Object.entries(R.bom).map(([k,v])=>`<tr><td>${esc(k)}</td><td class="n">${v}</td></tr>`).join('')||'<tr><td class="sub">No lines yet</td></tr>'}</tbody></table>
 <h2>Zones</h2><div class="scroll"><table><thead><tr><th>Zone</th><th class="n">m</th><th class="n">W</th><th>Units</th><th class="n">Load</th><th>DALI</th></tr></thead><tbody>
 ${R.zones.map(z=>`<tr><td><span class="sw" style="background:${esc(z.t.color)}"></span> ${esc(z.zone)}<div class="sub">${esc(z.deck)} · ${z.lines.length} line${z.lines.length>1?'s':''} · ${esc(z.t.ctrl)} · ${fmt(z.A,1)} A</div>${z.warn.map(w=>`<div class="note" style="color:var(--acc)">${esc(w)}</div>`).join('')}</td><td class="n">${fmt(z.m,1)}</td><td class="n">${fmt(z.W,0)}</td><td>${z.units.map(u=>`${u.q} × ${esc(u.name)}`).join('<br>')}</td><td class="n">${z.load?fmt(z.load*100,0)+'%':'—'}</td><td>${esc(addrTxt(z))}</td></tr>`).join('')}</tbody></table></div>
 <h2>Drivers and circuits</h2><p class="note">Each strip is split into circuits: one per feed section (max run per feed, set per LED type) and smaller if a run is more than one unit can carry. Circuits are packed into the fewest units at the max loading, and each unit is sized to its own load. Turn on <b>⚡ Drivers</b> at the bottom right of the drawing to see each driver on the drawing with its cable to every feed point and the DALI bus. Each unit is auto-placed at the load centre of its circuits (shortest total cable for the current it carries); drag it to where it will really sit and cable lengths, sizes and voltage drop update. Lengths are the right-angle route ×1.1 + 0.5 m; cables are sized for the max drop above on copper.</p>
 <div class="row2"><button id="schOn">${showSch?'Hide':'Show'} schematic on drawing</button>${CAN?'<button id="schReset">Reset driver positions</button>':''}</div>
 ${(()=>{const SC=schem();if(!SC.drivers.length)return'<div class="empty">No drivers yet.</div>';const byC=new Map(SC.cables.map(c=>[c.c,c]));return`<p class="note">${SC.drivers.length} ${S.power.mode==='driver'?'drivers':'PSUs'} feeding ${SC.drivers.reduce((a,d)=>a+d.circuits.length,0)} circuits.</p>`+SC.drivers.map(d=>`<div class="sheetc"><b>${esc(d.tag)}</b> · ${esc(d.unitShort)} <span class="sub">· ${fmt(d.W,0)} W · ${fmt(d.load*100,0)}% · ${esc(d.addr.map(a=>'Bus '+a.bus+' A'+a.a).join(', '))}</span><div class="sub">${esc(d.zone.zone)} · on ${esc((META.sheets[d.sheet]||{}).label||'')}${d.moved?' · moved by you':' · auto-placed'}</div>
 <div class="scroll"><table><thead><tr><th>Circuit</th><th>Line</th><th class="n">Strip m</th><th class="n">W</th><th class="n">Cable m</th><th class="n">mm²</th><th class="n">Drop</th></tr></thead><tbody>${d.circuits.map(c=>{const cb=byC.get(c);return`<tr><td>${esc(c.id)}</td><td>${esc(c.L.ref)}${c.n>1?` <span class="sub">${c.k+1}/${c.n}</span>`:''}${c.copies>1?` <span class="sub">×${c.copy+1}</span>`:''}</td><td class="n">${fmt(c.m,2)}</td><td class="n">${fmt(c.W,0)}</td><td class="n">${cb?fmt(cb.m,1):'other sheet'}</td><td class="n">${cb?cb.mm2:''}</td><td class="n"${cb&&cb.over?' style="color:#d33"':''}>${cb?fmt(cb.vdPct,1)+'%':''}</td></tr>`}).join('')}</tbody></table></div></div>`).join('')})()}
 <h2>Driver and PSU library</h2><p class="note">Edit to match the products you'll supply. Kind must match the LED type's control (Single, Tunable, RGBW).</p>
 ${libTable('drivers',['maker','part','name','kind','v','w'],['Make','Part no.','Name','Kind','V','W'])}
 <div class="row2"><button id="addDrv">Add driver</button></div>
 ${libTable('psus',['name','v','w'],['Name','V','W'])}<div class="row2"><button id="addPsu">Add PSU</button></div>
 ${libTable('decoders',['name','kind','apc'],['Name','Kind','A per ch'])}<div class="row2"><button id="addDec">Add decoder</button></div>`;
 $('#pwM').onchange=e=>change(()=>PW.mode=e.target.value);$('#pwD').onchange=e=>change(()=>PW.derate=Math.min(1,Math.max(.3,(+e.target.value||80)/100)));$('#pwB').onchange=e=>change(()=>PW.perBus=Math.min(64,Math.max(1,+e.target.value||64)));$('#pwV').onchange=e=>change(()=>PW.maxVd=Math.min(10,Math.max(1,+e.target.value||3)));$('#pwP').onchange=e=>change(()=>PW.pref=e.target.value);
 $('#schOn').onclick=()=>{showSch=!showSch;toolsUI();draw();panePower()};if($('#schReset'))$('#schReset').onclick=()=>change(()=>{S.equip={}});
 el.querySelectorAll('[data-lib]').forEach(i=>i.onchange=()=>change(()=>{const o=PW[i.dataset.lib][+i.dataset.i];o[i.dataset.f]=i.type==='number'?+i.value:i.value}));
 el.querySelectorAll('[data-libdel]').forEach(b=>b.onclick=()=>change(()=>PW[b.dataset.libdel].splice(+b.dataset.i,1)));
 $('#addDrv').onclick=()=>change(()=>PW.drivers.push({name:'New DALI driver',kind:'Single',v:24,w:100,maker:'',part:''}));$('#addPsu').onclick=()=>change(()=>PW.psus.push({name:'New PSU',v:24,w:100}));$('#addDec').onclick=()=>change(()=>PW.decoders.push({name:'New decoder',kind:'Single',apc:5}))}
function libTable(lib,fs,hd){return`<div class="scroll"><table class="ty"><thead><tr>${hd.map(h=>`<th>${h}</th>`).join('')}<th></th></tr></thead><tbody>${S.power[lib].map((o,i)=>`<tr>${fs.map(f=>`<td>${f==='kind'?`<select data-lib="${lib}" data-i="${i}" data-f="kind" aria-label="Kind">${opts(CTRL,o.kind)}</select>`:`<input data-lib="${lib}" data-i="${i}" data-f="${f}" ${['name','maker','part'].includes(f)?'':'type="number" step="1"'} value="${esc(o[f])}" aria-label="${f}">`}</td>`).join('')}<td><button data-libdel="${lib}" data-i="${i}" aria-label="Remove">×</button></td></tr>`).join('')}</tbody></table></div>`}
function powerRows(){const R=powerCalc();return R.zones.map(z=>({Zone:z.zone,Deck:z.deck,'LED type':z.t.code,Control:z.t.ctrl,Lines:z.lines.map(l=>l.ref).join(' '),'Length (m)':+z.m.toFixed(2),'Load (W)':Math.round(z.W),'Current (A)':+z.A.toFixed(2),Units:z.units.map(u=>u.q+' x '+u.name).join('; '),'Loading %':z.load?Math.round(z.load*100):'','DALI':addrTxt(z),Notes:z.warn.join('; ')}))}

/* ---------- marked-up PDF ---------- */
function worldPath(L){const pcs=pieces(L,L.sheet);let d='',first=true;for(const p of pcs){if(first){d+=`M${p.a[0]} ${p.a[1]} `;first=false}else d+=`L${p.a[0]} ${p.a[1]} `;
 if(p.k==='L')d+=`L${p.b[0]} ${p.b[1]} `;else if(p.k==='F')d+=`A${p.r} ${p.r} 0 0 ${p.sw} ${p.b[0]} ${p.b[1]} `;else{d+=`A${p.r} ${p.r} 0 ${Math.abs(p.dt)>Math.PI?1:0} ${p.dt>0?1:0} ${p.b[0]} ${p.b[1]} `}}return d}
const asc=s=>String(s??'').replace(/[×·–—]/g,m=>({'×':'x','·':'-','–':'-','—':'-'}[m])).replace(/[^\x20-\x7E]/g,'');
const hex=c=>{const m=/^#?([0-9a-f]{6})$/i.exec(c||'');const n=m?parseInt(m[1],16):0xff4f00;return PDFLib.rgb((n>>16&255)/255,(n>>8&255)/255,(n&255)/255)};
/* ---------- schematic: drivers / PSUs, feed cables, DALI bus ---------- */
let showSch=false,SCH=null,selDrv=null;
const CABLES=[0.75,1,1.5,2.5,4,6,10];
function cableFor(lenM,amps,V){const maxVd=(+((S.power||{}).maxVd)||3)/100*V;for(const a of CABLES){const vd=2*lenM*amps*0.0175/a;if(vd<=maxVd)return{a,vd}}const a=CABLES[CABLES.length-1];return{a,vd:2*lenM*amps*0.0175/a,over:true}}
function wmedian(vals){const s=vals.slice().sort((a,b)=>a.v-b.v);const half=s.reduce((t,x)=>t+x.w,0)/2;let acc=0;for(const x of s){acc+=x.w;if(acc>=half)return x.v}return s.length?s[s.length-1].v:0}
function short(n){return String(n).replace(/\b(DALI|CV|driver|decoder)\b\s*/gi,'').replace(/\s+/g,' ').trim()}
function schem(){const R=powerCalc();const PW=S.power;const out={drivers:[],cables:[],bus:[],off:[]};if(!S.equip)S.equip={};let n=0;const placed={};
 for(const z of R.zones)for(const d of z.drivers){n++;d.tag=(PW.mode==='driver'?'D':'P')+n;const V=+z.t.v||24;
  const per={};for(const c of d.circuits)per[c.L.sheet]=(per[c.L.sheet]||0)+c.W+1e-6;d.sheet=+Object.entries(per).sort((a,b)=>b[1]-a[1])[0][0];
  const sh=META.sheets[d.sheet]||{w:2000,h:1400};const bw=Math.max(sh.w/12,60),bh=Math.max(sh.w/55,14);
  const on=d.circuits.filter(c=>c.L.sheet===d.sheet);const ws=on.map(c=>({p:c.fp,w:Math.max(c.W,1)}));
  let ax=wmedian(ws.map(x=>({v:x.p[0],w:x.w}))),ay=wmedian(ws.map(x=>({v:x.p[1],w:x.w})));ay-=bh*1.6;
  ax=Math.max(bw/2+4,Math.min(sh.w-bw/2-4,ax));ay=Math.max(bh+4,Math.min(sh.h-bh-4,ay));
  const L0=placed[d.sheet]=placed[d.sheet]||[];let guard=0;while(guard++<40&&L0.some(q=>Math.abs(q[0]-ax)<bw&&Math.abs(q[1]-ay)<bh*2.2)){ay+=bh*2.3;if(ay>sh.h-bh){ay=bh+4;ax+=bw*1.05}}
  const e=S.equip[d.id];d.moved=!!(e&&e.v===2&&e.sheet===d.sheet);d.x=d.moved?e.x:ax;d.y=d.moved?e.y:ay;L0.push([d.x,d.y]);
  d.unitShort=short(d.unit)+(d.dec?` + ${d.decN}× ${short(d.dec.name)}`:'');out.drivers.push(d);
  for(const c of d.circuits){const amps=c.W/V;if(c.L.sheet!==d.sheet){out.off.push({L:c.L,c,d,p:c.fp});continue}
   const fp=(Math.abs(c.fp2[0]-d.x)+Math.abs(c.fp2[1]-d.y)<Math.abs(c.fp[0]-d.x)+Math.abs(c.fp[1]-d.y))?c.fp2:c.fp;c.feed=fp;const route=[[d.x,d.y],[fp[0],d.y],fp];const lm=(Math.abs(fp[0]-d.x)+Math.abs(fp[1]-d.y))*mpp(d.sheet)*1.1+0.5;const cb=cableFor(lm,amps,V);
   out.cables.push({d,c,L:c.L,route,sheet:d.sheet,m:lm,amps,mm2:cb.a,vd:cb.vd,vdPct:cb.vd/V*100,over:!!cb.over})}}
 const byBus={};for(const d of out.drivers)for(const a of d.addr)(byBus[a.bus]=byBus[a.bus]||[]).push({d,a});
 for(const[b,ds]of Object.entries(byBus)){ds.sort((x,y)=>x.a.a-y.a.a);for(let i=1;i<ds.length;i++){const a=ds[i-1].d,c=ds[i].d;if(a!==c&&a.sheet===c.sheet)out.bus.push({sheet:a.sheet,bus:+b,a,c})}}
 return out}
function schemSVG(){if(!showSch)return'';SCH=schem();let h='';const Z=view.z;const SEL=selDrv&&SCH.drivers.find(x=>x.id===selDrv);if(selDrv&&!SEL)selDrv=null;
 if(SEL)for(const c of SEL.circuits){const L=c.L;if(L.sheet!==sheet||L.pts.length<2)continue;let tot=0;for(let i=0;i<L.pts.length-1;i++)tot+=len(sub(L.pts[i+1],L.pts[i]));const a=tot*c.k/c.n,b=tot*(c.k+1)/c.n;const P=[pointAlong(L,a)];let acc=0;
  for(let i=0;i<L.pts.length-1;i++){acc+=len(sub(L.pts[i+1],L.pts[i]));if(acc>a&&acc<b)P.push(L.pts[i+1])}P.push(pointAlong(L,b));const q=P.map(W2S).map(v=>v.join(',')).join(' ');
  h+=`<polyline points="${q}" fill="none" stroke="#ffb400" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" opacity=".35" style="pointer-events:none"><animate attributeName="opacity" values=".15;.55;.15" dur="1.4s" repeatCount="indefinite"/></polyline><polyline points="${q}" fill="none" stroke="#ff4f00" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".9" style="pointer-events:none"/>`}
 for(const c of SCH.cables){if(c.sheet!==sheet)continue;const p=c.route.map(W2S);const col=c.over?'#d33':(SEL&&c.d===SEL?'#ff4f00':'#5b5bd6');const dim=SEL&&c.d!==SEL;if(dim)h+='<g opacity=".22">';
  h+=`<polyline points="${p.map(q=>q.join(',')).join(' ')}" fill="none" stroke="#fff" stroke-width="4" opacity=".8"/><polyline points="${p.map(q=>q.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="1.6" stroke-dasharray="6 3"><title>${esc(c.c.id)} · ${esc(c.d.tag)} → ${esc(c.L.ref)}${c.c.n>1?' section '+(c.c.k+1)+'/'+c.c.n:''}${c.c.copies>1?' copy '+(c.c.copy+1)+'/'+c.c.copies:''} · ${fmt(c.c.m,2)} m strip, ${fmt(c.c.W,0)} W: ${fmt(c.m,1)} m, ${fmt(c.amps,1)} A, ${c.mm2} mm², ${fmt(c.vdPct,1)}% drop</title></polyline><g style="pointer-events:none"><circle cx="${p[2][0]}" cy="${p[2][1]}" r="7" fill="#fff" stroke="${col}" stroke-width="2"/><line x1="${p[2][0]-4.5}" y1="${p[2][1]-4.5}" x2="${p[2][0]+4.5}" y2="${p[2][1]+4.5}" stroke="${col}" stroke-width="2"/><line x1="${p[2][0]-4.5}" y1="${p[2][1]+4.5}" x2="${p[2][0]+4.5}" y2="${p[2][1]-4.5}" stroke="${col}" stroke-width="2"/></g>${c.c.copy===0?`<text x="${p[2][0]+9}" y="${p[2][1]-7}" fill="${col}" style="font-size:10px;font-weight:600">${esc(c.c.id)} ← ${esc(c.d.tag)}</text>`:''}`;
  if(c.c.n>1&&c.c.k<c.c.n-1&&c.c.copy===0){const q=W2S(c.c.fp2);h+=`<line x1="${q[0]-6}" y1="${q[1]-6}" x2="${q[0]+6}" y2="${q[1]+6}" stroke="${col}" stroke-width="2"/>`}
  const mx=(p[0][0]+p[1][0])/2;if(Math.abs(p[1][0]-p[0][0])>160)h+=`<text x="${mx}" y="${p[0][1]-4}" fill="${col}" style="font-size:10px">${fmt(c.m,1)} m · ${c.mm2} mm²</text>`;if(dim)h+='</g>'}
 for(const b of SCH.bus){if(b.sheet!==sheet)continue;const a=W2S([b.a.x,b.a.y]),c=W2S([b.c.x,b.c.y]);h+=`<polyline points="${a[0]},${a[1]+20} ${a[0]},${c[1]+20} ${c[0]},${c[1]+20}" fill="none" stroke="#9b30d9" stroke-width="1.6" stroke-dasharray="2 3"><title>DALI bus ${b.bus}</title></polyline>`}
 for(const o of SCH.off){if(o.L.sheet!==sheet)continue;const p=W2S(o.p);h+=`<text x="${p[0]+6}" y="${p[1]+14}" fill="#5b5bd6" style="font-size:10px">${esc(o.c.id)} → ${esc(o.d.tag)} on ${esc((META.sheets[o.d.sheet]||{}).label||'')}</text>`}
 for(const d of SCH.drivers){if(d.sheet!==sheet)continue;const p=W2S([d.x,d.y]);const l1=`${d.tag} · ${d.unitShort}`;const l2=`${fmt(d.W,0)} W · ${fmt(d.load*100,0)}% · ${d.circuits.length} circ.${d.addr.length?' · Bus '+d.addr[0].bus+' A'+d.addr.map(a=>a.a).join('/'):''}`;const w=Math.max(l1.length,l2.length)*6.1+14;
  const on=SEL===d;h+=`<g data-eq="${esc(d.id)}" style="cursor:pointer"${SEL&&!on?' opacity=".35"':''}>${on?`<rect x="${p[0]-w/2-6}" y="${p[1]-24}" width="${w+12}" height="50" rx="9" fill="#ffb400" opacity=".35"><animate attributeName="opacity" values=".15;.5;.15" dur="1.4s" repeatCount="indefinite"/></rect>`:''}<rect x="${p[0]-w/2}" y="${p[1]-18}" width="${w}" height="38" rx="5" fill="#fff" stroke="${on?'#ff4f00':(d.load>1?'#d33':'#5b5bd6')}" stroke-width="${on?3:2}"/><text x="${p[0]-w/2+7}" y="${p[1]-3}" fill="#111" style="font-size:11px;stroke-width:0">${esc(l1)}</text><text x="${p[0]-w/2+7}" y="${p[1]+13}" fill="#5b5bd6" style="font-size:11px;stroke-width:0">${esc(l2)}</text><title>${esc(d.zone.zone)} — tap to highlight its LED strips, drag to the real driver location</title></g>`}
 return h}
function cableRows(){const S2=schem();const byC=new Map(S2.cables.map(c=>[c.c,c]));const out=[];for(const d of S2.drivers)for(const c of d.circuits){const cb=byC.get(c);out.push({Circuit:c.id,From:d.tag+' '+d.unitShort,'DALI':d.addr.map(a=>`Bus ${a.bus} A${a.a}`).join(', '),Zone:d.zone.zone,'To LED line':c.L.ref,Feed:(c.n>1?`section ${c.k+1} of ${c.n}`:'whole run')+(c.copies>1?`, copy ${c.copy+1} of ${c.copies}`:''),Room:c.L.room,'Strip (m)':+c.m.toFixed(2),'Load (W)':Math.round(c.W),'Current (A)':+(c.W/(+d.zone.t.v||24)).toFixed(2),'Route length (m)':cb?+cb.m.toFixed(1):'','Cable (mm²)':cb?cb.mm2:'','Voltage drop (V)':cb?+cb.vd.toFixed(2):'','Voltage drop %':cb?+cb.vdPct.toFixed(1):'',Sheet:(META.sheets[c.L.sheet]||{}).label||'',Note:!cb?`Driver ${d.tag} is on another sheet – measure this cable on site`:(cb.over?'Over the drop limit even at 10 mm² – move the driver closer':'')})}return out}
/* ---------- export ---------- */
function vtOf(s){return s.vt||[1,0,0,-1,0,s.h]}
function invT(t){const[a,b,c,d,e,f]=t;const det=a*d-b*c;return[d/det,-b/det,-c/det,a/det,(c*f-d*e)/det,(b*e-a*f)/det]}
const apT=(t,p)=>[t[0]*p[0]+t[2]*p[1]+t[4],t[1]*p[0]+t[3]*p[1]+t[5]];
function exportPath(L,inv){const D=p=>{const u=apT(inv,p);return[u[0],-u[1]]};const pcs=pieces(L,L.sheet);let d='',first=true;
 for(const p of pcs){const a=D(p.a),b=D(p.b);d+=(first?'M':'L')+`${a[0]} ${a[1]} `;first=false;
  if(p.k==='L')d+=`L${b[0]} ${b[1]} `;else if(p.k==='F')d+=`A${p.r} ${p.r} 0 0 ${p.sw} ${b[0]} ${b[1]} `;else d+=`A${p.r} ${p.r} 0 ${Math.abs(p.dt)>Math.PI?1:0} ${p.dt>0?1:0} ${b[0]} ${b[1]} `}return d}
const fileBytes={};async function getFileBytes(f){if(!fileBytes[f]){const r=await fetch('/api/files/'+f);if(!r.ok)throw new Error('Could not load '+f);fileBytes[f]=await r.arrayBuffer()}return fileBytes[f]}
let XO={lines:true,totals:true,power:true,bom:true,cables:true,sch:true,types:false,libs:false,draw:true,loc:'All',sheets:null};
function filtLines(){return S.lines.filter(L=>XO.loc==='All'||L.area===XO.loc)}
function withLines(ls,fn){const keep=S.lines;S.lines=ls;try{return fn()}finally{S.lines=keep}}
const PNAME=()=>(PROJ.name||'LED takeoff').replace(/[^A-Za-z0-9 ._-]+/g,' ').trim();
async function exportPDF(){if(!window.PDFLib){msg('PDF library did not load.');return}const{PDFDocument,StandardFonts,rgb}=PDFLib;
 const LS=filtLines();const doc=await PDFDocument.create();const F=await doc.embedFont(StandardFonts.Helvetica),B=await doc.embedFont(StandardFonts.HelveticaBold);
 const today=new Date().toISOString().slice(0,10);let pg=null,y;const W=842,H=595;const title=asc(PROJ.name||'LED takeoff')+((S.fx&&S.fx.length)?' - lighting takeoff':' - LED strip takeoff');
 const newP=t=>{pg=doc.addPage([W,H]);pg.drawText(title,{x:36,y:H-40,size:15,font:B});pg.drawText(asc(t)+'   '+today+(XO.loc!=='All'?'   ('+XO.loc+' only)':''),{x:36,y:H-56,size:9,font:F,color:rgb(.35,.35,.35)});y=H-80};
 const row=(cols,xs,f=F,sz=8)=>{if(y<40)newP('continued');cols.forEach((c,i)=>{if(c!=null&&c!=='')pg.drawText(asc(c).slice(0,i===2?34:70),{x:xs[i],y,size:sz,font:f})});y-=12};
 const drawSheets=[...new Set(LS.map(l=>l.sheet).concat(HK.pdfSheets?HK.pdfSheets(XO):[]))].filter(s=>META.sheets[s]&&(!XO.sheets||XO.sheets.includes(s))).sort((a,b)=>a-b);
 withLines(LS,()=>{
 if(XO.lines){newP('LED strip schedule');const xs=[36,90,150,330,420,480,540,600,660,720];row(['Ref','Deck','Room','LED type','Category','Plan m','x','Total m','W','Sheet'],xs,B);
  for(const L of LS.slice().sort((a,b)=>a.ref.localeCompare(b.ref,undefined,{numeric:true}))){const t=typ(L.type);row([L.ref,L.deck,L.room,t.code,L.cat,fmt(lineLen(L),2),String(+L.mult||1),fmt(total(L),2),fmt(total(L)*(+t.wpm||0),0),(META.sheets[L.sheet]||{}).label||''],xs)}}
 if(XO.totals){if(!pg)newP('Totals');y-=8;row(['Totals by LED type'],[36],B,10);row(['Code','Description','','Location','','Metres','','Order m','Watts'],[36,120,0,330,0,480,0,540,660],B);for(const x of totals())row([x.t.code,x.t.name,'',x.t.area,'',fmt(x.m,1),'',fmt(x.m*(1+(+S.allowance||0)),1),fmt(x.m*(+x.t.wpm||0),0)],[36,120,0,330,0,480,0,540,660])}
 const R=powerCalc();
 if(XO.power){newP('Power supplies, drivers and DALI ('+(S.power.mode==='driver'?'DALI CV drivers':'PSU + DALI decoders')+', max loading '+Math.round(S.power.derate*100)+'%)');const zx=[36,250,300,350,620,670];row(['Zone','m','W','Units','Load','DALI'],zx,B);
  for(const z of R.zones){row([z.zone,fmt(z.m,1),fmt(z.W,0),z.units.map(u=>u.q+' x '+u.name).join(' + '),z.load?Math.round(z.load*100)+'%':'-',addrTxt(z)],zx);for(const w of z.warn)row(['   ! '+w],[36],F,7)}}
 if(XO.bom){if(!pg||!XO.power)newP('Bill of materials');y-=8;row(['Driver / PSU bill of materials'],[36],B,10);for(const[k,v]of Object.entries(R.bom))row([String(v)+' x',k],[36,80]);row(['Total load',fmt(R.W,0)+' W   '+R.addr+' DALI addresses on '+R.buses+' bus(es)'],[36,120],B)}
 if(XO.cables){newP('Drivers, circuits and feed cables (route x1.1 + 0.5 m, copper, max drop '+((S.power.maxVd||3))+'%)');const cx=[36,76,250,320,400,450,495,545,600,650,700];row(['Circuit','Driver','DALI','Line','Feed','Strip m','W','Route m','mm2','Drop %','Sheet'],cx,B);for(const c of cableRows())row([c.Circuit,c.From,c.DALI,c['To LED line'],c.Feed.replace('section ','s').replace('whole run','1').replace(', copy ',' c'),fmt(c['Strip (m)'],2),String(c['Load (W)']),c['Route length (m)']===''?'-':fmt(c['Route length (m)'],1),String(c['Cable (mm²)']),c['Voltage drop %']===''?'-':fmt(c['Voltage drop %'],1),String(c.Sheet).slice(0,22)],cx)}
 if(XO.types){newP('LED type library');row(['Code','Description','Loc.','W/m','IP','CCT','Control','V'],[36,120,380,440,490,540,640,720],B);for(const t of S.types)row([t.code,t.name,t.area,String(t.wpm),t.ip,t.cct,t.ctrl,String(t.v)],[36,120,380,440,490,540,640,720])}
 if(XO.libs){newP('Driver, PSU and decoder library');for(const d of S.power.drivers)row([d.name,d.kind,d.v+' V',d.w+' W'],[36,400,500,560]);y-=6;for(const d of S.power.psus)row([d.name,'',d.v+' V',d.w+' W'],[36,400,500,560]);y-=6;for(const d of S.power.decoders)row([d.name,d.kind,'',d.apc+' A/ch'],[36,400,500,560])}
 if(HK.pdfTables)HK.pdfTables({newP,row,B,F,XO});
 });
 const SC=XO.sch?withLines(LS,()=>schem()):null;
 if(XO.draw){for(let si=0;si<drawSheets.length;si++){const s=drawSheets[si],m=META.sheets[s];msg(`Building PDF… drawing ${si+1} of ${drawSheets.length}`);
  const src=await PDFDocument.load(await getFileBytes(m.file),{ignoreEncryption:true});const[p]=await doc.copyPages(src,[(m.page||1)-1]);doc.addPage(p);
  const inv=invT(vtOf(m));const{width:pw}=p.getSize();const w=m.w,lw=Math.max(1.4,w/650),fs=Math.max(6,w/160);const Ls=LS.filter(l=>l.sheet===s);
  for(const L of Ls){const c=hex(typ(L.type).color);const d=exportPath(L,inv);p.drawSvgPath(d,{x:0,y:0,borderColor:rgb(1,1,1),borderWidth:lw*2.2,borderOpacity:.85});p.drawSvgPath(d,{x:0,y:0,borderColor:c,borderWidth:lw})}
  for(const L of Ls){const e=apT(inv,L.pts[L.pts.length-1]);const t=asc(`${L.ref} ${fmt(lineLen(L),2)} m${(+L.mult||1)!==1?' x'+L.mult:''}`);const tw=B.widthOfTextAtSize(t,fs);
   p.drawRectangle({x:e[0]+fs*.4,y:e[1]-fs*.3,width:tw+fs*.5,height:fs*1.25,color:rgb(1,1,1),opacity:.85});p.drawText(t,{x:e[0]+fs*.65,y:e[1],size:fs,font:B,color:hex(typ(L.type).color)})}
  if(SC){const blue=rgb(.36,.36,.84),pur=rgb(.61,.19,.85),red=rgb(.85,.2,.2);const bw=w/9,bh=w/60,bf=w/190;const D=q=>apT(inv,q);
   for(const c of SC.cables.filter(c=>c.sheet===s)){const r=c.route.map(D);p.drawSvgPath(`M${r[0][0]} ${-r[0][1]} L${r[1][0]} ${-r[1][1]} L${r[2][0]} ${-r[2][1]}`,{x:0,y:0,borderColor:c.over?red:blue,borderWidth:lw*.5,borderDashArray:[lw*3,lw*1.5]});{const col=c.over?red:blue,R=Math.max(lw*2.2,bf*.55);p.drawCircle({x:r[2][0],y:r[2][1],size:R,color:rgb(1,1,1),borderColor:col,borderWidth:lw*.5});const k=R*.62;p.drawLine({start:{x:r[2][0]-k,y:r[2][1]-k},end:{x:r[2][0]+k,y:r[2][1]+k},thickness:lw*.45,color:col});p.drawLine({start:{x:r[2][0]-k,y:r[2][1]+k},end:{x:r[2][0]+k,y:r[2][1]-k},thickness:lw*.45,color:col});if(c.c.copy===0)p.drawText(asc(`${c.c.id} <- ${c.d.tag}`),{x:r[2][0]+R*1.4,y:r[2][1]+R*.6,size:bf*.85,font:B,color:col})}
    if(Math.abs(r[1][0]-r[0][0])>bw*.8)p.drawText(asc(`${fmt(c.m,1)} m ${c.mm2} mm2`),{x:(r[0][0]+r[1][0])/2-bw*.3,y:r[0][1]+bf*.6,size:bf*.9,font:F,color:blue})}
   for(const b of SC.bus.filter(b=>b.sheet===s)){const a=D([b.a.x,b.a.y]),c=D([b.c.x,b.c.y]);p.drawSvgPath(`M${a[0]} ${-(a[1]-bh*.9)} L${a[0]} ${-(c[1]-bh*.9)} L${c[0]} ${-(c[1]-bh*.9)}`,{x:0,y:0,borderColor:pur,borderWidth:lw*.5,borderDashArray:[lw,lw]})}
   for(const o of SC.off.filter(o=>o.L.sheet===s)){const q=D(o.p);p.drawText(asc(`${o.c.id} to ${o.d.tag} on ${(META.sheets[o.d.sheet]||{}).label||''}`),{x:q[0]+bf,y:q[1]-bf*1.5,size:bf*.9,font:F,color:blue})}
   for(const d of SC.drivers.filter(d=>d.sheet===s)){const q=D([d.x,d.y]);const l1=asc(`${d.tag} ${d.unitShort}`),l2=asc(`${fmt(d.W,0)} W ${fmt(d.load*100,0)}% ${d.circuits.length} circ.${d.addr.length?' Bus '+d.addr[0].bus+' A'+d.addr.map(a=>a.a).join('/'):''}`);const ww=Math.max(F.widthOfTextAtSize(l1,bf),F.widthOfTextAtSize(l2,bf))+bf*1.4;
    const dc=d.load>1?red:blue,R=Math.max(lw*3,bf*.8),oy=bh*1.9;p.drawLine({start:{x:q[0],y:q[1]+R},end:{x:q[0],y:q[1]+oy-bh*.55},thickness:lw*.4,color:dc});
    p.drawCircle({x:q[0],y:q[1],size:R,color:rgb(1,1,1),borderColor:dc,borderWidth:lw*.6});p.drawCircle({x:q[0],y:q[1],size:R*.35,color:dc});p.drawLine({start:{x:q[0]-R*1.5,y:q[1]},end:{x:q[0]+R*1.5,y:q[1]},thickness:lw*.35,color:dc});p.drawLine({start:{x:q[0],y:q[1]-R*1.5},end:{x:q[0],y:q[1]+R*1.5},thickness:lw*.35,color:dc});
    p.drawRectangle({x:q[0]-ww/2,y:q[1]+oy-bh*.55,width:ww,height:bh*1.3,color:rgb(1,1,1),borderColor:dc,borderWidth:lw*.5});p.drawText(l1,{x:q[0]-ww/2+bf*.7,y:q[1]+oy+bh*.25,size:bf,font:B});p.drawText(l2,{x:q[0]-ww/2+bf*.7,y:q[1]+oy-bh*.3,size:bf,font:F,color:blue})}}
 if(HK.pdfSheet)HK.pdfSheet(p,s,inv,{F,B,lw,fs,w,XO});
  const tl=apT(inv,[0,0]);const nFx=XO.fxd?(S.fx||[]).filter(f=>f.sheet===s).length:0,nDr=(SC?SC.drivers.filter(d=>d.sheet===s).length:0)+(SC&&HK.fxDrvN?HK.fxDrvN(s):0);const head=asc(`Lighting layout - ${m.label} - ${Ls.length} LED lines, ${fmt(Ls.reduce((a,l)=>a+total(l),0),2)} m${nFx?`, ${nFx} fixtures`:''}${nDr?`, ${nDr} drivers`:''} - ${today}`);const hs=fs*1.3;
  p.drawRectangle({x:tl[0]+hs,y:tl[1]-hs*2.6,width:B.widthOfTextAtSize(head,hs)+hs,height:hs*1.8,color:rgb(1,1,1),borderColor:rgb(1,.31,0),borderWidth:lw*.6});p.drawText(head,{x:tl[0]+hs*1.5,y:tl[1]-hs*2.05,size:hs,font:B,color:rgb(.1,.1,.1)});
  let ly=tl[1]-hs*3.6;{const n1=new Set(Ls.map(l=>l.type)).size,n2=XO.fxd?new Set((S.fx||[]).filter(f=>f.sheet===s).map(f=>f.type)).size:0,n3=SC&&nDr?4:0,nn=n1+n2+n3;if(nn)p.drawRectangle({x:tl[0]+hs,y:ly-(nn-1)*hs*1.2-hs*.45,width:hs*40,height:nn*hs*1.2+hs*.5,color:rgb(1,1,1),opacity:.92,borderColor:rgb(.8,.8,.8),borderWidth:lw*.3})}for(const id of [...new Set(Ls.map(l=>l.type))]){const t=typ(id);p.drawRectangle({x:tl[0]+hs*1.5,y:ly,width:hs*1.6,height:hs*.5,color:hex(t.color)});p.drawText(asc(`${t.code} - ${t.name}`),{x:tl[0]+hs*3.5,y:ly,size:fs,font:F});ly-=hs*1.2}
  const lx=tl[0]+hs*2.3,tx=tl[0]+hs*3.5,blue2=rgb(.36,.36,.84),pur2=rgb(.61,.19,.85);
  if(XO.fxd)for(const tid of [...new Set((S.fx||[]).filter(f=>f.sheet===s).map(f=>f.type))]){const t=(S.fxTypes||[]).find(x=>x.id===tid);if(!t)continue;const c=hex(t.color||'#3b5bdb'),R=hs*.32;p.drawCircle({x:lx,y:ly+hs*.25,size:R,color:rgb(1,1,1),borderColor:c,borderWidth:lw*.5});if(t.cat==='Downlight'||t.cat==='Pendant'){p.drawLine({start:{x:lx-R*.7,y:ly+hs*.25-R*.7},end:{x:lx+R*.7,y:ly+hs*.25+R*.7},thickness:lw*.4,color:c});p.drawLine({start:{x:lx-R*.7,y:ly+hs*.25+R*.7},end:{x:lx+R*.7,y:ly+hs*.25-R*.7},thickness:lw*.4,color:c})}else p.drawCircle({x:lx,y:ly+hs*.25,size:R*.35,color:c});
   p.drawText(asc(`${t.code} - ${t.cat} - ${t.w||''} W ${t.lm||''} lm ${t.beam||''} deg`),{x:tx,y:ly,size:fs,font:F});ly-=hs*1.2}
  if(SC&&nDr){const R=hs*.3;p.drawCircle({x:lx,y:ly+hs*.25,size:R,color:rgb(1,1,1),borderColor:blue2,borderWidth:lw*.5});p.drawCircle({x:lx,y:ly+hs*.25,size:R*.35,color:blue2});p.drawText('Driver / PSU location (box shows model, load, DALI address)',{x:tx,y:ly,size:fs,font:F});ly-=hs*1.2;
   p.drawCircle({x:lx,y:ly+hs*.25,size:R,color:rgb(1,1,1),borderColor:blue2,borderWidth:lw*.5});p.drawLine({start:{x:lx-R*.62,y:ly+hs*.25-R*.62},end:{x:lx+R*.62,y:ly+hs*.25+R*.62},thickness:lw*.4,color:blue2});p.drawLine({start:{x:lx-R*.62,y:ly+hs*.25+R*.62},end:{x:lx+R*.62,y:ly+hs*.25-R*.62},thickness:lw*.4,color:blue2});p.drawText('Feed point: where the driver cable connects to the strip (circuit <- driver)',{x:tx,y:ly,size:fs,font:F});ly-=hs*1.2;
   p.drawLine({start:{x:lx-hs*.7,y:ly+hs*.25},end:{x:lx+hs*.7,y:ly+hs*.25},thickness:lw*.5,color:blue2,dashArray:[lw*3,lw*1.5]});p.drawText('Feed cable 24 V (length and size by voltage drop)',{x:tx,y:ly,size:fs,font:F});ly-=hs*1.2;
   p.drawLine({start:{x:lx-hs*.7,y:ly+hs*.25},end:{x:lx+hs*.7,y:ly+hs*.25},thickness:lw*.5,color:pur2,dashArray:[lw,lw]});p.drawText('DALI bus',{x:tx,y:ly,size:fs,font:F});ly-=hs*1.2}}}
 try{const lb=await (await fetch('/wave-logo.png')).arrayBuffer();const logo=await doc.embedPng(lb);for(const p of doc.getPages()){const{width:pw,height:ph}=p.getSize();const lw2=Math.max(46,Math.min(90,pw*.055)),lh2=lw2*logo.height/logo.width,m=Math.max(10,pw*.012);p.drawRectangle({x:pw-m-lw2-4,y:ph-m-lh2-4,width:lw2+8,height:lh2+8,color:rgb(1,1,1),opacity:.9});p.drawImage(logo,{x:pw-m-lw2,y:ph-m-lh2,width:lw2,height:lh2})}}catch(e){console.warn('logo',e)}
 if(HK.pdfEnd)await HK.pdfEnd(doc,{F,B,XO,title,today});
 if(!doc.getPageCount()){msg('Nothing selected to export.');return}
 msg('Saving PDF…');const out=await doc.save();saveFile(PNAME()+' LED takeoff.pdf',new Blob([out],{type:'application/pdf'}))}
function summary(){let m=0,w=0;for(const L of S.lines){const l=total(L);m+=l;const t=typ(L.type);w+=l*(+(t&&t.wpm)||0)}for(const f of S.fx||[]){const t=(S.fxTypes||[]).find(x=>x.id===f.type);w+=+(t&&t.w)||0}
 let drv=0;try{drv=powerCalc().zones.reduce((a,z)=>a+z.drivers.length,0)}catch(e){}const decks=[...new Set((PROJ.sheets||[]).map(x=>x.deck).filter(d=>d&&d!=='All decks'))];
 return{m:Math.round(m*10)/10,w:Math.round(w),fx:(S.fx||[]).length,rooms:(S.rooms||[]).length,drv,lines:S.lines.length,decks,at:new Date().toISOString()}}
function totals(){const by={};for(const L of S.lines){const t=typ(L.type);const k=L.type;by[k]=by[k]||{t,n:0,m:0,area:L.area};by[k].n++;by[k].m+=total(L)}return Object.values(by).sort((a,b)=>a.t.area.localeCompare(b.t.area)||b.m-a.m)}
function paneSum(){const el=$('#p-sum');const T=totals(),al=+S.allowance||0;const gm=T.reduce((s,x)=>s+x.m,0);
 const cat={};for(const L of S.lines){const k=L.area+' · '+L.cat;cat[k]=(cat[k]||0)+total(L)}
 const withLinesSheets=[...new Set(S.lines.map(l=>l.sheet))].filter(s=>META.sheets[s]).sort((a,b)=>a-b);
 const ck=(k,l)=>`<label class="ck"><input type="checkbox" data-xo="${k}"${XO[k]?' checked':''}> ${l}</label>`;
 el.innerHTML=`<div class="sub">All lines, all sheets</div><div class="big">${fmt(gm,1)} m</div><div class="sub">${fmt(gm*(1+al),1)} m to order with ${fmt(al*100,0)}% allowance · ${S.lines.length} lines</div>
 <div class="fld"><label for="aw">Allowance %</label><input id="aw" type="number" min="0" step="1" value="${fmt(al*100,0)}"${CAN?'':' disabled'}></div>
 <h2>By LED type</h2><div class="scroll"><table><thead><tr><th>Type</th><th>Loc.</th><th class="n">Lines</th><th class="n">m</th><th class="n">Order m</th><th class="n">W</th></tr></thead><tbody>
 ${T.map(x=>`<tr><td><span class="sw" style="background:${esc(x.t.color)}"></span> ${esc(x.t.code)}</td><td>${esc(x.t.area)}</td><td class="n">${x.n}</td><td class="n">${fmt(x.m,1)}</td><td class="n">${fmt(x.m*(1+al),1)}</td><td class="n">${fmt(x.m*(+x.t.wpm||0),0)}</td></tr>`).join('')||'<tr><td colspan="6" class="sub">No lines yet</td></tr>'}</tbody></table></div>
 ${HK.sumExtra?HK.sumExtra():''}
 <h2>By location and category</h2><table><tbody>${Object.entries(cat).sort().map(([k,v])=>`<tr><td>${esc(k)}</td><td class="n">${fmt(v,1)} m</td></tr>`).join('')}</tbody></table>
 <h2>Export</h2><p class="note">Choose what goes into the file. Excel gets one tab per table; the PDF gets the tables first, then the drawings.</p>
 <div class="xo">${ck('lines','LED strip schedule (every line and its length)')}${ck('totals','Totals by LED type')}${ck('power','Power supplies, drivers and DALI zones')}${ck('bom','Driver / PSU bill of materials')}${ck('cables','Drivers, circuits and feed cables')}${ck('types','LED type library')}${ck('libs','Driver, PSU and decoder library')}${ck('draw','Marked-up drawings (PDF only)')}${ck('sch','Show drivers, feed cables and DALI bus on the drawings')}${HK.sumChecks?HK.sumChecks(ck):''}</div>
 <div class="fld"><label for="xoLoc">Lines to include</label><select id="xoLoc">${opts(['All','Interior','Exterior'],XO.loc)}</select></div>
 <details class="xs"><summary>Drawings in the PDF (${XO.sheets?XO.sheets.length:withLinesSheets.length} of ${withLinesSheets.length})</summary><div class="row2"><button id="xsAll">All</button><button id="xsNone">None</button></div>${withLinesSheets.map(s=>`<label class="ck"><input type="checkbox" data-xs="${s}"${!XO.sheets||XO.sheets.includes(s)?' checked':''}> ${esc(META.sheets[s].label)}</label>`).join('')}</details>
 <div class="row2"><button class="pri" id="xX">Download Excel</button><button class="pri" id="xP">Download PDF</button><button id="xC">LED strips CSV</button><button id="xCopy">Copy strips table</button></div>
 <h2>Backup</h2><div class="row2"><button id="xJ">Backup (.json)</button>${CAN?`<label class="note" style="display:flex;gap:6px;align-items:center">Restore backup <input type="file" id="xI" accept=".json,application/json"></label>`:''}</div><p class="note" id="xMsg"></p>`;
 if(CAN)$('#aw').onchange=e=>change(()=>S.allowance=(+e.target.value||0)/100);
 el.querySelectorAll('[data-xo]').forEach(i=>i.onchange=()=>{XO[i.dataset.xo]=i.checked});$('#xoLoc').onchange=e=>XO.loc=e.target.value;
 el.querySelectorAll('[data-xs]').forEach(i=>i.onchange=()=>{const all=withLinesSheets;const cur=XO.sheets||all.slice();const v=+i.dataset.xs;XO.sheets=i.checked?[...new Set([...cur,v])]:cur.filter(x=>x!==v);el.querySelector('.xs summary').textContent=`Drawings in the PDF (${XO.sheets.length} of ${all.length})`});
 $('#xsAll').onclick=()=>{XO.sheets=null;paneSum();el.querySelector('.xs').open=true};$('#xsNone').onclick=()=>{XO.sheets=[];paneSum();el.querySelector('.xs').open=true};
 $('#xX').onclick=()=>exportX();$('#xP').onclick=async e=>{e.target.disabled=true;try{await exportPDF()}catch(x){msg('PDF failed: '+(x.message||x))}e.target.disabled=false};
 $('#xC').onclick=()=>saveFile(PNAME()+' LED strips.csv',csv());
 $('#xCopy').onclick=()=>{navigator.clipboard.writeText(csv().replace(/,/g,'\t')).then(()=>msg('Copied. Paste into Excel or Sheets.'),()=>msg('Copy was blocked here.'))};
 $('#xJ').onclick=()=>saveFile(PNAME()+' backup.json',JSON.stringify(S,null,1));
 if($('#xI'))$('#xI').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const o=JSON.parse(await f.text());if(!o.lines||!o.types)throw 0;change(()=>{S=o});msg('Backup restored. Press Save to keep it.')}catch(x){msg('That file is not a takeoff backup.')}}}
function msg(t){const m=$('#xMsg');if(m)m.textContent=t;else if(t)toast(t)}
function rowsOut(){const al=+S.allowance||0;return filtLines().sort((a,b)=>a.ref.localeCompare(b.ref,undefined,{numeric:true})).map(L=>{const t=typ(L.type),s=META.sheets[L.sheet]||{};const pl=lineLen(L);return{Ref:L.ref,Deck:L.deck,Room:L.room,Location:L.area,Category:L.cat,'LED type':t.code,Description:t.name,IP:t.ip,CCT:t.cct,'Plan length (m)':+pl.toFixed(3),Multiplier:+L.mult||1,'Extra (m)':+L.extra||0,'Total (m)':+total(L).toFixed(3),'Order incl. allowance (m)':+(total(L)*(1+al)).toFixed(2),'W/m':+t.wpm||0,'Load (W)':Math.round(total(L)*(+t.wpm||0)),'DALI zone':zoneOf(L),Sheet:s.label,'Drawing':(s.src||'')+' p'+(s.srcPage||s.page||1),'Scale':S.cal[L.sheet]?'calibrated':(s.scale?'1:'+s.scale:'not set'),Notes:L.note}})}
function csv(){const R=rowsOut();if(!R.length)return'No lines';const h=Object.keys(R[0]);const q=v=>{v=String(v);return/[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};return[h.map(q).join(',')].concat(R.map(r=>h.map(k=>q(r[k])).join(','))).join('\n')}
function saveFile(name,data){const b=data instanceof Blob?data:new Blob([data]);const u=URL.createObjectURL(b);const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);msg('Downloaded '+name)}
function exportX(){if(!window.XLSX){msg('Excel library did not load.');return}const wb=XLSX.utils.book_new();const LS=filtLines();let n=0;const app=(rows,name)=>{const ws=XLSX.utils.json_to_sheet(rows.length?rows:[{'-':'none'}]);if(rows[0])ws['!cols']=Object.keys(rows[0]).map(k=>({wch:Math.max(10,Math.min(48,k.length+4))}));XLSX.utils.book_append_sheet(wb,ws,name);n++};
 {const FR=HK.xlsxAll?HK.xlsxAll(XO):[];if(FR.length&&(XO.lines||XO.fxs)){const all=(XO.lines?rowsOut():[]).map(r=>({Item:'LED strip',Ref:r.Ref,Type:r['LED type'],Description:r.Description,Kind:r.Category,Location:r.Location,Deck:r.Deck,Room:r.Room,Qty:1,'Length (m)':r['Total (m)'],'Load (W)':r['Load (W)'],Circuit:r['DALI zone'],Sheet:r.Sheet,Notes:r.Notes||''})).concat(FR.map(r=>({Item:'Fixture',Ref:r.Ref,Type:r['Fixture type'],Description:r.Description,Kind:r.Kind,Location:r.Location,Deck:r.Deck,Room:r.Room,Qty:1,'Length (m)':'','Load (W)':r['Power (W)'],Circuit:r.Circuit,Sheet:r.Sheet,Notes:r.Notes||''})));
  all.sort((a,b)=>String(a.Deck).localeCompare(String(b.Deck))||String(a.Room).localeCompare(String(b.Room))||a.Item.localeCompare(b.Item)||String(a.Ref).localeCompare(String(b.Ref),undefined,{numeric:true}));app(all,'All lights')}}
 if(XO.lines)app(rowsOut(),'LED strips');
 if(HK.xlsxFx)HK.xlsxFx(app,XO);
 withLines(LS,()=>{const al=+S.allowance||0;
  if(XO.totals)app(totals().map(x=>({'LED type':x.t.code,Description:x.t.name,Location:x.t.area,IP:x.t.ip,CCT:x.t.cct,Lines:x.n,'Total (m)':+x.m.toFixed(2),'Order incl. allowance (m)':+(x.m*(1+al)).toFixed(1),'W/m':x.t.wpm,'Load (W)':Math.round(x.m*(+x.t.wpm||0))})),'Totals by type');
  if(XO.power)app(powerRows(),'Power & DALI');
  if(XO.cables)app(cableRows(),'Circuits & cables');
  if(XO.bom){const BR=powerCalc();app(Object.entries(BR.bom).map(([k,v])=>({Item:k,Qty:v})).concat([{Item:'Total LED load (W)',Qty:Math.round(BR.W)},{Item:'DALI addresses',Qty:BR.addr}]),'Drivers BOM')}});
 if(XO.types)app(S.types.map(t=>({Code:t.code,Description:t.name,Location:t.area,'W/m':t.wpm,IP:t.ip,CCT:t.cct,Control:t.ctrl,V:t.v,'Max run per feed (m)':t.maxRun})),'LED types');
 if(XO.libs){ensurePower();app(S.power.drivers.map(d=>{const I=drvInfo(d);return{Type:'DALI driver',Make:I.maker,'Part no.':I.part,Name:d.name,Kind:d.kind,DALI:I.dt,Channels:I.ch,V:d.v,W:d.w,'Output current':I.iout,Size:I.size}}).concat(S.power.psus.map(d=>({Type:'PSU',Name:d.name,Kind:'',V:d.v,W:d.w}))).concat(S.power.decoders.map(d=>({Type:'Decoder',Name:d.name,Kind:d.kind,V:'',W:'',  'A per ch':d.apc}))),'Library')}
 if(HK.xlsx)HK.xlsx(app,XO);
 if(!n){msg('Pick at least one table for Excel.');return}
 const buf=XLSX.write(wb,{bookType:'xlsx',type:'array'});saveFile(PNAME()+((S.fx||[]).length?' Lighting schedule.xlsx':' LED takeoff.xlsx'),new Blob([buf]))}

/* ---------- drawings (sheets) ---------- */
const PAPERS={A0:[3370,2384],A1:[2384,1684],A2:[1684,1191],A3:[1191,842],A4:[842,595]};
function paperOf(w,h){const L=Math.max(w,h),Sx=Math.min(w,h);for(const[k,[a,b]]of Object.entries(PAPERS))if(Math.abs(L-a)/a<.04&&Math.abs(Sx-b)/b<.04)return k;return null}
function detectScale(items,w,h){const cnt={};let best=null;const strs=items.map(i=>i.str);const txt=strs.join(' ');
 const re=/1\s*[:\/]\s*(\d{1,4})(?:\s*[-–@]?\s*(A[0-4]))?/g;let m;while((m=re.exec(txt))){const n=+m[1];if(n<1||n>2000)continue;const k=n+'|'+(m[2]||'');cnt[k]=(cnt[k]||0)+(m[2]?3:1)+(/scale|échelle|echelle/i.test(txt.slice(Math.max(0,m.index-40),m.index))?2:0)}
 for(const[k,v]of Object.entries(cnt))if(!best||v>best.v)best={k,v};if(!best)return null;const[n,pap]=best.k.split('|');const actual=paperOf(w,h);let scale=+n,note=`found 1:${n}${pap?' on '+pap:''} in the title block`;
 if(pap&&actual&&pap!==actual){const f=PAPERS[pap][0]/PAPERS[actual][0];scale=+(+n*f).toFixed(3);note+=`; sheet is ${actual}, so it measures 1:${fmt(scale,scale%1?2:0)}`}
 return{scale,nominal:+n,paper:pap||null,actual,note}}
async function imageToPdf(file){const{PDFDocument}=PDFLib;const doc=await PDFDocument.create();const bytes=new Uint8Array(await file.arrayBuffer());const img=/png$/i.test(file.type)?await doc.embedPng(bytes):await doc.embedJpg(bytes);
 const k=72/150;const p=doc.addPage([img.width*k,img.height*k]);p.drawImage(img,{x:0,y:0,width:img.width*k,height:img.height*k});return new File([await doc.save()],file.name.replace(/\.\w+$/,'')+'.pdf',{type:'application/pdf'})}
async function addDrawings(files){if(!CAN)return;const st=$('#dwMsg');let added=0;
 for(const f0 of files){try{let f=f0;const isImg=/^image\//.test(f0.type);if(isImg){st.textContent='Converting '+f0.name+'…';f=await imageToPdf(f0)}
  else if(!/pdf$/i.test(f0.type)&&!/\.pdf$/i.test(f0.name))throw new Error('only PDF, PNG or JPG');
  st.textContent=`Uploading ${f0.name} (${fmt(f.size/1e6,1)} MB)…`;const safe=f.name.replace(/[^A-Za-z0-9._-]+/g,'_');
  const b=await cfg.upload(`files/${PID}/${safe}`,f,{access:'private',handleUploadUrl:'/api/upload',clientPayload:PID,multipart:f.size>8e6});
  st.textContent='Reading pages of '+f0.name+'…';const buf=await f.arrayBuffer();fileBytes[b.pathname]=buf.slice(0);const d=await pdfjsLib.getDocument({data:new Uint8Array(buf)}).promise;
  for(let n=1;n<=d.numPages;n++){const pg=await d.getPage(n);const vp=pg.getViewport({scale:1});let det=null;try{const tc=await pg.getTextContent();det=detectScale(tc.items,vp.width,vp.height)}catch(e){}
   const id=(PROJ.sheets.reduce((m,s)=>Math.max(m,s.i),-1))+1;const base=f0.name.replace(/\.\w+$/,'');
   const s={i:id,label:d.numPages>1?`${base} – p${n}`:base,deck:'',scale:isImg?null:(det?det.scale:null),detected:det,w:vp.width,h:vp.height,vt:Array.from(vp.transform),file:b.pathname,page:n,src:f0.name,paper:paperOf(vp.width,vp.height),img:isImg};
   PROJ.sheets.push(s);META.sheets[id]=s;added++}
 }catch(e){st.textContent='Could not add '+f0.name+': '+(e.message||e);await new Promise(r=>setTimeout(r,2500))}}
 if(added){sheetsDirty();refreshSheets();st.textContent=`Added ${added} sheet${added>1?'s':''}. Check each scale below, then press Save.`;paneDrawings()}}
/* ---------- edit / replace / delete a drawing ---------- */
function editDrawing(i){const s=META.sheets[+i];if(!s)return;
 dialog(`<h2 style="margin-top:0">Edit drawing</h2><div class="fld"><label for="edN">Name</label><input id="edN" value="${esc(s.label)}"><label for="edD">Deck</label><select id="edD">${opts(['','All decks',...decks()],s.deck||'')}</select><label for="edS">Scale 1:</label><input id="edS" type="number" step="any" min="0" value="${esc(s.scale??'')}" placeholder="not set"></div>
 <p class="note">${esc(s.src||'')} · page ${s.page||1} · ${fmt(s.w/72*25.4,0)} × ${fmt(s.h/72*25.4,0)} mm${s.revs&&s.revs.length?` · ${s.revs.length} earlier revision${s.revs.length>1?'s':''}`:''}</p>
 <div class="row2"><button value="ok" class="pri">Save</button><button value="rep">Replace drawing…</button><button value="del">Delete drawing</button><button value="cancel">Cancel</button></div>`,v=>{
  if(v==='ok'){s.label=$('#edN').value||s.label;s.deck=$('#edD').value;s.scale=+$('#edS').value>0?+$('#edS').value:null;sheetsDirty();refreshSheets();draw();panel()}
  else if(v==='rep')pickReplace(+i);else if(v==='del')deleteDrawing(+i)})}
function deleteDrawing(i){const s=META.sheets[i];if(!s)return;const n=S.lines.filter(l=>l.sheet===i).length,nf=(S.fx||[]).filter(f=>f.sheet===i).length,nr=(S.rooms||[]).filter(r=>r.sheet===i).length;
 const what=[n?`${n} LED line${n>1?'s':''}`:'',nf?`${nf} light fixture${nf>1?'s':''}`:'',nr?`${nr} room${nr>1?'s':''}`:''].filter(Boolean).join(', ');
 if(!confirm(`Delete the drawing "${s.label}"${what?` and its ${what}`:''}? This removes them from the project once you Save.`))return;
 snapshot();S.lines=S.lines.filter(l=>l.sheet!==i);if(S.fx)S.fx=S.fx.filter(f=>f.sheet!==i);if(S.rooms)S.rooms=S.rooms.filter(r=>r.sheet!==i);delete S.cal[i];
 PROJ.sheets=PROJ.sheets.filter(x=>x.i!==i);delete META.sheets[i];sheetsDirty();refreshSheets();const f=PROJ.sheets[0];
 if(i===sheet){if(f)openSheet(f.i);else{page=null;cv.getContext('2d').clearRect(0,0,cv.width,cv.height);draw()}}panel();toast(`Drawing "${s.label}" deleted. Press Save to keep the change.`)}
function pickReplace(i){if(!CAN)return;const inp=document.createElement('input');inp.type='file';inp.accept='application/pdf,.pdf,image/png,image/jpeg';inp.onchange=()=>{const f=inp.files[0];if(f)replaceDrawing(i,f)};inp.click()}
async function replaceDrawing(i,f0){const s=META.sheets[i];if(!s)return;
 try{toast('Uploading the new drawing…');let f=f0;const isImg=/^image\//.test(f0.type);if(isImg)f=await imageToPdf(f0);else if(!/pdf$/i.test(f0.type)&&!/\.pdf$/i.test(f0.name))throw new Error('choose a PDF, PNG or JPG');
  const safe=f.name.replace(/[^A-Za-z0-9._-]+/g,'_');const b=await cfg.upload(`files/${PID}/${safe}`,f,{access:'private',handleUploadUrl:'/api/upload',clientPayload:PID,multipart:f.size>8e6});
  const buf=await f.arrayBuffer();fileBytes[b.pathname]=buf.slice(0);delete pdfDocs[b.pathname];const d=await pdfjsLib.getDocument({data:new Uint8Array(buf)}).promise;
  let pn=1;if(d.numPages>1){const want=prompt(`This PDF has ${d.numPages} pages. Which page replaces "${s.label}"?`,String(Math.min(d.numPages,s.page||1)));if(want===null)return;pn=Math.max(1,Math.min(d.numPages,Math.round(+want)||1))}
  const pg=await d.getPage(pn);const vp=pg.getViewport({scale:1});let det=null;try{det=detectScale((await pg.getTextContent()).items,vp.width,vp.height)}catch(e){}
  const kx=vp.width/s.w,ky=vp.height/s.h;const differs=Math.abs(kx-1)>0.01||Math.abs(ky-1)>0.01;const hasGeo=S.lines.some(l=>l.sheet===i)||(S.fx||[]).some(x=>x.sheet===i)||(S.rooms||[]).some(r=>r.sheet===i);
  const apply=scaleGeo=>{snapshot();const k=Math.sqrt(kx*ky);
   if(scaleGeo){const sc=q=>[q[0]*kx,q[1]*ky];for(const L of S.lines)if(L.sheet===i){L.pts=L.pts.map(sc);if(L.rad)L.rad*=k}for(const x of S.fx||[])if(x.sheet===i){x.x*=kx;x.y*=ky}for(const r of S.rooms||[])if(r.sheet===i)r.pts=r.pts.map(sc);
    for(const e of Object.values(S.equip||{}))if(e&&e.sheet===i){e.x*=kx;e.y*=ky}if(S.cal[i])S.cal[i]=S.cal[i]/k}
   (s.revs=s.revs||[]).push({file:s.file,page:s.page,src:s.src,w:s.w,h:s.h,vt:s.vt,date:new Date().toISOString().slice(0,10)});
   Object.assign(s,{file:b.pathname,page:pn,src:f0.name,w:vp.width,h:vp.height,vt:Array.from(vp.transform),paper:paperOf(vp.width,vp.height),img:isImg,detected:det});
   if(!S.cal[i]&&det&&det.scale&&!isImg)s.scale=det.scale;touch();sheetsDirty();refreshSheets();openSheet(i);panel();
   toast(`Drawing replaced with ${f0.name}${scaleGeo?' (lines, lights and rooms scaled to the new sheet)':''}. Check the lines sit right, then press Save.`)};
  if(differs&&hasGeo){dialog(`<h2 style="margin-top:0">New drawing is a different size</h2><p class="note">The old sheet was ${fmt(s.w/72*25.4,0)} × ${fmt(s.h/72*25.4,0)} mm; the new one is ${fmt(vp.width/72*25.4,0)} × ${fmt(vp.height/72*25.4,0)} mm. If it is the same plan printed at another paper size, scale your lines, lights and rooms to match.</p><div class="row2"><button value="scale" class="pri">Scale to the new sheet</button><button value="keep">Keep positions</button><button value="cancel">Cancel</button></div>`,v=>{if(v==='scale')apply(true);else if(v==='keep')apply(false)})}
  else apply(false)}
 catch(e){toast('Could not replace the drawing: '+(e.message||e))}}
function sheetsDirty(){dirty=true;sheetsChanged=true;lsSet({base:EMB_STAMP,dirty:true,state:S,sheets:PROJ.sheets});saveUI()}
function paneDrawings(){const el=$('#p-dw');const SH=PROJ.sheets;
 el.innerHTML=`${CAN?`<h2 style="margin-top:0">Add drawings</h2><p class="note">Upload GAs or room drawings as PDF (every page becomes a sheet) or as PNG/JPG. For PDFs the app reads the scale from the title block (for example "1:50 - A3") and corrects it if the sheet was exported to a different paper size. Images have no scale, so calibrate them on a known dimension.</p>
 <label class="drop"><input type="file" id="dwFile" multiple accept="application/pdf,.pdf,image/png,image/jpeg"><span>Choose files…</span></label><p class="note" id="dwMsg"></p>`:''}
 <h2>Sheets (${SH.length})</h2>${SH.length?'':'<div class="empty">No drawings yet.</div>'}
 ${SH.slice().sort((a,b)=>a.i-b.i).map(s=>{const cal=S.cal[s.i];const n=S.lines.filter(l=>l.sheet===s.i).length;return`<div class="sheetc${s.i===sheet?' cur':''}">
  <div class="fld" style="margin:0"><label>Name</label><input data-sf="label" data-si="${s.i}" value="${esc(s.label)}"${CAN?'':' disabled'}>
  <label>Deck</label><select data-sf="deck" data-si="${s.i}"${CAN?'':' disabled'}>${opts(['','All decks',...decks()],s.deck||'')}</select>
  <label>Scale 1:</label><input data-sf="scale" data-si="${s.i}" type="number" step="any" min="0" value="${esc(s.scale??'')}" placeholder="not set"${CAN?'':' disabled'}></div>
  <div class="note">${esc(s.src||'')} · page ${s.srcPage||s.page||1}${s.paper?' · '+s.paper:''} · ${fmt(s.w/72*25.4,0)} × ${fmt(s.h/72*25.4,0)} mm sheet · ${n} line${n===1?'':'s'}</div>
  ${s.detected?`<div class="note">Auto-detected: ${esc(s.detected.note)}</div>`:''}${s.note?`<div class="note">${esc(s.note)}</div>`:''}
  ${cal?`<div class="note" style="color:#1f8a5b">Calibrated on a known dimension: measures 1:${fmt(cal/PT,1)} (overrides the scale above)</div>`:(!s.scale?`<div class="note" style="color:var(--acc)">No scale yet: type it above or use Calibrate on this sheet.</div>`:'')}
  <div class="row2"><button data-open="${s.i}">Open</button>${CAN?`<button data-cal="${s.i}">Calibrate</button>${cal?`<button data-uncal="${s.i}">Clear calibration</button>`:''}<button data-rep="${s.i}">Replace drawing</button><button data-del="${s.i}">Delete</button>`:''}</div>${s.revs&&s.revs.length?`<div class="note">Earlier revisions: ${s.revs.map(r=>esc(r.src)+' ('+esc(r.date)+')').join(', ')}</div>`:''}</div>`}).join('')}`;
 if($('#dwFile'))$('#dwFile').onchange=e=>{const fs=[...e.target.files];e.target.value='';addDrawings(fs)};
 el.querySelectorAll('[data-sf]').forEach(i=>i.onchange=()=>{const s=META.sheets[+i.dataset.si];const f=i.dataset.sf;s[f]=f==='scale'?(+i.value>0?+i.value:null):i.value;sheetsDirty();refreshSheets();if(+i.dataset.si===sheet)draw()});
 el.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openSheet(+b.dataset.open));
 el.querySelectorAll('[data-cal]').forEach(b=>b.onclick=async()=>{if(+b.dataset.cal!==sheet)await openSheet(+b.dataset.cal);setTool('cal');toast('Click both ends of a dimension you know, then type its real length.')});
 el.querySelectorAll('[data-uncal]').forEach(b=>b.onclick=()=>change(()=>{delete S.cal[+b.dataset.uncal]}));
 el.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>deleteDrawing(+b.dataset.del));el.querySelectorAll('[data-rep]').forEach(b=>b.onclick=()=>pickReplace(+b.dataset.rep))}
function refreshSheets(){const list=PROJ.sheets.slice().sort((a,b)=>a.i-b.i);$('#sheetSel').innerHTML=list.length?list.map(s=>`<option value="${s.i}">${esc(s.label)} · ${s.scale?'1:'+fmt(s.scale,s.scale%1?2:0):(S.cal[s.i]?'calibrated':'scale not set')}</option>`).join(''):'<option>No drawings yet – add them in Drawings</option>';if(META.sheets[sheet])$('#sheetSel').value=sheet}

/* ---------- save & share ---------- */
let sheetsChanged=false;
function saveUI(){$('#saveDot').classList.toggle('dirty',dirty);$('#saveTxt').textContent=dirty?'Not saved':'Saved'}
async function api(method,url,body){const r=await fetch(url,{method,headers:body?{'content-type':'application/json'}:{},body:body?JSON.stringify(body):undefined});let j=null;try{j=await r.json()}catch(e){}if(!r.ok){const e=new Error((j&&j.error)||('HTTP '+r.status));e.status=r.status;e.data=j;throw e}return j}
async function doSave(retry){if(!CAN)return;const b=$('#bSave');b.disabled=true;$('#saveTxt').textContent='Saving…';
 try{S.summary=summary();}catch(e){}try{const r=await api('PUT',`/api/projects/${PID}`,{baseVersion:BASE,state:S,sheets:PROJ.sheets});BASE=r.version;EMB_STAMP=BASE;dirty=false;sheetsChanged=false;lsSet(null);restored=false;saveUI();toast('Saved')}
 catch(e){b.disabled=false;
  if(e.status===409&&e.data){const mine=!e.data.updatedBy||String(e.data.updatedBy).toLowerCase()===String(PROJ.me||'').toLowerCase();
   if(mine&&!retry){BASE=e.data.version;return doSave(true)}
   $('#saveTxt').textContent='Not saved';const when=e.data.updated?new Date(e.data.updated).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'';
   dialog(`<h2 style="margin-top:0">${esc(e.data.updatedBy)} saved this project ${esc(when)}</h2><p class="note">Their save is newer than the copy you opened. Choose one:</p><p class="note"><b>Save mine</b> – your drawing as it is now becomes the saved project (their changes since you opened it are replaced).<br><b>Open theirs</b> – reload their version; your unsaved changes here are discarded.</p><div class="row2"><button value="mine" class="pri">Save mine</button><button value="reload">Open theirs</button><button value="cancel">Cancel</button></div>`,v=>{if(v==='mine'){BASE=e.data.version;doSave(true)}if(v==='reload'){lsSet(null);dirty=false;location.reload()}})}
  else $('#saveTxt').textContent=e.message||'Save failed'}
 b.disabled=false}
$('#bSave').onclick=()=>doSave(false);
window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();doSave(false)}});
window.addEventListener('beforeunload',e=>{if(dirty){lsSet({base:EMB_STAMP,dirty:true,state:S,sheets:PROJ.sheets});e.preventDefault()}});
async function openShare(){let P;try{P=await api('GET',`/api/projects/${PID}/members`)}catch(e){toast('Could not load members: '+e.message);return}
 const isOwner=ROLE==='owner';const link=location.origin+'/p/'+PID;
 dialog(`<h2 style="margin-top:0">Share “${esc(PROJ.name)}”</h2><p class="note">People sign in with their email address. Viewers can look and export; editors can also draw and save.</p>
 <table><tbody><tr><td>${esc(P.ownerEmail)}</td><td>Owner</td><td></td></tr>${P.members.map(m=>`<tr><td>${esc(m.email)}</td><td>${isOwner?`<select data-mr="${esc(m.email)}">${['viewer','editor'].map(r=>`<option${r===m.role?' selected':''}>${r}</option>`).join('')}</select>`:esc(m.role)}</td><td>${isOwner?`<button type="button" data-mx="${esc(m.email)}">Remove</button>`:''}</td></tr>`).join('')}</tbody></table>
 ${isOwner?`<div class="fld"><label for="shE">Email</label><input id="shE" type="email" placeholder="name@company.com"><label for="shR">Access</label><select id="shR"><option value="editor">Can edit</option><option value="viewer">Can view</option></select></div><div class="row2"><button type="button" class="pri" id="shAdd">Add person</button></div>`:'<p class="note">Only the owner can add or remove people.</p>'}
 <div class="fld"><label>Link</label><input readonly value="${esc(link)}" id="shL"></div><div class="row2"><button type="button" id="shCopy">Copy link</button><button value="close">Done</button></div><p class="note" id="shMsg"></p>`,()=>{});
 const sm=t=>{$('#shMsg').textContent=t};
 $('#shCopy').onclick=()=>navigator.clipboard.writeText(link).then(()=>sm('Link copied. Send it to the people you added.'),()=>{$('#shL').select();sm('Copy the link above.')});
 if(isOwner){$('#shAdd').onclick=async()=>{const em=$('#shE').value.trim();if(!/^\S+@\S+\.\S+$/.test(em)){sm('Enter a valid email.');return}try{await api('POST',`/api/projects/${PID}/members`,{email:em,role:$('#shR').value});$('#dlg').close();openShare()}catch(e){sm(e.message)}};
  document.querySelectorAll('[data-mx]').forEach(b=>b.onclick=async()=>{try{await api('DELETE',`/api/projects/${PID}/members`,{email:b.dataset.mx});$('#dlg').close();openShare()}catch(e){sm(e.message)}});
  document.querySelectorAll('[data-mr]').forEach(s=>s.onchange=async()=>{try{await api('POST',`/api/projects/${PID}/members`,{email:s.dataset.mr,role:s.value});sm('Updated.')}catch(e){sm(e.message)}})}}
$('#bShare').onclick=openShare;
$('#pname').onclick=()=>{if(ROLE!=='owner')return;const n=prompt('Project name',PROJ.name);if(n&&n.trim()){api('PATCH',`/api/projects/${PID}`,{name:n.trim()}).then(()=>{PROJ.name=n.trim();$('#pname').textContent=PROJ.name;document.title=PROJ.name+' · LED takeoff'}).catch(e=>toast(e.message))}};

/* ---------- extension bridge ---------- */
const X={HK,summary,drvInfo,cirOf,pick,pathD,editDrawing,deleteDrawing,pickReplace,get XO(){return XO},get S(){return S},set S(v){S=v},get META(){return META},get PROJ(){return PROJ},get sheet(){return sheet},get view(){return view},get tool(){return tool},get page(){return page},get CAN(){return CAN},get showSch(){return showSch},
 $,esc,fmt,opts,W2S,S2W,mpp,PT,change,snapshot,touch,draw,panel,tab,toast,dialog,setTool,toolsUI,snap,typ,lineLen,total,pieces,pointAlong,polyLenPt,powerCalc,schem,zoneOf,getFileBytes,fileBytes,saveFile,msg,asc,hex,invT,vtOf,apT,openSheet,fit,stage,cfg,PID,get DECKS(){return decks()},CATS,undoPop:()=>undo.pop(),setDirty:()=>touch(),curTab:()=>curTab(),setCur:v=>{cur=v},getCur:()=>cur,setHover:v=>{hover=v},queue,zoomBox:(x0,y0,x1,y1)=>{const r=stage.getBoundingClientRect();const w=Math.max(20,x1-x0),h=Math.max(20,y1-y0);const z=Math.min(r.width/w,r.height/h)*0.8;view={z,x:(x0+x1)/2-r.width/2/z,y:(y0+y1)/2-r.height/2/z};queue();draw()}};
if(window.lightingExt)window.lightingExt(X);window.__LT=X;

/* ---------- boot ---------- */
pdfjsLib.GlobalWorkerOptions.workerSrc='/vendor/pdf.worker.min.js';
new ResizeObserver(()=>{if(page){queue();draw()}}).observe(stage);
$('#pname').textContent=PROJ.name;document.title=PROJ.name+' · LED takeoff';$('#role').textContent=ROLE==='viewer'?'View only':(ROLE==='owner'?'Owner':'Editor');
if(!CAN){['tDraw','tArc','tOrtho','tCal','bUndo','bRedo','bSave'].forEach(id=>{const e=$('#'+id);if(e)e.hidden=true});$('#saveTxt').textContent='View only';$('#saveDot').hidden=true}
for(const s of PROJ.sheets)META.sheets[s.i]=s;
if(PROJ.hasSnaps){api('GET',`/api/projects/${PID}/snaps`).then(j=>{META.snaps=j.snaps||{};META.ref=j.ref||{};$('#tRef').hidden=!Object.keys(META.ref).length;draw()}).catch(()=>{})}
$('#tRef').hidden=true;
ensurePower();setTool(CAN?'draw':'sel');saveUI();refreshSheets();
if(restored)toast('Your last unsaved changes on this device were brought back. Press Save to store them.');
const start=S.lines.length&&META.sheets[S.lines[S.lines.length-1].sheet]?S.lines[S.lines.length-1].sheet:(PROJ.sheets[0]&&PROJ.sheets[0].i);
if(start!=null)await openSheet(start);else{$('#load').hidden=true;tab('dw')}
}
