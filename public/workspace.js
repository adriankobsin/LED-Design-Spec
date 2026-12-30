/* Step-by-step workspace: left step rail, per-step tools and per-step side panel.
   Sits on top of editor.js / lighting.js; drives them only through their buttons, #tabSel and window.__LT. */
(function(){
const $=s=>document.querySelector(s);
const I=p=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const STEPS=[
 {id:'dw',label:'Drawings',title:'Drawings & scale',icon:I('<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 13h7M9 17h5"/>'),
  hint:'Upload the deck plans, check each sheet’s deck and scale. Everything else is drawn on these sheets.',
  panes:[['dw','Sheets']],cue:{t:'Start with your drawings',p:'Upload the general arrangement or lighting layout PDFs. The scale is read from the title block; check it before drawing.',b:'dwAdd',bl:'Add drawings'}},
 {id:'strips',label:'LED strips',title:'LED strips',icon:I('<path d="M3 15c3-6 6 6 9 0s6-6 9 0"/><circle cx="3" cy="15" r="1.3"/><circle cx="21" cy="15" r="1.3"/>'),
  hint:'Pick an LED type, then trace each run on the plan. Lengths, watts and feeds follow automatically.',
  panes:[['line','Selected strip'],['lines','All strips'],['types','LED types']],tools:'draw'},
 {id:'fx',label:'Fixtures',title:'Fixtures & rooms',icon:I('<circle cx="12" cy="10" r="4"/><path d="M12 14v2M8 19l-1.5 2M16 19l1.5 2M12 19v2"/><path d="M5 10H3M21 10h-2"/>'),
  hint:'Import datasheets, place downlights and fittings, and outline rooms with ceiling height and target lux.',
  panes:[['fx','Fixtures & rooms'],['types','Fixture types']]},
 {id:'lux',label:'Lux & 3D',title:'Lux & 3D',icon:I('<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>'),
  hint:'Check light levels per room and walk the space in 3D. Dim or switch each light type to judge the scene.',
  panes:[['lux','Lux & 3D']]},
 {id:'power',label:'Power',title:'Power & DALI',icon:I('<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>'),
  hint:'Group LED lines and fixtures into circuits per area, then check the drivers sized for each circuit. Tap a driver on the plan to see what it feeds.',
  panes:[['cir','Circuits'],['power','Drivers & DALI']]},
 {id:'el',label:'Schematics',title:'Electrical schematics',icon:I('<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M7 9h4v6h6M7 15h2M15 9h2"/><circle cx="17" cy="15" r="1"/>'),
  hint:'Single-line sheets per area: boards, breakers, cables, drivers and DALI. Set panels, modules and breakers here.',
  panes:[['el','Schematic settings']]},
 {id:'sum',label:'Export',title:'Totals & export',icon:I('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M4 17v3h16v-3"/>'),
  hint:'Totals for the whole project, then export the schedules, BOM, marked-up drawings and schematics.',
  panes:[['sum','Totals & export']]},
 {id:'setup',extra:true,label:'Setup',title:'Project setup',icon:I('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'),
  hint:'Decks or floors, rooms and areas, lighting panels and distribution boards for this project. Use ↑ ↓ to set their order.',
  panes:[['setup','Project setup']]}];
const BY=Object.fromEntries(STEPS.map(s=>[s.id,s]));
const PID=(location.pathname.match(/\/p\/([^/?#]+)/)||[])[1]||'x';
const LS='lt:step:'+PID;
let step=null,sub={},silent=false,autoSch=false;
const LT=()=>window.__LT;
const S=()=>{try{return LT().S}catch(e){return null}};
const cnt=()=>{const s=S(),L=LT();if(!s||!L)return{};let sh=0;try{sh=L.META.sheets.length}catch(e){}return{dw:sh,strips:s.lines.length,fx:(s.fx||[]).length+(s.rooms||[]).length}};

function rail(){const r=$('#rail');if(!r)return;const c=cnt();
 const NUM=STEPS.filter(s=>!s.extra);const XT=STEPS.filter(s=>s.extra).map(s=>`<button data-step="${s.id}" class="${s.id===step?'on':''}" title="${s.title}" aria-current="${s.id===step?'step':'false'}">${s.icon}<span class="rl">${s.label}</span></button>`).join('')+'<span class="rdiv"></span>';r.innerHTML=XT+NUM.map((s,i)=>`<button data-step="${s.id}" class="${s.id===step?'on':''}" aria-current="${s.id===step?'step':'false'}" title="${s.title} (Alt+${i+1})"><span class="rn">${i+1}</span>${c[s.id]?`<span class="rb ok">${c[s.id]>99?'99+':c[s.id]}</span>`:''}${s.icon}<span class="rl">${s.label}</span></button>`).join('');
 r.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>go(b.dataset.step))}

function head(){const s=BY[step],i=STEPS.indexOf(s);const h=$('#wsHead');if(!h)return;const cur=$('#tabSel').value;
 if(cur==='msel'){h.innerHTML=`<div class="st">${s.label}</div><h2>Selection</h2><p class="hint">Edit everything you selected at once. Esc or Done goes back.</p><div class="sub2"><button class="on">Selected items</button><button id="wsDone">Done</button></div>`;$('#wsDone').onclick=()=>{window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));openPane(sub[step]||s.panes[0][0])};foot();return}
 if(cur==='help'){h.innerHTML=`<div class="st">Help</div><h2>How this works</h2><p class="hint">Seven steps from drawings to export. Pick any step on the left to go back to work.</p><div class="nosub"></div>`;foot();return}
 h.innerHTML=`<div class="st">${s.extra?'Project':`Step ${i+1} of ${STEPS.filter(x=>!x.extra).length}`}</div><h2>${s.title}</h2><p class="hint">${s.hint}</p>`+(s.panes.length>1?`<div class="sub2" role="tablist">${s.panes.map(([p,l])=>`<button role="tab" data-p="${p}" aria-selected="${p===cur}" class="${p===cur?'on':''}">${l}</button>`).join('')}</div>`:'<div class="nosub"></div>');
 h.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{sub[step]=b.dataset.p;openPane(b.dataset.p)});foot()}

function foot(){const f=$('#wsFoot');if(!f)return;const NUM=STEPS.filter(s=>!s.extra);const i=NUM.indexOf(BY[step]);const p=i<0?null:NUM[i-1],n=i<0?null:NUM[i+1];
 f.innerHTML=(p?`<button data-go="${p.id}"><small>Back</small><b>‹ ${p.label}</b></button>`:'<span class="ph"></span>')+(n?`<button class="nx" data-go="${n.id}"><small>Next step</small><b>${n.title} ›</b></button>`:'<span class="ph"></span>');
 f.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go))}

const EDIT_ONLY=['dwAdd','tCal','tDraw','tFx','tRoom','tCir'];
function tools(){const tb=$('#tools');if(!tb)return;const L=LT();const ro=L&&!L.CAN;for(const b of document.querySelectorAll('#tools [data-s],#layers [data-s]'))b.hidden=!b.dataset.s.split(' ').includes(step)||(ro&&EDIT_ONLY.includes(b.id));ovSync();pxSync()}
function pxSync(){for(const b of document.querySelectorAll('[data-px]')){const t=document.getElementById(b.dataset.px);if(t)b.classList.toggle('on',t.classList.contains('on'))}const a=$('#tArc'),d=$('#dArc');if(a&&d)d.classList.toggle('on',a.classList.contains('on'))}
function wireProxies(){for(const b of document.querySelectorAll('[data-px]'))b.onclick=()=>{const t=document.getElementById(b.dataset.px);if(t)t.click();setTimeout(pxSync,0)};
 const d=$('#dArc');if(d)d.onclick=()=>{$('#tArc').click();setTimeout(pxSync,0)};const m=$('#mAdd');if(m)m.onclick=()=>{go('dw');setTimeout(()=>$('#dwAdd').click(),60)};
 for(const id of ['tSch','tRef','tArc']){const n=document.getElementById(id);if(n)new MutationObserver(pxSync).observe(n,{attributes:true,attributeFilter:['class']})}}
function ovSync(){const a=$('#t3d'),v=$('#v3d');if(a&&v)a.classList.toggle('on',!v.hidden);const e=$('#tEl'),w=$('#vel');if(e&&w)e.classList.toggle('on',!w.hidden)}
function watchOv(){for(const id of ['v3d','vel']){const n=document.getElementById(id);if(n)new MutationObserver(ovSync).observe(n,{attributes:true,attributeFilter:['hidden']})}}

function typeFilter(p){const L=LT();if(!L||!L.ws||p!=='types')return;const want=step==='fx'?'Fixtures':'LED strip';if(L.ws.tyCat!==want)L.ws.setTyCat(want)}

function openPane(p){silent=true;try{typeFilter(p);const L=LT();if(L&&L.tab)L.tab(p);else{const t=$('#tabSel');t.value=p;t.dispatchEvent(new Event('change'))}}finally{silent=false}head()}

function closeOverlays(next){if(next!=='lux'){const b=$('#c3x');if(b&&!$('#v3d').hidden)b.click()}if(next!=='el'){const b=$('#elX');if(b&&!$('#vel').hidden)b.click()}}

function go(id,opts={}){if(!BY[id])return;const prev=step;if(prev!==id)closeOverlays(id);step=id;try{localStorage.setItem(LS,id)}catch(e){}
 const s=BY[id];const want=sub[id]&&s.panes.some(([p])=>p===sub[id])?sub[id]:s.panes[0][0];
 const L=LT();if(L&&prev!==id&&!opts.keepTool){try{if(L.tool!=='sel'&&!(id==='strips'&&L.tool==='draw')&&!(id==='fx'&&(L.tool==='fix'||L.tool==='room'))&&!(id==='dw'&&L.tool==='cal')&&!(id==='power'&&L.tool==='cir'))L.setTool('sel')}catch(e){}}
 if(!opts.noPane)openPane(want);
 if(prev!==id&&!opts.auto){const sb=$('#tSch');if(id==='power'&&sb&&!sb.classList.contains('on')){sb.click()}
  if(id==='el'&&$('#vel').hidden&&cnt().strips+cnt().fx>0)setTimeout(()=>$('#tEl').click(),30)}
 rail();tools();head();cue();const u=new URL(location.href);if(u.searchParams.get('step')!==id){u.searchParams.set('step',id);history.replaceState(null,'',u)}}

/* follow tab switches made by the editor itself (selecting a line, a fixture, a room...) */
document.addEventListener('lt:tab',e=>{if(silent)return;const t=e.detail;if(t==='help'||t==='msel'){head();return}
 let to=step;if(t==='line'||t==='lines')to='strips';else if(t==='types')to=step==='fx'?'fx':'strips';else{const f=STEPS.find(s=>s.panes.some(([p])=>p===t));if(f)to=f.id}
 if(BY[to].panes.some(([p])=>p===t))sub[to]=t;if(to!==step){closeOverlays(to);step=to;try{localStorage.setItem(LS,to)}catch(e){}rail();tools()}head()});

function cue(){let c=$('#stepCue');const stg=$('#stage');if(!stg)return;if(!c){c=document.createElement('div');c.id='stepCue';c.className='stepcue';c.hidden=true;stg.appendChild(c)}
 const n=cnt();const L=LT();const can=L&&L.CAN;
 if(step==='dw'&&n.dw===0&&can){c.innerHTML=`<h3>Start with your drawings</h3><p>Upload the deck plans or lighting layouts as PDF or images. The scale is read from the title block; check it before drawing.</p><button class="pri" id="cueAdd">Add drawings</button>`;c.hidden=false;$('#cueAdd').onclick=()=>$('#dwAdd').click()}
 else if(step==='strips'&&n.dw>0&&n.strips===0&&can){c.innerHTML=`<h3>Trace the first LED strip</h3><p>Choose the LED type under <b>LED types</b>, press <b>Draw strip</b> and tap each corner of the run. Finish with Enter or a double-click.</p><button class="pri" id="cueDraw">Draw strip</button>`;c.hidden=false;$('#cueDraw').onclick=()=>{c.hidden=true;$('#tDraw').click()}}
 else c.hidden=true}

document.addEventListener('keydown',e=>{if(!e.altKey||e.ctrlKey||e.metaKey)return;const k=+e.key;const NUM=STEPS.filter(s=>!s.extra);if(k>=1&&k<=NUM.length){e.preventDefault();go(NUM[k-1].id)}});

function boot(){const L=LT();if(!L||!$('#rail')){setTimeout(boot,120);return}watchOv();wireProxies();
 const hb=$('#bHelp');if(hb)hb.onclick=()=>{if($('#tabSel').value==='help'){openPane(BY[step].panes[0][0])}else{silent=true;L.tab('help');silent=false;head()}};
 const ld=$('#load');const q=new URL(location.href).searchParams.get('step');let saved=null;try{saved=localStorage.getItem(LS)}catch(e){}
 let first=BY[q]?q:(BY[saved]?saved:null);
 const start=()=>{try{if(L.tool!=='sel')L.setTool('sel')}catch(e){}const n=cnt();if(!first)first=n.dw?(n.strips?'strips':'strips'):'dw';if(!n.dw&&first!=='dw')first='dw';go(first,{auto:false});
  setInterval(()=>{if(document.hidden)return;const c=JSON.stringify(cnt());if(c!==start.c){start.c=c;rail();cue()}},1500)};
 /* wait for the project to finish loading so the right pane opens */
 const wait=()=>{if(ld&&!ld.hidden&&!/No drawings|Add drawings/i.test(ld.textContent)){setTimeout(wait,150);return}start()};wait()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
window.__ws={go,get step(){return step}};
})();
