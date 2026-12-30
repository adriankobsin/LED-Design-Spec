/* Wave lighting design layer: fixtures, datasheets, rooms, lux, 3D view and electrical single-line schematic.
   Plugs into editor.js through the X bridge (window.lightingExt). */
window.lightingExt=function(X){
'use strict';
const {HK,$,esc,fmt,opts}=X;
const FXCATS=['Downlight','Spotlight','Wall light','Pendant','Linear','Uplight','Step light','Floor lamp','Table / desk lamp','Other'];
const PREF={'Floor lamp':'FL','Table / desk lamp':'TL',Downlight:'DL',Spotlight:'SP','Wall light':'WL',Pendant:'PD',Linear:'LN',Uplight:'UP','Step light':'ST',Other:'FX'};
const FCTRL=['DALI DT6','DALI DT8 TW','DALI DT8 RGBW','Phase','On/Off'];
const DRV=['Remote CC driver','Remote 24 V CV','Integral driver'];
const REFL=[[0.1,'Very dark 10%'],[0.2,'Dark 20%'],[0.3,'Wood / mid 30%'],[0.5,'Light 50%'],[0.7,'White 70%'],[0.8,'Bright white 80%']];
const RAD=Math.PI/180;
const LAMPS=[{code:'FL-15-27',name:'Floor lamp 15 W 2700 K, diffuse shade',maker:'',cat:'Floor lamp',area:'Interior',w:15,lm:1100,cct:2700,cri:90,beam:150,ip:'IP20',cut:'',ctrl:'Phase',drv:'Integral driver',ma:'',color:'#b5651d',h0:1.55,note:'Loose lamp on a dimmed socket outlet'},
 {code:'TL-06-27',name:'Table / desk lamp 6 W 2700 K, shade',maker:'',cat:'Table / desk lamp',area:'Interior',w:6,lm:450,cct:2700,cri:90,beam:140,ip:'IP20',cut:'',ctrl:'Phase',drv:'Integral driver',ma:'',color:'#8f5b2e',h0:1.15,note:'Loose lamp on a dimmed socket outlet'}];
const DEF_FX=[
 {id:'F1',code:'DL-07-30',name:'Recessed downlight 7 W 3000 K 36°',maker:'',cat:'Downlight',area:'Interior',w:7,lm:600,cct:3000,cri:90,beam:36,ip:'IP44',cut:68,ctrl:'DALI DT6',drv:'Remote CC driver',ma:350,color:'#e8a33d'},
 {id:'F2',code:'SP-10-TW',name:'Adjustable spot 10 W tunable white 24°',maker:'',cat:'Spotlight',area:'Interior',w:10,lm:820,cct:3000,cri:95,beam:24,ip:'IP20',cut:75,ctrl:'DALI DT8 TW',drv:'Remote CC driver',ma:500,color:'#d9480f'},
 {id:'F3',code:'WL-06-30',name:'Wall light up/down 6 W 3000 K',maker:'',cat:'Wall light',area:'Interior',w:6,lm:420,cct:3000,cri:90,beam:60,ip:'IP20',cut:0,ctrl:'DALI DT6',drv:'Integral driver',ma:0,color:'#7048e8'},
 {id:'F4',code:'EX-DL-05',name:'Exterior downlight 5 W 3000 K IP65 40°',maker:'',cat:'Downlight',area:'Exterior',w:5,lm:420,cct:3000,cri:90,beam:40,ip:'IP65',cut:60,ctrl:'DALI DT6',drv:'Remote CC driver',ma:350,color:'#1c7ed6'}];
let selFx=null,selRoom=null,rdraft=null,showLux=false,lastFx=null,tyCat='All',tyLoc='All',tyQ='';
const S=()=>X.S;
function ensure(){const s=X.S;if(!s.fxTypes)s.fxTypes=JSON.parse(JSON.stringify(DEF_FX));if(!s.presetLamps){s.presetLamps=1;for(const t of LAMPS)if(!s.fxTypes.some(x=>x.code===t.code)){let n=1;while(s.fxTypes.some(x=>x.id==='F'+n))n++;s.fxTypes.push(Object.assign({},t,{id:'F'+n}))}}if(!s.fxEq)s.fxEq={};if(!s.circuits)s.circuits=[];if(!s.cirMig){s.cirMig=1;migrateZones(s)}if(!s.fx)s.fx=[];if(!s.rooms)s.rooms=[];if(!s.ceil)s.ceil={};if(!s.lux)s.lux={mf:0.8,wp:0.8};if(!s.elec)s.elec={V:230,mcbA:10,maxW:1600,maxDev:12,eff:0.9,dev:'RCBO',cable:'3G1.5 mm²'};{const E=s.elec;if(!E.panels)E.panels=[{id:'P1',tag:'LCC-01',name:'Lighting control cabinet',loc:'Technical room',supply:'From main switchboard',inc:'MCCB 3P 63 A',feeder:'5G16 mm²'}];if(!E.mods)E.mods=[];if(!E.boards)E.boards={};if(!E.cb)E.cb={};if(!E.cDali)E.cDali='2×1.5 mm² DALI, halogen-free marine';if(!E.cFx)E.cFx='2×1.0 mm² halogen-free';if(!E.cLed)E.cLed='2-core, sized for voltage drop';if(!E.nextP)E.nextP=2;if(!E.nextM)E.nextM=1}if(!s.nextFx)s.nextFx=1;if(!s.nextRoom)s.nextRoom=1}
{const XO=X.XO;for(const k of ['fxs','rooms','el','fxd'])if(XO[k]===undefined)XO[k]=true}
const ftype=id=>S().fxTypes.find(t=>t.id===id);
const mppS=si=>X.mpp(si);
const cur=()=>X.sheet;

/* ---------- geometry helpers ---------- */
function inPoly(p,P){let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if(((a[1]>p[1])!==(b[1]>p[1]))&&(p[0]<(b[0]-a[0])*(p[1]-a[1])/((b[1]-a[1])||1e-12)+a[0]))c=!c}return c}
function polyArea(P){let a=0;for(let i=0,j=P.length-1;i<P.length;j=i++)a+=(P[j][0]+P[i][0])*(P[j][1]-P[i][1]);return Math.abs(a/2)}
function polyPer(P){let s=0;for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];s+=Math.hypot(b[0]-a[0],b[1]-a[1])}return s}
function segDist(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1];const t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/((dx*dx+dy*dy)||1)));return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t)}
function edgeDist(p,P){let d=1e18;for(let i=0;i<P.length;i++)d=Math.min(d,segDist(p,P[i],P[(i+1)%P.length]));return d}
function bbox(P){let x0=1e18,y0=1e18,x1=-1e18,y1=-1e18;for(const p of P){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1])}return[x0,y0,x1,y1]}
const roomsOn=si=>S().rooms.filter(r=>r.sheet===si);
const fxOn=si=>S().fx.filter(f=>f.sheet===si);
function roomAt(si,p){return roomsOn(si).find(r=>inPoly(p,r.pts))||null}
function ceilAt(si,p){const r=roomAt(si,p);return r?(+r.ceil||2.4):(+S().ceil[si]||2.4)}
function autoH(f){const t=ftype(f.type)||{};const c=ceilAt(f.sheet,[f.x,f.y]);if(t.h0)return +t.h0;switch(t.cat){case 'Wall light':return Math.min(1.8,c-0.2);case 'Step light':return 0.3;case 'Floor lamp':return 1.55;case 'Table / desk lamp':return 1.15;case 'Uplight':return 0.02;case 'Pendant':return Math.max(1.6,c-0.7);default:return c}}
const mountH=f=>(f.h!=null&&f.h!=='')?+f.h:autoH(f);
function aimOf(f,t){const cat=t.cat;let tilt=+f.tilt||0,rot=+f.rot||0;if(cat==='Uplight')return[0,0,1];if(cat==='Step light'&&!tilt)tilt=60;
 const st=Math.sin(tilt*RAD);return[st*Math.sin(rot*RAD),-st*Math.cos(rot*RAD),-Math.cos(tilt*RAD)]}
function stripMount(cat,c,L){if(L&&L.h3!=null&&L.h3!==''){const r=stripMount(cat,c);r.h=+L.h3;return r}switch(cat){case 'Ceiling':return{h:c-0.08,a:[0,0,1],e:0.85};case 'Low level':return{h:0.12,a:[0,0,-1],e:0.8};case 'Cabinet':return{h:0.9,a:[0,0,-1],e:0.8};case 'Wall / vertical':return{h:1.2,a:[0,0,-1],e:0.7};case 'Sauna / steam':return{h:0.45,a:[0,0,-1],e:0.75};default:return{h:1.0,a:[0,0,-1],e:0.8}}}

/* ---------- photometry ---------- */
function cctOf(t){if(typeof t.cct==='number'&&t.cct>0)return t.cct;const m=String(t.cct||'').match(/\d{4}/g);if(!m)return 3000;return m.length>1?3000:+m[0]}
function rgbK(K){const t=Math.max(10,Math.min(400,K/100));let r,g,b;r=t<=66?255:329.698727446*Math.pow(t-60,-0.1332047592);g=t<=66?99.4708025861*Math.log(t)-161.1195681661:288.1221695283*Math.pow(t-60,-0.0755148492);b=t>=66?255:(t<=19?0:138.5177312231*Math.log(t-10)-305.0447927307);
 const c=[r,g,b].map(v=>Math.max(0,Math.min(255,v))/255);const L=0.2126*c[0]+0.7152*c[1]+0.0722*c[2]||1;return c.map(v=>v/L)}
const hexK=K=>{const c=rgbK(K);const m=Math.max(...c);return'#'+c.map(v=>Math.round(v/m*255).toString(16).padStart(2,'0')).join('')};
const TBL=new Map();
function interp(xs,ys,x){if(x<=xs[0])return ys[0];for(let i=1;i<xs.length;i++)if(x<=xs[i]){const t=(x-xs[i-1])/((xs[i]-xs[i-1])||1);return ys[i-1]+(ys[i]-ys[i-1])*t}return 0}
function table(t){const lm=+t.lm||0,beam=Math.max(4,Math.min(170,+t.beam||60));const key=t.id+'|'+lm+'|'+beam+'|'+(t.ies?t.ies.lm+'|'+t.ies.cd.length:'');if(TBL.has(key))return TBL.get(key);
 const a=new Float32Array(181);
 if(t.ies&&t.ies.va&&t.ies.va.length>1){const k=(lm||t.ies.lm)/(t.ies.lm||1);const mx=t.ies.va[t.ies.va.length-1];for(let d=0;d<=180;d++)a[d]=d>mx?0:interp(t.ies.va,t.ies.cd,d)*k}
 else{const n=Math.max(0.5,Math.log(0.5)/Math.log(Math.cos(beam/2*RAD)));const I0=lm*(n+1)/(2*Math.PI);for(let d=0;d<90;d++)a[d]=I0*Math.pow(Math.cos(d*RAD),n)}
 TBL.set(key,a);return a}
const LAMB=(()=>{const a=new Float32Array(181);for(let d=0;d<90;d++)a[d]=Math.cos(d*RAD)/Math.PI;return a})();
/* every light source on a sheet, in metres: {p:[x,y,z],a:[ax,ay,az],tbl,k,rgb,lm} */
function sources(si,fxList){ensure();const m=mppS(si);const out=[];
 for(const f of (fxList||fxOn(si))){const t=ftype(f.type);if(!t)continue;const tb=table(t),rgb=rgbK(cctOf(t)),p=[f.x*m,f.y*m,mountH(f)];
  const isLamp=t.cat==='Floor lamp'||t.cat==='Table / desk lamp';
  if(isLamp){out.push({p,a:[0,0,1],tbl:tb,k:.3,rgb,lm:(+t.lm||0)*.3,f},{p,a:[0,0,-1],tbl:tb,k:.7,rgb,lm:(+t.lm||0)*.7,f})}else if(t.cat==='Wall light'){out.push({p,a:[0,0,1],tbl:tb,k:.5,rgb,lm:(+t.lm||0)*.5,f},{p,a:[0,0,-1],tbl:tb,k:.5,rgb,lm:(+t.lm||0)*.5,f})}else out.push({p,a:aimOf(f,t),tbl:tb,k:1,rgb,lm:+t.lm||0,f})}
 for(const L of S().lines){if(L.sheet!==si)continue;const lt=X.typ(L.type);const lmpm=+lt.lmpm||(+lt.wpm||0)*90;if(!lmpm||L.pts.length<2)continue;
  const mult=Math.max(1,+L.mult||1);const rgb=rgbK(cctOf(lt));const pcs=X.pieces(L,si);const step=0.3/m;
  for(const pc of pcs){const segs=[];if(pc.k==='A'){const n=Math.max(2,Math.ceil(pc.len/step));for(let i=0;i<n;i++){const t0=pc.t0+pc.dt*(i+.5)/n;segs.push([[pc.c[0]+pc.r*Math.cos(t0),pc.c[1]+pc.r*Math.sin(t0)],pc.len/n])}}
   else{const n=Math.max(1,Math.ceil(pc.len/step));for(let i=0;i<n;i++){const u=(i+.5)/n;segs.push([[pc.a[0]+(pc.b[0]-pc.a[0])*u,pc.a[1]+(pc.b[1]-pc.a[1])*u],pc.len/n])}}
   for(const[q,lp]of segs){const mt=stripMount(L.cat,ceilAt(si,q),L);const lm=lmpm*lp*m*mult*mt.e;out.push({p:[q[0]*m,q[1]*m,mt.h],a:mt.a,tbl:LAMB,k:lm,rgb,lm,strip:L})}}}
 return out}
/* illuminance at a point with surface normal n */
function evalPt(px,py,pz,nx,ny,nz,srcs,o){let E=0,R=0,G=0,B=0;
 for(const s of srcs){const dx=px-s.p[0],dy=py-s.p[1],dz=pz-s.p[2];let d2=dx*dx+dy*dy+dz*dz;if(d2<0.0025)d2=0.0025;const d=Math.sqrt(d2);
  const ci=-(dx*nx+dy*ny+dz*nz)/d;if(ci<=0)continue;const ca=(dx*s.a[0]+dy*s.a[1]+dz*s.a[2])/d;const ang=Math.acos(ca<-1?-1:ca>1?1:ca)/RAD;const I=s.tbl[Math.round(ang)]*s.k;if(!I)continue;
  const e=I*ci/d2;E+=e;R+=e*s.rgb[0];G+=e*s.rgb[1];B+=e*s.rgb[2]}
 o[0]=E;o[1]=R;o[2]=G;o[3]=B;return o}
function indirect(r,srcs){const m=mppS(r.sheet);const A=polyArea(r.pts)*m*m,per=polyPer(r.pts)*m,H=+r.ceil||2.4;if(A<=0)return{E:0,rgb:[1,1,1]};
 let F=0,R=0,G=0,B=0;for(const s of srcs){if(!inPoly([s.p[0]/m,s.p[1]/m],r.pts))continue;F+=s.lm;R+=s.lm*s.rgb[0];G+=s.lm*s.rgb[1];B+=s.lm*s.rgb[2]}
 const rf=+r.rf||0.2,rw=+r.rw||0.5,rc=+r.rc||0.7;const At=2*A+per*H;const rho=(A*rf+A*rc+per*H*rw)/At;const E=F*rho/(At*(1-rho));return{E,rgb:F?[R/F,G/F,B/F]:[1,1,1]}}
/* grid of illuminance over a polygon (or box) at height z on the plan */
function grid(si,P,z,srcs,ind,stepM){const m=mppS(si);const[x0,y0,x1,y1]=bbox(P);const A=(x1-x0)*(y1-y0)*m*m;const st=(stepM||Math.max(0.08,Math.min(0.5,Math.sqrt(A/2200))))/m;
 const nx=Math.max(1,Math.ceil((x1-x0)/st)),ny=Math.max(1,Math.ceil((y1-y0)/st));const E=new Float32Array(nx*ny),RGB=new Float32Array(nx*ny*3),mask=new Uint8Array(nx*ny);const o=[0,0,0,0];const mf=+S().lux.mf||0.8;
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const p=[x0+(i+.5)*st,y0+(j+.5)*st];const k=j*nx+i;if(P.length>2&&!inPoly(p,P))continue;mask[k]=1;evalPt(p[0]*m,p[1]*m,z,0,0,1,srcs,o);
  const ie=ind?ind.E:0;E[k]=(o[0]+ie)*mf;RGB[k*3]=(o[1]+ie*(ind?ind.rgb[0]:1))*mf;RGB[k*3+1]=(o[2]+ie*(ind?ind.rgb[1]:1))*mf;RGB[k*3+2]=(o[3]+ie*(ind?ind.rgb[2]:1))*mf}
 return{x0,y0,st,nx,ny,E,RGB,mask}}
function statsOf(g){let s=0,n=0,mn=1e18,mx=0;for(let k=0;k<g.E.length;k++)if(g.mask[k]){const e=g.E[k];s+=e;n++;if(e<mn)mn=e;if(e>mx)mx=e}const avg=n?s/n:0;return{avg,min:n?mn:0,max:mx,u0:avg?(n?mn:0)/avg:0}}
/* cached results per sheet */
let MEMO={};
function sheetKey(si){const s=S();const m=mppS(si);return JSON.stringify([m,s.lux,s.ceil[si]||0,fxOn(si),roomsOn(si),s.fxTypes.map(t=>[t.id,t.lm,t.beam,t.cct,t.cat,t.h0,t.ies?t.ies.lm:0]),s.lines.filter(l=>l.sheet===si).map(l=>[l.pts,l.arcs,l.rad,l.type,l.cat,l.mult]),s.types.map(t=>[t.id,t.wpm,t.lmpm,t.cct])])}
function sheetLux(si){const key=sheetKey(si);if(MEMO[si]&&MEMO[si].key===key)return MEMO[si];const srcs=sources(si);const rooms=roomsOn(si);const m=mppS(si);const out={key,rooms:{},grids:[]};
 for(const r of rooms){if(r.pts.length<3)continue;const ind=indirect(r,srcs);const g=grid(si,r.pts,+r.wp||0,srcs,ind);const st=statsOf(g);
  const fx=fxOn(si).filter(f=>inPoly([f.x,f.y],r.pts));const W=fx.reduce((a,f)=>a+(+(ftype(f.type)||{}).w||0),0)+S().lines.filter(l=>l.sheet===si&&l.pts.length&&inPoly(l.pts[0],r.pts)).reduce((a,l)=>a+X.total(l)*(+X.typ(l.type).wpm||0),0);
  const A=polyArea(r.pts)*m*m;out.rooms[r.id]={...st,A,W,wpm2:A?W/A:0,n:fx.length,ind:ind.E*(+S().lux.mf||.8)};out.grids.push({g,P:r.pts})}
 if(!rooms.length){const pts=[];for(const f of fxOn(si))pts.push([f.x,f.y]);for(const L of S().lines)if(L.sheet===si)pts.push(...L.pts);
  if(pts.length){const pad=1.5/m;const[x0,y0,x1,y1]=bbox(pts);const P=[[x0-pad,y0-pad],[x1+pad,y0-pad],[x1+pad,y1+pad],[x0-pad,y1+pad]];out.grids.push({g:grid(si,P,+S().lux.wp||0.8,srcs,null),P,box:true})}}
 MEMO[si]=out;return out}
const STOPS=[[0,[11,11,59]],[25,[31,60,255]],[50,[0,162,255]],[100,[0,208,138]],[150,[126,224,0]],[200,[255,230,0]],[300,[255,157,0]],[500,[255,61,0]],[750,[212,0,122]],[1000,[255,255,255]]];
function fc(E){if(E>=1000)return STOPS[STOPS.length-1][1];for(let i=1;i<STOPS.length;i++)if(E<=STOPS[i][0]){const[a,ca]=STOPS[i-1],[b,cb]=STOPS[i];const t=(E-a)/(b-a);return ca.map((v,k)=>v+(cb[k]-v)*t)}return[255,255,255]}
function gridCanvas(g,mode,expo){const c=document.createElement('canvas');c.width=g.nx;c.height=g.ny;const ctx=c.getContext('2d');const im=ctx.createImageData(g.nx,g.ny);
 for(let k=0;k<g.nx*g.ny;k++){if(!g.mask[k]){im.data[k*4+3]=0;continue}let r,gg,b;if(mode==='fc'){[r,gg,b]=fc(g.E[k])}else{const tn=v=>255*(1-Math.exp(-v*(expo||1)/250));r=tn(g.RGB[k*3]);gg=tn(g.RGB[k*3+1]);b=tn(g.RGB[k*3+2])}
  im.data[k*4]=r;im.data[k*4+1]=gg;im.data[k*4+2]=b;im.data[k*4+3]=255}ctx.putImageData(im,0,0);return c}

/* ---------- 2D lux layer ---------- */
let luxCv=null;const luxCache=new WeakMap();
function luxLayer(){if(!luxCv){luxCv=document.createElement('canvas');luxCv.id='luxcv';luxCv.style.cssText='position:absolute;inset:0;width:100%;height:100%;background:transparent;pointer-events:none;transform:none';X.stage.insertBefore(luxCv,$('#ov'))}
 const r=X.stage.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);if(luxCv.width!==w||luxCv.height!==h){luxCv.width=w;luxCv.height=h}
 const ctx=luxCv.getContext('2d');ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);$('#luxLeg').hidden=!showLux;if(!showLux||!X.META.sheets[cur()])return;
 const L=sheetLux(cur());const v=X.view;ctx.setTransform(dpr*v.z,0,0,dpr*v.z,-v.x*v.z*dpr,-v.y*v.z*dpr);ctx.globalAlpha=.62;ctx.imageSmoothingEnabled=true;
 for(const{g,P}of L.grids){let c=luxCache.get(g);if(!c){c=gridCanvas(g,'fc');luxCache.set(g,c)}ctx.save();ctx.beginPath();P.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.clip();ctx.drawImage(c,g.x0,g.y0,g.nx*g.st,g.ny*g.st);ctx.restore()}}
function legendHTML(){const st=STOPS.map(s=>`rgb(${s[1].join(',')}) ${s[0]/10}%`).join(',');return`<div>Illuminance (lux) at work plane · maintained ×${fmt(+S().lux.mf||.8,2)}</div><div class="lgbar" style="background:linear-gradient(90deg,${st})"></div><div class="tk"><span>0</span><span>200</span><span>500</span><span>750</span><span>1000+</span></div>`}

/* ---------- 2D overlay ---------- */
function symSVG(cat,x,y,r,col,sel,aim){const s=`stroke="${sel?'#ff4f00':col}" stroke-width="${sel?3:2}"`;let g=`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" ${s}/>`;
 if(cat==='Downlight'||cat==='Pendant')g+=`<line x1="${x-r*.7}" y1="${y-r*.7}" x2="${x+r*.7}" y2="${y+r*.7}" ${s}/><line x1="${x-r*.7}" y1="${y+r*.7}" x2="${x+r*.7}" y2="${y-r*.7}" ${s}/>`;
 else if(cat==='Spotlight'){g+=`<circle cx="${x}" cy="${y}" r="${r*.35}" fill="${col}"/>`;if(aim)g+=`<line x1="${x}" y1="${y}" x2="${x+aim[0]*r*2}" y2="${y+aim[1]*r*2}" ${s}/>`}
 else if(cat==='Wall light')g+=`<path d="M${x-r} ${y}A${r} ${r} 0 0 1 ${x+r} ${y}Z" fill="${col}"/>`;
 else if(cat==='Uplight')g+=`<circle cx="${x}" cy="${y}" r="${r*.5}" fill="none" ${s}/>`;
 else if(cat==='Floor lamp')g+=`<circle cx="${x}" cy="${y}" r="${r*.55}" fill="none" ${s}/><circle cx="${x}" cy="${y}" r="${r*.18}" fill="${col}"/>`;
 else if(cat==='Table / desk lamp')g+=`<rect x="${x-r*.55}" y="${y-r*.55}" width="${r*1.1}" height="${r*1.1}" fill="none" ${s}/><circle cx="${x}" cy="${y}" r="${r*.18}" fill="${col}"/>`;
 else if(cat==='Step light')g+=`<rect x="${x-r*.6}" y="${y-r*.25}" width="${r*1.2}" height="${r*.5}" fill="${col}"/>`;
 else g+=`<circle cx="${x}" cy="${y}" r="${r*.3}" fill="${col}"/>`;return g}
function fxR(si){const z=X.view.z;return Math.max(6,Math.min(15,0.09/mppS(si)*z))}
HK.overlay=()=>{ensure();const si=cur();let h=cirOverlay(si)+selOverlay(si);luxLayer();const L=showLux?sheetLux(si):null;
 for(const r of roomsOn(si)){const sel=r.id===selRoom;const P=r.pts.map(X.W2S);if(P.length<2)continue;
  h+=`<polygon points="${P.map(p=>p.join(',')).join(' ')}" fill="${sel?'rgba(255,79,0,.07)':'rgba(16,110,190,.04)'}" stroke="${sel?'#ff4f00':'#1971c2'}" stroke-width="${sel?2.5:1.6}" stroke-dasharray="7 4"/>`;
  const[x0,y0]=bbox(P);const st=L&&L.rooms[r.id];h+=`<text x="${x0+6}" y="${y0+16}" fill="#1971c2">${esc(r.name)} · ${fmt(+r.ceil||2.4,2)} m${st?' · '+fmt(st.avg,0)+' lx avg':''}</text>`;
  if(sel&&X.CAN)P.forEach((p,i)=>{h+=`<rect data-rv="${i}" x="${p[0]-6}" y="${p[1]-6}" width="12" height="12" fill="#fff" stroke="#1971c2" stroke-width="1.5" style="cursor:move"/>`})}
 if(rdraft&&rdraft.length){const c=X.getCur();const P=rdraft.concat(c?[c]:[]).map(X.W2S);h+=`<polyline points="${P.map(p=>p.join(',')).join(' ')}${P.length>2?' '+P[0].join(','):''}" fill="rgba(16,110,190,.08)" stroke="#1971c2" stroke-width="2" stroke-dasharray="6 4"/>`;
  rdraft.forEach(p=>{const s=X.W2S(p);h+=`<circle cx="${s[0]}" cy="${s[1]}" r="4" fill="#1971c2"/>`});
  if(rdraft.length>=2){const m=mppS(si);const A=polyArea(rdraft.concat(c?[c]:[]))*m*m;const s=X.W2S(c||rdraft[rdraft.length-1]);h+=`<text x="${s[0]+12}" y="${s[1]+20}" fill="#1971c2">${fmt(A,2)} m²</text>`}}
 return h};

/* ---------- circuits: user-defined lighting circuits per area (one DALI group / control circuit each) ---------- */
const CIR_KINDS=['General','Cove / indirect','Low level','Cabinet / display','Feature / accent','Downlights','Wall lights','Step / marker','Lamps (sockets)','Exterior','Sauna / steam','Emergency','Other'];
const CIR_COL=['#e8590c','#1c7ed6','#2f9e44','#ae3ec9','#f08c00','#0c8599','#d6336c','#5f3dc4','#66a80f','#c92a2a','#1864ab','#862e9c'];
let cset={lines:new Set(),fx:new Set()},cirBox=false,cirFocus=null,boxR=null;
function migrateZones(s){const by=new Map();const mk=(z,sheet)=>{z=z.trim();if(!by.has(z)){const i=z.indexOf(' | ');const c={id:newCirId(s),name:i>0?z.slice(i+3):z,area:i>0?z.slice(0,i):'',sheet,kind:''};s.circuits.push(c);by.set(z,c)}return by.get(z)};
 for(const L of s.lines||[])if(L.zone&&L.zone.trim()&&!L.cir){L.cir=mk(L.zone,L.sheet).id;delete L.zone}
 for(const f of s.fx||[])if(f.zone&&f.zone.trim()&&!f.cir){f.cir=mk(f.zone,f.sheet).id;delete f.zone}}
function newCirId(s){s=s||S();let n=1;while(s.circuits.some(c=>c.id==='K'+n))n++;return 'K'+n}
function cirById(id){return S().circuits.find(c=>c.id===id)||null}
function lineRoom(L){return L.room||'No room'}
function itemArea(it,isFx){return isFx?fxRoom(it):lineRoom(it)}
function cirKindGuess(lines,fx){const cats=new Set(lines.map(L=>L.cat));const fc=new Set(fx.map(f=>(ftype(f.type)||{}).cat));
 if(lines.length&&!fx.length){if(cats.size===1){const c=[...cats][0];return c==='Ceiling'?'Cove / indirect':c==='Low level'?'Low level':c==='Cabinet'?'Cabinet / display':c==='Sauna / steam'?'Sauna / steam':c==='Wall / vertical'?'Feature / accent':'General'}return 'General'}
 if(fx.length&&!lines.length){if(fc.size===1){const c=[...fc][0];return c==='Downlight'||c==='Spotlight'?'Downlights':c==='Wall light'?'Wall lights':c==='Step light'?'Step / marker':(c==='Floor lamp'||c==='Table / desk lamp')?'Lamps (sockets)':'General'}return 'General'}
 return 'General'}
/* every circuit on a sheet: custom ones plus the automatic room | type groups */
function circuitsOn(si){const G=new Map();const get=(key,mk)=>{if(!G.has(key))G.set(key,Object.assign({lines:[],fx:[]},mk()));return G.get(key)};
 for(const c of S().circuits)if(c.sheet===si)get(c.id,()=>({id:c.id,c,auto:false}));
 for(const L of X.S.lines){if(L.sheet!==si)continue;const c=X.cirOf(L);if(c){get(c.id,()=>({id:c.id,c,auto:false})).lines.push(L)}else{const z=X.zoneOf(L);get('a:'+z,()=>({id:'a:'+z,zone:z,auto:true})).lines.push(L)}}
 for(const f of S().fx){if(f.sheet!==si)continue;const c=X.cirOf(f);if(c){get(c.id,()=>({id:c.id,c,auto:false})).fx.push(f)}else{const z=fxZone(f);get('a:'+z,()=>({id:'a:'+z,zone:z,auto:true})).fx.push(f)}}
 const out=[...G.values()];let i=0;
 for(const g of out){if(g.auto){const k=g.zone.indexOf(' | ');g.area=k>0?g.zone.slice(0,k):'No room';g.name=k>0?g.zone.slice(k+3):g.zone}else{g.area=g.c.area||(g.lines[0]?lineRoom(g.lines[0]):g.fx[0]?fxRoom(g.fx[0]):'No room');g.name=g.c.name;g.zone=g.area+' | '+g.name}
  g.m=g.lines.reduce((a,L)=>a+X.total(L),0);g.W=g.lines.reduce((a,L)=>a+X.total(L)*(+(X.typ(L.type)||{}).wpm||0),0)+g.fx.reduce((a,f)=>a+(+(ftype(f.type)||{}).w||0),0);
  g.types=[...new Set(g.lines.map(L=>(X.typ(L.type)||{}).code).concat(g.fx.map(f=>(ftype(f.type)||{}).code)))].filter(Boolean);
  const ctl=new Set(g.lines.map(L=>{const t=X.typ(L.type)||{};return 'DALI '+(/tun|tw/i.test(t.ctrl||'')?'DT8 TW':/rgbw/i.test(t.ctrl||'')?'DT8 RGBW':/rgb/i.test(t.ctrl||'')?'DT8 RGB':'DT6')+' '+(+t.v||24)+' V'}).concat(g.fx.map(f=>{const t=ftype(f.type)||{};return t.ctrl+(/DALI/.test(t.ctrl)?'':' 230 V')})));g.ctrl=[...ctl];
  g.kind=(g.c&&g.c.kind)||cirKindGuess(g.lines,g.fx);g.col=(g.c&&g.c.color)||CIR_COL[i%CIR_COL.length];i++}
 out.sort((a,b)=>a.area.localeCompare(b.area)||(a.auto-b.auto)||a.name.localeCompare(b.name,undefined,{numeric:true}));return out}
function cirWarn(g){const w=[];if(g.ctrl.length>1)w.push('Mixed control: '+g.ctrl.join(' + ')+'. They share one circuit name but need separate drivers/channels.');
 if(g.lines.length&&g.fx.length)w.push('LED strips and fixtures together: one DALI group, separate drivers.');
 const ar=new Set(g.lines.map(lineRoom).concat(g.fx.map(fxRoom)));if(!g.auto&&ar.size>1)w.push('Spans '+ar.size+' rooms: '+[...ar].join(', ')+'.');return w}
function cirShowing(){return X.tool==='cir'||X.curTab()==='cir'}
function cirSelect(it,id,dis){const si=it.sheet;const cs=S().circuits.filter(c=>c.sheet===si);const auto=(()=>{const t=it.pts?(X.typ(it.type)||{}).code:(ftype(it.type)||{}).code;return (it.pts?lineRoom(it):fxRoom(it))+' | '+t})();
 return`<select id="${id}"${dis?' disabled':''}><option value="">Auto · ${esc(auto)}</option>${cs.map(c=>`<option value="${esc(c.id)}"${c.id===it.cir?' selected':''}>${esc((c.area?c.area+' | ':'')+c.name)}</option>`).join('')}${dis?'':'<option value="__new">New circuit…</option>'}</select>`}
function cirBind(it,id){const e=$('#'+id);if(!e)return;e.onchange=()=>{const v=e.value;if(v==='__new'){const isFx=!it.pts;cirDialog(null,{lines:isFx?[]:[it],fx:isFx?[it]:[]},()=>X.panel());return}X.change(()=>{if(v)it.cir=v;else delete it.cir;delete it.zone})}}
HK.cirSelect=(L,id)=>cirSelect(L,id,!X.CAN);HK.cirBind=cirBind;
function cirDialog(c,items,done){const si=cur();const rooms=[...new Set(roomsOn(si).map(r=>r.name).concat(X.S.lines.filter(L=>L.sheet===si).map(lineRoom)).concat(['No room']))];
 const first=items&&(items.lines[0]||items.fx[0]);const area=c?c.area:(first?(items.lines[0]?lineRoom(items.lines[0]):fxRoom(items.fx[0])):(rooms[0]||'No room'));
 const kind=c?c.kind:cirKindGuess(items?items.lines:[],items?items.fx:[]);const n=S().circuits.filter(x=>x.sheet===si&&x.area===area).length+1;
 const name=c?c.name:(kind==='General'?'Circuit '+n:kind+(n>1?' '+n:''));
 X.dialog(`<h3 style="margin:0 0 8px">${c?'Edit circuit':'New circuit'}</h3>${items?`<p class="note">${items.lines.length} LED line${items.lines.length===1?'':'s'} and ${items.fx.length} fixture${items.fx.length===1?'':'s'} go into this circuit.</p>`:''}
  <div class="fld" style="grid-template-columns:80px minmax(0,1fr)"><label for="cdN">Name</label><input id="cdN" value="${esc(name)}" required>
  <label for="cdA">Area</label><input id="cdA" list="cdAL" value="${esc(area)}"><datalist id="cdAL">${rooms.map(r=>`<option value="${esc(r)}">`).join('')}</datalist>
  <label for="cdK">Type</label><select id="cdK">${opts(CIR_KINDS,kind||'General')}</select>
  <label for="cdC">Colour</label><input id="cdC" type="color" value="${esc((c&&c.color)||CIR_COL[S().circuits.length%CIR_COL.length])}">
  <label for="cdT">Notes</label><input id="cdT" value="${esc((c&&c.note)||'')}" placeholder="scene, keypad button…"></div>
  <div class="row2"><button value="ok" class="pri">${c?'Save':'Create circuit'}</button><button value="cancel" formnovalidate>Cancel</button></div>`,rv=>{
  if(rv!=='ok')return;const v=id=>(document.getElementById(id)||{}).value||'';const nm=v('cdN').trim();if(!nm)return;
  X.change(()=>{let k=c;if(!k){k={id:newCirId(),sheet:si};S().circuits.push(k)}Object.assign(k,{name:nm,area:v('cdA').trim()||'No room',kind:v('cdK'),color:v('cdC'),note:v('cdT')});
   if(items){for(const L of items.lines){L.cir=k.id;delete L.zone}for(const f of items.fx){f.cir=k.id;delete f.zone}}});
  if(items){cset.lines.clear();cset.fx.clear()}X.toast(`Circuit "${nm}" ${c?'saved':'created'}.`);if(done)done()})}
function selItems(){return{lines:X.S.lines.filter(L=>cset.lines.has(L.id)),fx:S().fx.filter(f=>cset.fx.has(f.id))}}
function cirToggleAt(s){const f=hitFx(s);if(f){cset.fx.has(f.id)?cset.fx.delete(f.id):cset.fx.add(f.id);return true}const h=X.pick(s);if(h){cset.lines.has(h.id)?cset.lines.delete(h.id):cset.lines.add(h.id);return true}return false}
function selectGroup(g,add){if(!add){cset.lines.clear();cset.fx.clear()}for(const L of g.lines)cset.lines.add(L.id);for(const f of g.fx)cset.fx.add(f.id)}
function cirOverlay(si){if(!cirShowing())return'';let h='';const G=circuitsOn(si);const lbl=[];
 for(const g of G){const dim=cirFocus&&cirFocus!==g.id;const op=dim?.12:.45;
  for(const L of g.lines){h+=`<path d="${X.pathD(L,si)}" fill="none" stroke="${esc(g.col)}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" opacity="${op}" style="pointer-events:none"/>`}
  for(const f of g.fx){const p=X.W2S([f.x,f.y]);h+=`<circle cx="${p[0]}" cy="${p[1]}" r="${fxR(si)+6}" fill="${esc(g.col)}" opacity="${op}" style="pointer-events:none"/>`}
  if(!dim){const pts=g.lines.map(L=>L.pts[Math.floor(L.pts.length/2)]).concat(g.fx.map(f=>[f.x,f.y]));if(pts.length){const c=X.W2S([pts.reduce((a,p)=>a+p[0],0)/pts.length,pts.reduce((a,p)=>a+p[1],0)/pts.length]);lbl.push({c,g})}}}
 for(const{c,g}of lbl){const t=esc(g.name+(g.auto?' (auto)':''));const w=t.length*6.2+14;h+=`<g style="pointer-events:none"><rect x="${c[0]-w/2}" y="${c[1]-10}" width="${w}" height="20" rx="10" fill="${esc(g.col)}" opacity=".92"/><text x="${c[0]}" y="${c[1]+4}" text-anchor="middle" fill="#fff" style="font-size:11px;stroke:none">${t}</text></g>`}
 return h}
function paneCir(){const el=$('#p-cir');if(!el)return;const si=cur();const sh=X.META.sheets[si];if(!sh){el.innerHTML='<div class="empty">Open a drawing first.</div>';return}
 const G=circuitsOn(si);const sel=selItems();const ns=sel.lines.length+sel.fx.length;const custom=S().circuits.filter(c=>c.sheet===si);const picking=X.tool==='cir';
 const areas=[...new Set(G.map(g=>g.area))];const typesOn=[...new Set(X.S.lines.filter(L=>L.sheet===si).map(L=>'L:'+L.type).concat(S().fx.filter(f=>f.sheet===si).map(f=>'F:'+f.type)))];
 let h=`<div class="sub">${esc(sh.label)}</div><p class="note">A circuit is one controlled group: one DALI group or dimmer channel, one name on the schematic and the keypads. LED lines and fixtures start in <b>automatic</b> circuits (one per room and light type). Pick items to build your own.</p>
 ${X.CAN?`<div class="row2"><button id="cPick" class="${picking?'on':''}">${picking?'Picking… tap lines and fixtures':'Pick lines & fixtures'}</button><label class="ck" style="margin:0"><input type="checkbox" id="cBox"${cirBox?' checked':''}> Drag a box to select</label></div>
 <div class="fld" style="grid-template-columns:90px minmax(0,1fr)"><label for="cByT">Select by type</label><select id="cByT"><option value="">Choose a light type…</option>${typesOn.map(k=>{const t=k[0]==='L'?X.typ(k.slice(2)):ftype(k.slice(2));return t?`<option value="${esc(k)}">${esc(t.code)} · ${esc(k[0]==='L'?'LED strip':t.cat)}</option>`:''}).join('')}</select></div>
 <div class="cbar${ns?' on':''}"><b>${ns?`${sel.lines.length} LED line${sel.lines.length===1?'':'s'} · ${sel.fx.length} fixture${sel.fx.length===1?'':'s'} selected`:'Nothing selected'}</b>
  <div class="row2"><button id="cNew" class="pri"${ns?'':' disabled'}>New circuit from selection</button>${custom.length?`<select id="cAdd"${ns?'':' disabled'}><option value="">Move to circuit…</option>${custom.map(c=>`<option value="${esc(c.id)}">${esc((c.area?c.area+' | ':'')+c.name)}</option>`).join('')}</select>`:''}<button id="cAuto"${ns?'':' disabled'}>Back to automatic</button><button id="cClr"${ns?'':' disabled'}>Clear</button></div></div>`:''}`;
 h+=`<h2>Circuits on this drawing <span class="sub">(${G.length})</span></h2>`;
 if(!G.length)h+='<div class="empty">No LED lines or fixtures on this drawing yet.</div>';
 for(const a of areas){const gs=G.filter(g=>g.area===a);const W=gs.reduce((s,g)=>s+g.W,0);
  h+=`<div class="carea"><div class="cah"><b>${esc(a)}</b><span class="sub">${gs.length} circuit${gs.length===1?'':'s'} · ${fmt(W,0)} W</span>${X.CAN?`<button class="sm" data-aall="${esc(a)}">Select all</button>`:''}</div>`;
  for(const g of gs){const w=cirWarn(g);const det=[g.lines.length?`${g.lines.length} LED line${g.lines.length===1?'':'s'} · ${fmt(g.m,2)} m`:'',g.fx.length?`${g.fx.length} fixture${g.fx.length===1?'':'s'}`:''].filter(Boolean).join(' · ');
   h+=`<div class="cc${cirFocus===g.id?' cur':''}" data-cg="${esc(g.id)}"><span class="sw" style="background:${esc(g.col)}"></span><div class="ccb"><div class="cct"><b>${esc(g.name)}</b>${g.auto?'<span class="pill">Auto</span>':`<span class="pill">${esc(g.kind)}</span>`}</div>
    <div class="sub">${det||'Empty'} · ${fmt(g.W,0)} W</div><div class="sub">${esc(g.types.join(', '))}${g.ctrl.length?' · '+esc(g.ctrl.join(' + ')):''}</div>${g.c&&g.c.note?`<div class="sub">${esc(g.c.note)}</div>`:''}${w.map(x=>`<div class="cw">${esc(x)}</div>`).join('')}
    <div class="row2"><button class="sm" data-cshow="${esc(g.id)}">${cirFocus===g.id?'Show all':'Show'}</button>${X.CAN?`<button class="sm" data-csel="${esc(g.id)}">Select</button>${g.auto?`<button class="sm" data-cmk="${esc(g.id)}">Make editable</button>`:`<button class="sm" data-ced="${esc(g.id)}">Edit</button><button class="sm" data-cdel="${esc(g.id)}">Ungroup</button>`}`:''}</div></div></div>`}
  h+='</div>'}
 h+=`<p class="note">Each circuit becomes its own DALI group in Power &amp; DALI and its own line on the schematic. Drivers are still sized per LED type inside a circuit, so a circuit never mixes 24 V strips on a 230 V channel.</p>`;
 el.innerHTML=h;const G2=new Map(G.map(g=>[g.id,g]));
 const q=s=>el.querySelectorAll(s);
 if($('#cPick'))$('#cPick').onclick=()=>{X.setTool(X.tool==='cir'?'sel':'cir');paneCir()};
 if($('#cBox'))$('#cBox').onchange=e=>{cirBox=e.target.checked;boxChip();if(cirBox&&X.tool!=='cir')X.setTool('cir');paneCir()};
 if($('#cByT'))$('#cByT').onchange=e=>{const k=e.target.value;if(!k)return;if(X.tool!=='cir')X.setTool('cir');const id=k.slice(2);if(k[0]==='L')X.S.lines.filter(L=>L.sheet===si&&L.type===id).forEach(L=>cset.lines.add(L.id));else S().fx.filter(f=>f.sheet===si&&f.type===id).forEach(f=>cset.fx.add(f.id));X.draw();paneCir()};
 if($('#cNew'))$('#cNew').onclick=()=>cirDialog(null,selItems(),()=>{X.draw();paneCir()});
 if($('#cAdd'))$('#cAdd').onchange=e=>{const id=e.target.value;if(!id)return;const it=selItems();X.change(()=>{for(const x of it.lines.concat(it.fx)){x.cir=id;delete x.zone}});cset.lines.clear();cset.fx.clear();X.toast('Moved to '+cirById(id).name)};
 if($('#cAuto'))$('#cAuto').onclick=()=>{const it=selItems();X.change(()=>{for(const x of it.lines.concat(it.fx)){delete x.cir;delete x.zone}});cset.lines.clear();cset.fx.clear()};
 if($('#cClr'))$('#cClr').onclick=()=>{cset.lines.clear();cset.fx.clear();X.draw();paneCir()};
 q('[data-aall]').forEach(b=>b.onclick=()=>{if(X.tool!=='cir')X.setTool('cir');cset.lines.clear();cset.fx.clear();for(const g of G.filter(g=>g.area===b.dataset.aall))selectGroup(g,true);X.draw();paneCir()});
 q('[data-cshow]').forEach(b=>b.onclick=()=>{const g=G2.get(b.dataset.cshow);cirFocus=cirFocus===g.id?null:g.id;if(cirFocus){const pts=g.lines.flatMap(L=>L.pts).concat(g.fx.map(f=>[f.x,f.y]));if(pts.length){const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);const d=1.5/mppS(si);X.zoomBox(Math.min(...xs)-d,Math.min(...ys)-d,Math.max(...xs)+d,Math.max(...ys)+d)}}X.draw();paneCir()});
 q('[data-csel]').forEach(b=>b.onclick=()=>{if(X.tool!=='cir')X.setTool('cir');selectGroup(G2.get(b.dataset.csel),false);X.draw();paneCir()});
 q('[data-cmk]').forEach(b=>b.onclick=()=>{const g=G2.get(b.dataset.cmk);cirDialog(null,{lines:g.lines,fx:g.fx},()=>{X.draw();paneCir()})});
 q('[data-ced]').forEach(b=>b.onclick=()=>cirDialog(cirById(b.dataset.ced),null,()=>{X.draw();paneCir()}));
 q('[data-cdel]').forEach(b=>b.onclick=()=>{const id=b.dataset.cdel;X.change(()=>{for(const x of X.S.lines.concat(S().fx))if(x.cir===id)delete x.cir;S().circuits=S().circuits.filter(c=>c.id!==id)});if(cirFocus===id)cirFocus=null;X.toast('Circuit removed: its lines and fixtures are back in automatic circuits.')})}
/* ---------- multi-selection: box or Shift-click, then edit deck, room, panel, circuit… together ---------- */
function selOverlay(si){let h='';if(!cset.lines.size&&!cset.fx.size&&!boxR)return h;
 for(const L of X.S.lines)if(L.sheet===si&&cset.lines.has(L.id))h+=`<path d="${X.pathD(L,si)}" fill="none" stroke="#ff4f00" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" opacity=".28" style="pointer-events:none"/><path d="${X.pathD(L,si)}" fill="none" stroke="#111" stroke-width="2.5" stroke-dasharray="7 5" style="pointer-events:none"/>`;
 for(const f of S().fx)if(f.sheet===si&&cset.fx.has(f.id)){const p=X.W2S([f.x,f.y]);h+=`<circle cx="${p[0]}" cy="${p[1]}" r="${fxR(si)+8}" fill="rgba(255,79,0,.18)" stroke="#111" stroke-width="2.5" stroke-dasharray="5 4" style="pointer-events:none"/>`}
 if(boxR){const a=X.W2S(boxR[0]),b=X.W2S(boxR[1]);h+=`<rect x="${Math.min(a[0],b[0])}" y="${Math.min(a[1],b[1])}" width="${Math.abs(b[0]-a[0])}" height="${Math.abs(b[1]-a[1])}" fill="rgba(255,79,0,.08)" stroke="#ff4f00" stroke-dasharray="6 4" style="pointer-events:none"/>`}
 return h}
function selCount(){return cset.lines.size+cset.fx.size}
function clearSel(){cset.lines.clear();cset.fx.clear()}
function afterSelect(){if(X.tool==='cir'){if(X.curTab()!=='cir')X.tab('cir');else paneCir()}else if(selCount()){X.tab('msel')}else X.draw()}
function boxChip(){const b=$('#lyrBox');if(b)b.classList.toggle('on',cirBox)}
function same(arr){const u=[...new Set(arr.map(v=>v==null?'':String(v)))];return u.length===1?u[0]:null}
function paneMsel(){const el=$('#p-msel');if(!el)return;const it=selItems();const n=it.lines.length+it.fx.length;
 if(!n){el.innerHTML=`<p class="note">Nothing selected. Hold <b>Shift</b> and drag a box on the drawing (or turn on <b>⬚ Select area</b> at the bottom right and drag), or Shift-click LED lines and fixtures one by one.</p>`;return}
 const all=it.lines.concat(it.fx);const E=S().elec;const dis=X.CAN?'':' disabled';
 const deckOf=x=>x.pts?x.deck:(x.deck||'');const roomOf=x=>x.pts?(x.room||''):(x.room||'');
 const vDeck=same(all.map(deckOf)),vRoom=same(all.map(roomOf)),vPnl=same(all.map(x=>x.pnl||'')),vCir=same(all.map(x=>x.cir||''));
 const sheets=[...new Set(all.map(x=>x.sheet))];const cirs=S().circuits.filter(c=>sheets.includes(c.sheet));
 const rooms=[...new Set(sheets.flatMap(si=>roomsOn(si).map(r=>r.name)).concat(X.S.lines.map(L=>L.room).filter(Boolean)))];
 const MIX='<option value="__keep">— mixed: keep each as is —</option>';
 const sel=(id,list,v,extra)=>`<select id="${id}"${dis}>${v===null?MIX:''}${extra||''}${list.map(([val,lab])=>`<option value="${esc(val)}"${v!==null&&String(v)===String(val)?' selected':''}>${esc(lab)}</option>`).join('')}</select>`;
 const byT={};for(const L of it.lines){const t=X.typ(L.type)||{};const k='LED '+(t.code||'?');byT[k]=byT[k]||{n:0,m:0};byT[k].n++;byT[k].m+=X.total(L)}for(const f of it.fx){const t=ftype(f.type)||{};const k=(t.code||'?')+' · '+(t.cat||'');byT[k]=byT[k]||{n:0,m:0};byT[k].n++}
 let h=`<div class="cbar on"><b>${it.lines.length} LED line${it.lines.length===1?'':'s'} · ${it.fx.length} fixture${it.fx.length===1?'':'s'} selected</b><div class="sub">${Object.entries(byT).map(([k,v])=>`${esc(k)} ×${v.n}${v.m?' ('+fmt(v.m,2)+' m)':''}`).join(' · ')}</div>
  <div class="row2"><button id="msZoom">Zoom to selection</button><button id="msClr">Clear selection</button>${X.CAN?'<button id="msDel">Delete selected</button>':''}</div></div>
  <p class="note">Changes apply to everything selected. Fields showing “mixed” keep each item’s own value until you pick one.</p>
  <div class="fld" style="grid-template-columns:110px minmax(0,1fr)">
  <label for="msDeck">Deck</label>${sel('msDeck',[['','Auto (from drawing / room)']].concat(X.DECKS.filter(d=>d!=='All decks').map(d=>[d,d])),vDeck)}
  <label for="msRoom">Room / area</label><input id="msRoom" list="msRL" value="${esc(vRoom||'')}" placeholder="${vRoom===null?'mixed – type to set all':'Auto (from room outline)'}"${dis}><datalist id="msRL">${rooms.map(r=>`<option value="${esc(r)}">`).join('')}</datalist>
  <label for="msPnl">Lighting panel</label>${sel('msPnl',[['','Auto (deck board, default panel)']].concat(E.panels.map(p=>[p.id,p.tag+' · '+(p.name||'')+(p.loc?' · '+p.loc:'')])),vPnl)}
  <label for="msCir">Circuit</label>${sel('msCir',[['','Automatic (room | type)']].concat(cirs.map(c=>[c.id,(c.area?c.area+' | ':'')+c.name])),vCir,'')}`;
 if(it.lines.length){const vA=same(it.lines.map(L=>L.area)),vC=same(it.lines.map(L=>L.cat)),vT=same(it.lines.map(L=>L.type));
  h+=`<label for="msLoc">LED location</label>${sel('msLoc',[['Interior','Interior'],['Exterior','Exterior']],vA)}
  <label for="msCat">LED category</label>${sel('msCat',X.CATS.map(c=>[c,c]),vC)}
  <label for="msLT">LED type</label>${sel('msLT',X.S.types.map(t=>[t.id,t.code+' · '+(t.area||'')]),vT)}`}
 if(it.fx.length){const vF=same(it.fx.map(f=>f.type)),vH=same(it.fx.map(f=>f.h==null?'':f.h));
  h+=`<label for="msFT">Fixture type</label>${sel('msFT',S().fxTypes.map(t=>[t.id,t.code+' · '+t.cat]),vF)}
  <label for="msH">Fixture height m</label><input id="msH" type="number" step="0.01" value="${vH===null?'':esc(vH)}" placeholder="${vH===null?'mixed':'Auto (ceiling)'}"${dis}>`}
 h+=`</div>${X.CAN?'<div class="row2"><button id="msNewCir" class="pri">New circuit from selection</button></div>':''}
  <p class="note">The lighting panel decides which distribution board and control cabinet the items are fed from on the schematics: each deck gets one board per panel. Add or rename panels in <b>Schematics</b> (step 6) › Control panels.</p>`;
 el.innerHTML=h;
 const set=(fn)=>X.change(()=>{for(const x of all)fn(x)});
 const bindSel=(id,fn)=>{const e=$('#'+id);if(e)e.onchange=()=>{if(e.value==='__keep')return;set(x=>fn(x,e.value))}};
 bindSel('msDeck',(x,v)=>{if(v)x.deck=v;else if(x.pts)x.deck=((X.META.sheets[x.sheet]||{}).deck)||x.deck;else delete x.deck});
 const rm=$('#msRoom');if(rm)rm.onchange=()=>set(x=>{const v=rm.value.trim();if(v)x.room=v;else if(x.pts)x.room='';else delete x.room});
 bindSel('msPnl',(x,v)=>{if(v)x.pnl=v;else delete x.pnl});
 bindSel('msCir',(x,v)=>{if(v)x.cir=v;else delete x.cir;delete x.zone});
 bindSel('msLoc',(x,v)=>{if(x.pts)x.area=v});bindSel('msCat',(x,v)=>{if(x.pts)x.cat=v});bindSel('msLT',(x,v)=>{if(x.pts)x.type=v});bindSel('msFT',(x,v)=>{if(!x.pts)x.type=v});
 const hh=$('#msH');if(hh)hh.onchange=()=>set(x=>{if(x.pts)return;if(hh.value==='')x.h=null;else x.h=+hh.value});
 $('#msClr').onclick=()=>{clearSel();X.draw();paneMsel()};
 $('#msZoom').onclick=()=>{const pts=it.lines.filter(L=>L.sheet===cur()).flatMap(L=>L.pts).concat(it.fx.filter(f=>f.sheet===cur()).map(f=>[f.x,f.y]));if(!pts.length)return;const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);const d=1/mppS(cur());X.zoomBox(Math.min(...xs)-d,Math.min(...ys)-d,Math.max(...xs)+d,Math.max(...ys)+d)};
 if($('#msDel'))$('#msDel').onclick=()=>{if(!confirm(`Delete ${it.lines.length} LED line(s) and ${it.fx.length} fixture(s)?`))return;X.change(()=>{X.S.lines=X.S.lines.filter(L=>!cset.lines.has(L.id));S().fx=S().fx.filter(f=>!cset.fx.has(f.id))});clearSel();X.draw();paneMsel()};
 if($('#msNewCir'))$('#msNewCir').onclick=()=>cirDialog(null,selItems(),()=>{X.draw();X.panel()})}

/* ---------- remote fixture drivers / PSUs placed on the plan ---------- */
let FDC=null,FDK='';
function fxDrivers(){const k=JSON.stringify([S().fx,S().fxTypes,S().elec,S().lines.length,(S().power||{}).perBus,S().rooms.map(r=>[r.id,r.deck,r.name,r.pts])]);if(k===FDK&&FDC)return FDC;
 let devs=[];try{devs=elec().devs||[]}catch(e){devs=[]}const byRef=new Map(S().fx.map(f=>[f.ref,f]));const out=[];
 for(const d of devs){if(d.kind!=='fx'||d.integral||!/^FD/.test(d.tag))continue;const fl=d.loads.map(l=>byRef.get(l.ref)).filter(Boolean);if(!fl.length)continue;const t=ftype(fl[0].type)||{};
  out.push({tag:d.tag,key:fl[0].id,fx:fl,sheet:fl[0].sheet,model:d.model,W:d.W,out:d.out,addr:d.addr||[],col:t.color||'#555'})}
 FDK=k;FDC=out;return out}
HK.fxDrvN=si=>fxDrivers().filter(d=>d.sheet===si).length;
function fdPos(d){const e=S().fxEq&&S().fxEq[d.key];if(e&&e.sheet===d.sheet)return[e.x,e.y];const m=mppS(d.sheet);const f=d.fx[0];const o=0.45/m;return[f.x+o,f.y-o]}
function fdText(d){const a=d.addr[0];return`${d.tag} · ${d.model.replace(/^DALI /,'').replace(' driver','')}${a?` · Bus ${a.bus} A${a.a}`:''}`}
function fdSVG(si){if(!X.showSch)return'';let h='';const lbl=X.view.z*mppS(si)>0.0005;
 for(const d of fxDrivers()){if(d.sheet!==si)continue;const p=X.W2S(fdPos(d));for(const f of d.fx){if(f.sheet!==si)continue;const q=X.W2S([f.x,f.y]);h+=`<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${esc(d.col)}" stroke-width="1.4" stroke-dasharray="4 3" style="pointer-events:none"/>`}
  h+=`<g data-fd="${esc(d.key)}" style="cursor:${X.CAN?'move':'default'}"><rect x="${p[0]-9}" y="${p[1]-6}" width="18" height="12" rx="2" fill="#fff" stroke="${esc(d.col)}" stroke-width="2"/><path d="M${p[0]-5} ${p[1]+2}l3-5 2 3 3-5" fill="none" stroke="${esc(d.col)}" stroke-width="1.5"/><title>${esc(fdText(d))} · ${fmt(d.W,1)} W · out ${esc(d.out)}</title></g>`;
  if(lbl)h+=`<text x="${p[0]+12}" y="${p[1]+4}" fill="${esc(d.col)}" style="font-size:10px;pointer-events:none">${esc(lbl&&X.view.z*mppS(si)>0.0012?fdText(d):d.tag)}</text>`}
 return h}
HK.overlayTop=()=>{const si=cur();let h=fdSVG(si);const r=fxR(si);const lbl=X.view.z*mppS(si)>0.0006||fxOn(si).length<60;
 for(const f of fxOn(si)){const t=ftype(f.type)||{cat:'Other',color:'#888'};const p=X.W2S([f.x,f.y]);const a=t.cat==='Spotlight'?aimOf(f,t):null;const sel=f.id===selFx;
  h+=`<g data-fx="${esc(f.id)}" style="cursor:${X.CAN?'move':'pointer'}">${symSVG(t.cat,p[0],p[1],r,esc(t.color||'#888'),sel,a&&(+f.tilt||0)?[a[0],a[1]]:null)}<title>${esc(f.ref)} · ${esc(t.code)} · ${fmt(mountH(f),2)} m</title></g>`;
  if(lbl||sel)h+=`<text x="${p[0]+r+3}" y="${p[1]-r+2}" fill="${esc(t.color||'#555')}" style="font-size:10px">${esc(f.ref)}</text>`}
 if(X.tool==='fix'){const c=X.getCur();const t=ftype(lastFx||'');if(c&&t){const p=X.W2S(c);h+=`<g opacity=".55" style="pointer-events:none">${symSVG(t.cat,p[0],p[1],r,esc(t.color),false)}</g>`}}
 return h};
HK.cands=()=>{const si=cur();const o=[];for(const r of roomsOn(si))o.push(...r.pts);if(rdraft)o.push(...rdraft);return o};

/* ---------- pointer & keys ---------- */
function hitFx(s){const si=cur();const r=fxR(si)+4;let best=null,bd=r;for(const f of fxOn(si)){const p=X.W2S([f.x,f.y]);const d=Math.hypot(p[0]-s[0],p[1]-s[1]);if(d<bd){bd=d;best=f}}return best}
function hitRoomEdge(s){for(const r of roomsOn(cur())){const P=r.pts.map(X.W2S);if(P.length>2&&edgeDist(s,P)<8)return r}return null}
HK.down=(ev,w,s,t,tool)=>{ensure();if(!X.CAN)return null;
  if((tool==='cir'||tool==='sel')&&(cirBox||ev.shiftKey)&&!(t.closest&&t.closest('[data-fx],[data-fd],[data-eq],[data-v],[data-m]'))){if(tool==='sel'&&!ev.shiftKey&&!cirBox)return null;if(tool==='sel'&&!ev.shiftKey)clearSel();const a=w;X.snapshot();boxR=[a,a];return{k:'ext',moved:false,move:w2=>{boxR=[a,w2]},up:mv=>{const r=boxR;boxR=null;if(!mv)return;X.undoPop();const x0=Math.min(r[0][0],r[1][0]),x1=Math.max(r[0][0],r[1][0]),y0=Math.min(r[0][1],r[1][1]),y1=Math.max(r[0][1],r[1][1]);const inR=p=>p[0]>=x0&&p[0]<=x1&&p[1]>=y0&&p[1]<=y1;const si=cur();
  for(const L of X.S.lines)if(L.sheet===si&&L.pts.some(inR))cset.lines.add(L.id);for(const f of S().fx)if(f.sheet===si&&inR([f.x,f.y]))cset.fx.add(f.id);afterSelect()}}}
 const de=t.closest&&t.closest('[data-fd]');if(de&&tool==='sel'){const d=fxDrivers().find(x=>x.key===de.dataset.fd);if(!d)return null;X.snapshot();const p0=fdPos(d);const off=[w[0]-p0[0],w[1]-p0[1]];
  return{k:'ext',moved:false,move:(w2)=>{S().fxEq[d.key]={sheet:d.sheet,x:w2[0]-off[0],y:w2[1]-off[1]}},up:mv=>{if(!mv)X.toast(fdText(d)+' · '+fmt(d.W,1)+' W. Drag it to where the driver will be installed.')}}}
 const fe=t.closest&&t.closest('[data-fx]');if(fe&&(tool==='sel'||tool==='fix')){const f=S().fx.find(x=>x.id===fe.dataset.fx);if(!f)return null;X.snapshot();const off=[w[0]-f.x,w[1]-f.y];
  return{k:'ext',moved:false,move:(w2)=>{f.x=w2[0]-off[0];f.y=w2[1]-off[1]},up:mv=>{selFx=f.id;selRoom=null;if(!mv||X.curTab()!=='fx')X.tab('fx')}}}
 if(t.dataset&&t.dataset.rv!==undefined&&tool==='sel'){const r=S().rooms.find(x=>x.id===selRoom);if(!r)return null;const i=+t.dataset.rv;X.snapshot();return{k:'ext',moved:false,move:(w2,ev2)=>{r.pts[i]=X.snap(w2,ev2)}}}
 return null};
HK.moveTool=(tool,w,ev)=>{if(tool==='fix'){X.setCur(X.snap(w,ev));return true}if(tool==='room'){X.setCur(X.snap(w,ev,rdraft&&rdraft[rdraft.length-1]));return true}return false};
HK.tap=(tool,w,ev,s,dbl)=>{ensure();
 if(tool==='cir'){if(cirToggleAt(s)){X.draw();if(X.curTab()!=='cir')X.tab('cir');else paneCir()}return true}
 if(tool==='sel'&&ev&&ev.shiftKey){if(cirToggleAt(s))afterSelect();return true}
 if(tool==='sel'&&selCount()&&!ev.shiftKey){clearSel();if(X.curTab()==='msel')X.tab('line')}
 if(tool==='fix'){if(X.CAN)placeFx(X.snap(w,ev));return true}
 if(tool==='room'){if(!X.CAN)return true;if(!rdraft)rdraft=[];if(dbl&&rdraft.length>=3){finishRoom();return true}const p=X.snap(w,ev,rdraft[rdraft.length-1]);if(rdraft.length>=3){const a=X.W2S(rdraft[0]),b=X.W2S(p);if(Math.hypot(a[0]-b[0],a[1]-b[1])<10){finishRoom();return true}}rdraft.push(p);X.draw();return true}
 if(tool==='sel'){const f=hitFx(s);if(f){selFx=f.id;selRoom=null;X.draw();X.tab('fx');return true}const r=hitRoomEdge(s)||(!X.pick(s)&&(dbl||['fx','types','lux'].includes(X.curTab()))?roomAt(cur(),w):null);if(r){selRoom=r.id;selFx=null;X.draw();X.tab('fx');return true}
  if(selFx||selRoom){selFx=selRoom=null;X.draw();if(X.curTab()==='fx')X.panel()}}
 return false};
HK.tip=tool=>{if(tool==='fix'){const t=ftype(lastFx||'');return t?`Tap the plan to place ${t.code} (${t.cat.toLowerCase()}). Change the type under Fixtures & rooms. Esc to stop.`:'Add a fixture type first (Light types & datasheets)'}
 if(tool==='room')return rdraft&&rdraft.length?(rdraft.length>=3?'Tap the next corner, or tap the first corner / Finish to close the room':'Tap the next corner of the room'):'Room: tap the first corner of the room outline';
 if(tool==='sel'&&(selFx||selRoom))return selFx?'Drag the fixture to move it · Delete removes it':'Drag the square handles to reshape the room';return''};
HK.barOn=()=>X.tool==='room'&&rdraft&&rdraft.length>0;HK.barFin=()=>rdraft&&rdraft.length>=3;
HK.finish=()=>{if(X.tool==='room'&&rdraft){finishRoom();return true}return false};
HK.back=()=>{if(X.tool==='room'&&rdraft){rdraft.pop();if(!rdraft.length)rdraft=null;X.draw();return true}return false};
HK.cancel=()=>{rdraft=null};
HK.key=(k,ev)=>{if(ev.ctrlKey||ev.metaKey)return false;if(k==='escape'&&(cset.lines.size||cset.fx.size||cirFocus||cirBox)){clearSel();cirFocus=null;cirBox=false;boxChip();X.draw();if(X.curTab()==='cir')paneCir();if(X.curTab()==='msel')paneMsel();return true}
 if(k==='d'){X.setTool('fix');return true}if(k==='r'){X.setTool('room');return true}
 if(k==='escape'){if(rdraft){rdraft=null;X.draw();return true}if(X.tool==='fix'||X.tool==='room'){X.setTool('sel');return true}if(selFx||selRoom){selFx=selRoom=null;X.draw();return true}return false}
 if(k==='enter'&&rdraft){finishRoom();return true}
 if(k==='backspace'&&rdraft){ev.preventDefault();HK.back();return true}
 if((k==='delete'||k==='backspace')&&selFx&&X.CAN){ev.preventDefault();X.change(()=>{S().fx=S().fx.filter(f=>f.id!==selFx);selFx=null});return true}
 if(k==='delete'&&selRoom&&X.CAN){X.change(()=>{S().rooms=S().rooms.filter(r=>r.id!==selRoom);selRoom=null});return true}
 return false};
HK.toolsUI=tool=>{if(tool!=='room')rdraft=null;const tg=(id,on)=>{const e=$('#'+id);if(e)e.classList.toggle('on',!!on)};tg('tCir',tool==='cir');tg('tFx',tool==='fix');tg('tRoom',tool==='room');tg('tLux',showLux);X.stage.classList.toggle('sel',tool==='sel')};
function nextRef(t){const pre=PREF[t.cat]||'FX';let n=0;for(const f of S().fx){const m=new RegExp('^'+pre+'-(\\d+)$').exec(f.ref);if(m)n=Math.max(n,+m[1])}return pre+'-'+String(n+1).padStart(2,'0')}
function placeFx(p){const t=ftype(lastFx||'')||S().fxTypes[0];if(!t){X.toast('Add a fixture type first under Light types & datasheets.');return}lastFx=t.id;
 const si=cur();const r=roomAt(si,p);const f={id:'X'+S().nextFx,ref:nextRef(t),sheet:si,x:p[0],y:p[1],type:t.id,h:null,tilt:0,rot:0,zone:'',note:''};
 X.change(()=>{S().nextFx++;S().fx.push(f)});X.toast(`${f.ref} placed at ${fmt(mountH(f),2)} m${r?' in '+r.name:''}. Keep tapping to add more.`)}
function finishRoom(){if(!rdraft||rdraft.length<3){rdraft=null;X.draw();return}const si=cur();const sh=X.META.sheets[si]||{};
 const r={id:'R'+S().nextRoom,name:'Room '+S().nextRoom,sheet:si,pts:rdraft.slice(),ceil:+S().ceil[si]||2.4,rf:0.2,rw:0.5,rc:0.7,target:200,wp:0.8,deck:sh.deck&&sh.deck!=='All decks'?sh.deck:''};
 rdraft=null;X.change(()=>{S().nextRoom++;S().rooms.push(r)});selRoom=r.id;selFx=null;X.setTool('sel');X.tab('fx');X.toast(`${r.name} added: set its name, ceiling height and finishes in the panel.`)}

/* ---------- datasheet & IES import ---------- */
async function pdfText(buf){const d=await pdfjsLib.getDocument({data:new Uint8Array(buf)}).promise;let out='';for(let n=1;n<=Math.min(d.numPages,6);n++){const pg=await d.getPage(n);const tc=await pg.getTextContent();let ly=null;for(const it of tc.items){const y=it.transform?it.transform[5]:0;out+=(ly!==null&&Math.abs(y-ly)>2?'\n':' ')+it.str;ly=y}out+='\n'}return out}
const BRANDS=['Alphaluce','LEDYi','Ledyi','LTECH','Lutron','iGuzzini','Flos','Delta Light','ERCO','Erco','Palagi','Reggiani','Astro','Kreon','Simes','Linea Light','Viabizzuno','Artemide','Targetti','Zumtobel','Hoffmeister','BEGA','Bega','Wever & Ducré','Modular','Lucent','Collingwood','Orluna','KKDC','Mike Stoane','Hacel','Lumenpulse','Acclaim','DGA','Osram','Philips','Signify','Signcomplex','Meanwell','MEAN WELL','Lunatone','Tridonic','Insta','Q-Tran','Light Projects','Prolicht','Deltalight','Formalighting','Concord','Sylvania','Liteplan','XAL','Lightnet','Occhio','Brick in the Wall'];
function parseDS(text,fname){const T=text.replace(/[ \t]+/g,' ');
 const all=(re,lo,hi,near)=>{const out=[];let m;const r=new RegExp(re,'gi');while((m=r.exec(T))){const v=parseFloat(String(m[1]).replace(',','.'));if(!(v>=lo&&v<=hi))continue;const ctx=T.slice(Math.max(0,m.index-40),m.index).toLowerCase();out.push({v,s:near&&near.test(ctx)?2:1})}
  const seen=new Map();for(const o of out)seen.set(o.v,Math.max(seen.get(o.v)||0,o.s));return[...seen.entries()].sort((a,b)=>b[1]-a[1]).map(x=>x[0])};
 const W=all('(\\d+(?:[.,]\\d+)?)\\s?W(?![a-zA-Z/])',0.3,400,/power|watt|consum|input|system/);
 const lm=all('(\\d{2,5}(?:[.,]\\d+)?)\\s?lm(?!\\s?\\/\\s?[wW])(?!\\s?\\/\\s?m)',5,60000,/flux|output|lumen|delivered/);
 const cct=all('(\\d{4})\\s?K\\b',1700,7000,/cct|colou?r temp|temperature/);
 const cri=all('(?:CRI|Ra|R\\s?a)\\s*(?:>|≥|>=|=|:)?\\s*(\\d{2})',60,99);
 const beam=all('(\\d{1,3}(?:[.,]\\d)?)\\s?°',3,180,/beam|optic|angle|lens|reflector/);
 const ip=all('IP\\s?(\\d{2})\\b',20,69);
 const cut=all('(?:cut[- ]?out|ceiling (?:hole|cut[- ]?out)|hole|recess(?:ing)?|installation hole|Ø|ø|⌀)\\D{0,18}?(\\d{2,3})(?:\\s?mm)?',20,400);
 const ma=all('(\\d{3,4})\\s?mA',100,2100);const wpm=all('(\\d+(?:[.,]\\d+)?)\\s?W\\s?\\/\\s?m',0.5,60);const lmpm=all('(\\d{2,5})\\s?lm\\s?\\/\\s?m',20,8000);
 const lower=(T+' '+fname).toLowerCase();let cat='Downlight';
 if(/strip|tape|flex(?:ible)? led|neon|\bcob\b.*\/m|per met(?:er|re)/.test(lower)&&(wpm.length||lmpm.length))cat='LED strip';else if(/floor lamp|floor-standing|floor standing|standard lamp/.test(lower))cat='Floor lamp';else if(/table lamp|desk lamp|table light|desk light/.test(lower))cat='Table / desk lamp';else if(/pendant|suspension|suspended/.test(lower))cat='Pendant';else if(/step|marker|stair/.test(lower))cat='Step light';else if(/in-?ground|uplight|up-light|recessed floor/.test(lower))cat='Uplight';else if(/wall (?:light|lamp|washer|mounted)|sconce/.test(lower))cat='Wall light';else if(/\bspot|adjustable|track|gimbal|tiltable/.test(lower))cat='Spotlight';else if(/linear|profile/.test(lower))cat='Linear';
 const ctrl=/rgbw|rgb/.test(lower)?'DALI DT8 RGBW':(/dt8|tunable|tunable white|\btw\b|dim to warm/.test(lower)?'DALI DT8 TW':(/dali/.test(lower)?'DALI DT6':(/triac|phase|trailing|leading/.test(lower)?'Phase':'DALI DT6')));
 const drv=/remote driver|driver (?:\d{3,4}\s?mA )?remote|remote (?:dali|driver)|external driver|driver not included|driver to be ordered separately/.test(lower)?'Remote CC driver':/integral|integrated driver|built-?in driver|driver included|on-board driver|mains|230\s?v|220-240/.test(lower)?'Integral driver':(/24\s?v ?dc|24vdc|constant voltage/.test(lower)?'Remote 24 V CV':'Remote CC driver');
 const maker=BRANDS.find(b=>T.includes(b))||'';const base=fname.replace(/\.pdf$/i,'').replace(/[_]+/g,' ').replace(/\b(?:data ?sheet|tech(?:nical)? ?(?:data|sheet)|spec(?:ification)?s?|tds)\b/ig,'').replace(/\s+/g,' ').trim();
 const firstLine=(text.split('\n').map(s=>s.trim()).find(s=>s.length>4&&s.length<80&&/[A-Za-z]/.test(s)&&s.toLowerCase()!==maker.toLowerCase()&&!/^(technical|data|datasheet|product)/i.test(s))||'');
 const ext=/ip6[5-8]|exterior|outdoor/.test(lower);
 return{cat,cand:{w:W,lm,cct,cri,beam,ip:ip.map(v=>'IP'+v),cut,ma,wpm,lmpm},t:{code:base.slice(0,40),name:firstLine.slice(0,70)||base,maker,cat:cat==='LED strip'?'Downlight':cat,area:ext?'Exterior':'Interior',w:W[0]||'',lm:lm[0]||'',cct:cct[0]||3000,cri:cri[0]||'',beam:beam[0]||'',ip:ip.length?'IP'+ip[0]:'',cut:cut[0]||'',ctrl,drv,ma:ma[0]||'',color:'#e8a33d'},strip:cat==='LED strip'?{wpm:wpm[0]||'',lmpm:lmpm[0]||'',cct:cct.length>1?cct[0]+'-'+cct[cct.length-1]+' K':(cct[0]?cct[0]+' K':''),ip:ip.length?'IP'+ip[0]:''}:null}}
function parseIES(txt){const i=txt.search(/TILT\s*=/i);if(i<0)throw new Error('not an IES file (no TILT line)');const head=txt.slice(0,i);const kw=k=>{const m=new RegExp('\\['+k+'\\]\\s*(.*)','i').exec(head);return m?m[1].trim():''};
 const after=txt.slice(i);const nl=after.indexOf('\n');let rest=after.slice(nl+1);if(/TILT\s*=\s*INCLUDE/i.test(after.slice(0,nl))){const t=rest.trim().split(/[\s,]+/);const n=+t[1];rest=t.slice(2+2*n).join(' ')}
 const v=rest.trim().split(/[\s,]+/).map(Number);let k=0;k++;const lpl=v[k++],mult=v[k++],nv=v[k++],nh=v[k++];k+=5;const bf=v[k++];k++;const watts=v[k++];
 if(!(nv>1&&nh>=1))throw new Error('could not read the angle table');const va=v.slice(k,k+nv);k+=nv;const ha=v.slice(k,k+nh);k+=nh;const rows=[];for(let h=0;h<nh;h++){rows.push(v.slice(k,k+nv).map(x=>x*(mult||1)*(bf||1)));k+=nv}
 const cd=va.map((_,j)=>rows.reduce((s,r)=>s+(r[j]||0),0)/nh);let lm=0;for(let j=1;j<va.length;j++){lm+=2*Math.PI*(cd[j]+cd[j-1])/2*(Math.cos(va[j-1]*RAD)-Math.cos(va[j]*RAD))}
 const half=cd[0]/2;let beam=0;for(let j=1;j<va.length;j++)if(cd[j]<half){beam=2*(va[j-1]+(va[j]-va[j-1])*(cd[j-1]-half)/((cd[j-1]-cd[j])||1));break}
 if(va[0]>=90)throw new Error('this IES is for an uplight (angles start at 90°); only downward photometry is supported');
 return{va,cd:cd.map(x=>Math.round(x*100)/100),lm:Math.round(lm),w:watts||0,beam:Math.round(beam*10)/10,code:kw('LUMCAT'),name:kw('LUMINAIRE'),maker:kw('MANUFAC'),nh}}
async function uploadDS(f){if(!X.CAN)return null;const safe=f.name.replace(/[^A-Za-z0-9._-]+/g,'_');const b=await X.cfg.upload(`files/${X.PID}/datasheets/${safe}`,f,{access:'private',handleUploadUrl:'/api/upload',clientPayload:X.PID,multipart:f.size>8e6});return{file:b.pathname,name:f.name}}
function dl(id,vals,unit){return vals&&vals.length>1?`<datalist id="${id}">${vals.slice(0,12).map(v=>`<option value="${esc(v)}">${esc(v)}${unit||''} (from datasheet)</option>`).join('')}</datalist>`:''}
function typeForm(t,title,note,cand){cand=cand||{};const n=(f,l,st,u)=>`<label for="tf_${f}">${l}</label><input id="tf_${f}" data-tf="${f}" type="number" step="${st}" value="${esc(t[f]??'')}"${cand[f]&&cand[f].length>1?` list="dl_${f}"`:''}>${dl('dl_'+f,cand[f],u)}`;
 return`<h2 style="margin-top:0">${esc(title)}</h2>${note?`<p class="note">${note}</p>`:''}<div class="fld" style="grid-template-columns:96px minmax(0,1fr)">
 <label for="tf_code">Code</label><input id="tf_code" data-tf="code" value="${esc(t.code||'')}"><label for="tf_name">Description</label><input id="tf_name" data-tf="name" value="${esc(t.name||'')}"><label for="tf_maker">Maker</label><input id="tf_maker" data-tf="maker" value="${esc(t.maker||'')}">
 <label for="tf_cat">Kind</label><select id="tf_cat" data-tf="cat">${opts(FXCATS,t.cat)}</select><label for="tf_area">Location</label><select id="tf_area" data-tf="area">${opts(['Interior','Exterior'],t.area)}</select>
 ${n('w','Power W','0.1',' W')}${n('lm','Lumens lm','1',' lm')}${n('cct','CCT K','100',' K')}${n('cri','CRI','1')}${n('beam','Beam °','1','°')}
 <label for="tf_ip">IP</label><input id="tf_ip" data-tf="ip" value="${esc(t.ip||'')}"${cand.ip&&cand.ip.length>1?' list="dl_ip"':''}>${dl('dl_ip',cand.ip)}
 ${n('cut','Cut-out Ø mm','1',' mm')}<label for="tf_ctrl">Control</label><select id="tf_ctrl" data-tf="ctrl">${opts(FCTRL,t.ctrl)}</select><label for="tf_drv">Driver</label><select id="tf_drv" data-tf="drv">${opts(DRV,t.drv)}</select><label for="tf_drvMaker">Driver make</label><input id="tf_drvMaker" data-tf="drvMaker" value="${esc(t.drvMaker||'')}" placeholder="e.g. LTECH, Mean Well, Tridonic"><label for="tf_drvPart">Driver part no.</label><input id="tf_drvPart" data-tf="drvPart" value="${esc(t.drvPart||'')}">
 ${n('ma','Drive mA','50',' mA')}<label for="tf_h0">Fixed height m</label><input id="tf_h0" data-tf="h0" type="number" step="0.05" value="${esc(t.h0||'')}" placeholder="ceiling"><label for="tf_color">Colour</label><input id="tf_color" data-tf="color" type="color" value="${esc(t.color||'#e8a33d')}"></div>
 <div class="row2"><button value="ok" class="pri">Save</button><button value="cancel">Cancel</button></div>`}
function readForm(t){document.querySelectorAll('#dlgF [data-tf]').forEach(i=>{const f=i.dataset.tf;let v=i.value;if(i.type==='number')v=v===''?'':+v;t[f]=v});if(t.h0==='')delete t.h0;return t}
function newId(){let n=1;while(S().fxTypes.some(t=>t.id==='F'+n))n++;return'F'+n}
async function importDatasheets(files){const st=$('#dsMsg');for(const f of files){try{if(!/\.pdf$/i.test(f.name))throw new Error('choose a PDF datasheet');st.textContent='Reading '+f.name+'…';const buf=await f.arrayBuffer();const txt=await pdfText(buf.slice(0));const P=parseDS(txt,f.name);
   st.textContent='Uploading '+f.name+'…';let ds=null;try{ds=await uploadDS(f)}catch(e){st.textContent='Datasheet not stored ('+e.message+'); values still read.'}
   if(P.strip){await new Promise(res=>X.dialog(`<h2 style="margin-top:0">LED strip found in ${esc(f.name)}</h2><p class="note">This datasheet looks like an LED strip. Check the values; it will be added to the LED strip types.</p><div class="fld"><label>Code</label><input id="sx_code" value="${esc(P.t.code)}"><label>Description</label><input id="sx_name" value="${esc(P.t.name)}"><label>W/m</label><input id="sx_wpm" type="number" step="0.1" value="${esc(P.strip.wpm)}"><label>lm/m</label><input id="sx_lmpm" type="number" step="10" value="${esc(P.strip.lmpm)}"><label>CCT</label><input id="sx_cct" value="${esc(P.strip.cct)}"><label>IP</label><input id="sx_ip" value="${esc(P.strip.ip)}"><label>Location</label><select id="sx_area">${opts(['Interior','Exterior'],P.t.area)}</select></div><div class="row2"><button value="ok" class="pri">Add strip type</button><button value="fx">Add as fixture instead</button><button value="cancel">Cancel</button></div>`,v=>{
     if(v==='ok'){X.change(()=>{let n=1;while(S().types.some(t=>t.id==='T'+n))n++;S().types.push({id:'T'+n,code:$('#sx_code').value,name:$('#sx_name').value,area:$('#sx_area').value,wpm:+$('#sx_wpm').value||10,lmpm:+$('#sx_lmpm').value||'',ip:$('#sx_ip').value,cct:$('#sx_cct').value,color:'#b0418d',ctrl:/-/.test($('#sx_cct').value)?'Tunable':'Single',v:24,maxRun:5,ds})});res()}
     else if(v==='fx'){P.strip=null;res(addFromParse(P,f,ds))}else res()}));continue}
   await addFromParse(P,f,ds)}catch(e){st.textContent='Could not read '+f.name+': '+(e.message||e)}}
 if(st&&/Reading|Uploading/.test(st.textContent))st.textContent=''}
function addFromParse(P,f,ds){return new Promise(res=>{const t={id:newId(),...P.t,ds};X.dialog(typeForm(t,'New fixture from '+f.name,'Values read from the datasheet. Fields with several values found show them as suggestions; pick the variant you are specifying.',P.cand),v=>{
 if(v==='ok'){readForm(t);X.change(()=>S().fxTypes.push(t));lastFx=t.id;const st=$('#dsMsg');if(st)st.textContent=`${t.code} added to the library.`}res()})})}
async function importIES(file,target){try{const txt=await file.text();const I=parseIES(txt);const ies={va:I.va,cd:I.cd,lm:I.lm,beam:I.beam,w:I.w,name:file.name};
  if(target){X.change(()=>{target.ies=ies;if(!target.lm)target.lm=I.lm;if(!target.beam)target.beam=I.beam;if(!target.w&&I.w)target.w=I.w});X.toast(`Photometry from ${file.name} attached to ${target.code}: ${fmt(I.lm,0)} lm, ${fmt(I.beam,0)}° beam.`);return}
  const t={id:newId(),code:(I.code||file.name.replace(/\.ies$/i,'')).slice(0,40),name:(I.name||'Fixture from IES').slice(0,70),maker:I.maker,cat:/floor lamp|floor.standing/i.test(I.name)?'Floor lamp':/table lamp|desk lamp/i.test(I.name)?'Table / desk lamp':/spot|adjustable|track/i.test(I.name)?'Spotlight':(/wall/i.test(I.name)?'Wall light':(/pendant/i.test(I.name)?'Pendant':(/step|marker/i.test(I.name)?'Step light':(/down|recess/i.test(I.name)||I.beam>=30?'Downlight':'Spotlight')))),area:'Interior',w:I.w||'',lm:I.lm,cct:3000,cri:'',beam:I.beam,ip:'',cut:'',ctrl:'DALI DT6',drv:'Remote CC driver',ma:'',color:'#e8a33d',ies};
  X.dialog(typeForm(t,'New fixture from '+file.name,`Photometry read from the IES file: ${fmt(I.lm,0)} lm, ${fmt(I.beam,0)}° beam${I.nh>1?', '+I.nh+' planes averaged':''}. Add the rest from the datasheet.`),v=>{if(v==='ok'){readForm(t);X.change(()=>S().fxTypes.push(t));lastFx=t.id}})}
 catch(e){X.toast('Could not read '+file.name+': '+(e.message||e))}}

/* ---------- panes ---------- */
function fxSym(t){return`<svg class="sym" viewBox="0 0 34 34" aria-hidden="true">${symSVG(t.cat,17,17,12,esc(t.color||'#888'),false,[0,1])}</svg>`}
function typeShow(t){return(tyCat==='All'||tyCat==='Fixtures'||tyCat===t.cat)&&(tyLoc==='All'||t.area===tyLoc)&&(!tyQ||(t.code+' '+t.name+' '+(t.maker||'')).toLowerCase().includes(tyQ.toLowerCase()))}
HK.stripShow=t=>(tyCat==='All'||tyCat==='LED strip')&&(tyLoc==='All'||t.area===tyLoc)&&(!tyQ||(t.code+' '+t.name).toLowerCase().includes(tyQ.toLowerCase()));
const STRIP_PRESETS=[{code:'WET-NEON-RGBW',name:'RGBW neon flex 24 V, IP68 sauna / steam rated',area:'Interior',wpm:14.4,lmpm:420,ip:'IP68',cct:'RGB + 3000 K',color:'#c2255c',ctrl:'RGBW',v:24,maxRun:5},
 {code:'EXT-NEON-RGBW',name:'RGBW neon flex 24 V IP67',area:'Exterior',wpm:14.4,lmpm:420,ip:'IP67',cct:'RGB + 3000 K',color:'#e64980',ctrl:'RGBW',v:24,maxRun:5},
 {code:'INT-COB-RGBW',name:'COB RGBW 24 V',area:'Interior',wpm:15,lmpm:900,ip:'IP20',cct:'RGB + 3000 K',color:'#ae3ec9',ctrl:'RGBW',v:24,maxRun:5},
 {code:'WET-NEON-3000',name:'Neon flex 3000 K 24 V, IP68 sauna / steam rated',area:'Interior',wpm:10,lmpm:520,ip:'IP68',cct:'3000 K',color:'#f08c00',ctrl:'Single',v:24,maxRun:5}];
function paneTypesFx(){ensure();const el=$('#p-types');const head=$('#tyHead'),box=$('#tyFx');if(!head||!box)return;
 {const ae=$('#tAddE');if(ae&&X.CAN&&!$('#tPre')){ae.insertAdjacentHTML('afterend',`<select id="tPre" aria-label="Add a preset LED type" style="flex:1"><option value="">Add from presets…</option>${STRIP_PRESETS.map((p,i)=>`<option value="${i}">${esc(p.code)} · ${esc(p.name)}</option>`).join('')}</select>`);
  $('#tPre').onchange=e=>{const pr=STRIP_PRESETS[+e.target.value];if(!pr)return;X.change(()=>{let n=1;while(S().types.some(t=>t.id==='T'+n))n++;S().types.push(Object.assign({},pr,{id:'T'+n,code:S().types.some(t=>t.code===pr.code)?pr.code+'-'+n:pr.code}))});X.toast(pr.code+' added to the LED types. Pick it as the LED type before drawing.')}}}
 const cats=['All','LED strip','Fixtures',...FXCATS];const cnt=c=>c==='All'?S().types.length+S().fxTypes.length:(c==='LED strip'?S().types.length:c==='Fixtures'?S().fxTypes.length:S().fxTypes.filter(t=>t.cat===c).length);
 head.innerHTML=`<h2 style="margin-top:0">Light types</h2><p class="note">LED strips and light fixtures in one library. Filter by kind, location or text.</p><div class="chips" role="group" aria-label="Kind">${cats.filter(c=>c==='All'||c==='LED strip'||c==='Fixtures'||cnt(c)).map(c=>`<button data-tc="${esc(c)}" class="${tyCat===c?'on':''}">${esc(c)} <span class="sub">${cnt(c)}</span></button>`).join('')}</div>
 <div class="fld" style="grid-template-columns:70px minmax(0,1fr)"><label for="tyLoc">Location</label><select id="tyLoc">${opts(['All','Interior','Exterior'],tyLoc)}</select><label for="tyQ">Search</label><input id="tyQ" value="${esc(tyQ)}" placeholder="code, name or maker"></div>`;
 const stripOn=tyCat==='All'||tyCat==='LED strip';let hide=false;for(const c of [...el.children]){if(c.id==='tyHead'){hide=true;continue}if(c.id==='tyFx')break;if(hide)c.hidden=!stripOn}
 const list=S().fxTypes.filter(typeShow);const fxOnly=tyCat!=='LED strip';
 box.innerHTML=!fxOnly?'':`<h2>Light fixtures</h2>${X.CAN?`<p class="note">Upload a manufacturer's PDF datasheet: the app reads power, lumens, CCT, CRI, beam, IP and cut-out for you to check, and keeps the datasheet with the type. Add an .ies file for the exact light distribution.</p>
 <div class="row2"><label class="drop" style="flex:1;min-height:56px;margin:0"><input type="file" id="dsFile" multiple accept="application/pdf,.pdf"><span>Import datasheet (PDF)</span></label><label class="drop" style="flex:1;min-height:56px;margin:0"><input type="file" id="iesFile" accept=".ies,.IES"><span>Import .ies file</span></label></div>
 <div class="row2"><button id="fxAdd">Add fixture type by hand</button></div><p class="note" id="dsMsg"></p>`:''}
 ${list.length?list.map(t=>{const n=S().fx.filter(f=>f.type===t.id).length;const eff=t.w&&t.lm?fmt(t.lm/t.w,0)+' lm/W':'';return`<div class="fxc${t.id===lastFx?' cur':''}">${fxSym(t)}<div><b>${esc(t.code)}</b> <span class="pill">${esc(t.cat)}</span> <span class="pill">${esc(t.area)}</span><div>${esc(t.name)}</div><div class="meta">${esc(t.maker||'Maker not set')} · ${n} placed</div></div>
  <div class="kv" style="grid-column:1/-1"><span><b>${fmt(+t.w||0,1)}</b> W</span><span><b>${fmt(+t.lm||0,0)}</b> lm</span>${eff?`<span>${eff}</span>`:''}<span><b>${esc(cctOf(t))}</b> K</span>${t.cri?`<span>CRI ${esc(t.cri)}</span>`:''}<span>${esc(t.beam||'—')}° beam</span>${t.ip?`<span>${esc(t.ip)}</span>`:''}${+t.cut?`<span>Ø${esc(t.cut)} mm cut-out</span>`:''}<span>${esc(t.ctrl)}</span><span>${esc(t.drv)}${+t.ma?' '+esc(t.ma)+' mA':''}</span>${t.ies?`<span class="ok">IES ✓</span>`:''}</div>
  <div class="row2">${X.CAN?`<button data-place="${esc(t.id)}" class="pri">Place</button><button data-edit="${esc(t.id)}">Edit</button>`:''}${t.ds?`<button data-ds="${esc(t.id)}">Datasheet</button>`:''}${X.CAN?`<label class="note" style="display:flex;align-items:center;gap:4px;cursor:pointer;border:1px solid var(--line);border-radius:6px;padding:0 8px;min-height:36px">${t.ies?'Replace IES':'Add IES'}<input type="file" data-ies="${esc(t.id)}" accept=".ies,.IES" style="display:none"></label><button data-fdel="${esc(t.id)}">${n?'In use':'Delete'}</button>`:''}</div></div>`}).join(''):'<div class="empty">No fixture types match this filter.</div>'}`;
 head.querySelectorAll('[data-tc]').forEach(b=>b.onclick=()=>{tyCat=b.dataset.tc;X.panel()});$('#tyLoc').onchange=e=>{tyLoc=e.target.value;X.panel()};
 $('#tyQ').oninput=e=>{tyQ=e.target.value;clearTimeout(paneTypesFx.t);paneTypesFx.t=setTimeout(()=>{const p=e.target.selectionStart;X.panel();const q=$('#tyQ');q.focus();q.setSelectionRange(p,p)},250)};
 if($('#dsFile'))$('#dsFile').onchange=e=>{const fs=[...e.target.files];e.target.value='';importDatasheets(fs)};
 if($('#iesFile'))$('#iesFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)importIES(f,null)};
 if($('#fxAdd'))$('#fxAdd').onclick=()=>{const t={id:newId(),code:'NEW-'+(S().fxTypes.length+1),name:'',maker:'',cat:tyCat!=='All'&&tyCat!=='LED strip'?tyCat:'Downlight',area:tyLoc==='Exterior'?'Exterior':'Interior',w:7,lm:600,cct:3000,cri:90,beam:36,ip:'IP20',cut:'',ctrl:'DALI DT6',drv:'Remote CC driver',ma:350,color:'#e8a33d'};X.dialog(typeForm(t,'New fixture type'),v=>{if(v==='ok'){readForm(t);X.change(()=>S().fxTypes.push(t));lastFx=t.id}})};
 box.querySelectorAll('[data-place]').forEach(b=>b.onclick=()=>{lastFx=b.dataset.place;X.setTool('fix');X.toast('Tap the plan to place '+ftype(lastFx).code)});
 box.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const t=ftype(b.dataset.edit);const c=JSON.parse(JSON.stringify(t));X.dialog(typeForm(c,'Edit '+t.code),v=>{if(v==='ok'){readForm(c);X.change(()=>Object.assign(ftype(c.id),c))}})});
 box.querySelectorAll('[data-ds]').forEach(b=>b.onclick=()=>{const t=ftype(b.dataset.ds);window.open('/api/files/'+t.ds.file,'_blank')});
 box.querySelectorAll('[data-ies]').forEach(i=>i.onchange=()=>{const f=i.files[0];if(f)importIES(f,ftype(i.dataset.ies))});
 box.querySelectorAll('[data-fdel]').forEach(b=>b.onclick=()=>{const id=b.dataset.fdel;if(S().fx.some(f=>f.type===id))return;X.change(()=>{S().fxTypes=S().fxTypes.filter(t=>t.id!==id)})})}
function fxTypeOpts(v){return S().fxTypes.map(t=>`<option value="${esc(t.id)}"${t.id===v?' selected':''}>${esc(t.code)} · ${esc(t.cat)} · ${esc(t.area)}</option>`).join('')}
function paneFx(){ensure();const el=$('#p-fx');const si=cur();const f=S().fx.find(x=>x.id===selFx);const r=S().rooms.find(x=>x.id===selRoom);const dis=X.CAN?'':' disabled';
 if(f){const t=ftype(f.type)||{};const rm=roomAt(f.sheet,[f.x,f.y]);const m=mppS(f.sheet);
  el.innerHTML=`<div class="sub">${esc(t.cat||'')} · ${esc((X.META.sheets[f.sheet]||{}).label||'')}</div><div class="big">${esc(f.ref)}</div><div class="sub">${esc(t.code)} · ${fmt(+t.w||0,1)} W · ${fmt(+t.lm||0,0)} lm · ${esc(cctOf(t))} K · ${esc(t.beam)}°${rm?' · in '+esc(rm.name):''}</div>
  <div class="fld"><label for="ffRef">Ref</label><input id="ffRef" value="${esc(f.ref)}"${dis}><label for="ffType">Type</label><select id="ffType"${dis}>${fxTypeOpts(f.type)}</select>
  <label for="ffH">Mounting height m</label><input id="ffH" type="number" step="0.05" min="0" value="${esc(f.h??'')}" placeholder="auto ${fmt(autoH(f),2)}"${dis}>
  <label for="ffTilt">Tilt ° from down</label><input id="ffTilt" type="number" step="5" min="0" max="90" value="${esc(f.tilt||0)}"${dis}><label for="ffRot">Aim direction °</label><input id="ffRot" type="number" step="15" value="${esc(f.rot||0)}"${dis}>
  <label for="ffX">X m</label><input id="ffX" type="number" step="0.01" value="${(f.x*m).toFixed(3)}"${dis}><label for="ffY">Y m</label><input id="ffY" type="number" step="0.01" value="${(f.y*m).toFixed(3)}"${dis}>
  <label for="ffCir">Circuit</label>${cirSelect(f,'ffCir',!X.CAN)}<label for="ffNote">Notes</label><textarea id="ffNote"${dis}>${esc(f.note||'')}</textarea></div>
  <p class="note">Height is measured from the finished floor. Leave it blank to follow the room's ceiling (${fmt(ceilAt(f.sheet,[f.x,f.y]),2)} m here). Aim direction: 0° points up the drawing, 90° to the right. Tilt only matters for spots and step lights.</p>
  <div class="row2">${X.CAN?'<button id="ffDup">Duplicate</button><button id="ffDel">Delete</button>':''}<button id="ff3d">View in 3D</button><button id="ffDone">Done</button></div>`;
  const up=(id,fn)=>{const e=$('#'+id);if(e)e.onchange=()=>X.change(()=>fn(e.value))};
  up('ffRef',v=>f.ref=v);up('ffType',v=>f.type=v);up('ffH',v=>f.h=v===''?null:+v);up('ffTilt',v=>f.tilt=+v||0);up('ffRot',v=>f.rot=+v||0);up('ffX',v=>f.x=+v/m);up('ffY',v=>f.y=+v/m);cirBind(f,'ffCir');up('ffNote',v=>f.note=v);
  if($('#ffDup'))$('#ffDup').onclick=()=>{const t2=ftype(f.type);const c={...JSON.parse(JSON.stringify(f)),id:'X'+S().nextFx,ref:nextRef(t2),x:f.x+0.6/m};X.change(()=>{S().nextFx++;S().fx.push(c);selFx=c.id})};
  if($('#ffDel'))$('#ffDel').onclick=()=>X.change(()=>{S().fx=S().fx.filter(x=>x.id!==f.id);selFx=null});$('#ff3d').onclick=()=>open3D();$('#ffDone').onclick=()=>{selFx=null;X.draw();X.panel()};return}
 if(r){const L=sheetLux(r.sheet);const st=L.rooms[r.id];const m=mppS(r.sheet);const rs=x=>REFL.map(([v,l])=>`<option value="${v}"${Math.abs(v-(+x))<.001?' selected':''}>${l}</option>`).join('');
  const pass=st&&r.target?st.avg>=+r.target*0.95:null;
  el.innerHTML=`<div class="sub">Room · ${esc((X.META.sheets[r.sheet]||{}).label||'')}</div><div class="big">${st?fmt(st.avg,0)+' lx':'—'}</div><div class="sub">${st?`average at ${fmt(+r.wp||0,2)} m · min ${fmt(st.min,0)} · max ${fmt(st.max,0)} · U0 ${fmt(st.u0,2)} · ${fmt(st.A,1)} m² · ${st.n} fixtures · ${fmt(st.wpm2,1)} W/m²`:''}</div>
  ${pass!==null?`<p class="${pass?'ok':'bad'}" style="margin:6px 0;font-weight:600">${pass?'Meets':'Below'} the ${esc(r.target)} lx target</p>`:''}
  <div class="fld"><label for="rmN">Name</label><input id="rmN" value="${esc(r.name)}"${dis}><label for="rmD">Deck</label><select id="rmD"${dis}>${opts(['',...X.DECKS],r.deck||'')}</select>
  <label for="rmC">Ceiling height m</label><input id="rmC" type="number" step="0.05" min="1" value="${esc(r.ceil)}"${dis}><label for="rmT">Target lux</label><input id="rmT" type="number" step="10" min="0" value="${esc(r.target||'')}"${dis}>
  <label for="rmW">Work plane m</label><input id="rmW" type="number" step="0.05" min="0" value="${esc(r.wp??0.8)}"${dis}>
  <label for="rmRC">Ceiling finish</label><select id="rmRC"${dis}>${rs(r.rc)}</select><label for="rmRW">Wall finish</label><select id="rmRW"${dis}>${rs(r.rw)}</select><label for="rmRF">Floor finish</label><select id="rmRF"${dis}>${rs(r.rf)}</select></div>
  <p class="note">Lux is calculated point by point from every fixture and LED strip in the room (photometry from the IES file, or from lumens and beam angle), plus reflected light from the finishes, times the maintenance factor set under Lux &amp; 3D.</p>
  ${X.CAN?`<h2>Fill room with fixtures</h2><div class="fld"><label for="flT">Fixture</label><select id="flT">${fxTypeOpts(lastFx||(S().fxTypes[0]||{}).id)}</select><label for="flL">Target lux</label><input id="flL" type="number" step="10" value="${esc(r.target||200)}"><label for="flR">Replace</label><label class="ck"><input type="checkbox" id="flRep" checked> fixtures of this type already in the room</label></div><div class="row2"><button class="pri" id="flGo">Fill room</button></div><p class="note" id="flMsg"></p>`:''}
  <div class="row2"><button id="rm3d">Open in 3D</button>${X.CAN?'<button id="rmDel">Delete room</button>':''}<button id="rmDone">Done</button></div>`;
  const up=(id,fn)=>{const e=$('#'+id);if(e)e.onchange=()=>X.change(()=>fn(e.value))};up('rmN',v=>{const old=r.name;v=v.trim()||old;r.name=v;if(old&&old!==v){for(const L of X.S.lines)if(L.sheet===r.sheet&&L.room===old)L.room=v;for(const f of S().fx)if(f.room===old&&f.sheet===r.sheet)f.room=v;for(const c of S().circuits)if(c.sheet===r.sheet&&c.area===old)c.area=v;X.toast(`Room renamed to ${v}: its LED lines, fixtures, circuits and schematics now use the new name.`)}});up('rmD',v=>r.deck=v);up('rmC',v=>r.ceil=+v||2.4);up('rmT',v=>r.target=+v||0);up('rmW',v=>r.wp=+v||0);up('rmRC',v=>r.rc=+v);up('rmRW',v=>r.rw=+v);up('rmRF',v=>r.rf=+v);
  if($('#flGo'))$('#flGo').onclick=()=>fillRoom(r,$('#flT').value,+$('#flL').value||200,$('#flRep').checked);
  $('#rm3d').onclick=()=>open3D(r.id);if($('#rmDel'))$('#rmDel').onclick=()=>X.change(()=>{S().rooms=S().rooms.filter(x=>x.id!==r.id);selRoom=null});$('#rmDone').onclick=()=>{selRoom=null;X.draw();X.panel()};return}
 const fl=fxOn(si),rl=roomsOn(si);
 el.innerHTML=`<h2 style="margin-top:0">Next fixture</h2><p class="note">Choose <b>Place fixture</b> (D) and tap the plan. With <b>Select</b> (V), tap a fixture to edit it or drag it to move it.</p>
 <div class="fld"><label for="nxT">Fixture type</label><select id="nxT"${dis}>${fxTypeOpts(lastFx||(S().fxTypes[0]||{}).id)}</select><label for="nxC">Ceiling here m</label><input id="nxC" type="number" step="0.05" min="1" value="${esc(S().ceil[si]||2.4)}"${dis}></div>
 <p class="note">Ceiling here: the default ceiling height on this sheet, used where no room is drawn. Draw rooms with <b>Draw room</b> (R) to give each space its own ceiling height, finishes and lux target.</p>
 <div class="row2">${X.CAN?'<button id="nxPlace" class="pri">Place fixtures</button><button id="nxRoom">Draw a room</button>':''}</div>
 <h2>Rooms on this sheet (${rl.length})</h2>${rl.length?`<table><thead><tr><th>Room</th><th class="n">Ceiling</th><th class="n">m²</th><th class="n">Avg lx</th><th class="n">Target</th></tr></thead><tbody>${rl.map(r=>{const st=sheetLux(si).rooms[r.id];return`<tr class="pick" data-rm="${esc(r.id)}"><td>${esc(r.name)}</td><td class="n">${fmt(+r.ceil||2.4,2)}</td><td class="n">${st?fmt(st.A,1):''}</td><td class="n${st&&r.target?(st.avg>=r.target*.95?' ok':' bad'):''}">${st?fmt(st.avg,0):''}</td><td class="n">${esc(r.target||'')}</td></tr>`}).join('')}</tbody></table>`:'<div class="empty">No rooms yet.</div>'}
 <h2>Fixtures on this sheet (${fl.length})</h2>${fl.length?`<div class="scroll"><table><thead><tr><th></th><th>Ref</th><th>Type</th><th>Room</th><th class="n">Height m</th></tr></thead><tbody>${fl.slice().sort((a,b)=>a.ref.localeCompare(b.ref,undefined,{numeric:true})).map(f=>{const t=ftype(f.type)||{};const rm=roomAt(si,[f.x,f.y]);return`<tr class="pick" data-fid="${esc(f.id)}"><td><span class="sw" style="background:${esc(t.color||'#888')}"></span></td><td>${esc(f.ref)}</td><td>${esc(t.code||'?')}</td><td>${esc(rm?rm.name:'')}</td><td class="n">${fmt(mountH(f),2)}${f.h==null?' <span class="sub">auto</span>':''}</td></tr>`}).join('')}</tbody></table></div>`:'<div class="empty">No fixtures on this sheet yet.</div>'}`;
 if($('#nxT'))$('#nxT').onchange=e=>{lastFx=e.target.value};if($('#nxC'))$('#nxC').onchange=e=>X.change(()=>{S().ceil[si]=+e.target.value||2.4});
 if($('#nxPlace'))$('#nxPlace').onclick=()=>{lastFx=$('#nxT').value;X.setTool('fix')};if($('#nxRoom'))$('#nxRoom').onclick=()=>X.setTool('room');
 el.querySelectorAll('[data-rm]').forEach(tr=>tr.onclick=()=>{selRoom=tr.dataset.rm;selFx=null;const r=S().rooms.find(x=>x.id===selRoom);const[x0,y0,x1,y1]=bbox(r.pts);X.zoomBox(x0,y0,x1,y1);X.panel()});
 el.querySelectorAll('[data-fid]').forEach(tr=>tr.onclick=()=>{selFx=tr.dataset.fid;selRoom=null;const f=S().fx.find(x=>x.id===selFx);const d=2/mppS(si);X.zoomBox(f.x-d,f.y-d,f.x+d,f.y+d);X.panel()})}
function fxRoom(f){if(f.room)return f.room;const r=roomAt(f.sheet,[f.x,f.y]);return r?r.name:'No room'}
function fxZone(f){const c=X.cirOf(f);if(c)return (c.area||fxRoom(f))+' | '+c.name;const t=ftype(f.type)||{};return (f.zone&&f.zone.trim())||(fxRoom(f)+' | '+(t.code||'?'))}
function fillRoom(r,typeId,target,replace){const t=ftype(typeId);if(!t){return}lastFx=typeId;const si=r.sheet,m=mppS(si);const A=polyArea(r.pts)*m*m;if(A<=0)return;
 const keep=S().fx.filter(f=>!(replace&&f.sheet===si&&f.type===typeId&&inPoly([f.x,f.y],r.pts)));const H=+r.ceil||2.4;
 const layout=N=>{const s=Math.sqrt(A/Math.max(1,N))/m;const[x0,y0,x1,y1]=bbox(r.pts);const nx=Math.max(1,Math.round((x1-x0)/s)),ny=Math.max(1,Math.round((y1-y0)/s));const sx=(x1-x0)/nx,sy=(y1-y0)/ny;const out=[];
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const p=[x0+sx*(i+.5),y0+sy*(j+.5)];if(inPoly(p,r.pts)&&edgeDist(p,r.pts)>Math.min(sx,sy)*.3)out.push(p)}return out};
 const trial=pts=>{const fl=keep.filter(f=>f.sheet===si).concat(pts.map((p,i)=>({id:'tmp'+i,sheet:si,x:p[0],y:p[1],type:typeId,h:null})));const srcs=sources(si,fl);return statsOf(grid(si,r.pts,+r.wp||0,srcs,indirect(r,srcs)))};
 let N=Math.max(1,Math.round(target*A/((+t.lm||500)*0.5*(+S().lux.mf||.8))));let pts=layout(N),st=trial(pts),best={pts,st};
 for(let it=0;it<6;it++){const ratio=target/(st.avg||1);if(Math.abs(ratio-1)<0.08&&st.avg>=target*.97)break;N=Math.max(1,Math.round(N*ratio+(ratio>1?0.5:-0.5)));pts=layout(N);if(!pts.length)break;st=trial(pts);if(Math.abs(st.avg-target)<Math.abs(best.st.avg-target)||(best.st.avg<target&&st.avg>=target))best={pts,st}}
 X.change(()=>{S().fx=keep;for(const p of best.pts){S().fx.push({id:'X'+S().nextFx++,ref:nextRef(t),sheet:si,x:p[0],y:p[1],type:typeId,h:null,tilt:0,rot:0,zone:'',note:''})}});
 const msg=$('#flMsg');if(msg)msg.textContent=`Placed ${best.pts.length} × ${t.code}: ${fmt(best.st.avg,0)} lx average (target ${target}), U0 ${fmt(best.st.u0,2)}, at ${fmt(H,2)} m ceiling.`;X.toast(`${best.pts.length} × ${t.code} placed in ${r.name}: ${fmt(best.st.avg,0)} lx average`)}
function paneLux(){ensure();const el=$('#p-lux');const L=S().lux;const dis=X.CAN?'':' disabled';const rows=[];for(const r of S().rooms){const st=sheetLux(r.sheet).rooms[r.id];rows.push({r,st})}
 el.innerHTML=`<h2 style="margin-top:0">Lux calculation</h2><div class="fld"><label for="lxMF">Maintenance factor</label><input id="lxMF" type="number" min="0.4" max="1" step="0.05" value="${esc(L.mf)}"${dis}><label for="lxWP">Work plane m (no room)</label><input id="lxWP" type="number" min="0" step="0.05" value="${esc(L.wp)}"${dis}></div>
 <p class="note">Point-by-point illuminance from every fixture (IES photometry where attached, otherwise lumens with a beam-shaped distribution) and every LED strip (its lumens per metre, mounted by category: ceiling coves face up, low-level and cabinet strips face down), plus inter-reflected light from the room finishes. Results are maintained values at each room's work plane.</p>
 <div class="row2"><button id="lxShow" class="${showLux?'on':''}">${showLux?'Hide':'Show'} lux on plan</button><button id="lx3d" class="pri">Open 3D view</button></div>
 <h2>Rooms (${rows.length})</h2>${rows.length?`<div class="scroll"><table><thead><tr><th>Room</th><th>Sheet</th><th class="n">Avg lx</th><th class="n">Min</th><th class="n">U0</th><th class="n">Target</th><th class="n">W/m²</th></tr></thead><tbody>${rows.map(({r,st})=>`<tr class="pick" data-lr="${esc(r.id)}"><td>${esc(r.name)}</td><td>${esc(((X.META.sheets[r.sheet]||{}).label||'').slice(0,26))}</td><td class="n${st&&r.target?(st.avg>=r.target*.95?' ok':' bad'):''}">${st?fmt(st.avg,0):'—'}</td><td class="n">${st?fmt(st.min,0):''}</td><td class="n">${st?fmt(st.u0,2):''}</td><td class="n">${esc(r.target||'')}</td><td class="n">${st?fmt(st.wpm2,1):''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Draw rooms with the Room tool to get lux results per room. Without rooms, the plan and 3D views still show direct light around your fixtures.</div>'}`;
 if($('#lxMF'))$('#lxMF').onchange=e=>X.change(()=>L.mf=Math.max(.3,Math.min(1,+e.target.value||.8)));if($('#lxWP'))$('#lxWP').onchange=e=>X.change(()=>L.wp=+e.target.value||0);
 $('#lxShow').onclick=()=>{toggleLux()};$('#lx3d').onclick=()=>open3D();
 el.querySelectorAll('[data-lr]').forEach(tr=>tr.onclick=async()=>{const r=S().rooms.find(x=>x.id===tr.dataset.lr);if(r.sheet!==cur())await X.openSheet(r.sheet);selRoom=r.id;selFx=null;const[x0,y0,x1,y1]=bbox(r.pts);X.zoomBox(x0,y0,x1,y1);X.tab('fx')})}
function toggleLux(){showLux=!showLux;X.toolsUI();if(showLux)$('#luxLeg').innerHTML=legendHTML();X.draw();if(X.curTab()==='lux')X.panel();if(showLux)X.toast('Lux on plan: false colour at the work plane. Draw rooms to include reflected light.')}

/* ---------- toolbar ---------- */
if($('#lyrBox'))$('#lyrBox').onclick=()=>{cirBox=!cirBox;boxChip();if(cirBox){if(X.tool!=='cir'&&X.tool!=='sel')X.setTool('sel');X.toast('Drag a box on the drawing to select lines and fixtures. Press the button again or Esc to go back to panning.')}};if($('#tCir'))$('#tCir').onclick=()=>{X.setTool(X.tool==='cir'?'sel':'cir');if(X.curTab()!=='cir')X.tab('cir');else paneCir()};$('#tFx').onclick=()=>X.setTool('fix');$('#tRoom').onclick=()=>X.setTool('room');$('#tLux').onclick=toggleLux;$('#t3d').onclick=()=>open3D();$('#tEl').onclick=()=>openEl();
if($('#dwEdit')){$('#dwEdit').onclick=()=>X.editDrawing(X.sheet);$('#dwRep').onclick=()=>X.pickReplace(X.sheet);$('#dwDel').onclick=()=>X.deleteDrawing(X.sheet);$('#dwAdd').onclick=()=>{X.tab('dw');setTimeout(()=>{const f=$('#dwFile');if(f)f.click()},60)};
 if(!X.CAN){$('#dwRep').hidden=true;$('#dwDel').hidden=true;$('#dwAdd').hidden=true;$('#dwEdit').querySelector('.mt').textContent='Drawing details'}}if($('#tReg'))$('#tReg').onclick=()=>{if(!X.CAN)return;X.change(()=>{X.S.equip={}});X.toast('Drivers re-grouped: each one now feeds the strips nearest to it. Drag a driver to its real location and the strips around it follow.')};if(!X.CAN&&$('#tReg'))$('#tReg').hidden=true;
if(!X.CAN){$('#tFx').hidden=true;$('#tRoom').hidden=true}
HK.panel=t=>{ensure();if(t==='setup')paneSetup();if(t==='cir')paneCir();if(t==='msel')paneMsel();if(t==='types')paneTypesFx();if(t==='fx')paneFx();if(t==='lux')paneLux();if(t==='el')paneEl();
 if(t==='power'){const el=$('#p-power');const n=S().fx.length;if(n){const W=S().fx.reduce((a,f)=>a+(+(ftype(f.type)||{}).w||0),0);el.insertAdjacentHTML('afterbegin',`<div class="ban">Plus ${n} light fixture${n>1?'s':''} (${fmt(W,0)} W). Their drivers, circuits and DALI addresses are under <b>Schematics</b> (step 6).</div>`)}}};

/* ---------- 3D view ---------- */
let T=null,V=null;
async function loadThree(){if(T)return T;const m=await import('/vendor/three/three.module.js');const oc=await import('/vendor/three/OrbitControls.js');T=Object.assign({},m,{Orbit:oc.OrbitControls});return T}
async function open3D(roomId){ensure();const si=cur();if(!X.META.sheets[si]||!X.page){X.toast('Open a drawing first.');return}
 if(V)close3D(true);const ov=$('#v3d');ov.hidden=false;
 ov.innerHTML=`<div class="ctl" id="c3"><h3>3D lighting view</h3><div class="sub" id="c3s">Loading the 3D engine…</div></div><button class="x" id="c3x">Close 3D</button><div class="hint3" id="c3h">Drag to orbit · right-drag or two fingers to pan · scroll or pinch to zoom · drag a light to move it</div>`;
 if(!ov.dataset.bound){['pointerdown','wheel','dblclick','contextmenu','click'].forEach(e=>ov.addEventListener(e,ev=>ev.stopPropagation()));ov.dataset.bound=1}
 $('#c3x').onclick=()=>close3D();
 try{await loadThree()}catch(e){$('#c3s').textContent='Could not load the 3D engine: '+(e.message||e);return}
 const rid=roomId||(selRoom&&S().rooms.some(r=>r.id===selRoom&&r.sheet===si)?selRoom:'');
 V={si,room:rid,mode:'render',expo:1,ev:0,cones:true,walls:true,labels:true,sel:selFx,selL:null,add:false,min:window.innerWidth<820};await build3D(true)}
function close3D(keep){if(V){if(V.ro)V.ro.disconnect();if(V.renderer){V.renderer.dispose();if(V.renderer.forceContextLoss)V.renderer.forceContextLoss()}}V=null;if(keep)return;$('#v3d').hidden=true;$('#v3d').innerHTML='';X.draw();X.panel()}
function region3D(){const si=V.si,m=mppS(si);let rooms=roomsOn(si);if(V.room)rooms=rooms.filter(r=>r.id===V.room);const pts=[];for(const r of rooms)pts.push(...r.pts);let pad=0.6/m;
 if(!pts.length){for(const f of fxOn(si))pts.push([f.x,f.y]);for(const L of S().lines)if(L.sheet===si)pts.push(...L.pts);pad=1.5/m}
 const sh=X.META.sheets[si];if(!pts.length)return{x0:0,y0:0,x1:sh.w,y1:sh.h,rooms};let[x0,y0,x1,y1]=bbox(pts);
 return{x0:Math.max(0,x0-pad),y0:Math.max(0,y0-pad),x1:Math.min(sh.w,x1+pad),y1:Math.min(sh.h,y1+pad),rooms}}
async function renderBase(R){const pg=X.page;const w=R.x1-R.x0,h=R.y1-R.y0;const k=Math.min(4,2600/Math.max(w,h));const c=document.createElement('canvas');c.width=Math.max(2,Math.round(w*k));c.height=Math.max(2,Math.round(h*k));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);
 if(pg){try{await pg.render({canvasContext:ctx,viewport:pg.getViewport({scale:k}),transform:[1,0,0,1,-R.x0*k,-R.y0*k],background:'#fff'}).promise}catch(e){}}return c}
/* physically based display: luminance = reflectance x lux / pi, fixed camera exposure
   (300 lx on a 50% surface = mid grey), ACES filmic curve, then sRGB gamma */
const evK=()=>0.18/(0.5*300/Math.PI)*Math.pow(2,(V&&V.ev)||0);
const aces=x=>Math.max(0,Math.min(1,x*(2.51*x+0.03)/(x*(2.43*x+0.59)+0.14)));
const disp=(E,rho)=>Math.pow(aces(Math.max(0,E)*rho/Math.PI*evK()),1/2.2);
const glowK=()=>Math.min(1.6,Math.max(0.15,Math.pow(2,(V&&V.ev)||0)*0.8));
function wallTex(b,mode,expo,rho){const c=document.createElement('canvas');c.width=b.nu;c.height=b.nv;const ctx=c.getContext('2d');const im=ctx.createImageData(b.nu,b.nv);const k=(rho||.5)/0.7;
 for(let i=0;i<b.nu*b.nv;i++){let r,g,bb;if(mode==='fc'){[r,g,bb]=fc(b.E[i])}else{const rh=rho||.5;r=255*disp(b.RGB[i*3]+2,rh);g=255*disp(b.RGB[i*3+1]+2,rh);bb=255*disp(b.RGB[i*3+2]+2,rh)}im.data[i*4]=r;im.data[i*4+1]=g;im.data[i*4+2]=bb;im.data[i*4+3]=255}
 ctx.putImageData(im,0,0);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}
function floorTex(){const F=V.floor,base=V.base.cv;const c=document.createElement('canvas');c.width=base.width;c.height=base.height;const ctx=c.getContext('2d');
 const lc=document.createElement('canvas');lc.width=F.gx;lc.height=F.gy;const lx=lc.getContext('2d');const im=lx.createImageData(F.gx,F.gy);
 for(let i=0;i<F.gx*F.gy;i++){let r,g,b;if(V.mode==='fc'){[r,g,b]=fc(F.E[i])}else{r=255*disp(F.RGB[i*3]+2,.6);g=255*disp(F.RGB[i*3+1]+2,.6);b=255*disp(F.RGB[i*3+2]+2,.6)}im.data[i*4]=r;im.data[i*4+1]=g;im.data[i*4+2]=b;im.data[i*4+3]=255}
 lx.putImageData(im,0,0);
 if(V.mode==='fc'){ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.globalAlpha=.85;ctx.imageSmoothingEnabled=true;ctx.drawImage(lc,0,0,c.width,c.height);ctx.globalAlpha=.45;ctx.globalCompositeOperation='multiply';ctx.drawImage(base,0,0)}
 else{ctx.drawImage(base,0,0);ctx.globalCompositeOperation='multiply';ctx.imageSmoothingEnabled=true;ctx.drawImage(lc,0,0,c.width,c.height)}
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
function textSprite(txt,col){const c=document.createElement('canvas');c.width=256;c.height=64;const x=c.getContext('2d');x.font='600 34px Geist,system-ui,sans-serif';x.fillStyle='rgba(17,18,20,.78)';const w=Math.min(250,x.measureText(txt).width+22);x.beginPath();x.roundRect?x.roundRect((256-w)/2,6,w,52,10):x.rect((256-w)/2,6,w,52);x.fill();x.fillStyle=col||'#fff';x.textAlign='center';x.textBaseline='middle';x.fillText(txt,128,33);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const s=new T.Sprite(new T.SpriteMaterial({map:t,depthTest:false,transparent:true}));s.scale.set(0.6,0.15,1);s.renderOrder=10;return s}
async function build3D(first){const si=V.si,m=mppS(si);const R=region3D();V.R=R;const wm=(R.x1-R.x0)*m,hm=(R.y1-R.y0)*m;const cx=(R.x0+R.x1)/2*m,cz=(R.y0+R.y1)/2*m;V.c=[cx,cz];const ov=$('#v3d');
 if(first){const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));renderer.outputColorSpace=T.SRGBColorSpace;ov.prepend(renderer.domElement);V.renderer=renderer;
  const cam=new T.PerspectiveCamera(50,1,0.03,800);V.cam=cam;const ctl=new T.Orbit(cam,renderer.domElement);ctl.maxPolarAngle=Math.PI*0.495;ctl.screenSpacePanning=true;ctl.addEventListener('change',()=>render3D());V.ctl=ctl;
  const D=Math.max(wm,hm,3);cam.position.set(0,D*1.05,D*0.95);ctl.target.set(0,0,0);ctl.update();V.ro=new ResizeObserver(()=>resize3D());V.ro.observe(ov);bindDrag3D();resize3D()}
 {const st=$('#c3s');if(st)st.textContent='Calculating light…';else{const h=$('#c3h');if(h)h.textContent='Calculating light…'}}await new Promise(r=>setTimeout(r,30));
 if(V.scene)V.scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){if(o.material.map)o.material.map.dispose();o.material.dispose()}});
 const scene=new T.Scene();V.scene=scene;V.k0=glowK();const srcs=sources(si);const rooms=roomsOn(si);const inds=new Map(rooms.map(r=>[r.id,indirect(r,srcs)]));const mf=+S().lux.mf||.8;const o=[0,0,0,0];
 if(!V.lev)V.lev={};const gm=new Map();for(const s2 of srcs){const key=s2.f?'fx:'+s2.f.type:'st:'+s2.strip.type;if(!gm.has(key))gm.set(key,[]);gm.get(key).push(s2)}
 const GR=[...gm.entries()].map(([key,ss])=>({key,srcs:ss,inds:new Map(rooms.map(r=>[r.id,indirect(r,ss)]))}));V.groups=GR.map(g=>{const t=g.key.startsWith('fx:')?ftype(g.key.slice(3)):X.typ(g.key.slice(3));return{key:g.key,label:t?(t.code||'?'):'?',kind:g.key.startsWith('fx:')?((t&&t.cat)||'Fixture'):'LED strip',n:new Set(g.srcs.map(q=>q.f?q.f.id:q.strip.id)).size,col:t?(t.color||'#888'):'#888'}});
 const mkBake=(N,pt)=>{const parts=GR.map(g=>{const E=new Float32Array(N),RGB=new Float32Array(N*3);for(let k=0;k<N;k++){const q=pt(k);evalPt(q[0],q[1],q[2],q[3],q[4],q[5],g.srcs,o);const ind=q[6]?g.inds.get(q[6].id):null;const ie=ind?ind.E:0;
   E[k]=(o[0]+ie)*mf;RGB[k*3]=(o[1]+ie*(ind?ind.rgb[0]:1))*mf;RGB[k*3+1]=(o[2]+ie*(ind?ind.rgb[1]:1))*mf;RGB[k*3+2]=(o[3]+ie*(ind?ind.rgb[2]:1))*mf}return{key:g.key,E,RGB}});const b={N,parts,E:new Float32Array(N),RGB:new Float32Array(N*3)};compose(b);return b};
 const bk=JSON.stringify([si,R.x0,R.y0,R.x1,R.y1]);if(!V.base||V.base.key!==bk)V.base={key:bk,cv:await renderBase(R)};
 const cell=Math.max(0.03,Math.sqrt(wm*hm/70000));const gx=Math.max(2,Math.round(wm/cell)),gy=Math.max(2,Math.round(hm/cell));const fb=mkBake(gx*gy,k=>{const i=k%gx,j=(k-i)/gx;const px=R.x0*m+(i+.5)*wm/gx,py=R.y0*m+(j+.5)*hm/gy;return[px,py,0,0,0,1,rooms.find(r=>inPoly([px/m,py/m],r.pts))||null]});
 V.floor=Object.assign(fb,{gx,gy});V.bakes=[fb];
 const floor=new T.Mesh(new T.PlaneGeometry(wm,hm),new T.MeshBasicMaterial({map:floorTex()}));floor.rotation.x=-Math.PI/2;floor.userData.floor=true;scene.add(floor);V.floorMesh=floor;
 V.walls=[];V.ceils=[];
 for(const r of R.rooms){if(r.pts.length<3)continue;const H=+r.ceil||2.4;const ind=inds.get(r.id);const P=r.pts.map(p=>[p[0]*m,p[1]*m]);
  for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length];const Lw=Math.hypot(b[0]-a[0],b[1]-a[1]);if(Lw<0.05)continue;const dx=(b[0]-a[0])/Lw,dy=(b[1]-a[1])/Lw;const mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];
   let n=[-dy,dx];if(!inPoly([(mid[0]+n[0]*0.05)/m,(mid[1]+n[1]*0.05)/m],r.pts))n=[dy,-dx];
   const th=Math.atan2(n[0],n[1]);const xa=[Math.cos(th),-Math.sin(th)];const nu=Math.max(2,Math.min(180,Math.ceil(Lw/0.05))),nv=Math.max(2,Math.min(70,Math.ceil(H/0.05)));const bake=Object.assign(mkBake(nu*nv,k=>{const ii=k%nu,j=(k-ii)/nu;const lx=(ii+.5)/nu*Lw-Lw/2,z=H-(j+.5)/nv*H;const px=mid[0]+xa[0]*lx,py=mid[1]+xa[1]*lx;return[px+n[0]*0.01,py+n[1]*0.01,z,n[0],n[1],0,r]}),{nu,nv});V.bakes.push(bake);const mesh=new T.Mesh(new T.PlaneGeometry(Lw,H),new T.MeshBasicMaterial({map:wallTex(bake,V.mode,V.expo,+r.rw||.5),side:T.FrontSide}));mesh.rotation.y=th;mesh.position.set(mid[0]-cx,H/2,mid[1]-cz);mesh.userData={bake,rho:+r.rw||.5};mesh.visible=V.walls!==false&&V.showWalls!==false;scene.add(mesh);V.walls.push(mesh)}
  const shp=new T.Shape(P.map(p=>new T.Vector2(p[0]-cx,p[1]-cz)));const cg=new T.ShapeGeometry(shp);const[bx0,bz0,bx1,bz1]=bbox(P);const bw=Math.max(.01,bx1-bx0),bh=Math.max(.01,bz1-bz0);
  const uv=cg.attributes.uv,pos=cg.attributes.position;for(let k=0;k<pos.count;k++)uv.setXY(k,(pos.getX(k)+cx-bx0)/bw,1-(pos.getY(k)+cz-bz0)/bh);uv.needsUpdate=true;
  const nu=Math.max(2,Math.min(240,Math.ceil(bw/0.035))),nv=Math.max(2,Math.min(240,Math.ceil(bh/0.035)));const cb=Object.assign(mkBake(nu*nv,k=>{const i=k%nu,j=(k-i)/nu;return[bx0+(i+.5)/nu*bw,bz0+(j+.5)/nv*bh,H-0.01,0,0,-1,r]}),{nu,nv});V.bakes.push(cb);const ceil=new T.Mesh(cg,new T.MeshBasicMaterial({map:wallTex(cb,V.mode,V.expo,+r.rc||.7),side:T.FrontSide}));
  ceil.rotation.x=Math.PI/2;ceil.position.y=H;ceil.userData={bake:cb,rho:+r.rc||.7};scene.add(ceil);V.ceils.push(ceil)}
 V.pick=[];V.lpick=[];V.hpick=[];V.fxObj=new Map();V.lObj=new Map();const inR=(x,y)=>x>=R.x0&&x<=R.x1&&y>=R.y0&&y<=R.y1;
 for(const f of fxOn(si)){if(!inR(f.x,f.y))continue;addFx3D(f)}
 for(const L of S().lines){if(L.sheet!==si||L.pts.length<2)continue;const[a0,b0,a1,b1]=bbox(L.pts);if(a1<R.x0||a0>R.x1||b1<R.y0||b0>R.y1)continue;addStrip3D(L)}
 scene.background=new T.Color(V.mode==='fc'?0x2a2c30:0x101114);applyLevels();ctl3();const hh=$('#c3h');if(hh)hh.textContent='Drag to orbit · right-drag or two fingers to pan · scroll or pinch to zoom · tap a light or LED strip to edit it';render3D()}
let GRAD=null;function grads(){if(GRAD)return GRAD;const mk=f=>{const c=document.createElement('canvas');c.width=4;c.height=128;const x=c.getContext('2d');const im=x.createImageData(4,128);for(let j=0;j<128;j++){const a=f(1-j/127);for(let i=0;i<4;i++){const k=(j*4+i)*4;im.data[k]=im.data[k+1]=im.data[k+2]=255;im.data[k+3]=Math.round(255*a)}}x.putImageData(im,0,0);const t=new T.CanvasTexture(c);return t};
 GRAD={sym:mk(v=>Math.exp(-Math.pow((v-.5)*5,2))),fall:mk(v=>Math.pow(v,2.2)*Math.exp(-(1-v)*1.5))};return GRAD}
function addStrip3D(L){const si=V.si,m=mppS(si),[cx,cz]=V.c;const lt=X.typ(L.type);const rgb=rgbK(cctOf(lt));const mx=Math.max(...rgb);const col=new T.Color(rgb[0]/mx,rgb[1]/mx,rgb[2]/mx);const sel=L.id===V.selL;
 const lmpm=(+lt.lmpm||(+lt.wpm||0)*90)*Math.max(1,+L.mult||1);const cp=new T.CurvePath();const segs=[];
 for(const pc of X.pieces(L,si)){const pts=[];if(pc.k==='A'){const n=Math.max(3,Math.ceil(Math.abs(pc.dt)*8));for(let i=0;i<=n;i++){const t0=pc.t0+pc.dt*i/n;pts.push([pc.c[0]+pc.r*Math.cos(t0),pc.c[1]+pc.r*Math.sin(t0)])}}else pts.push(pc.a,pc.b);
  for(let i=0;i<pts.length-1;i++){const m1=stripMount(L.cat,ceilAt(si,pts[i]),L),m2=stripMount(L.cat,ceilAt(si,pts[i+1]),L);const A=new T.Vector3(pts[i][0]*m-cx,m1.h,pts[i][1]*m-cz),B=new T.Vector3(pts[i+1][0]*m-cx,m2.h,pts[i+1][1]*m-cz);if(A.distanceTo(B)>1e-4){cp.add(new T.LineCurve3(A,B));segs.push([A,B,ceilAt(si,pts[i])])}}}
 if(!cp.curves.length)return;const n=Math.max(8,cp.curves.length*4);const grp=new T.Group();V.scene.add(grp);V.lObj.set(L.id,grp);
 const lk='st:'+L.type;const tube=new T.Mesh(new T.TubeGeometry(cp,n,sel?0.02:0.014,6,false),new T.MeshBasicMaterial({color:sel?0xff4f00:col}));tube.userData.lk=lk;if(!sel)tube.userData.emit=col.clone();grp.add(tube);
 const halo=new T.Mesh(new T.TubeGeometry(cp,n,0.045,8,false),new T.MeshBasicMaterial({color:col,transparent:true,opacity:Math.min(.22,.05+lmpm/4000)*glowK(),blending:T.AdditiveBlending,depthWrite:false}));halo.userData.lk=lk;grp.add(halo);
 const hit=new T.Mesh(new T.TubeGeometry(cp,n,0.09,6,false),new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.userData.lid=L.id;grp.add(hit);V.lpick.push(hit);
 if(V.cones&&lmpm>0){const G=grads();const op=Math.min(.32,Math.max(.05,lmpm/3200))*glowK();
  for(const[A,B,ceil]of segs){const dx=B.x-A.x,dz=B.z-A.z;const Ls=Math.hypot(dx,dz);if(Ls<0.02)continue;const th=Math.atan2(-dz,dx);const mid=A.clone().add(B).multiplyScalar(.5);const h=mid.y;const cat=L.cat;
   const mat=t=>new T.MeshBasicMaterial({map:t,color:col,transparent:true,opacity:op,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
   if(cat==='Ceiling'||cat==='Low level'){const w=cat==='Ceiling'?1.1:0.8;const q=new T.Mesh(new T.PlaneGeometry(Ls,w),mat(G.sym));q.rotation.order='YXZ';q.rotation.y=th;q.rotation.x=-Math.PI/2;q.position.set(mid.x,cat==='Ceiling'?Math.min(ceil-0.005,h+0.07):0.006,mid.z);grp.add(q);
    if(cat==='Low level'){const c2=new T.Mesh(new T.PlaneGeometry(Ls,Math.max(0.05,h)),mat(G.fall));c2.rotation.y=th;c2.position.set(mid.x,h/2,mid.z);grp.add(c2)}}
   else{const hc=cat==='Wall / vertical'?1.2:Math.min(h,cat==='Cabinet'?h:1.6);const c2=new T.Mesh(new T.PlaneGeometry(Ls,hc),mat(cat==='Wall / vertical'?G.sym:G.fall));c2.rotation.y=th;c2.position.set(mid.x,cat==='Wall / vertical'?h:h-hc/2,mid.z);grp.add(c2);
    const fl=new T.Mesh(new T.PlaneGeometry(Ls,0.9),mat(G.sym));fl.rotation.order='YXZ';fl.rotation.y=th;fl.rotation.x=-Math.PI/2;fl.position.set(mid.x,0.006,mid.z);fl.material.opacity=op*.6;grp.add(fl)}}}
 grp.traverse(o=>{if(o.material&&o.material.blending===T.AdditiveBlending)o.userData.lk=lk});
 if(sel&&X.CAN)L.pts.forEach((p,i)=>{const h=stripMount(L.cat,ceilAt(si,p),L).h;const s=new T.Mesh(new T.SphereGeometry(0.07,16,10),new T.MeshBasicMaterial({color:0xffffff}));s.position.set(p[0]*m-cx,h,p[1]*m-cz);s.userData={lid:L.id,vi:i};grp.add(s);V.hpick.push(s);
  const r=new T.Mesh(new T.TorusGeometry(0.075,0.014,8,24),new T.MeshBasicMaterial({color:0xff4f00}));r.rotation.x=Math.PI/2;s.add(r)});
 if(V.labels){const p=L.pts[0];const s=textSprite(L.ref,sel?'#ff8a4c':'#ffd8a8');s.position.set(p[0]*m-cx,stripMount(L.cat,ceilAt(si,p),L).h+0.16,p[1]*m-cz);grp.add(s)}}
function addFx3D(f){const si=V.si,m=mppS(si),[cx,cz]=V.c;const t=ftype(f.type);if(!t)return;const h=mountH(f);const g=new T.Group();g.position.set(f.x*m-cx,h,f.y*m-cz);
 const rgb=rgbK(cctOf(t));const mx=Math.max(...rgb);const col=new T.Color(rgb[0]/mx,rgb[1]/mx,rgb[2]/mx);const sel=f.id===V.sel;
 const lk='fx:'+t.id;const body=t.cat==='Wall light'?new T.Mesh(new T.BoxGeometry(0.12,0.22,0.06),new T.MeshBasicMaterial({color:sel?0xff4f00:col})):new T.Mesh(new T.CylinderGeometry(0.05,0.05,0.03,24),new T.MeshBasicMaterial({color:sel?0xff4f00:col}));body.userData.lk=lk;if(!sel)body.userData.emit=col.clone();g.add(body);
 const lamp=t.cat==='Floor lamp'?1:t.cat==='Table / desk lamp'?2:0;if(lamp){body.visible=false;const sh=lamp===1?[0.17,0.22,0.28]:[0.11,0.15,0.18];const shade=new T.Mesh(new T.CylinderGeometry(sh[0],sh[1],sh[2],28,1,true),new T.MeshBasicMaterial({color:sel?0xff4f00:col,side:T.DoubleSide}));shade.userData.lk=lk;if(!sel)shade.userData.emit=col.clone();g.add(shade);
  const pl=lamp===1?h:0.42;const pole=new T.Mesh(new T.CylinderGeometry(0.012,0.012,pl,8),new T.MeshBasicMaterial({color:0x2b2b2b}));pole.position.y=-pl/2-sh[2]/2;g.add(pole);const base=new T.Mesh(new T.CylinderGeometry(lamp===1?0.16:0.08,lamp===1?0.16:0.08,0.02,24),new T.MeshBasicMaterial({color:0x2b2b2b}));base.position.y=-pl-sh[2]/2;g.add(base)}
 const hit=new T.Mesh(new T.SphereGeometry(0.2,12,8),new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}));hit.userData.fid=f.id;g.add(hit);V.pick.push(hit);
 if(sel){const ring=new T.Mesh(new T.TorusGeometry(0.13,0.012,8,32),new T.MeshBasicMaterial({color:0xff4f00}));ring.rotation.x=Math.PI/2;g.add(ring)}
 if(V.cones&&!lamp){const lobes=t.cat==='Wall light'?[[0,0,1],[0,0,-1]]:[aimOf(f,t)];const beam=Math.min(120,Math.max(6,+t.beam||60));const ceil=ceilAt(si,[f.x,f.y]);
  for(const a of lobes){const dir=new T.Vector3(a[0],a[2],a[1]).normalize();const len=Math.min(8,a[2]<-0.05?h/(-a[2]):(a[2]>0.05?Math.max(0.2,(ceil-h)/a[2]):3));const rad=len*Math.tan(beam/2*RAD);
   const cone=new T.Mesh(new T.ConeGeometry(rad,len,36,1,true),new T.MeshBasicMaterial({color:col,transparent:true,opacity:Math.min(.09,.015+(+t.lm||500)/16000)*glowK(),blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
   cone.position.y=-len/2;cone.userData.lk=lk;const holder=new T.Group();holder.add(cone);holder.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),dir);g.add(holder)}}
 if(V.labels){const s=textSprite(f.ref,sel?'#ff8a4c':'#fff');s.position.y=t.cat==='Wall light'?0.25:-0.14;g.add(s)}
 g.userData.fid=f.id;V.scene.add(g);V.fxObj.set(f.id,g)}
window.__lx3d=()=>({V,T,X});
function render3D(){if(V&&V.renderer&&V.scene)V.renderer.render(V.scene,V.cam)}
function resize3D(){if(!V||!V.renderer)return;const r=$('#v3d').getBoundingClientRect();V.renderer.setSize(r.width,r.height,false);V.cam.aspect=r.width/Math.max(1,r.height);V.cam.updateProjectionMatrix();render3D()}
const lev=k=>{const v=V&&V.lev?V.lev[k]:undefined;return v==null?1:v};
function compose(b){b.E.fill(0);b.RGB.fill(0);for(const p of b.parts){const w=lev(p.key);if(!w)continue;for(let i=0;i<b.N;i++){b.E[i]+=w*p.E[i];b.RGB[i*3]+=w*p.RGB[i*3];b.RGB[i*3+1]+=w*p.RGB[i*3+1];b.RGB[i*3+2]+=w*p.RGB[i*3+2]}}}
function relight(){for(const b of V.bakes||[])compose(b);retex()}
function applyLevels(){V.scene.traverse(o=>{const m=o.material;if(!m)return;const w=o.userData.lk?lev(o.userData.lk):1;if(o.userData.emit){m.color.copy(o.userData.emit).multiplyScalar(0.12+0.88*w);return}if(m.blending!==T.AdditiveBlending)return;if(m.userData.base==null)m.userData.base=m.opacity/(V.k0||1);m.opacity=m.userData.base*glowK()*w;o.visible=w>0.001})}
function retex(){applyLevels();V.floorMesh.material.map.dispose();V.floorMesh.material.map=floorTex();V.floorMesh.material.needsUpdate=true;
 for(const w of V.walls.concat(V.ceils)){w.material.map.dispose();w.material.map=wallTex(w.userData.bake,V.mode,V.expo,w.userData.rho);w.material.needsUpdate=true}
 V.scene.background=new T.Color(V.mode==='fc'?0x2a2c30:0x101114);render3D()}
function rayAt(ev){const r=V.renderer.domElement.getBoundingClientRect();const v=new T.Vector2(((ev.clientX-r.left)/r.width)*2-1,-((ev.clientY-r.top)/r.height)*2+1);const rc=new T.Raycaster();rc.setFromCamera(v,V.cam);return rc}
function bindDrag3D(){const ov=$('#v3d');
 ov.addEventListener('pointerdown',ev=>{if(!V||ev.target!==V.renderer.domElement||ev.button===2)return;const rc=rayAt(ev);const st=[ev.clientX,ev.clientY];
  if(V.add&&X.CAN){const p=new T.Vector3();if(rc.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),p)){const m=mppS(V.si);V.ctl.enabled=false;V.addPt=[(p.x+V.c[0])/m,(p.z+V.c[1])/m]}return}
  let hit=rc.intersectObjects(V.pick,false)[0];
  if(hit){const f=S().fx.find(x=>x.id===hit.object.userData.fid);if(!f)return;V.ctl.enabled=false;V.drag={k:'fx',f,plane:new T.Plane(new T.Vector3(0,1,0),-mountH(f)),moved:false,start:st};if(X.CAN)X.snapshot();return}
  hit=rc.intersectObjects(V.hpick,false)[0];
  if(hit&&X.CAN){const L=S().lines.find(x=>x.id===hit.object.userData.lid);if(!L)return;V.ctl.enabled=false;V.drag={k:'v',L,vi:hit.object.userData.vi,obj:hit.object,plane:new T.Plane(new T.Vector3(0,1,0),-hit.object.position.y),moved:false,start:st};X.snapshot();return}
  hit=rc.intersectObjects(V.lpick,false)[0];
  if(hit){const L=S().lines.find(x=>x.id===hit.object.userData.lid);if(!L)return;V.ctl.enabled=false;const pl=new T.Plane(new T.Vector3(0,1,0),-hit.point.y);V.drag={k:'line',L,plane:pl,p0:hit.point.clone(),pts0:L.pts.map(p=>p.slice()),moved:false,start:st};if(X.CAN)X.snapshot()}},true);
 ov.addEventListener('pointermove',ev=>{const d=V&&V.drag;if(!d||!X.CAN)return;if(Math.hypot(ev.clientX-d.start[0],ev.clientY-d.start[1])<4&&!d.moved)return;const rc=rayAt(ev);const p=new T.Vector3();if(!rc.ray.intersectPlane(d.plane,p))return;
  const m=mppS(V.si);d.moved=true;
  if(d.k==='fx'){const f=d.f;f.x=(p.x+V.c[0])/m;f.y=(p.z+V.c[1])/m;const g=V.fxObj.get(f.id);if(g){g.position.x=p.x;g.position.z=p.z}}
  else if(d.k==='v'){d.L.pts[d.vi]=[(p.x+V.c[0])/m,(p.z+V.c[1])/m];d.obj.position.x=p.x;d.obj.position.z=p.z}
  else if(d.k==='line'){const ox=(p.x-d.p0.x)/m,oz=(p.z-d.p0.z)/m;d.L.pts=d.pts0.map(q=>[q[0]+ox,q[1]+oz]);const g=V.lObj.get(d.L.id);if(g)g.position.set(p.x-d.p0.x,0,p.z-d.p0.z)}
  render3D()},true);
 const up=async ev=>{if(!V)return;V.ctl.enabled=true;
  if(V.addPt){const p=V.addPt;V.addPt=null;V.add=false;const was=cur();if(was===V.si){placeFx(p);V.sel=S().fx[S().fx.length-1].id;V.selL=null;selFx=V.sel;await build3D(false)}return}
  const d=V.drag;V.drag=null;if(!d)return;if(d.t)clearTimeout(d.t);
  if(d.moved){X.setDirty();X.draw()}else if(X.CAN)X.undoPop();
  if(d.k==='fx'){V.sel=d.f.id;V.selL=null;selFx=d.f.id}else{V.selL=d.L.id;V.sel=null;selFx=null}
  await build3D(false);X.draw();X.panel()};
 ov.addEventListener('pointerup',up,true);ov.addEventListener('pointercancel',up,true)}
function ctl3(){const si=V.si;const Ls=V.selL&&S().lines.find(x=>x.id===V.selL);const rooms=roomsOn(si);const L=sheetLux(si);const f=S().fx.find(x=>x.id===V.sel);const t=f&&ftype(f.type);const dis=X.CAN?'':' disabled';
 const stats=(V.room?rooms.filter(r=>r.id===V.room):rooms).map(r=>{const st=L.rooms[r.id];return st?`<div class="stat"><b>${esc(r.name)}</b> ${fmt(st.avg,0)} lx avg · min ${fmt(st.min,0)} · max ${fmt(st.max,0)} · U0 ${fmt(st.u0,2)}${r.target?` · <span class="${st.avg>=r.target*.95?'ok':'bad'}">target ${esc(r.target)}</span>`:''}</div>`:''}).join('');
 $('#c3').classList.toggle('min',!!V.min);$('#c3').innerHTML=`<div class="hd"><h3>3D lighting view</h3><button id="c3min">${V.min?'Show panel':'Hide'}</button></div><div class="sub">${esc((X.META.sheets[si]||{}).label||'')} · ${fxOn(si).length} fixtures</div>
 ${rooms.length?`<div class="fld"><label for="c3r">Show</label><select id="c3r"><option value="">All rooms on this sheet</option>${rooms.map(r=>`<option value="${esc(r.id)}"${r.id===V.room?' selected':''}>${esc(r.name)}</option>`).join('')}</select></div>`:'<div class="note">No rooms drawn: showing the floor around your lights. Draw rooms to get walls, ceilings and reflected light.</div>'}
 <div class="row2"><button data-m="render" class="${V.mode==='render'?'on':''}">Rendered</button><button data-m="fc" class="${V.mode==='fc'?'on':''}">False colour lux</button></div>
 ${V.mode==='render'?`<label>Exposure <input type="range" id="c3e" min="-4" max="3" step="0.25" value="${V.ev||0}"><span id="c3ev" style="min-width:44px;text-align:right;font-variant-numeric:tabular-nums">${(V.ev>0?"+":"")+(V.ev||0)} EV</span></label><div class="note" style="margin-top:-2px">0 EV = a camera set for 300 lx. Lower to see dim scenes as the eye would at night.</div><label style="display:none"></label>`:`<div class="luxleg" style="position:static;background:none;color:inherit;padding:0">${legendHTML()}</div>`}
 <label class="ck"><input type="checkbox" id="c3c"${V.cones?' checked':''}> Light beams</label><label class="ck"><input type="checkbox" id="c3w"${V.showWalls!==false?' checked':''}> Walls and ceilings</label><label class="ck"><input type="checkbox" id="c3l"${V.labels?' checked':''}> Labels</label>
 <h3 style="margin-top:6px">Lights in this view</h3>${(V.groups||[]).length?`<div class="row2" style="margin:0"><button id="c3all" class="sm">All on</button><button id="c3none" class="sm">All off</button></div>${V.groups.map(g=>{const l=lev(g.key);return`<div class="lvl" style="display:grid;grid-template-columns:auto 1fr auto;gap:2px 8px;align-items:center;margin:2px 0"><label class="ck" style="margin:0"><input type="checkbox" data-lon="${esc(g.key)}"${l>0?' checked':''}><span class="sw" style="background:${esc(g.col)}"></span></label><div style="min-width:0"><b>${esc(g.label)}</b> <span class="sub">${esc(g.kind)}${g.n?' · '+g.n:''}</span></div><span class="sub" data-lpct="${esc(g.key)}" style="font-variant-numeric:tabular-nums">${Math.round(l*100)}%</span><input type="range" data-lv="${esc(g.key)}" min="0" max="100" step="1" value="${Math.round(l*100)}" style="grid-column:1/-1;min-height:20px"></div>`}).join('')}<div class="note">Scene preview only: room lux results stay at full output.</div>`:'<div class="note">No lights on this sheet yet.</div>'}
 ${stats}
 ${f&&t?`<h3 style="margin-top:6px">${esc(f.ref)} · ${esc(t.code)}</h3><div class="sub">${esc(t.cat)} · ${fmt(+t.w||0,1)} W · ${fmt(+t.lm||0,0)} lm · ${esc(cctOf(t))} K · ${esc(t.beam)}°</div>
  <div class="fld"><label for="c3h_">Height m</label><input id="c3h_" type="number" step="0.05" min="0" value="${esc(f.h??'')}" placeholder="auto ${fmt(autoH(f),2)}"${dis}><label for="c3t">Tilt °</label><input id="c3t" type="number" step="5" min="0" max="90" value="${esc(f.tilt||0)}"${dis}><label for="c3o">Aim °</label><input id="c3o" type="number" step="15" value="${esc(f.rot||0)}"${dis}><label for="c3ty">Type</label><select id="c3ty"${dis}>${fxTypeOpts(f.type)}</select></div>
  <div class="row2">${X.CAN?'<button id="c3auto">Height to ceiling</button><button id="c3del">Delete</button>':''}<button id="c3ds">Deselect</button></div>`:''}
 ${Ls?`<h3 style="margin-top:6px">${esc(Ls.ref)} · LED strip</h3><div class="sub">${esc(X.typ(Ls.type).code||'')} · ${fmt(X.lineLen(Ls),2)} m · ${esc(Ls.cat)} · ${fmt(stripMount(Ls.cat,ceilAt(si,Ls.pts[0]),Ls).h,2)} m high</div>
  <div class="fld"><label for="c3lt">Model</label><select id="c3lt"${dis}>${S().types.map(t=>`<option value="${esc(t.id)}"${t.id===Ls.type?' selected':''}>${esc(t.code)} · ${esc(t.name||'')}</option>`).join('')}</select><label for="c3lc">Mounting</label><select id="c3lc"${dis}>${opts(X.CATS,Ls.cat)}</select>
  <label for="c3lh">Height m</label><input id="c3lh" type="number" step="0.05" min="0" value="${esc(Ls.h3??'')}" placeholder="auto ${fmt(stripMount(Ls.cat,ceilAt(si,Ls.pts[0])).h,2)}"${dis}><label for="c3lm">Runs side by side</label><input id="c3lm" type="number" step="1" min="1" value="${esc(Ls.mult||1)}"${dis}></div>
  ${X.CAN?'<div class="note">Drag the white points to reshape the strip, or drag the strip itself to move it.</div>':''}<div class="row2">${X.CAN?'<button id="c3ldel">Delete strip</button>':''}<button id="c3lds">Deselect</button></div>`:''}
 <div class="row2">${X.CAN?`<button id="c3add" class="${V.add?'on':''}">${V.add?'Tap the floor…':'Add light'}</button>`:''}<button id="c3img">Save image</button><button id="c3re">Recalculate</button></div>
 <div class="note">Rendered: each light in its own colour temperature and beam, with reflected light from the room finishes. Brightness follows the calculated lux; exposure only changes the display.</div>`;
 const q=s=>$('#c3 '+s);
 q('#c3min').onclick=()=>{V.min=!V.min;ctl3()};
 if(q('#c3r'))q('#c3r').onchange=async e=>{V.room=e.target.value;V.base=null;await build3D(false)};
 $('#c3').querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{V.mode=b.dataset.m;retex();ctl3()});
 if(q('#c3e'))q('#c3e').oninput=e=>{V.ev=+e.target.value;const t=$('#c3ev');if(t)t.textContent=(V.ev>0?'+':'')+V.ev+' EV';clearTimeout(V.et);V.et=setTimeout(retex,60)};
 q('#c3c').onchange=async e=>{V.cones=e.target.checked;await build3D(false)};q('#c3l').onchange=async e=>{V.labels=e.target.checked;await build3D(false)};
 q('#c3w').onchange=e=>{V.showWalls=e.target.checked;for(const w of V.walls)w.visible=V.showWalls;for(const c of V.ceils)c.visible=V.showWalls;render3D()};
 for(const w of V.walls)w.visible=V.showWalls!==false;for(const c of V.ceils)c.visible=V.showWalls!==false;
 const upd=async fn=>{X.change(fn);await build3D(false)};
 if(f&&X.CAN){q('#c3h_').onchange=e=>upd(()=>{f.h=e.target.value===''?null:+e.target.value});q('#c3t').onchange=e=>upd(()=>{f.tilt=+e.target.value||0});q('#c3o').onchange=e=>upd(()=>{f.rot=+e.target.value||0});q('#c3ty').onchange=e=>upd(()=>{f.type=e.target.value});
  q('#c3auto').onclick=()=>upd(()=>{f.h=null});q('#c3del').onclick=()=>{V.sel=null;selFx=null;upd(()=>{S().fx=S().fx.filter(x=>x.id!==f.id)})}}
 if(Ls&&X.CAN){q('#c3lt').onchange=e=>upd(()=>{Ls.type=e.target.value});q('#c3lc').onchange=e=>upd(()=>{Ls.cat=e.target.value});q('#c3lh').onchange=e=>upd(()=>{Ls.h3=e.target.value===''?null:+e.target.value});q('#c3lm').onchange=e=>upd(()=>{Ls.mult=Math.max(1,+e.target.value||1)});
  q('#c3ldel').onclick=()=>{const id=Ls.id;V.selL=null;upd(()=>{S().lines=S().lines.filter(x=>x.id!==id)})}}
 if(q('#c3lds'))q('#c3lds').onclick=async()=>{V.selL=null;await build3D(false)};
 const setL=(k,v)=>{V.lev[k]=v;const pc=$('#c3 [data-lpct="'+k+'"]');if(pc)pc.textContent=Math.round(v*100)+'%';const cb=$('#c3 [data-lon="'+k+'"]');if(cb)cb.checked=v>0;const sl=$('#c3 [data-lv="'+k+'"]');if(sl&&+sl.value!==Math.round(v*100))sl.value=Math.round(v*100)};
 $('#c3').querySelectorAll('[data-lv]').forEach(i=>i.oninput=()=>{const k=i.dataset.lv;if(+i.value>0)V['last_'+k]=+i.value/100;setL(k,+i.value/100);clearTimeout(V.lt);V.lt=setTimeout(relight,40)});
 $('#c3').querySelectorAll('[data-lon]').forEach(i=>i.onchange=()=>{const k=i.dataset.lon;setL(k,i.checked?(V['last_'+k]||1):0);relight()});
 if(q('#c3all'))q('#c3all').onclick=()=>{for(const g of V.groups)setL(g.key,V['last_'+g.key]||1);relight()};if(q('#c3none'))q('#c3none').onclick=()=>{for(const g of V.groups)setL(g.key,0);relight()};
 if(q('#c3ds'))q('#c3ds').onclick=async()=>{V.sel=null;await build3D(false)};
 if(q('#c3add'))q('#c3add').onclick=()=>{if(!S().fxTypes.length)return;if(!lastFx)lastFx=S().fxTypes[0].id;V.add=!V.add;ctl3();if(V.add)X.toast('Tap the floor in 3D to add '+ftype(lastFx).code)};
 q('#c3img').onclick=()=>{render3D();V.renderer.domElement.toBlob(b=>X.saveFile((X.PROJ.name||'Lighting')+' 3D.png',b),'image/png')};
 q('#c3re').onclick=async()=>{V.base=null;TBL.clear();await build3D(false)}}

/* ---------- electrical single-line schematic ---------- */
const DABBR={'Sun Deck':'SD','Bridge Deck':'BD',"Owner's Deck":'OD','Main Deck':'MD','Lower Deck':'LD','Tank Deck':'TD'};
function elec(){ensure();const E=S().elec;const eff=+E.eff||0.9;const PW=S().power||{};const per=+PW.perBus||64;const nPer=Math.max(1,+E.perDrv||1);
 let SC={drivers:[]};try{SC=X.schem()}catch(e){}
 const devs=[];let addrN=0;for(const d of SC.drivers)addrN=Math.max(addrN,...d.addr.map(a=>(a.bus-1)*per+a.a+1),addrN);
 const byCab=new Map((SC.cables||[]).map(c=>[c.c,c]));
 for(const d of SC.drivers){const z=d.zone;const L0=(d.circuits[0]||{}).L||{};const deck=L0.deck||z.deck||((X.META.sheets[d.sheet]||{}).deck)||'';devs.push({tag:d.tag,kind:'led',info:X.drvInfo((S().power.drivers||[]).find(x=>x.name===d.unit)||d.u||{}),unitW:d.unitW,pnl:L0.pnl||'',model:d.unitShort||d.unit,W:d.W,Win:d.W/eff,deck,zone:z.zone,addr:d.addr.slice(),out:(+z.t.v||24)+' V',col:z.t.color,
  loads:d.circuits.map(c=>{const cb=byCab.get(c);return{sym:'strip',col:z.t.color,m:c.m,W:c.W,ref:c.L.ref,cid:c.id,mm2:cb?cb.mm2:'',len:cb?cb.m:0,txt:`${c.id} → ${c.L.ref}${c.n>1?' sec '+(c.k+1)+'/'+c.n:''}${c.copies>1?' ×'+(c.copy+1):''} · ${fmt(c.m,2)} m · ${fmt(c.W,0)} W${cb?' · 2×'+cb.mm2+' mm²':''}`}})})}
 const groups=new Map();for(const f of S().fx){const t=ftype(f.type);if(!t)continue;const r=roomAt(f.sheet,[f.x,f.y]);const deck=f.deck||(r&&r.deck)||((X.META.sheets[f.sheet]||{}).deck)||'';const pnl=f.pnl||'';const k=deck+'\u0000'+fxZone(f)+'\u0000'+t.id+'\u0000'+pnl;if(!groups.has(k))groups.set(k,{deck,pnl,zone:fxZone(f),t,fx:[]});groups.get(k).fx.push(f)}
 let fd=0,ph=0;const bom={};const addB=(n,q)=>{bom[n]=(bom[n]||0)+q};
 for(const g of [...groups.values()].sort((a,b)=>a.deck.localeCompare(b.deck)||a.zone.localeCompare(b.zone))){const t=g.t;const fl=g.fx.sort((a,b)=>a.ref.localeCompare(b.ref,undefined,{numeric:true}));const load=f=>({sym:'fx',cat:t.cat,col:t.color,tid:t.id,ref:f.ref,W:+t.w||0,txt:`${f.ref} · ${t.code} · ${fmt(+t.w||0,1)} W`});const w=+t.w||0;
  if(!/DALI/.test(t.ctrl)){const dv={tag:(t.ctrl==='Phase'?'PH':'SW')+(++ph),kind:'fx',model:t.ctrl==='Phase'?'Phase dimmer channel':'Switched circuit',W:w*fl.length,Win:w*fl.length/(t.drv==='Integral driver'?1:eff),deck:g.deck,pnl:g.pnl,zone:g.zone,addr:[],out:'230 V',loads:fl.map(load)};devs.push(dv);addB(dv.model,1);continue}
  if(t.drv==='Integral driver'){for(const f of fl){const a={bus:Math.floor(addrN/per)+1,a:addrN%per};addrN++;devs.push({tag:f.ref,kind:'fx',model:`${t.code} · integral ${t.ctrl} driver`,W:w,Win:w/eff,deck:g.deck,pnl:g.pnl,zone:g.zone,addr:[a],out:'230 V',loads:[load(f)],integral:true})}continue}
  for(let i=0;i<fl.length;i+=nPer){const part=fl.slice(i,i+nPer);const a={bus:Math.floor(addrN/per)+1,a:addrN%per};addrN++;const cv=t.drv==='Remote 24 V CV';
   const model=cv?`${t.ctrl} CV driver 24 V ${Math.ceil(w*part.length/0.8/10)*10} W`:`${t.ctrl} CC driver ${t.ma||'?'} mA ${Math.ceil(w*part.length/0.8)} W`;addB(model,1);
   devs.push({tag:'FD'+(++fd),kind:'fx',info:{maker:t.drvMaker||'',part:t.drvPart||'',dt:/DALI/.test(t.ctrl)?t.ctrl:'',ch:1,iout:cv?'':(t.ma?t.ma+' mA CC':''),vin:'220–240 V AC',ip:'',w:cv?Math.ceil(w*part.length/0.8/10)*10:Math.ceil(w*part.length/0.8)},model,W:w*part.length,Win:w*part.length/eff,deck:g.deck,pnl:g.pnl,zone:g.zone,addr:[a],out:cv?'24 V':(t.ma?t.ma+' mA':'CC'),loads:part.map(load)})}}
 const buses=Math.ceil(addrN/per);const dbs=[];const byDeck=new Map();for(const d of devs){const k=(d.deck||'')+'\u0001'+(d.pnl||'');if(!byDeck.has(k))byDeck.set(k,[]);byDeck.get(k).push(d)}
 const dk=k=>k.split('\u0001')[0];const pix=k=>{const id=k.split('\u0001')[1]||'';const i=E.panels.findIndex(p=>p.id===id);return id?(i<0?99:i):-1};const order=[...byDeck.keys()].sort((a,b)=>{const ia=X.DECKS.indexOf(dk(a)),ib=X.DECKS.indexOf(dk(b));return(ia<0?99:ia)-(ib<0?99:ib)||pix(a)-pix(b)||a.localeCompare(b)});
 const areaOf=z=>{const a=String(z||'').split(' | ')[0].trim();return a&&a!=='No room'?a:'General'};for(const d of devs)d.area=areaOf(d.zone);
 for(const kk of order){const k=dk(kk),pid=kk.split('\u0001')[1]||'';const pn=pid?E.panels.find(p=>p.id===pid):null;const ab=deckAbbr(k);const db={deck:k,ab,pnl:pid,name:(k?k+' lighting':'General lighting')+(pn?' · '+pn.tag:''),tag:'LDB-'+ab+(pn?'-'+String(pn.tag).replace(/[^A-Za-z0-9]/g,''):''),circuits:[],W:0};let c=null;
  for(const d of byDeck.get(kk).sort((a,b)=>a.area.localeCompare(b.area)||a.zone.localeCompare(b.zone)||a.tag.localeCompare(b.tag,undefined,{numeric:true}))){if(!c||c.area!==d.area||c.W+d.Win>(+E.maxW||1600)||c.devs.length>=(+E.maxDev||12)){c={tag:`${ab}-L${String(db.circuits.length+1).padStart(2,'0')}`,devs:[],W:0,area:d.area};db.circuits.push(c)}c.devs.push(d);c.W+=d.Win;db.W+=d.Win;d.circuit=c.tag;d.db=db.tag}
  dbs.push(db)}
 const slots=[];for(const m of E.mods)for(let l=1;l<=Math.max(1,+m.loops||1);l++)slots.push({mod:m,loop:l,panel:E.panels.find(p=>p.id===m.panel)||null,mi:E.mods.indexOf(m)+1});
 const busSrc={};for(let b=1;b<=buses;b++)busSrc[b]=slots[b-1]||null;const unassigned=Math.max(0,buses-slots.length);
 for(const db of dbs){db.cfg=E.boards[db.tag]||{};if(db.cfg.name)db.name=db.cfg.name;db.panel=E.panels.find(p=>p.id===(db.cfg.from!=null?db.cfg.from:db.pnl))||(db.cfg.from===''?null:E.panels[0])||null;for(const c of db.circuits){const o=E.cb[c.tag]||{};c.prot={dev:o.dev||E.dev||'RCBO',A:+o.A||+E.mcbA||10,cable:o.cable||E.cable||'3G1.5 mm²'}}}
 if(unassigned)addB('DALI bus PSU / gateway (no module assigned)',unassigned);for(const m of E.mods)addB(m.model||'DALI module',1);
 return{dbs,devs,buses,addr:addrN,bom,W:devs.reduce((s,d)=>s+d.Win,0),busSrc,slots,unassigned}}
const protTxt=p=>`${p.dev} B${p.A}${/RCBO|RCD/i.test(p.dev)?' 30 mA':''}`;
const srcTxt=s=>s?`M${s.mi} ${trunc(s.mod.model||'DALI module',26)} · loop ${s.loop}${s.panel?' · '+s.panel.tag:''}`:'no DALI module assigned';
const addrStr=a=>a.length?a.map(x=>`B${x.bus}·A${x.a}`).join(' '):'';
function trunc(s,n){s=String(s||'');return s.length>n?s.slice(0,n-1)+'…':s}
const devProt=E=>`${E.dev||'RCBO'} B${E.mcbA||10}${/RCBO|RCD/i.test(E.dev||'RCBO')?' 30 mA':''}`;
/* diagram body: boards, protective devices, drivers, DALI buses and loads */
function elecBody(EL,parts){const E=S().elec;const used=[...new Set(parts.flatMap(P=>P.circuits.flatMap(c=>c.devs.flatMap(d=>d.addr.map(a=>a.bus)))))].sort((a,b)=>a-b);const nb=Math.max(1,used.length);
 const busX=b=>400+Math.max(0,used.indexOf(b))*16;const devX=400+nb*16+34;const devW=360;const loadX=devX+devW+56;const mk=28+used.length*17+58;let y=mk+56;let body='',boxes='';
 let src=used.map((b,i)=>`<rect x="20" y="${14+i*17}" width="10" height="10" fill="#9b30d9" rx="2"/><text x="38" y="${23+i*17}" font-size="12"><tspan font-weight="700" fill="#9b30d9">DALI bus ${b}</tspan> ← ${esc(srcTxt(EL.busSrc[b]))}${EL.busSrc[b]&&EL.busSrc[b].panel?' ('+esc(EL.busSrc[b].panel.loc||'')+')':''} · cable ${esc(E.cDali)}</text>`).join('');
 for(const P of parts){const PW=P.circuits.reduce((s,c)=>s+c.W,0);body+=`<text x="20" y="${y+14}" font-size="16" font-weight="700">${esc(P.db.tag)} · ${esc(P.db.name)}</text><text x="20" y="${y+32}" font-size="12" fill="#555">${esc(E.V||230)} V AC · ${P.circuits.length} final circuit${P.circuits.length===1?'':'s'} on this sheet · ${fmt(PW,0)} W${P.cont?' · continued':''}</text>`;y+=50;const top=y;
  for(const c of P.circuits){const ys=[];for(const d of c.devs){const h=Math.max(56,d.loads.length*15+24);ys.push([y,h]);y+=h+10}const m2=(ys[0][0]+16+ys[ys.length-1][0]+16)/2;
   const pr=c.prot||{dev:E.dev||'RCBO',A:E.mcbA||10,cable:E.cable};body+=`<line x1="210" y1="${m2}" x2="236" y2="${m2}" stroke="#111" stroke-width="2"/><rect x="236" y="${m2-18}" width="104" height="36" rx="3" fill="#fff" stroke="#111" stroke-width="1.6"/><text x="288" y="${m2-3}" font-size="12" text-anchor="middle" font-weight="700">${esc(c.tag)}</text><text x="288" y="${m2+11}" font-size="10" text-anchor="middle">${esc(protTxt(pr))}</text>`;
   body+=`<text x="288" y="${m2+32}" font-size="10" text-anchor="middle" fill="#555">${fmt(c.W,0)} W · ${fmt(c.W/(+E.V||230),2)} A</text><text x="288" y="${m2+44}" font-size="10" text-anchor="middle" fill="#555">${esc(pr.cable)}</text>`;
   body+=`<line x1="340" y1="${m2}" x2="370" y2="${m2}" stroke="#111" stroke-width="2"/><line x1="370" y1="${Math.min(m2,ys[0][0]+16)}" x2="370" y2="${Math.max(m2,ys[ys.length-1][0]+16)}" stroke="#111" stroke-width="2"/>`;
   c.devs.forEach((d,i)=>{const[dy,h]=ys[i];const ly=dy+16;body+=`<circle cx="370" cy="${ly}" r="3" fill="#111"/><line x1="370" y1="${ly}" x2="${devX}" y2="${ly}" stroke="#111" stroke-width="1.6"/>`;
    const fill=d.kind==='led'?'#fff7f2':'#f4f6ff',stroke=d.kind==='led'?'#ff4f00':'#3b5bdb';
    body+=`<rect x="${devX}" y="${dy}" width="${devW}" height="${h}" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/><text x="${devX+10}" y="${dy+19}" font-size="13" font-weight="700">${esc(d.tag)}</text><text x="${devX+64}" y="${dy+19}" font-size="11.5">${esc(trunc(d.model,34))}</text>
     <text x="${devX+10}" y="${dy+36}" font-size="11" fill="#333">${fmt(d.W,0)} W out · ${fmt(d.Win,0)} W in · out ${esc(d.out)}</text><text x="${devX+10}" y="${dy+51}" font-size="10.5" fill="#666">${esc(trunc(d.zone,58))}</text>`;
    if(d.addr.length){const by={};for(const a of d.addr)(by[a.bus]=by[a.bus]||[]).push(a.a);Object.entries(by).forEach(([b,as],k)=>{const yy=dy+h-10-k*8;body+=`<line x1="${busX(+b)}" y1="${yy}" x2="${devX}" y2="${yy}" stroke="#9b30d9" stroke-width="1.3" stroke-dasharray="4 3"/><circle cx="${busX(+b)}" cy="${yy}" r="3" fill="#9b30d9"/>`;
     body+=`<text x="${devX+devW-8}" y="${dy+19+k*13}" font-size="11" text-anchor="end" fill="#9b30d9" font-weight="700">DALI B${b} · A${trunc(as.join(', A'),14)}</text>`})}
    const oc=d.kind==='led'?'#ff4f00':(d.integral||d.out==='230 V'?'#111':'#3b5bdb');const lx0=devX+devW;
    body+=`<line x1="${lx0}" y1="${ly}" x2="${loadX-16}" y2="${ly}" stroke="${oc}" stroke-width="1.6"/>`;if(d.loads.length>1)body+=`<line x1="${loadX-16}" y1="${ly}" x2="${loadX-16}" y2="${dy+12+(d.loads.length-1)*15+4}" stroke="${oc}" stroke-width="1.6"/>`;
    d.loads.forEach((L,k)=>{const yy=dy+12+k*15+4;body+=`<line x1="${loadX-16}" y1="${yy}" x2="${loadX-4}" y2="${yy}" stroke="${oc}" stroke-width="1.2"/>`;
     body+=L.sym==='strip'?`<rect x="${loadX}" y="${yy-4}" width="16" height="8" rx="2" fill="${esc(L.col||'#ff4f00')}"/>`:`<g transform="translate(${loadX+8} ${yy}) scale(.45)">${symSVG(L.cat||'Downlight',0,0,12,esc(L.col||'#3b5bdb'),false,[0,1])}</g>`;
     body+=`<text x="${loadX+24}" y="${yy+4}" font-size="11">${esc(trunc(L.txt,64))}</text>`})})}
  boxes+=`<rect x="20" y="${top-6}" width="190" height="${Math.max(40,y-top-4)}" rx="4" fill="#f6f6f7" stroke="#111" stroke-width="2"/><text x="32" y="${top+14}" font-size="13" font-weight="700">${esc(P.db.tag)}</text><text x="32" y="${top+30}" font-size="11" fill="#555">Main switch + busbar</text>${(()=>{const c=P.db.cfg||{},pn=P.db.panel;const L=[['Fed from',pn?pn.tag:(c.fromTxt||'—')],['Incoming',c.inc||'MCB 2P 32 A'],['Feeder',c.feeder||'3G6 mm²'],['Location',c.loc||'—']];return L.map(([a,b],i)=>`<text x="32" y="${top+54+i*30}" font-size="9" fill="#777">${a.toUpperCase()}</text><text x="32" y="${top+67+i*30}" font-size="11">${esc(trunc(b,24))}</text>`).join('')})()}<line x1="210" y1="${top}" x2="210" y2="${y-14}" stroke="#111" stroke-width="3"/>`;y+=26}
 let bus='';for(const b of used){const x=busX(b);bus+=`<line x1="${x}" y1="${mk+24}" x2="${x}" y2="${y-20}" stroke="#9b30d9" stroke-width="1.6" stroke-dasharray="6 4"/><rect x="${x-6}" y="${mk}" width="12" height="24" fill="#9b30d9" rx="2"/><text transform="translate(${x+4} ${mk-4}) rotate(-90)" font-size="10.5" fill="#9b30d9" font-weight="700">DALI ${b}</text>`}
 return{inner:src+bus+boxes+body,w:loadX+440,h:y}}
function devH(d){return Math.max(56,d.loads.length*15+24)+10}
/* one sheet per area (room), split into continuation sheets when needed */
function elecSheets(EL){const E=S().elec;const pre=(E.dwgPrefix||'LT-E').trim();const per=6;const out=[];
 for(const db of EL.dbs){const byA=new Map();for(const c of db.circuits){if(!byA.has(c.area))byA.set(c.area,[]);byA.get(c.area).push(c)}
  for(const[area,cs]of [...byA].sort((a,b)=>{const L=(S().areas||[]).map(x=>x.name);const ia=L.indexOf(a[0]),ib=L.indexOf(b[0]);return(ia<0?999:ia)-(ib<0?999:ib)})){const items=cs.flatMap(c=>c.devs.map(d=>({c,d})));const chunks=[];for(let k=0;k<items.length;k+=per)chunks.push(items.slice(k,k+per));
   chunks.forEach((ch,i)=>out.push({db,area,items:ch,circuits:[...new Set(ch.map(x=>x.c))],part:i+1,parts:chunks.length}))}}
 out.forEach((s,i)=>{s.no=`${pre}-${String(i+2).padStart(2,'0')}`;s.idx=i+2});const index={no:`${pre}-00`,idx:0,index:true},ctl={no:`${pre}-01`,idx:1,ctl:true};return{index,ctl,sheets:out,all:[index,ctl,...out]}}
const PW_=1600,PH_=1131;
function titleBlock(E,sh,total,title){return'';const x=1270,y=890,w=310,h=221;const today=new Date().toISOString().slice(0,10);
 return`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#111" stroke-width="1.6"/>
 <rect x="${x}" y="${y}" width="${w}" height="44" fill="#111"/><text x="${x+14}" y="${y+29}" font-size="20" font-weight="800" fill="#fff" letter-spacing="3">WAVE AVI</text><text x="${x+w-12}" y="${y+28}" font-size="10" fill="#ff8a4c" text-anchor="end">${esc(E.drawn||'Wave AVI')}</text>
 <text x="${x+12}" y="${y+62}" font-size="9" fill="#777">PROJECT</text><text x="${x+12}" y="${y+78}" font-size="14" font-weight="700">${esc(trunc(X.PROJ.name||'Project',30))}</text>
 <text x="${x+12}" y="${y+94}" font-size="9" fill="#777">DRAWING</text>${(()=>{const[a,b]=String(title).split(' – ');return b?`<text x="${x+12}" y="${y+108}" font-size="11">${esc(a)}</text><text x="${x+12}" y="${y+122}" font-size="12" font-weight="700">${esc(trunc(b,40))}</text>`:`<text x="${x+12}" y="${y+114}" font-size="12" font-weight="700">${esc(trunc(a,40))}</text>`})()}
 <line x1="${x}" y1="${y+128}" x2="${x+w}" y2="${y+128}" stroke="#111"/><line x1="${x}" y1="${y+174}" x2="${x+w}" y2="${y+174}" stroke="#111"/><line x1="${x+155}" y1="${y+128}" x2="${x+155}" y2="${y+h}" stroke="#111"/>
 <text x="${x+12}" y="${y+143}" font-size="9" fill="#777">DRAWING NO.</text><text x="${x+12}" y="${y+164}" font-size="16" font-weight="800">${esc(sh.no)}</text>
 <text x="${x+167}" y="${y+143}" font-size="9" fill="#777">SHEET</text><text x="${x+167}" y="${y+164}" font-size="14" font-weight="700">${sh.idx+1} of ${total}</text>
 <text x="${x+12}" y="${y+189}" font-size="9" fill="#777">DATE · SCALE</text><text x="${x+12}" y="${y+207}" font-size="12">${today} · NTS</text>
 <text x="${x+167}" y="${y+189}" font-size="9" fill="#777">REVISION</text><text x="${x+167}" y="${y+207}" font-size="12" font-weight="700">${esc(E.rev||'P1')}</text>`}
function legendBox(E,y0,h,types){const x=1270,w=310;let s=`<rect x="${x}" y="${y0}" width="${w}" height="${h}" fill="#fff" stroke="#111" stroke-width="1.6"/><text x="${x+12}" y="${y0+22}" font-size="12" font-weight="800" letter-spacing="1">LEGEND · IEC 60617</text>`;let y=y0+46;const row=(sym,t)=>{s+=`<g transform="translate(${x+14} ${y})">${sym}</g><text x="${x+72}" y="${y+4}" font-size="11">${esc(t)}</text>`;y+=26};
 row(`<line x1="0" y1="-5" x2="44" y2="-5" stroke="#111" stroke-width="1.3"/><line x1="0" y1="3" x2="44" y2="3" stroke="#111" stroke-width="1.3"/>`,trunc(`L / N busbar · ${E.V||230} V AC`,36));
 row(`<line x1="0" y1="0" x2="44" y2="0" stroke="#111" stroke-width="1.3" ${PEd}/>`,'PE protective earth');
 row(`<line x1="0" y1="-4" x2="44" y2="-4" stroke="#111"/><line x1="0" y1="5" x2="44" y2="5" stroke="#111"/><text x="46" y="2" font-size="7">DA</text>`,trunc('DALI loop DA+ / DA− · '+(E.cDali||'2-core'),36));
 row(`<line x1="10" y1="-10" x2="10" y2="10" stroke="#111"/><line x1="30" y1="-10" x2="30" y2="10" stroke="#111"/><ellipse cx="20" cy="0" rx="18" ry="5" fill="none" stroke="#111"/>`,'Cable -W (cores, size, length)');
 row(`<circle cx="22" cy="0" r="3.6" fill="#fff" stroke="#111"/>`,'Terminal -X1 (number)');
 row(`<circle cx="22" cy="0" r="2.6" fill="#111"/>`,'Connection / junction');
 row(`<rect x="4" y="-10" width="36" height="20" fill="#fff" stroke="#111" stroke-width="1.2"/>`,'Device -T (driver, PSU, dimmer)');
 row(iecLamp(22,0,8),'Lamp / LED strip section -E');
 row(`<rect x="2" y="-10" width="40" height="20" fill="none" stroke="#111" stroke-dasharray="6 4"/>`,'By others / field location (+)');
 row(iecEarth(22,-8),'Earth bar');
 for(const t of types.slice(0,Math.max(0,Math.floor((y0+h-y-8)/24)))){row(`<g transform="translate(22 0) scale(.55)">${symSVG(t.cat,0,0,12,esc(t.color||'#3b5bdb'),false,[0,1])}</g>`,`${t.code} · ${t.cat}`)}
 return s}
function sheetTypes(circuits){const ids=new Set();for(const c of circuits)for(const d of c.devs)for(const L of d.loads)if(L.tid)ids.add(L.tid);return[...ids].map(ftype).filter(Boolean)}
function frame(inner){return`<svg xmlns="http://www.w3.org/2000/svg" width="${PW_}" height="${PH_}" viewBox="0 0 ${PW_} ${PH_}" font-family="Helvetica,Arial,sans-serif" fill="#111"><rect width="${PW_}" height="${PH_}" fill="#fff"/><rect x="10" y="10" width="${PW_-20}" height="${PH_-20}" fill="none" stroke="#111" stroke-width="2.4"/>${inner}</svg>`}
/* ---------- project setup: decks / floors, rooms / areas, lighting panels, distribution boards ---------- */
let setupTab='decks';
function ensureSetup(){const s=S();if(!s.decks||!s.decks.length){const used=new Set([...X.META.sheets.map(x=>x.deck),...X.S.lines.map(L=>L.deck),...s.rooms.map(r=>r.deck)].filter(d=>d&&d!=='All decks'));const base=['Sun Deck','Bridge Deck',"Owner's Deck",'Main Deck','Lower Deck','Tank Deck'];
  s.decks=base.concat([...used].filter(d=>!base.includes(d))).map(n=>({name:n,abbr:DABBR[n]||''}))}
 if(!s.areas)s.areas=[];const have=new Set(s.areas.map(a=>a.name));const add=(n,d)=>{if(n&&n!=='No room'&&!have.has(n)){have.add(n);s.areas.push({name:n,deck:d||''})}};
 for(const r of s.rooms)add(r.name,r.deck);for(const L of X.S.lines)add(L.room,L.deck);for(const f of s.fx)add(f.room,f.deck)}
function deckAbbr(k){const d=(S().decks||[]).find(x=>x.name===k);return(d&&d.abbr)||DABBR[k]||(k?k.replace(/[^A-Za-z]/g,'').slice(0,2).toUpperCase():'GN')}
function areaUse(n){return{lines:X.S.lines.filter(L=>L.room===n).length,fx:S().fx.filter(f=>fxRoom(f)===n).length,rooms:S().rooms.filter(r=>r.name===n).length}}
function renameArea(old,v){if(!v||v===old)return;for(const L of X.S.lines)if(L.room===old)L.room=v;for(const f of S().fx)if(f.room===old)f.room=v;for(const r of S().rooms)if(r.name===old)r.name=v;for(const c of S().circuits)if(c.area===old)c.area=v;const a=S().areas.find(a=>a.name===old);if(a)a.name=v}
function renameDeck(old,v){if(!v||v===old)return;for(const sh of X.META.sheets)if(sh.deck===old)sh.deck=v;for(const L of X.S.lines)if(L.deck===old)L.deck=v;for(const f of S().fx)if(f.deck===old)f.deck=v;for(const r of S().rooms)if(r.deck===old)r.deck=v;for(const a of S().areas)if(a.deck===old)a.deck=v}
function mvBtns(kind,i,n){return X.CAN?`<button class="sm" data-mv="${kind}" data-i="${i}" data-d="-1"${i?'':' disabled'} aria-label="Move up">↑</button><button class="sm" data-mv="${kind}" data-i="${i}" data-d="1"${i<n-1?'':' disabled'} aria-label="Move down">↓</button>`:''}
function paneSetup(){const el=$('#p-setup');if(!el)return;ensureSetup();const s=S(),E=s.elec,dis=X.CAN?'':' disabled';let EL=null;try{EL=elec()}catch(e){}
 const tabs=[['decks','Decks / floors'],['areas','Rooms / areas'],['panels','Lighting panels'],['boards','Distribution boards']];
 let h=`<div class="chips" role="tablist">${tabs.map(([k,l])=>`<button class="chip${setupTab===k?' on':''}" data-st="${k}" role="tab" aria-selected="${setupTab===k}">${l}</button>`).join('')}</div>`;
 if(setupTab==='decks'){h+=`<p class="note">The decks or floors of this project, top to bottom. The order sets the order of boards and schematic sheets; the short code is used in board tags (LDB-<b>SD</b>) and circuit numbers.</p><table class="st"><thead><tr><th>Deck / floor</th><th>Code</th><th class="n">Used</th><th></th></tr></thead><tbody>`+
   s.decks.map((d,i)=>{const u=X.S.lines.filter(L=>L.deck===d.name).length+X.META.sheets.filter(x=>x.deck===d.name).length;return`<tr><td><input data-dk="${i}" data-k="name" value="${esc(d.name)}"${dis}></td><td><input data-dk="${i}" data-k="abbr" value="${esc(d.abbr||deckAbbr(d.name))}" style="width:56px" maxlength="4"${dis}></td><td class="n">${u||'—'}</td><td class="nw">${mvBtns('decks',i,s.decks.length)}${X.CAN?`<button class="sm" data-del="decks" data-i="${i}" aria-label="Remove">×</button>`:''}</td></tr>`}).join('')+`</tbody></table>${X.CAN?'<div class="row2"><button id="stAddDeck">Add deck / floor</button></div>':''}`}
 if(setupTab==='areas'){h+=`<p class="note">Every room or area used on the drawings, in the order you want them on schedules and schematics. Renaming here renames it on every LED strip, fixture, room outline and circuit.</p><table class="st"><thead><tr><th>Room / area</th><th>Deck</th><th class="n">Items</th><th></th></tr></thead><tbody>`+
   s.areas.map((a,i)=>{const u=areaUse(a.name);return`<tr><td><input data-ar="${i}" data-k="name" value="${esc(a.name)}"${dis}>${u.rooms?'<div class="sub">has a room outline</div>':''}</td><td><select data-ar="${i}" data-k="deck"${dis}>${opts(['',...s.decks.map(d=>d.name)],a.deck||'')}</select></td><td class="n">${u.lines+u.fx||'—'}</td><td class="nw">${mvBtns('areas',i,s.areas.length)}${X.CAN?`<button class="sm" data-del="areas" data-i="${i}" aria-label="Remove">×</button>`:''}</td></tr>`}).join('')+`</tbody></table>${X.CAN?'<div class="row2"><button id="stAddArea">Add room / area</button></div>':''}<p class="note">LED strips and fixtures with no room go to a "General" sheet per deck. Give them a room with Shift-drag on the drawing, then Room / area in the Selection panel.</p>`}
 if(setupTab==='panels'){h+=`<p class="note">Lighting control panels (LCC, Lutron panels). Boards and DALI modules are fed from these; pick a panel for any item with Shift-drag › Lighting panel.</p>`+
   E.panels.map((pn,i)=>`<div class="fxc" style="grid-template-columns:1fr"><div class="cah" style="background:none;padding:0 0 6px"><b>${esc(pn.tag)}</b><span class="sub">${esc(pn.name||'')}</span><span style="flex:1"></span>${mvBtns('panels',i,E.panels.length)}</div><div class="fld" style="margin:0"><label>Tag</label><input data-pn2="${i}" data-k="tag" value="${esc(pn.tag)}"${dis}><label>Name</label><input data-pn2="${i}" data-k="name" value="${esc(pn.name||'')}"${dis}><label>Deck / floor</label><select data-pn2="${i}" data-k="deck"${dis}>${opts(['',...s.decks.map(d=>d.name)],pn.deck||'')}</select><label>Location</label><input data-pn2="${i}" data-k="loc" value="${esc(pn.loc||'')}"${dis}><label>Supply from</label><input data-pn2="${i}" data-k="supply" value="${esc(pn.supply||'')}"${dis}><label>Incoming breaker</label><input data-pn2="${i}" data-k="inc" value="${esc(pn.inc||'')}"${dis}><label>Feeder cable</label><input data-pn2="${i}" data-k="feeder" value="${esc(pn.feeder||'')}"${dis}><label>Notes</label><input data-pn2="${i}" data-k="note" value="${esc(pn.note||'')}"${dis}></div>${X.CAN&&E.panels.length>1?`<div class="row2" style="margin:4px 0 0"><button data-del="panels" data-i="${i}" class="sm">Remove panel</button></div>`:''}</div>`).join('')+(X.CAN?'<div class="row2"><button id="stAddPanel">Add lighting panel</button></div>':'')}
 if(setupTab==='boards'){const dbs=EL?EL.dbs:[];h+=`<p class="note">Lighting distribution boards. One board is made per deck and lighting panel used; they follow the deck and panel order above. Set where each is, what feeds it and its incoming breaker and cable.</p>`+
   (dbs.length?dbs.map(db=>{const c=E.boards[db.tag]||{};return`<div class="fxc" style="grid-template-columns:1fr"><div class="cah" style="background:none;padding:0 0 6px"><b>${esc(db.tag)}</b><span class="sub">${esc(db.deck||'General')} · ${db.circuits.length} circuit${db.circuits.length===1?'':'s'} · ${fmt(db.W,0)} W</span></div><div class="fld" style="margin:0"><label>Name</label><input data-bd2="${esc(db.tag)}" data-k="name" value="${esc(c.name||db.name)}"${dis}><label>Fed from</label><select data-bd2="${esc(db.tag)}" data-k="from"${dis}>${E.panels.map(p=>`<option value="${esc(p.id)}"${(c.from!=null?c.from:db.pnl||(E.panels[0]||{}).id)===p.id?' selected':''}>${esc(p.tag)}</option>`).join('')}<option value=""${c.from===''?' selected':''}>Other (type below)</option></select><label>Fed from (text)</label><input data-bd2="${esc(db.tag)}" data-k="fromTxt" value="${esc(c.fromTxt||'')}" placeholder="main switchboard…"${dis}><label>Location</label><input data-bd2="${esc(db.tag)}" data-k="loc" value="${esc(c.loc||'')}"${dis}><label>Incoming</label><input data-bd2="${esc(db.tag)}" data-k="inc" value="${esc(c.inc||'MCB 2P 32 A')}"${dis}><label>Feeder cable</label><input data-bd2="${esc(db.tag)}" data-k="feeder" value="${esc(c.feeder||'3G6 mm²')}"${dis}></div></div>`}).join(''):'<div class="empty">No boards yet: draw LED strips or place fixtures first.</div>')}
 el.innerHTML=h;const q=x=>el.querySelectorAll(x);
 q('[data-st]').forEach(b=>b.onclick=()=>{setupTab=b.dataset.st;paneSetup()});
 const ch=fn=>X.change(fn);
 q('[data-dk]').forEach(i=>i.onchange=()=>ch(()=>{const d=s.decks[+i.dataset.dk];if(i.dataset.k==='name'){const v=i.value.trim();if(v){renameDeck(d.name,v);d.name=v}}else d.abbr=i.value.trim().toUpperCase()}));
 q('[data-ar]').forEach(i=>i.onchange=()=>ch(()=>{const a=s.areas[+i.dataset.ar];if(i.dataset.k==='name'){const v=i.value.trim();if(v)renameArea(a.name,v)}else{a.deck=i.value;for(const r of s.rooms)if(r.name===a.name)r.deck=i.value;for(const L of X.S.lines)if(L.room===a.name&&i.value)L.deck=i.value;for(const f of s.fx)if(f.room===a.name&&i.value)f.deck=i.value}}));
 q('[data-pn2]').forEach(i=>i.onchange=()=>ch(()=>{E.panels[+i.dataset.pn2][i.dataset.k]=i.value}));
 q('[data-bd2]').forEach(i=>i.onchange=()=>ch(()=>{const b=E.boards[i.dataset.bd2]||(E.boards[i.dataset.bd2]={});b[i.dataset.k]=i.value}));
 q('[data-mv]').forEach(b=>b.onclick=()=>ch(()=>{const L=b.dataset.mv==='panels'?E.panels:s[b.dataset.mv];const i=+b.dataset.i,j=i+ +b.dataset.d;if(j<0||j>=L.length)return;[L[i],L[j]]=[L[j],L[i]]}));
 q('[data-del]').forEach(b=>b.onclick=()=>{const k=b.dataset.del,i=+b.dataset.i;
  if(k==='decks'){const d=s.decks[i];const u=X.S.lines.filter(L=>L.deck===d.name).length;if(u&&!confirm(`${u} LED strips are on ${d.name}. Remove it from the list anyway? (They keep their deck name.)`))return;ch(()=>s.decks.splice(i,1))}
  if(k==='areas'){const a=s.areas[i];const u=areaUse(a.name);if(u.lines+u.fx&&!confirm(`${u.lines+u.fx} items are in ${a.name}. Remove the room name from them? They will go to "General".`))return;ch(()=>{for(const L of X.S.lines)if(L.room===a.name)L.room='';for(const f of s.fx)if(f.room===a.name)delete f.room;s.areas.splice(i,1)})}
  if(k==='panels'){const p=E.panels[i];if(!confirm(`Remove ${p.tag}? Items and boards using it go back to the first panel.`))return;ch(()=>{for(const x of X.S.lines.concat(s.fx))if(x.pnl===p.id)delete x.pnl;for(const m of E.mods)if(m.panel===p.id)m.panel='';E.panels.splice(i,1)})}});
 const ab=$('#stAddDeck');if(ab)ab.onclick=()=>ch(()=>s.decks.push({name:'New deck '+(s.decks.length+1),abbr:''}));
 const aa=$('#stAddArea');if(aa)aa.onclick=()=>ch(()=>s.areas.push({name:'New area '+(s.areas.length+1),deck:''}));
 const ap=$('#stAddPanel');if(ap)ap.onclick=()=>ch(()=>{const id='P'+(E.nextP||2);E.nextP=(E.nextP||2)+1;E.panels.push({id,tag:'LCC-'+String(E.panels.length+1).padStart(2,'0'),name:'Lighting control cabinet',loc:'',supply:'',inc:'MCCB 3P 63 A',feeder:'5G16 mm²'})});
}

/* ---------- IEC 60617 circuit-diagram sheets, Wave-AVI house style (as WAVE-RWS-GRMS SK-006/007) ---------- */
const IEC={x0:30,y0:30,x1:1570,y1:1101,gs:18,tbH:150,cols:8,rows:6};
function iecBox(){const F=IEC,g=F.gs,tbT=F.y1-F.tbH;return{L:F.x0,T:F.y0,R:F.x1,B:F.y1,g,tbT,dl:F.x0+g,dr:F.x1-g,dt:F.y0+g,db:tbT-g}}
function waveLogo(x,y){return`<text x="${x}" y="${y+22}" font-size="27" font-weight="800" letter-spacing="3" font-family="Helvetica,Arial,sans-serif">WAVE</text>
 <path d="M${x} ${y+34} C${x+14} ${y+30} ${x+20} ${y+58} ${x+34} ${y+58} C${x+46} ${y+58} ${x+52} ${y+36} ${x+76} ${y+34}" fill="none" stroke="#111" stroke-width="3"/>
 <path d="M${x+4} ${y+40} C${x+16} ${y+38} ${x+22} ${y+63} ${x+36} ${y+63} C${x+48} ${y+63} ${x+56} ${y+42} ${x+80} ${y+40}" fill="none" stroke="#111" stroke-width="1.4"/>
 <path d="M${x+8} ${y+46} C${x+18} ${y+46} ${x+24} ${y+68} ${x+38} ${y+68} C${x+50} ${y+68} ${x+60} ${y+48} ${x+84} ${y+46}" fill="none" stroke="#111" stroke-width="1"/>`}
function iecFrame(inner,M){const F=IEC,K=iecBox();const{L,T,R,B,g,tbT,dl,dr,dt,db}=K;const W=R-L,cw=W/F.cols,rh=(db-dt)/F.rows;const E=S().elec;
 let s=`<rect x="${L}" y="${T}" width="${W}" height="${B-T}" fill="none" stroke="#111" stroke-width="1.6"/><rect x="${dl}" y="${dt}" width="${dr-dl}" height="${db-dt}" fill="none" stroke="#111" stroke-width="1"/><line x1="${L}" y1="${tbT}" x2="${R}" y2="${tbT}" stroke="#111" stroke-width="1.6"/>`;
 for(let i=0;i<F.cols;i++){const x=L+i*cw;if(i)s+=`<line x1="${x}" y1="${T}" x2="${x}" y2="${dt}" stroke="#111"/><line x1="${x}" y1="${db}" x2="${x}" y2="${tbT}" stroke="#111"/>`;s+=`<text x="${x+cw/2}" y="${T+13}" font-size="11" text-anchor="middle">${i+1}</text><text x="${x+cw/2}" y="${db+13}" font-size="11" text-anchor="middle">${i+1}</text>`}
 for(let j=0;j<F.rows;j++){const y=dt+j*rh;if(j)s+=`<line x1="${L}" y1="${y}" x2="${dl}" y2="${y}" stroke="#111"/><line x1="${dr}" y1="${y}" x2="${R}" y2="${y}" stroke="#111"/>`;const c='ABCDEF'[j];s+=`<text x="${L+g/2}" y="${y+rh/2+4}" font-size="11" text-anchor="middle">${c}</text><text x="${dr+g/2}" y="${y+rh/2+4}" font-size="11" text-anchor="middle">${c}</text>`}
 const xs=[L,L+W*.183,L+W*.47,L+W*.74,L+W*.862,R];for(let i=1;i<5;i++)s+=`<line x1="${xs[i]}" y1="${tbT}" x2="${xs[i]}" y2="${B}" stroke="#111"/>`;
 const lab=(x,y,t)=>`<text x="${x}" y="${y}" font-size="10" fill="#777">${esc(t)}</text>`;const t0=tbT+22;
 const addr=String(E.coAddr||'68 Circular Road, #02-01\nSingapore 049422\nUEN 202605880K · www.waveavi.com').split('\n');
 s+=`<g transform="translate(${xs[0]+14} ${tbT+8}) scale(.75)">${waveLogo(0,0)}</g>`+`<text x="${xs[0]+100}" y="${tbT+30}" font-size="12" font-weight="700">${esc(trunc(E.coName||'WAVE AVI PTE. LTD.',22))}</text>${addr.slice(0,3).map((a,i)=>`<text x="${xs[0]+14}" y="${tbT+76+i*13}" font-size="9" fill="#555">${esc(trunc(a,40))}</text>`).join('')}<text x="${xs[0]+16}" y="${B-14}" font-size="11" fill="#d11">${esc(trunc(E.status||'Preliminary · not for construction',44))}</text>`;
 s+=lab(xs[1]+12,t0,'Project')+`<text x="${xs[1]+12}" y="${t0+20}" font-size="14" font-weight="700">${esc(trunc(M.project,46))}</text><text x="${xs[1]+12}" y="${t0+40}" font-size="11">${esc(trunc(M.projSub,62))}</text>`+lab(xs[1]+12,t0+66,'Location codes')+`<text x="${xs[1]+12}" y="${t0+84}" font-size="10">${esc(trunc(M.loc,70))}</text>`;
 s+=lab(xs[2]+12,t0,'Drawing')+`<text x="${xs[2]+12}" y="${t0+22}" font-size="13.5" font-weight="700">${esc(trunc(M.title,46))}</text><text x="${xs[2]+12}" y="${t0+42}" font-size="10" fill="#555">${esc(trunc(M.desc||'',62))}</text><text x="${xs[2]+12}" y="${t0+80}" font-size="9.5" fill="#555">Symbols to IEC 60617 · device tags to IEC 81346</text><text x="${xs[2]+12}" y="${t0+94}" font-size="9.5" fill="#555">Read with the lighting layout drawings</text>`;
 s+=lab(xs[3]+12,t0,'Number')+`<text x="${xs[3]+12}" y="${t0+18}" font-size="12" font-weight="700">${esc(trunc(M.no,22))}</text>`+lab(xs[3]+12,t0+44,'Revision')+`<text x="${xs[3]+12}" y="${t0+62}" font-size="12" font-weight="700">${esc(M.rev)} · ${esc(M.date)}</text>`+lab(xs[3]+12,t0+86,'Drawn · checked')+`<text x="${xs[3]+12}" y="${t0+104}" font-size="12" font-weight="700">${esc(trunc(M.drawn,24))}</text>`;
 s+=lab(xs[4]+12,t0,'Sheet')+`<text x="${xs[4]+12}" y="${t0+30}" font-size="26" font-weight="700">${M.sheet} / ${M.total}</text>`+lab(xs[4]+12,t0+60,'Scale')+`<text x="${xs[4]+12}" y="${t0+78}" font-size="12" font-weight="700">None · A3</text>`;
 return`<svg xmlns="http://www.w3.org/2000/svg" width="${PW_}" height="${PH_}" viewBox="0 0 ${PW_} ${PH_}" font-family="Arial,Helvetica,Liberation Sans,sans-serif" fill="#111"><rect width="${PW_}" height="${PH_}" fill="#fff"/>${s}${inner}</svg>`}
function iecMeta(sh,title,desc,total,loc){const E=S().elec;const today=new Date();const d=E.revDate||`${today.getDate()} ${today.toLocaleString('en-GB',{month:'short'})} ${today.getFullYear()}`;
 return{project:X.PROJ.name||'Project',projSub:E.projSub||'Lighting control and power distribution',loc:loc||'=LTG lighting · +LDB lighting distribution boards · +ROOM field devices',title,desc,no:sh.no,rev:E.rev||'P1',date:d,drawn:(E.drawn||'Wave-AVI')+(E.checked?' · '+E.checked:''),sheet:sh.idx+1,total}}
function iecWrap(inner,sh,SH,title,desc){const K=iecBox();const k=Math.min((K.dr-K.dl-8)/PW_,(K.db-K.dt-8)/PH_);return iecFrame(`<g transform="translate(${K.dl+4} ${K.dt+4}) scale(${k})">${inner}</g>`,iecMeta(sh,title,desc,SH.all.length))}
/* IEC 60617 symbols */
const iecTerm=(x,y,n,lbl)=>`<circle cx="${x}" cy="${y}" r="3.6" fill="#fff" stroke="#111" stroke-width="1.1"/><text x="${x+6}" y="${y+4}" font-size="9">${esc(n)}</text>${lbl?`<text x="${x-10}" y="${y+4}" font-size="10" text-anchor="end" font-weight="600">${esc(lbl)}</text>`:''}`;
const iecDot=(x,y)=>`<circle cx="${x}" cy="${y}" r="2.6" fill="#111"/>`;
const iecCable=(x0,x1,y,tag,spec)=>`<ellipse cx="${(x0+x1)/2}" cy="${y}" rx="${(x1-x0)/2+12}" ry="6" fill="none" stroke="#111" stroke-width="1"/><text x="${x1+18}" y="${y-2}" font-size="10.5" font-weight="700">${esc(tag)}</text><text x="${x1+18}" y="${y+11}" font-size="9" fill="#555">${esc(trunc(spec,30))}</text>`;
const iecLamp=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="#111" stroke-width="1.3"/><line x1="${x-r*.7}" y1="${y-r*.7}" x2="${x+r*.7}" y2="${y+r*.7}" stroke="#111" stroke-width="1.2"/><line x1="${x-r*.7}" y1="${y+r*.7}" x2="${x+r*.7}" y2="${y-r*.7}" stroke="#111" stroke-width="1.2"/>`;
const iecEarth=(x,y)=>`<line x1="${x}" y1="${y}" x2="${x}" y2="${y+8}" stroke="#111" stroke-width="1"/><line x1="${x-8}" y1="${y+8}" x2="${x+8}" y2="${y+8}" stroke="#111" stroke-width="1.3"/><line x1="${x-5}" y1="${y+11}" x2="${x+5}" y2="${y+11}" stroke="#111" stroke-width="1.1"/><line x1="${x-2.5}" y1="${y+14}" x2="${x+2.5}" y2="${y+14}" stroke="#111"/>`;
const PEd='stroke-dasharray="10 3 2 3"';
function iecArea(EL,SH,sh){const E=S().elec;const K=iecBox();const{dl,dr,dt,db}=K;const items=sh.items;const n=items.length;const pre=(E.dwgPrefix||'LT-E').trim();
 const slot=Math.min(240,(dr-dl-150)/Math.max(n,4));const x0=dl+140;const cxOf=i=>x0+slot*(i+.5);
 const yBox=dt+20,yCab=dt+88,yTerm=dt+124,yL=dt+160,yN=dt+178,yPE=dt+196,yDev=dt+238,hDev=112,yDA=dt+382,yX=dt+432,yW=dt+468,yF=dt+500,yFe=db-62;
 let s='',wn=1,en=1,tn=1,xn=1;const T9=(x,y,t,o)=>`<text x="${x}" y="${y}" font-size="${(o&&o.fs)||9}"${o&&o.b?' font-weight="700"':''}${o&&o.c?` fill="${o.c}"`:''}${o&&o.a?` text-anchor="${o.a}"`:''}>${esc(t)}</text>`;
 const groups=[];items.forEach((it,i)=>{const g=groups[groups.length-1];if(g&&g.c===it.c)g.b=i;else groups.push({c:it.c,a:i,b:i})});
 groups.forEach((g,gi)=>{const c=g.c;const gx=cxOf(g.a)-slot/2+12;const bw=Math.min(300,Math.max(190,cxOf(g.b)+slot/2-gx-20));
  s+=`<rect x="${gx}" y="${yBox}" width="${bw}" height="46" fill="none" stroke="#111" stroke-width="1" stroke-dasharray="6 4"/>`+T9(gx+7,yBox+16,trunc(`+${sh.db.tag} circuit ${c.tag} · electrical contractor`,Math.floor(bw/5.4)),{fs:9.5})+T9(gx+7,yBox+33,trunc(`${protTxt(c.prot)} · ${fmt(c.W,0)} W`,Math.floor(bw/5)),{c:'#555'});
  const sx=[gx+24,gx+56,gx+88];const t0=xn;xn+=3;
  s+=`<line x1="${sx[0]}" y1="${yBox+46}" x2="${sx[0]}" y2="${yL}" stroke="#111"/><line x1="${sx[1]}" y1="${yBox+46}" x2="${sx[1]}" y2="${yN}" stroke="#111"/><line x1="${sx[2]}" y1="${yBox+46}" x2="${sx[2]}" y2="${yPE}" stroke="#111" ${PEd}/>`;
  s+=iecCable(sx[0],sx[2],yCab,`-W${String(wn++).padStart(2,'0')}`,c.prot.cable)+iecTerm(sx[0],yTerm,t0,'-X1')+iecTerm(sx[1],yTerm,t0+1)+iecTerm(sx[2],yTerm,t0+2);
  const bx1=cxOf(g.b)+slot/2-20;
  s+=`<line x1="${sx[0]}" y1="${yL}" x2="${bx1}" y2="${yL}" stroke="#111" stroke-width="1.3"/><line x1="${sx[1]}" y1="${yN}" x2="${bx1}" y2="${yN}" stroke="#111" stroke-width="1.3"/><line x1="${sx[2]}" y1="${yPE}" x2="${bx1}" y2="${yPE}" stroke="#111" stroke-width="1.3" ${PEd}/>`+T9(bx1+4,yL+4,`L${gi+1}`,{b:1,fs:10})+T9(bx1+4,yN+4,`N${gi+1}`,{b:1,fs:10})+T9(bx1+4,yPE+4,'PE',{b:1,fs:10})});
 const buses=[...new Set(items.flatMap(it=>it.d.addr.map(a=>a.bus)))].sort((a,b)=>a-b);const yBus=b=>yDA+buses.indexOf(b)*26;
 buses.forEach(b=>{const y=yBus(b),src=EL.busSrc[b];const xe=cxOf(n-1)+slot/2-10;s+=`<line x1="${dl+12}" y1="${y}" x2="${xe}" y2="${y}" stroke="#111" stroke-width="1.1"/><line x1="${dl+12}" y1="${y+10}" x2="${xe}" y2="${y+10}" stroke="#111" stroke-width="1.1"/>`+T9(xe+4,y+3,'DA+',{b:1})+T9(xe+4,y+13,'DA−',{b:1});
  if(buses.indexOf(b)===0||true){s+=T9(dl+12,y-30,`DALI loop ${b}`,{b:1,fs:9.5})+T9(dl+12,y-18,trunc(`← ${src?`-A${src.mi} ${src.mod.model||'DALI module'}`:'DALI bus PSU'}`,26),{c:'#1c64c8',fs:8.5})+T9(dl+12,y-7,trunc(src?`loop ${src.loop}${src.panel?' · '+src.panel.tag:''} /${pre}-01`:`unassigned /${pre}-01`,26),{c:'#1c64c8',fs:8.5})}});
 items.forEach((it,i)=>{const d=it.d,cx=cxOf(i);const T=`-T${tn++}`;const bx=cx-slot/2+14,bw=slot-28;const tL=bx+20,tN=bx+bw/2,tPE=bx+bw-20;const I=d.info||{};
  const out230=/230/.test(d.out||'');const ch=Math.floor((bw-12)/5.1);
  s+=`<line x1="${tL}" y1="${yL}" x2="${tL}" y2="${yDev}" stroke="#111"/>${iecDot(tL,yL)}<line x1="${tN}" y1="${yN}" x2="${tN}" y2="${yDev}" stroke="#111"/>${iecDot(tN,yN)}<line x1="${tPE}" y1="${yPE}" x2="${tPE}" y2="${yDev}" stroke="#111" ${PEd}/>${iecDot(tPE,yPE)}`;
  s+=`<rect x="${bx}" y="${yDev}" width="${bw}" height="${hDev}" fill="#fff" stroke="#111" stroke-width="1.2"/>`+T9(bx,yDev-7,T,{b:1,fs:11})+T9(bx+bw,yDev-7,d.tag,{a:'end',c:'#555'})+T9(tL,yDev+11,'L',{a:'middle',fs:8})+T9(tN,yDev+11,'N',{a:'middle',fs:8})+T9(tPE,yDev+11,'PE',{a:'middle',fs:8});
  const mk=(I.maker||I.part)?`${I.maker||''} ${I.part||''}`.trim():'Make / part no. TBC';
  const l1=d.kind==='led'?`${I.dt||'DALI'} · ${I.ch||1} ch · ${I.v||24} V CV`:(out230?(d.integral?'Integral driver in fitting':d.model):`${I.dt||'DALI'} · ${d.out}`);
  const l2=d.kind==='led'?`Rated ${fmt(I.w||d.unitW||0,0)} W · load ${fmt(d.W,0)} W${I.w?` (${fmt(d.W/I.w*100,0)}%)`:''}`:`Load ${fmt(d.W,0)} W${I.w?` · rated ${fmt(I.w,0)} W`:''}`;
  const l3=[I.vin||'230 V AC',I.iout?'out '+I.iout:'',I.ip||''].filter(Boolean).join(' · ');
  s+=T9(bx+6,yDev+28,trunc(mk,Math.floor((bw-12)/5.9)),{b:1,fs:9.5})+T9(bx+6,yDev+42,trunc(l1,ch))+T9(bx+6,yDev+55,trunc(l2,ch))+T9(bx+6,yDev+68,trunc(l3,ch),{c:'#555'})+(I.size?T9(bx+6,yDev+81,trunc(I.size,ch),{c:'#555'}):'')+T9(bx+6,yDev+94,trunc(d.addr.length?d.addr.map(a=>`DALI ${a.bus}.${a.a}`).join(', '):'no DALI address',ch),{c:'#1c64c8'});
  const oP=bx+20,oM=bx+52,dA=bx+bw-42,dB=bx+bw-18;const ob=yDev+hDev;
  s+=T9(oP,ob-4,out230?'L′':'+',{a:'middle',fs:8.5})+T9(oM,ob-4,out230?'N':'−',{a:'middle',fs:8.5});
  if(d.addr.length){const y=yBus(d.addr[0].bus);s+=T9(dA,ob-4,'DA',{a:'middle',fs:8})+T9(dB,ob-4,'DA',{a:'middle',fs:8})+`<line x1="${dA}" y1="${ob}" x2="${dA}" y2="${y}" stroke="#111"/>${iecDot(dA,y)}<line x1="${dB}" y1="${ob}" x2="${dB}" y2="${y+10}" stroke="#111"/>${iecDot(dB,y+10)}`}
  const xa=xn;xn+=2;const L0=d.loads[0]||{};const lenMax=Math.max(0,...d.loads.map(l=>+l.len||0));
  s+=`<line x1="${oP}" y1="${ob}" x2="${oP}" y2="${yF}" stroke="#111"/><line x1="${oM}" y1="${ob}" x2="${oM}" y2="${yF}" stroke="#111"/>`+iecTerm(oP,yX,xa,'-X1')+iecTerm(oM,yX,xa+1)+
   iecCable(oP,oM,yW,`-W${String(wn++).padStart(2,'0')}`,out230?(E.cFx||'3G1.5 mm²'):(L0.mm2?`2×${L0.mm2} mm²`:(E.cLed||'2-core'))+(lenMax?` · ${fmt(lenMax,1)} m`:''));
  const room=(it.c.area||sh.area||'');s+=`<rect x="${bx-6}" y="${yF}" width="${bw+12}" height="${yFe-yF}" fill="none" stroke="#555" stroke-width="1" stroke-dasharray="7 4"/>`+T9(bx+bw+2,yF+13,trunc('+'+room,Math.floor((bw-60)/5.2)),{fs:9,a:'end'});
  const rows=Math.max(1,Math.floor((yFe-yF-30)/40));const L=d.loads;const show=L.length>rows?L.slice(0,rows-1):L;let y=yF+36;
  s+=`<line x1="${oP}" y1="${yF}" x2="${oP}" y2="${y+(show.length-1)*40}" stroke="#111"/><line x1="${oM}" y1="${yF}" x2="${oM}" y2="${y+(show.length-1)*40+14}" stroke="#111"/>`;
  const lx=oM+26,tw=Math.floor((bx+bw-lx-14)/5.3);
  for(const ld of show){s+=`${iecDot(oP,y)}<line x1="${oP}" y1="${y}" x2="${lx-9}" y2="${y}" stroke="#111"/><path d="M${lx} ${y+9} V${y+14} H${oM}" fill="none" stroke="#111"/>${iecDot(oM,y+14)}`+iecLamp(lx,y,9)+
    T9(lx+14,y-1,trunc(`-E${en++} ${ld.ref||''}`,tw),{b:1,fs:9.5})+T9(lx+14,y+12,trunc(ld.sym==='strip'?`${fmt(ld.m||0,2)} m · ${fmt(ld.W||0,0)} W`:`${ld.cat||'fixture'} · ${fmt(ld.W||0,0)} W`,tw),{c:'#555',fs:8.5});y+=40}
  if(L.length>show.length){s+=T9(bx,y,`+${L.length-show.length} more (see schedule)`,{c:'#555',fs:8.5})}
 });
 const tot=items.reduce((a,it)=>a+it.d.W,0);
 const notes=[`-T: ${E.V||230} V AC supply from +${sh.db.tag}${sh.db.panel?' (fed from '+sh.db.panel.tag+')':''}. Load on this sheet ${fmt(tot,0)} W. Drivers and loads shown detached, one current path per device.`,
  `-E: LED strip sections and fittings (lamp symbol, IEC 60617). DALI addresses are provisional until commissioning. Conductor colours: BN line, BU neutral, GNYE earth.`,
  `Driver make and part numbers from the driver library (Power › Drivers & DALI). Cross-references read sheet number, e.g. /${pre}-01 = DALI modules and control panels.`];
 s+=notes.map((t,i)=>T9(dl+12,db-42+i*14,t,{fs:9,c:'#444'})).join('');
 const title=`Circuit diagram · ${sh.area}`;const circ=[...new Set(items.map(it=>it.c.tag))];
 const desc=`${sh.parts>1?`Part ${sh.part} of ${sh.parts} · `:''}${sh.db.tag} ${circ.join(', ')} → -X1 → drivers -T1…-T${tn-1} → field devices -E1…-E${en-1}`;
 const loc=`=LTG lighting · +${sh.db.tag} ${sh.db.deck||''} board · +${sh.area}`;
 return{svg:iecFrame(s,iecMeta(sh,title,desc,SH.all.length,loc)),title}}
function sheetSVG(EL,SH,sh){return iecArea(EL,SH,sh)}
function indexSVG(EL,SH){const E=S().elec;const total=SH.all.length;const today=new Date().toISOString().slice(0,10);let y=60;
 let s=`<text x="40" y="${y}" font-size="26" font-weight="800">${esc(X.PROJ.name||'Project')} – lighting electrical schematics</text><text x="40" y="${y+26}" font-size="13" fill="#555">Sheet index, legend and summary · ${today}</text>`;y+=64;
 const sum=[['Distribution boards',EL.dbs.length],['Final circuits',EL.dbs.reduce((a,d)=>a+d.circuits.length,0)],['Drivers / devices',EL.devs.length],['DALI addresses',EL.addr],['DALI buses',EL.buses],['Connected load',fmt(EL.W/1000,2)+' kW']];
 sum.forEach(([a,b],i)=>{const x=40+i*200;s+=`<rect x="${x}" y="${y}" width="186" height="62" rx="6" fill="#f6f6f7" stroke="#ddd"/><text x="${x+12}" y="${y+22}" font-size="10" fill="#777">${esc(a.toUpperCase())}</text><text x="${x+12}" y="${y+48}" font-size="20" font-weight="800">${esc(b)}</text>`});y+=92;
 s+=`<text x="40" y="${y-6}" font-size="12"><tspan font-weight="700">${esc(SH.ctl.no)}</tspan>  Control panels, DALI modules, board feeds and cable schedule</text>`;y+=22;const cols=[40,150,560,760,900,990,1080,1170];const hd=['Drawing','Area','Deck','Board','Circuits','Devices','Load W','DALI'];s+=`<rect x="34" y="${y-16}" width="1220" height="24" fill="#111"/>`;hd.forEach((h,i)=>s+=`<text x="${cols[i]}" y="${y}" font-size="11" font-weight="700" fill="#fff">${h}</text>`);y+=22;
 const rows=SH.sheets.slice(0,36);rows.forEach((sh,i)=>{const devs=sh.items.map(x=>x.d);const W=devs.reduce((a,d)=>a+d.Win,0);if(i%2)s+=`<rect x="34" y="${y-15}" width="1220" height="22" fill="#f6f6f7"/>`;
  [sh.no,trunc(sh.area+(sh.parts>1?` (${sh.part}/${sh.parts})`:''),56),sh.db.deck||'—',sh.db.tag,String(sh.circuits.length),String(devs.length),fmt(W,0),String(devs.reduce((a,d)=>a+d.addr.length,0))].forEach((v,j)=>s+=`<text x="${cols[j]}" y="${y}" font-size="11"${j===0?' font-weight="700"':''}>${esc(v)}</text>`);y+=22});
 if(SH.sheets.length>rows.length)s+=`<text x="40" y="${y+4}" font-size="11" fill="#777">+ ${SH.sheets.length-rows.length} more sheets</text>`;
 const types=[...new Set(S().fx.map(f=>f.type))].map(ftype).filter(Boolean);
 return frame(`<rect x="20" y="20" width="1240" height="1091" fill="none" stroke="#ccc"/>${s}<rect x="1270" y="20" width="310" height="80" fill="#fff" stroke="#111" stroke-width="1.6"/><text x="1282" y="42" font-size="9" fill="#777">SUPPLY</text><text x="1282" y="60" font-size="12">${esc(E.V||230)} V AC · ${esc(devProt(E))}</text><text x="1282" y="80" font-size="12">Cable ${esc(E.cable||'3G1.5 mm²')}</text>${legendBox(E,108,694,types)}${titleBlock(E,SH.index,total,'Index, legend and summary')}`)}
function cableSched(EL){const E=S().elec;const R=[];
 for(const db of EL.dbs){const c=db.cfg||{};R.push({Ref:db.tag+'-F',Function:'Board feeder',From:db.panel?`${db.panel.tag} · ${c.inc||'MCB 2P 32 A'}`:(c.fromTxt||'Supply'),To:db.tag,Cable:c.feeder||'3G6 mm²','Length (m)':'',Notes:c.loc?'Board at '+c.loc:''})}
 for(let b=1;b<=EL.buses;b++){const s=EL.busSrc[b];const n=EL.devs.filter(d=>d.addr.some(a=>a.bus===b));R.push({Ref:'DALI-'+b,Function:'DALI bus',From:s?`${s.panel?s.panel.tag+' · ':''}M${s.mi} ${s.mod.model||''} loop ${s.loop}`:'Unassigned DALI bus PSU',To:`${n.length} devices (${[...new Set(n.map(d=>d.db))].join(', ')})`,Cable:E.cDali,'Length (m)':'',Notes:'Max 300 m per bus, 2 V drop'})}
 for(const db of EL.dbs)for(const c of db.circuits)R.push({Ref:c.tag,Function:'Final circuit',From:`${db.tag} · ${protTxt(c.prot)}`,To:c.devs.map(d=>d.tag).join(', '),Cable:c.prot.cable,'Length (m)':'',Notes:`${fmt(c.W,0)} W · ${c.area}`});
 for(const d of EL.devs)for(const L of d.loads){if(L.sym==='strip')R.push({Ref:L.cid,Function:'LED output 24 V',From:d.tag,To:L.ref,Cable:L.mm2?`2×${L.mm2} mm²`:E.cLed,'Length (m)':L.len?+L.len.toFixed(1):'',Notes:`${fmt(L.W||0,0)} W`});else if(!d.integral&&d.out!=='230 V')R.push({Ref:d.tag+'-'+L.ref,Function:'Fixture output',From:d.tag,To:L.ref,Cable:E.cFx,'Length (m)':'',Notes:d.out})}
 return R}
function ctlSVG(EL,SH,sh){const E=S().elec;let s=`<text x="40" y="60" font-size="26" font-weight="800">Lighting control panels, DALI and cables</text><text x="40" y="86" font-size="13" fill="#555">Where each board and DALI bus is fed from, the DALI modules, breakers and cable types</text>`;
 const y0=120;let yp=y0,yb=y0,yd=y0;const pY={},bY={};
 for(const p of E.panels){const mods=E.mods.filter(m=>m.panel===p.id);const h=118+mods.reduce((a,m)=>a+20+Math.max(1,+m.loops||1)*16,0);pY[p.id]=yp+30;
  s+=`<rect x="40" y="${yp}" width="340" height="${h}" rx="6" fill="#f6f6f7" stroke="#111" stroke-width="2"/><rect x="40" y="${yp}" width="340" height="28" rx="6" fill="#111"/><text x="52" y="${yp+19}" font-size="13" font-weight="800" fill="#fff">${esc(p.tag)} · ${esc(trunc(p.name,30))}</text>
  <text x="52" y="${yp+46}" font-size="11">Location: ${esc(trunc(p.loc||'—',40))}</text><text x="52" y="${yp+62}" font-size="11">Supply: ${esc(trunc(p.supply||'—',42))}</text><text x="52" y="${yp+78}" font-size="11">Incoming: ${esc(trunc(p.inc||'—',22))} · ${esc(trunc(p.feeder||'',16))}</text><text x="52" y="${yp+100}" font-size="10" fill="#777">DALI MODULES</text>`;
  let my=yp+118;if(!mods.length)s+=`<text x="52" y="${my}" font-size="11" fill="#999">None in this panel</text>`;
  for(const m of mods){const mi=E.mods.indexOf(m)+1;s+=`<text x="52" y="${my}" font-size="11.5" font-weight="700">M${mi} · ${esc(trunc(m.model||'DALI module',38))}</text>`;my+=16;
   for(let l=1;l<=Math.max(1,+m.loops||1);l++){const b=EL.slots.findIndex(x=>x.mod===m&&x.loop===l)+1;s+=`<rect x="62" y="${my-9}" width="8" height="8" fill="#9b30d9"/><text x="76" y="${my}" font-size="11" fill="#9b30d9">loop ${l} → ${b&&b<=EL.buses?'DALI bus '+b:'spare'}</text>`;my+=16}my+=4}
  yp+=h+16}
 for(const db of EL.dbs){const c=db.cfg||{};bY[db.tag]=yb+30;const h=96;s+=`<rect x="470" y="${yb}" width="330" height="${h}" rx="4" fill="#fff" stroke="#111" stroke-width="2"/><text x="482" y="${yb+20}" font-size="13" font-weight="800">${esc(db.tag)} · ${esc(trunc(db.name,26))}</text>
  <text x="482" y="${yb+38}" font-size="11">Incoming ${esc(c.inc||'MCB 2P 32 A')} · feeder ${esc(trunc(c.feeder||'3G6 mm²',14))}</text><text x="482" y="${yb+54}" font-size="11">Location: ${esc(trunc(c.loc||'—',36))}</text><text x="482" y="${yb+70}" font-size="11">${db.circuits.length} final circuits · ${esc(trunc(protTxt(db.circuits[0]?db.circuits[0].prot:{dev:E.dev||'RCBO',A:E.mcbA||10}),20))} · ${fmt(db.W,0)} W</text><text x="482" y="${yb+86}" font-size="10" fill="#777">Fed from ${esc(db.panel?db.panel.tag:(c.fromTxt||'not set'))}</text>`;
  if(db.panel&&pY[db.panel.id]!=null){const py=pY[db.panel.id];s+=`<path d="M380 ${py} H425 V${yb+30} H470" fill="none" stroke="#111" stroke-width="2"/><text x="430" y="${yb+26}" font-size="9" fill="#555">${esc(trunc(c.feeder||'3G6 mm²',8))}</text>`}
  yb+=h+14}
 for(let b=1;b<=EL.buses;b++){const x=EL.busSrc[b];const n=EL.devs.filter(d=>d.addr.some(a=>a.bus===b));const ad=n.reduce((a,d)=>a+d.addr.filter(q=>q.bus===b).length,0);const areas=[...new Set(n.map(d=>d.area))];
  s+=`<rect x="890" y="${yd}" width="360" height="58" rx="4" fill="#fbf5ff" stroke="#9b30d9" stroke-width="1.6"/><text x="902" y="${yd+19}" font-size="13" font-weight="800" fill="#9b30d9">DALI bus ${b} · ${ad} addresses</text><text x="902" y="${yd+35}" font-size="11">${x?'From M'+x.mi+' loop '+x.loop+(x.panel?' in '+esc(x.panel.tag):''):'<tspan fill="#d33" font-weight="700">No DALI module: add one</tspan>'}</text><text x="902" y="${yd+50}" font-size="10" fill="#555">${esc(trunc(areas.join(', '),58))}</text>`;
  if(x&&x.panel&&pY[x.panel.id]!=null){const py=pY[x.panel.id]+20;s+=`<path d="M380 ${py} H392 V${y0-10} H845 V${yd+29} H890" fill="none" stroke="#9b30d9" stroke-width="1.5" stroke-dasharray="6 4"/>`}yd+=68}
 let y=Math.max(yp,yb,yd)+20;s+=`<text x="40" y="${y}" font-size="15" font-weight="800">Cable schedule</text><text x="190" y="${y}" font-size="11" fill="#777">feeders, DALI buses and final circuits · LED and fixture outputs are in the Excel export (Cable schedule tab)</text>`;y+=20;
 const cols=[40,150,280,560,820,1040];const hd=['Ref','Function','From','To','Cable','Notes'];s+=`<rect x="34" y="${y-14}" width="1220" height="22" fill="#111"/>`;hd.forEach((h,i)=>s+=`<text x="${cols[i]}" y="${y+1}" font-size="11" font-weight="700" fill="#fff">${h}</text>`);y+=22;
 const rows=cableSched(EL).filter(r=>r.Function==='Board feeder'||r.Function==='DALI bus'||r.Function==='Final circuit');const room=Math.max(0,Math.floor((1095-y)/19));
 rows.slice(0,room).forEach((r,i)=>{if(i%2)s+=`<rect x="34" y="${y-13}" width="1220" height="19" fill="#f6f6f7"/>`;[r.Ref,r.Function,trunc(r.From,40),trunc(r.To,36),trunc(r.Cable,30),trunc(r.Notes,30)].forEach((v,j)=>s+=`<text x="${cols[j]}" y="${y}" font-size="10.5"${j===0?' font-weight="700"':''}>${esc(v)}</text>`);y+=19});
 if(rows.length>room)s+=`<text x="40" y="${y+2}" font-size="10.5" fill="#d33">+ ${rows.length-room} more rows in the Excel cable schedule</text>`;
 const types=[...new Set(S().fx.map(f=>f.type))].map(ftype).filter(Boolean);
 return frame(`<rect x="20" y="20" width="1240" height="1091" fill="none" stroke="#ccc"/>${s}<rect x="1270" y="20" width="310" height="80" fill="#fff" stroke="#111" stroke-width="1.6"/><text x="1282" y="42" font-size="9" fill="#777">SYSTEM</text><text x="1282" y="60" font-size="12">${E.panels.length} panel${E.panels.length===1?'':'s'} · ${E.mods.length} DALI module${E.mods.length===1?'':'s'}</text><text x="1282" y="80" font-size="12">${EL.buses} DALI bus${EL.buses===1?'':'es'}${EL.unassigned?` · <tspan fill="#d33">${EL.unassigned} unassigned</tspan>`:''}</text>${legendBox(E,108,694,types)}${titleBlock(E,sh,SH.all.length,'Control panels, DALI and cables')}`)}
window.__lxSheet=no=>{const EL=elec(),SH=elecSheets(EL);const sh=no?SH.all.find(x=>x.no===no):SH.sheets[0];return{list:SH.all.map(x=>x.no+' '+(x.area||'')+' '+(x.items?x.items.length:'')),svg:sh?sheetSVGOf(EL,SH,sh).svg:''}};
function unframe(svg){return svg.replace(/^<svg[^>]*>/,'').replace(/<\/svg>$/,'').replace(/^<rect width="\d+" height="\d+" fill="#fff"\/><rect x="10" y="10"[^>]*\/>/,'')}
function sheetSVGOf(EL,SH,sh){if(sh.ctl)return{svg:iecWrap(unframe(ctlSVG(EL,SH,sh)),sh,SH,'Control panels, DALI modules and cables','Lighting control panels -A, DALI loops, distribution boards and cable schedule'),title:'Control panels, DALI and cables'};return sh.index?{svg:iecWrap(unframe(indexSVG(EL,SH)),SH.index,SH,'Index, legend and summary','Sheet list, symbols legend and project electrical summary'),title:'Index, legend and summary'}:sheetSVG(EL,SH,sh)}
async function svgPng(svg,w,h,scale){const img=new Image();const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));try{img.src=url;await img.decode()}finally{setTimeout(()=>URL.revokeObjectURL(url),1000)}
 const c=document.createElement('canvas');c.width=Math.round(w*scale);c.height=Math.round(h*scale);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
 const b=await new Promise(r=>c.toBlob(r,'image/png'));return new Uint8Array(await b.arrayBuffer())}
async function sheetsToPdf(doc,list){const EL=elec();if(!EL.devs.length)return 0;const SH=elecSheets(EL);const all=SH.all;const pick=list?all.filter(s=>list.includes(s.no)):all;
 for(const sh of pick){const{svg}=sheetSVGOf(EL,SH,sh);const png=await doc.embedPng(await svgPng(svg,PW_,PH_,2));const pg=doc.addPage([1191,842]);pg.drawImage(png,{x:0,y:0,width:1191,height:842})}return pick.length}
async function elecToPdf(doc){return sheetsToPdf(doc,null)}
const fileSafe=s=>String(s).replace(/[^A-Za-z0-9 ._-]+/g,' ').replace(/\s+/g,' ').trim();
async function dlSheets(nos,btn){if(btn)btn.disabled=true;try{const{PDFDocument}=PDFLib;const doc=await PDFDocument.create();const n=await sheetsToPdf(doc,nos);if(!n){X.toast('Nothing to wire yet.');return}
  let name=(X.PROJ.name||'Lighting')+' schematics';if(nos&&nos.length===1){const EL=elec(),SH=elecSheets(EL);const sh=SH.all.find(s=>s.no===nos[0]);name=`${X.PROJ.name||'Lighting'} ${sh.no} ${sh.index?'Index':sh.ctl?'Control and cables':sh.area}`}
  X.saveFile(fileSafe(name)+'.pdf',new Blob([await doc.save()],{type:'application/pdf'}))}catch(x){X.toast('PDF failed: '+(x.message||x))}finally{if(btn)btn.disabled=false}}
function dlSvg(no){const EL=elec(),SH=elecSheets(EL);const sh=SH.all.find(s=>s.no===no);if(!sh)return;const{svg}=sheetSVGOf(EL,SH,sh);X.saveFile(fileSafe(`${X.PROJ.name||'Lighting'} ${sh.no} ${sh.index?'Index':sh.ctl?'Control and cables':sh.area}`)+'.svg',new Blob([svg],{type:'image/svg+xml'}))}
function sheetRows(SH,act){return SH.all.map(sh=>`<tr class="pick${act===sh.no?' on':''}" data-sh="${esc(sh.no)}"><td><b>${esc(sh.no)}</b></td><td>${esc(sh.index?'Index, legend & summary':sh.ctl?'Control panels, DALI & cables':sh.area+(sh.parts>1?` (${sh.part}/${sh.parts})`:''))}<div class="sub">${sh.index||sh.ctl?'':esc(sh.db.tag)+' · '+sh.circuits.length+' circuit'+(sh.circuits.length===1?'':'s')}</div></td><td class="n" style="white-space:nowrap"><button data-pdf="${esc(sh.no)}" class="sm">PDF</button> <button data-svg="${esc(sh.no)}" class="sm">SVG</button></td></tr>`).join('')}
function bindSheetBtns(root,onPick){root.querySelectorAll('[data-pdf]').forEach(b=>b.onclick=e=>{e.stopPropagation();dlSheets([b.dataset.pdf],b)});root.querySelectorAll('[data-svg]').forEach(b=>b.onclick=e=>{e.stopPropagation();dlSvg(b.dataset.svg)});if(onPick)root.querySelectorAll('[data-sh]').forEach(tr=>tr.onclick=()=>onPick(tr.dataset.sh))}
function paneEl(){const el=$('#p-el');const E=S().elec;const EL=elec();const SH=elecSheets(EL);const dis=X.CAN?'':' disabled';
 el.innerHTML=`<div class="sub">Lighting electrical schematics</div><div class="big">${SH.all.length} sheets</div><div class="sub">${EL.dbs.length} board${EL.dbs.length===1?'':'s'} · ${EL.dbs.reduce((s,d)=>s+d.circuits.length,0)} circuits · ${EL.devs.length} drivers and devices · ${EL.addr} DALI addresses on ${EL.buses} bus${EL.buses===1?'':'es'} · ${fmt(EL.W/1000,2)} kW</div>
 <div class="row2"><button class="pri" id="elOpen">Open schematic sheets</button><button id="elAll">Download all (PDF)</button></div>
 ${EL.devs.length?`<h2>Sheets</h2><p class="note">One A3 sheet per area, each with its legend, area details and title block. Download one sheet or all of them.</p><div class="scroll"><table><tbody>${sheetRows(SH)}</tbody></table></div>`:'<div class="empty">Nothing to wire yet: draw LED lines or place fixtures.</div>'}
 <h2>Control panels</h2><p class="note">The LCC panel or Lutron panel where the DALI modules and board feeds come from. Also in <b>Setup</b> (bottom of the step bar), with decks, rooms and boards.</p>
 ${E.panels.map((pn,i)=>`<div class="fxc" style="grid-template-columns:1fr"><div class="fld" style="margin:0"><label>Tag</label><input data-pn="${i}" data-k="tag" value="${esc(pn.tag)}"${dis}><label>Name</label><input data-pn="${i}" data-k="name" value="${esc(pn.name||'')}"${dis}><label>Location</label><input data-pn="${i}" data-k="loc" value="${esc(pn.loc||'')}"${dis}><label>Supply from</label><input data-pn="${i}" data-k="supply" value="${esc(pn.supply||'')}"${dis}><label>Incoming breaker</label><input data-pn="${i}" data-k="inc" value="${esc(pn.inc||'')}"${dis}><label>Feeder cable</label><input data-pn="${i}" data-k="feeder" value="${esc(pn.feeder||'')}"${dis}></div>${X.CAN?`<div class="row2" style="margin:4px 0 0"><button data-pndel="${i}" class="sm">Remove panel</button></div>`:''}</div>`).join('')}
 ${X.CAN?'<div class="row2"><button id="pnAdd">Add LCC panel</button></div>':''}
 <h2>DALI modules</h2><p class="note">${EL.buses} DALI bus${EL.buses===1?'':'es'} needed · ${EL.slots.length} loop${EL.slots.length===1?'':'s'} available${EL.unassigned?` · <span class="bad">${EL.unassigned} bus${EL.unassigned===1?'':'es'} without a module</span>`:''}. Buses are given to module loops in order.</p>
 ${E.mods.length?`<table><thead><tr><th>#</th><th>Module</th><th class="n">Loops</th><th>Panel</th><th></th></tr></thead><tbody>${E.mods.map((m,i)=>`<tr><td>M${i+1}</td><td><input data-md="${i}" data-k="model" value="${esc(m.model)}" list="modList"${dis}></td><td><input data-md="${i}" data-k="loops" type="number" min="1" max="8" value="${esc(m.loops)}" style="width:52px"${dis}></td><td><select data-md="${i}" data-k="panel"${dis}>${E.panels.map(pn=>`<option value="${esc(pn.id)}"${pn.id===m.panel?' selected':''}>${esc(pn.tag)}</option>`).join('')}</select></td><td>${X.CAN?`<button data-mddel="${i}" class="sm">×</button>`:''}</td></tr>`).join('')}</tbody></table><datalist id="modList">${['Lutron LQSE-2DAL-D · 2 DALI loops','Lutron QSNE-2DAL-D · 2 DALI loops','Generic DALI-2 gateway · 1 loop','Generic DALI bus PSU · 1 loop'].map(x=>`<option value="${x}">`).join('')}</datalist><p class="note">${Object.entries(EL.busSrc).map(([b,x])=>`Bus ${b} ← ${x?'M'+x.mi+' loop '+x.loop:'<span class="bad">none</span>'}`).join(' · ')}</p>`:'<div class="empty">No DALI modules yet.</div>'}
 ${X.CAN?`<div class="row2"><button id="mdAdd">Add Lutron DALI module</button>${EL.unassigned?`<button id="mdAuto" class="pri">Add modules for ${EL.unassigned} bus${EL.unassigned===1?'':'es'}</button>`:''}</div>`:''}
 <h2>Boards and feeds</h2><div class="scroll"><table><thead><tr><th>Board</th><th>Fed from</th><th>Incoming breaker</th><th>Feeder cable</th><th>Location</th></tr></thead><tbody>${EL.dbs.map(db=>{const c=db.cfg||{};return`<tr><td><b>${esc(db.tag)}</b></td><td><select data-bd="${esc(db.tag)}" data-k="from"${dis}>${E.panels.map(pn=>`<option value="${esc(pn.id)}"${db.panel&&db.panel.id===pn.id?' selected':''}>${esc(pn.tag)}</option>`).join('')}<option value=""${!db.panel?' selected':''}>Other / not set</option></select></td><td><input data-bd="${esc(db.tag)}" data-k="inc" value="${esc(c.inc||'MCB 2P 32 A')}"${dis}></td><td><input data-bd="${esc(db.tag)}" data-k="feeder" value="${esc(c.feeder||'3G6 mm²')}"${dis}></td><td><input data-bd="${esc(db.tag)}" data-k="loc" value="${esc(c.loc||'')}" placeholder="e.g. ${esc(db.deck||'deck')} lobby"${dis}></td></tr>`}).join('')}</tbody></table></div>
 <h2>Breakers per circuit</h2><p class="note">Change the breaker or cable of one circuit; leave the default to follow the circuit rules below.</p><div class="scroll" style="max-height:340px"><table><thead><tr><th>Circuit</th><th>Area</th><th class="n">W</th><th>Breaker</th><th class="n">A</th><th>Cable</th></tr></thead><tbody>${EL.dbs.flatMap(db=>db.circuits).map(c=>`<tr><td><b>${esc(c.tag)}</b></td><td>${esc(trunc(c.area,22))}</td><td class="n">${fmt(c.W,0)}</td><td><select data-cb="${esc(c.tag)}" data-k="dev"${dis}>${opts(['RCBO','MCB','MCB + RCD'],c.prot.dev)}</select></td><td><input data-cb="${esc(c.tag)}" data-k="A" type="number" min="2" step="1" value="${esc(c.prot.A)}" style="width:56px"${dis}></td><td><input data-cb="${esc(c.tag)}" data-k="cable" value="${esc(c.prot.cable)}"${dis}></td></tr>`).join('')}</tbody></table></div>
 <h2>Cable types</h2><div class="fld"><label for="elCD">DALI bus cable</label><input id="elCD" value="${esc(E.cDali)}"${dis}><label for="elCL">LED output cable</label><input id="elCL" value="${esc(E.cLed)}"${dis}><label for="elCF">Fixture output cable</label><input id="elCF" value="${esc(E.cFx)}"${dis}></div><p class="note">LED output cables are sized per circuit from length and current (max drop set under Power &amp; DALI); the size shows on each LED circuit in the schematic. The final circuit cable is under Circuit rules.</p>
 <h2>Title block</h2><div class="fld"><label for="elPre">Drawing no. prefix</label><input id="elPre" value="${esc(E.dwgPrefix||'LT-E')}"${dis}><label for="elRev">Revision</label><input id="elRev" value="${esc(E.rev||'P1')}"${dis}><label for="elBy">Drawn by</label><input id="elBy" value="${esc(E.drawn||'Wave-AVI')}"${dis}><label for="elChk">Checked by</label><input id="elChk" value="${esc(E.checked||'')}"${dis}><label for="elRD">Revision date</label><input id="elRD" value="${esc(E.revDate||'')}" placeholder="today"${dis}><label for="elSt">Status (red)</label><input id="elSt" value="${esc(E.status||'Preliminary · not for construction')}"${dis}><label for="elPS">Project subtitle</label><input id="elPS" value="${esc(E.projSub||'Lighting control and power distribution')}"${dis}><label for="elCo">Company</label><input id="elCo" value="${esc(E.coName||'WAVE AVI PTE. LTD.')}"${dis}><label for="elCA">Company address</label><textarea id="elCA" rows="3"${dis}>${esc(E.coAddr||'68 Circular Road, #02-01\nSingapore 049422\nUEN 202605880K · www.waveavi.com')}</textarea></div>
 <h2>Circuit rules</h2><div class="fld"><label for="elV">Supply V</label><input id="elV" type="number" step="1" value="${esc(E.V)}"${dis}><label for="elD">Protection</label><select id="elD"${dis}>${opts(['RCBO','MCB','MCB + RCD'],E.dev)}</select><label for="elA">Rating A</label><input id="elA" type="number" step="1" value="${esc(E.mcbA)}"${dis}>
 <label for="elW">Max W per circuit</label><input id="elW" type="number" step="50" value="${esc(E.maxW)}"${dis}><label for="elN">Max drivers per circuit</label><input id="elN" type="number" step="1" value="${esc(E.maxDev)}"${dis}><label for="elE">Driver efficiency %</label><input id="elE" type="number" step="1" min="50" max="100" value="${Math.round((+E.eff||.9)*100)}"${dis}>
 <label for="elP">Fixtures per CC driver</label><input id="elP" type="number" step="1" min="1" value="${esc(E.perDrv||1)}"${dis}><label for="elC">Final circuit cable</label><input id="elC" value="${esc(E.cable)}"${dis}></div>
 <p class="note">One lighting board per deck. Each area (room) gets its own final circuits, so every sheet stands on its own. Drivers are packed into circuits up to the max load and max number of drivers. DALI addresses continue after the LED strip drivers; each bus takes up to ${esc((S().power||{}).perBus||64)} addresses.</p>
 ${Object.keys(EL.bom).length?`<h2>Fixture drivers and DALI</h2><table><tbody>${Object.entries(EL.bom).map(([k,v])=>`<tr><td>${esc(k)}</td><td class="n">${v}</td></tr>`).join('')}</tbody></table><p class="note">LED strip drivers and PSUs are listed under Power &amp; DALI.</p>`:''}`;
 const up=(id,fn)=>{const e=$('#'+id);if(e)e.onchange=()=>X.change(()=>fn(e.value))};up('elPre',v=>E.dwgPrefix=v||'LT-E');up('elRev',v=>E.rev=v);up('elBy',v=>E.drawn=v);up('elChk',v=>E.checked=v);up('elRD',v=>E.revDate=v);up('elSt',v=>E.status=v);up('elPS',v=>E.projSub=v);up('elCo',v=>E.coName=v);up('elCA',v=>E.coAddr=v);up('elV',v=>E.V=+v||230);up('elD',v=>E.dev=v);up('elA',v=>E.mcbA=+v||10);up('elW',v=>E.maxW=+v||1600);up('elN',v=>E.maxDev=+v||12);up('elE',v=>E.eff=Math.min(1,Math.max(.5,(+v||90)/100)));up('elP',v=>E.perDrv=Math.max(1,+v||1));up('elC',v=>E.cable=v);
 up('elCD',v=>E.cDali=v);up('elCL',v=>E.cLed=v);up('elCF',v=>E.cFx=v);
 el.querySelectorAll('[data-pn]').forEach(i=>i.onchange=()=>X.change(()=>{E.panels[+i.dataset.pn][i.dataset.k]=i.value}));
 el.querySelectorAll('[data-pndel]').forEach(b=>b.onclick=()=>X.change(()=>{const pn=E.panels[+b.dataset.pndel];E.panels.splice(+b.dataset.pndel,1);for(const m of E.mods)if(m.panel===pn.id)m.panel=(E.panels[0]||{}).id||''}));
 if($('#pnAdd'))$('#pnAdd').onclick=()=>X.change(()=>{const n=E.nextP++;E.panels.push({id:'P'+n,tag:'LCC-'+String(E.panels.length+1).padStart(2,'0'),name:'Lighting control cabinet',loc:'',supply:'From main switchboard',inc:'MCCB 3P 63 A',feeder:'5G16 mm²'})});
 el.querySelectorAll('[data-md]').forEach(i=>i.onchange=()=>X.change(()=>{const m=E.mods[+i.dataset.md];if(i.dataset.k==='loops')m.loops=Math.max(1,Math.min(8,+i.value||1));else{m[i.dataset.k]=i.value;if(i.dataset.k==='model'){const mm=/(\d+)\s*(?:DALI )?loops?/i.exec(i.value);if(mm)m.loops=+mm[1]}}}));
 el.querySelectorAll('[data-mddel]').forEach(b=>b.onclick=()=>X.change(()=>{E.mods.splice(+b.dataset.mddel,1)}));
 const addMod=()=>({id:'M'+E.nextM++,model:'Lutron LQSE-2DAL-D · 2 DALI loops',loops:2,panel:(E.panels[0]||{}).id||''});
 if($('#mdAdd'))$('#mdAdd').onclick=()=>X.change(()=>{E.mods.push(addMod())});
 if($('#mdAuto'))$('#mdAuto').onclick=()=>X.change(()=>{let need=EL.unassigned;while(need>0){const m=addMod();E.mods.push(m);need-=m.loops}});
 el.querySelectorAll('[data-bd]').forEach(i=>i.onchange=()=>X.change(()=>{const b=E.boards[i.dataset.bd]||(E.boards[i.dataset.bd]={});b[i.dataset.k]=i.value}));
 el.querySelectorAll('[data-cb]').forEach(i=>i.onchange=()=>X.change(()=>{const o=E.cb[i.dataset.cb]||(E.cb[i.dataset.cb]={});o[i.dataset.k]=i.dataset.k==='A'?(+i.value||10):i.value}));
 $('#elOpen').onclick=()=>openEl();$('#elAll').onclick=e=>dlSheets(null,e.target);bindSheetBtns(el,no=>openEl(no))}
function openEl(start){ensure();const ov=$('#vel');ov.hidden=false;bindOv(ov);const EL=elec();
 if(!EL.devs.length){ov.innerHTML=`<div class="ctl"><h3>Electrical schematics</h3><div class="note">Nothing to wire yet: draw LED lines or place fixtures first.</div></div><button class="x" id="elX">Close</button>`;$('#elX').onclick=()=>{ov.hidden=true};return}
 const SH=elecSheets(EL);const all=SH.all;let cur=all.find(s=>s.no===start)||all[0];let min=window.innerWidth<820;
 ov.innerHTML=`<div id="elBox" style="position:absolute;inset:0;background:#8a8d93"></div><div class="ctl" id="elC" style="max-width:340px"></div><button class="x" id="elX">Close</button>`;$('#elX').onclick=()=>{ov.hidden=true;ov.innerHTML=''};
 const panel=()=>{const c=$('#elC');c.classList.toggle('min',min);const i=all.indexOf(cur);
  c.innerHTML=`<div class="hd"><h3>Schematic sheets</h3><button id="elMin">${min?'Sheets':'Hide'}</button></div><div class="sub">${all.length} A3 sheets · ${EL.dbs.reduce((s,d)=>s+d.circuits.length,0)} circuits · ${EL.devs.length} devices</div>
  <div class="row2"><button id="elPrev"${i?'':' disabled'}>‹ Prev</button><button id="elNext"${i<all.length-1?'':' disabled'}>Next ›</button><button id="elFit">Fit page</button></div>
  <div class="row2"><button class="pri" id="elAll2">Download all (PDF)</button><button id="elThis">This sheet (PDF)</button></div>
  <div class="scroll" style="max-height:52vh"><table><tbody>${sheetRows(SH,cur.no)}</tbody></table></div><div class="note">Drag to pan, scroll or pinch to zoom.</div>`;
  $('#elMin').onclick=()=>{min=!min;panel()};$('#elPrev').onclick=()=>{cur=all[i-1];show()};$('#elNext').onclick=()=>{cur=all[i+1];show()};$('#elFit').onclick=()=>fitP();
  $('#elAll2').onclick=e=>dlSheets(null,e.target);$('#elThis').onclick=e=>dlSheets([cur.no],e.target);bindSheetBtns(c,no=>{cur=all.find(s=>s.no===no);show()})};
 let vb,s,set,fitP;
 const show=()=>{const{svg}=sheetSVGOf(EL,SH,cur);$('#elBox').innerHTML=svg.replace('<svg ','<svg class="elsvg" style="background:#8a8d93" preserveAspectRatio="xMidYMid meet" ');s=$('#elBox svg');const r=ov.getBoundingClientRect();
  fitP=()=>{const padL=(!min&&r.width>900)?360:20;const aw=r.width-padL-20,ah=r.height-40;const k=Math.min(aw/PW_,ah/PH_);const vw=r.width/k,vh=r.height/k;vb=[-(padL+(aw-PW_*k)/2)/k,-(20+(ah-PH_*k)/2)/k,vw,vh];set()};
  set=()=>s.setAttribute('viewBox',vb.join(' '));fitP();
  const P=new Map();let pz=null;s.addEventListener('pointerdown',e=>{s.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);if(P.size===2){const[a,b]=[...P.values()];pz={d:Math.hypot(a[0]-b[0],a[1]-b[1]),vb:vb.slice()}}});
  s.addEventListener('pointermove',e=>{if(!P.has(e.pointerId))return;const prev=P.get(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);const rr=s.getBoundingClientRect();const k=vb[2]/rr.width;
   if(P.size===2&&pz){const[a,b]=[...P.values()];const d=Math.hypot(a[0]-b[0],a[1]-b[1]);const f=pz.d/d;const cx=pz.vb[0]+pz.vb[2]/2,cy=pz.vb[1]+pz.vb[3]/2;vb=[cx-pz.vb[2]*f/2,cy-pz.vb[3]*f/2,pz.vb[2]*f,pz.vb[3]*f];set();return}
   vb[0]-=(e.clientX-prev[0])*k;vb[1]-=(e.clientY-prev[1])*k;set()});
  const end=e=>{P.delete(e.pointerId);if(P.size<2)pz=null};s.addEventListener('pointerup',end);s.addEventListener('pointercancel',end);
  s.addEventListener('wheel',e=>{e.preventDefault();const rr=s.getBoundingClientRect();const f=Math.exp(e.deltaY*0.0015);const mx=vb[0]+(e.clientX-rr.left)/rr.width*vb[2],my=vb[1]+(e.clientY-rr.top)/rr.height*vb[3];vb=[mx-(mx-vb[0])*f,my-(my-vb[1])*f,vb[2]*f,vb[3]*f];set()},{passive:false});panel()};
 show()}
function bindOv(ov){if(ov.dataset.bound)return;['pointerdown','wheel','dblclick','contextmenu','click'].forEach(e=>ov.addEventListener(e,ev=>ev.stopPropagation()));ov.dataset.bound=1}

/* ---------- totals & export ---------- */
const locOK=(t,XO)=>!XO||XO.loc==='All'||!t||t.area===XO.loc;
function fxRows(XO){return S().fx.filter(f=>locOK(ftype(f.type),XO)).slice().sort((a,b)=>a.ref.localeCompare(b.ref,undefined,{numeric:true})).map(f=>{const t=ftype(f.type)||{};const r=roomAt(f.sheet,[f.x,f.y]);const m=mppS(f.sheet);const sh=X.META.sheets[f.sheet]||{};return{Ref:f.ref,'Fixture type':t.code,Description:t.name,Maker:t.maker||'',Kind:t.cat,Location:t.area,Deck:f.deck||(r&&r.deck)||sh.deck||'',Room:fxRoom(f)==='No room'?'':fxRoom(f),Sheet:sh.label||'','Mounting height (m)':+mountH(f).toFixed(2),'Height set':f.h==null?'auto (ceiling)':'manual','Tilt (°)':+f.tilt||0,'Aim (°)':+f.rot||0,'X (m)':+(f.x*m).toFixed(3),'Y (m)':+(f.y*m).toFixed(3),'Power (W)':+t.w||0,'Lumens (lm)':+t.lm||0,'CCT (K)':cctOf(t),'Beam (°)':+t.beam||'',Control:t.ctrl,Driver:t.drv,'Lighting panel':(S().elec.panels.find(p=>p.id===f.pnl)||{}).tag||'Auto',Circuit:fxZone(f),Notes:f.note||''}})}
function typeRows(XO){return S().fxTypes.filter(t=>locOK(t,XO)).map(t=>{const n=S().fx.filter(f=>f.type===t.id).length;return{Code:t.code,Description:t.name,Maker:t.maker||'',Kind:t.cat,Location:t.area,Qty:n,'Power (W)':+t.w||0,'Total W':Math.round(n*(+t.w||0)),'Lumens (lm)':+t.lm||0,'lm/W':t.w&&t.lm?Math.round(t.lm/t.w):'','CCT (K)':cctOf(t),CRI:t.cri||'','Beam (°)':t.beam||'',IP:t.ip||'','Cut-out (mm)':t.cut||'',Control:t.ctrl,Driver:t.drv,'Drive (mA)':t.ma||'',Photometry:t.ies?'IES '+(t.ies.name||''):'lumens + beam',Datasheet:t.ds?t.ds.name:''}})}
function roomRows(){return S().rooms.map(r=>{const st=sheetLux(r.sheet).rooms[r.id]||{};return{Room:r.name,Deck:r.deck||'',Sheet:(X.META.sheets[r.sheet]||{}).label||'','Area (m²)':+(st.A||0).toFixed(2),'Ceiling (m)':+r.ceil,'Work plane (m)':+(r.wp??0.8),'Target (lx)':+r.target||'','Average (lx)':Math.round(st.avg||0),'Min (lx)':Math.round(st.min||0),'Max (lx)':Math.round(st.max||0),'Uniformity U0':+(st.u0||0).toFixed(2),'Fixtures':st.n||0,'W/m²':+(st.wpm2||0).toFixed(1),'Reflectances C/W/F':`${r.rc}/${r.rw}/${r.rf}`,Result:r.target&&st.avg!=null?(st.avg>=r.target*.95?'meets target':'below target'):''}})}
function elRows(){const EL=elec();const E=S().elec;const out=[];for(const db of EL.dbs)for(const c of db.circuits)for(const d of c.devs)out.push({Board:db.tag,Circuit:c.tag,Protection:protTxt(c.prot),Cable:c.prot.cable,'Board fed from':db.panel?db.panel.tag:'','Circuit load (W)':Math.round(c.W),Device:d.tag,Model:d.model,Zone:d.zone,Output:d.out,'Load (W)':Math.round(d.W),'Input (W)':Math.round(d.Win),'DALI':addrStr(d.addr),Feeds:d.loads.map(l=>l.txt).join('; ')});return out}
HK.sumChecks=ck=>ck('fxs','Light fixture schedule')+ck('rooms','Rooms and lux results')+ck('el','Electrical single-line schematic')+ck('fxd','Show fixtures and rooms on the drawings');
HK.sumExtra=()=>{ensure();const R=typeRows(null).filter(r=>r.Qty);if(!R.length)return'';const W=R.reduce((s,r)=>s+r['Total W'],0);return`<h2>Light fixtures (${R.reduce((s,r)=>s+r.Qty,0)} · ${fmt(W,0)} W)</h2><table><thead><tr><th>Type</th><th>Kind</th><th class="n">Qty</th><th class="n">W</th></tr></thead><tbody>${R.map(r=>`<tr><td>${esc(r.Code)}</td><td>${esc(r.Kind)}</td><td class="n">${r.Qty}</td><td class="n">${fmt(r['Total W'],0)}</td></tr>`).join('')}</tbody></table>`};
HK.xlsxAll=XO=>{ensure();return XO.fxs?fxRows(XO):[]};
HK.xlsxFx=(app,XO)=>{ensure();if(XO.fxs&&S().fx.length){app(fxRows(XO),'Fixtures');app(typeRows(XO),'Fixture types')}};
HK.xlsx=(app,XO)=>{ensure();if(XO.rooms&&S().rooms.length)app(roomRows(),'Rooms & lux');if(XO.el){const r=elRows();if(r.length){app(r,'Electrical');app(cableSched(elec()),'Cable schedule')}}};
HK.pdfSheets=XO=>{ensure();if(!XO.fxd||!XO.draw)return[];return[...new Set(S().fx.filter(f=>locOK(ftype(f.type),XO)).map(f=>f.sheet).concat(S().rooms.map(r=>r.sheet)))].filter(s=>!XO.sheets||XO.sheets.includes(s))};
HK.pdfSheet=(p,s,inv,o)=>{if(!o.XO.fxd)return;ensure();const{rgb}=PDFLib;const D=q=>X.apT(inv,q);const blue=rgb(.1,.44,.76);
 for(const r of roomsOn(s)){const P=r.pts.map(D);p.drawSvgPath('M'+P.map(q=>`${q[0]} ${-q[1]}`).join(' L')+' Z',{x:0,y:0,borderColor:blue,borderWidth:o.lw*.6,borderDashArray:[o.lw*4,o.lw*2]});const[x0,,,y1]=bbox(P);const st=sheetLux(s).rooms[r.id];
  p.drawText(X.asc(`${r.name} - ceiling ${fmt(+r.ceil||2.4,2)} m${st?' - '+fmt(st.avg,0)+' lx avg':''}`),{x:x0+o.fs*.4,y:y1-o.fs*1.3,size:o.fs*.9,font:o.B,color:blue})}
 const m=mppS(s);for(const f of fxOn(s)){const t=ftype(f.type);if(!t||!locOK(t,o.XO))continue;const q=D([f.x,f.y]);const r=Math.max(o.lw*2.2,0.09/m*Math.hypot(inv[0],inv[1]));const c=X.hex(t.color);
  p.drawCircle({x:q[0],y:q[1],size:r,color:rgb(1,1,1),borderColor:c,borderWidth:o.lw*.6});if(t.cat==='Downlight'||t.cat==='Pendant'){const k=r*.7;p.drawLine({start:{x:q[0]-k,y:q[1]-k},end:{x:q[0]+k,y:q[1]+k},thickness:o.lw*.5,color:c});p.drawLine({start:{x:q[0]-k,y:q[1]+k},end:{x:q[0]+k,y:q[1]-k},thickness:o.lw*.5,color:c})}else p.drawCircle({x:q[0],y:q[1],size:r*.35,color:c});
  p.drawText(X.asc(f.ref),{x:q[0]+r*1.2,y:q[1]+r*.4,size:o.fs*.75,font:o.F,color:c})}
 if(o.XO.sch)for(const d of fxDrivers()){if(d.sheet!==s)continue;const c=X.hex(d.col);const P=D(fdPos(d));for(const f of d.fx){if(f.sheet!==s)continue;const q=D([f.x,f.y]);p.drawLine({start:{x:P[0],y:P[1]},end:{x:q[0],y:q[1]},thickness:o.lw*.45,color:c,dashArray:[o.lw*2.5,o.lw*1.8]})}
  const bw=o.fs*1.5,bh=o.fs*.95;p.drawRectangle({x:P[0]-bw/2,y:P[1]-bh/2,width:bw,height:bh,color:rgb(1,1,1),borderColor:c,borderWidth:o.lw*.7});p.drawText(X.asc(d.tag),{x:P[0]-bw/2+o.fs*.15,y:P[1]-o.fs*.28,size:o.fs*.62,font:o.B,color:c});
  p.drawText(X.asc(fdText(d).replace(d.tag+' · ','')+' - '+fmt(d.W,1)+' W'),{x:P[0]+bw/2+o.fs*.3,y:P[1]-o.fs*.3,size:o.fs*.62,font:o.F,color:c})}};
HK.pdfTables=({newP,row,B,F,XO})=>{ensure();
 if(XO.fxs&&S().fx.length){newP('Light fixture schedule');const xs=[36,110,300,380,420,465,510,555,605,655];row(['Type','Description','Maker','Qty','W each','Total W','lm','CCT','Beam','Control / driver'],xs,B);
  for(const r of typeRows(XO).filter(r=>r.Qty))row([r.Code,r.Description,r.Maker,String(r.Qty),fmt(r['Power (W)'],1),fmt(r['Total W'],0),fmt(r['Lumens (lm)'],0),r['CCT (K)']+' K',(r['Beam (°)']||'')+' deg',r.Control+' / '+String(r.Driver).replace(' driver','')],xs);
  row([''],[36]);const fx2=[36,90,180,300,420,500,560,620];row(['Ref','Type','Room','Deck','Height m','Tilt','W','DALI zone'],fx2,B);for(const r of fxRows(XO))row([r.Ref,r['Fixture type'],r.Room,r.Deck,fmt(r['Mounting height (m)'],2)+(r['Height set']==='manual'?'':' auto'),String(r['Tilt (°)']||''),fmt(r['Power (W)'],1),r['DALI zone']],fx2)}
 if(XO.rooms&&S().rooms.length){newP('Rooms and lux (maintained, maintenance factor '+fmt(+S().lux.mf||.8,2)+')');const xs=[36,170,250,300,350,400,450,500,550,600,650,700];row(['Room','Deck','m2','Ceiling','Target','Avg lx','Min','Max','U0','Fixtures','W/m2','Result'],xs,B);
  for(const r of roomRows())row([r.Room,r.Deck,fmt(r['Area (m²)'],1),fmt(r['Ceiling (m)'],2),String(r['Target (lx)']||''),String(r['Average (lx)']),String(r['Min (lx)']),String(r['Max (lx)']),fmt(r['Uniformity U0'],2),String(r.Fixtures),fmt(r['W/m²'],1),r.Result],xs)}};
HK.pdfEnd=async(doc,o)=>{if(!o.XO.el)return;X.msg('Building PDF… electrical schematic');await elecToPdf(doc)};
/* grouped toolbar menus */
(function menus(){const all=[...document.querySelectorAll('.mn')];const close=()=>all.forEach(m=>{m.querySelector('.mnp').hidden=true;m.querySelector('.mnb').setAttribute('aria-expanded','false')});
 for(const m of all){const b=m.querySelector('.mnb'),p=m.querySelector('.mnp');
  b.addEventListener('click',e=>{e.stopPropagation();const open=p.hidden;close();if(!open)return;p.hidden=false;b.setAttribute('aria-expanded','true');const r=b.getBoundingClientRect();const w=p.offsetWidth;p.style.top=(r.bottom+6)+'px';p.style.left=Math.max(8,Math.min(r.left,window.innerWidth-w-8))+'px'});
  p.addEventListener('click',()=>setTimeout(close,0));
  const sync=()=>b.classList.toggle('on',[...p.querySelectorAll('button')].some(x=>x.classList.contains('on')&&x.id!=='tOrtho'&&x.id!=='tRef'));
  new MutationObserver(sync).observe(p,{subtree:true,attributes:true,attributeFilter:['class']});sync()}
 document.addEventListener('click',e=>{if(!e.target.closest('.mn'))close()});window.addEventListener('resize',close);document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
 const tb=document.querySelector('.grp[role=toolbar]');if(tb)tb.addEventListener('scroll',close)})();
X.ws={setTyCat:c=>{tyCat=c;X.panel()},get tyCat(){return tyCat},is3D:()=>!!V,isLux:()=>showLux};
X.toolsUI();
};
