// One continuous 3D world: the camera flies from room to room as the page scrolls.
import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import Lenis from 'lenis';
import letters from './letters.js';

const root=document.documentElement,$=i=>document.getElementById(i);
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches,phone=innerWidth<800;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*t*(t*(6*t-15)+10);
const range=n=>Array.from({length:n},(_,i)=>i),TAU=Math.PI*2;
const HOT='#ff4a2b',ROSE='#ff2d6f',GOLD='#ffb067',LILAC='#c04bff';

// ---------- renderer ----------
const canvas=$('world');
const r=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
let dpr=Math.min(devicePixelRatio||1,phone?1.5:1.75);
r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.05;
const scene=new T.Scene();scene.background=new T.Color('#060507');scene.fog=new T.FogExp2('#060507',.021);
const cam=new T.PerspectiveCamera(32,1,.1,120);
// reflections come from coloured light panels, as in a product photo studio
{const s=new T.Scene();// studio dome: bright horizon above, warm floor below, so chrome always has something to mirror
 {const g=new T.SphereGeometry(40,64,64),P=g.attributes.position,c=new Float32Array(P.count*3),C=new T.Color,top=new T.Color('#8d8288'),hi=new T.Color('#fff4ee'),lo=new T.Color('#ff6a48'),dk=new T.Color('#1a0710');
  for(let i=0;i<P.count;i++){const y=P.getY(i)/40,a=Math.atan2(P.getX(i),P.getZ(i)),w=.62+.38*Math.sin(a*5);y>0?C.copy(hi).lerp(top,Math.min(1,y*2.6)).multiplyScalar(y>.75?.25:w*1.25*(1-y*.75)):C.copy(lo).lerp(dk,Math.min(1,-y*3.2)).multiplyScalar(.45+w*.75);C.toArray(c,i*3)}
  g.setAttribute('color',new T.BufferAttribute(c,3));s.add(new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide})))}
 const p=(c,k,w,h,x,y,z)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
 p('#fff',9,8,1.6,0,8,2);p('#fff',6,1.2,9,-8,1,4);p(HOT,8,2,9,9,0,1);p(ROSE,7,9,1.4,2,-6,5);p(LILAC,4,3,6,-6,-2,-7);p(GOLD,7,8,1,0,4,-8);p('#fff',3,2,2,3,3,9);
 const g=new T.PMREMGenerator(r);scene.environment=g.fromScene(s,.02).texture;g.dispose()}
const lamp=new T.PointLight('#ffe4d6',60,30);scene.add(lamp);
const key=new T.DirectionalLight('#fff',1.3);key.position.set(-3,8,5);scene.add(key);

// ---------- materials and helpers ----------
const metal=(c,rough=.28,m=1)=>new T.MeshStandardMaterial({color:c,roughness:rough,metalness:m});
const chrome=new T.MeshPhysicalMaterial({color:'#f4efec',metalness:1,roughness:.07,iridescence:1,iridescenceIOR:1.9,iridescenceThicknessRange:[180,520],clearcoat:1,clearcoatRoughness:.04,envMapIntensity:1.25});
const glow=(c,k=1.6)=>new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k)});
const glass=(c='#ffd9cc',o=.14)=>new T.MeshPhysicalMaterial({color:c,roughness:.05,metalness:0,transparent:true,opacity:o,iridescence:1,iridescenceIOR:1.6,clearcoat:1,envMapIntensity:1.1,depthWrite:false,side:T.DoubleSide});
const add=(g,geo,mat,x=0,y=0,z=0)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m};
const box=(w,h,d,q=.04)=>new RoundedBoxGeometry(w,h,d,3,Math.min(q,w/2.01,h/2.01,d/2.01));
const many=(g,geo,mat,pts)=>{const m=new T.InstancedMesh(geo,mat,pts.length),o=new T.Object3D();pts.forEach((p,i)=>{o.position.set(p[0],p[1],p[2]);o.rotation.set(p[3]||0,p[4]||0,p[5]||0);o.updateMatrix();m.setMatrixAt(i,o.matrix)});g.add(m);return m};
const picture=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t};

// liquid metal: a sphere whose surface flows
const liquid=(size,detail)=>{const m=chrome.clone(),u={t:{value:0},a:{value:.16}};m.roughness=.04;
 m.onBeforeCompile=s=>{s.uniforms.uT=u.t;s.uniforms.uA=u.a;
  s.vertexShader='uniform float uT,uA;\nfloat wav(vec3 p){return sin(p.x*2.3+uT)*cos(p.y*2.1-uT*.8)+.6*sin(p.z*3.1+p.x*1.7+uT*1.3)+.35*sin(p.y*4.7-p.z*2.+uT*.9);}\nvec3 flow(vec3 p){vec3 n=normalize(p);return p+n*wav(n*1.25)*uA*length(p);}\n'+s.vertexShader
   .replace('#include <beginnormal_vertex>','vec3 n0=normalize(position);vec3 tg=normalize(abs(n0.y)<.95?cross(n0,vec3(0.,1.,0.)):cross(n0,vec3(1.,0.,0.)));vec3 bt=cross(n0,tg);float L=length(position);vec3 q0=flow(position),q1=flow((n0+tg*.012)*L),q2=flow((n0+bt*.012)*L);vec3 objectNormal=normalize(cross(q1-q0,q2-q0));if(dot(objectNormal,n0)<0.)objectNormal=-objectNormal;')
   .replace('#include <begin_vertex>','vec3 transformed=q0;')};
 const o=new T.Mesh(new T.IcosahedronGeometry(size,detail),m);o.userData.u=u;return o};

// ---------- rooms ----------
const STEP=36,slot=[0,1,1,1,1,1,2,3,4,5,6,7,8,9,10,11];   // section number -> place on the road
const dist=[13,14.5,12.6,12.6,12,15.5,11,11.5,14,10,10,9.6,10,9.6,16,11];
const side=[0,1,1,1,1,1,-1,1,0,1,-1,1,-1,1,0,0];            // which half of the screen the object uses
const zOf=i=>-slot[i]*STEP;
const rooms=[];
const room=(i,fill)=>{const g=new T.Group();g.position.z=zOf(i);scene.add(g);const o={i,g,tick:fill(g)};rooms.push(o);return o};

// glowing portals and light haze along the road
const haze=picture(256,256,(c,w)=>{const g=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);g.addColorStop(0,'rgba(255,255,255,.55)');g.addColorStop(.4,'rgba(255,255,255,.16)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,w,w)});
const portals=range(12).map(k=>{const g=new T.Group(),c=[HOT,ROSE,GOLD,LILAC][k%4];g.position.z=-k*STEP-7;if(k===11)g.position.y=1.7;const near=[13,14,11,11.5,14,10,10,9.6,10,9.6,16,6][k];
 const ring=add(g,new T.TorusGeometry(4.7,.028,10,160),glow(c,2.4)),b=add(g,new T.TorusGeometry(4.95,.08,14,160),chrome);
 const h=add(g,new T.PlaneGeometry(34,24),new T.MeshBasicMaterial({map:haze,color:c,transparent:true,opacity:.34,depthWrite:false,fog:false,blending:T.AdditiveBlending}),0,0,-6);ring.scale.setScalar((near+7)/22);b.scale.setScalar((near+7)/22);scene.add(g);return{g,ring,b,h}});
const dust=(()=>{const n=phone?500:1100,p=new Float32Array(n*3);for(let i=0;i<n;i++){const a=Math.random()*TAU,q=3+Math.random()*13;p[i*3]=Math.cos(a)*q;p[i*3+1]=Math.sin(a)*q;p[i*3+2]=-Math.random()*80}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));const m=new T.PointsMaterial({color:'#ffd2bf',size:.06,map:haze,transparent:true,depthWrite:false,blending:T.AdditiveBlending});const o=new T.Points(g,m);o.frustumCulled=false;scene.add(o);return o})();

// 0. the name, cast in chrome
let heroScale=1;
room(0,g=>{
 const geo={};for(const [c,{d}] of Object.entries(letters)){const s=new T.ShapePath();for(const [k,...a] of d){if(k==='M')s.moveTo(a[0],a[1]);else if(k==='L')s.lineTo(a[0],a[1]);else if(k==='Q')s.quadraticCurveTo(...a);else if(k==='C')s.bezierCurveTo(...a)}
  const e=new T.ExtrudeGeometry(s.toShapes(),{depth:.2,bevelEnabled:true,bevelThickness:.05,bevelSize:.026,bevelSegments:phone?4:7,curveSegments:phone?10:16});e.translate(-letters[c].w/2,-.36,-.1);geo[c]=e}
 const word=new T.Group();g.add(word);const L=[];
 ['THANUSHAN','RAJENDRAM'].forEach((w,row)=>{const W=[...w].reduce((s,c)=>s+letters[c].w+.085,0);let x=-W/2;[...w].forEach((c,i)=>{const m=add(word,geo[c],chrome);m.userData={x:x+letters[c].w/2,y:row?-.56:.56,k:i-4,row,s:Math.random()*6};x+=letters[c].w+.085;L.push(m)})});
 const blob=liquid(1.5,phone?28:56);blob.position.set(0,0,-3.2);g.add(blob);
 return(t,out)=>{word.scale.setScalar(heroScale);const e=out*out;
  L.forEach(m=>{const u=m.userData;m.position.set(u.x+u.k*e*1.5,u.y+(u.row?-1:1)*e*1.9+(calm?0:Math.sin(t*.9+u.s)*.02),e*(1.5+u.s*.4));m.rotation.set(e*u.s*.5,e*u.k*.4+(calm?0:Math.sin(t*.7+u.k*.35)*.13),e*u.k*.18)});
  blob.userData.u.t.value=t*.8;blob.scale.setScalar(heroScale*1.25*(1-e*.9)+.001);blob.rotation.y=t*.15}});

// 1 to 5. the three servers of the lab
const stage=$('lab');
{const W=4.4,H=.56,D=3,world=new T.Group(),holder=new T.Group();holder.position.z=zOf(1);holder.add(world);scene.add(holder);
 const M={case:metal('#cfc6c1',.24),dark:metal('#17131a',.34),bay:metal('#3a333b',.28),fin:metal('#f3ece8',.18),copper:metal('#ff8a5c',.2),board:new T.MeshStandardMaterial({color:'#135450',roughness:.45,metalness:.5}),ram:metal('#241d26',.35),gold:metal('#ffc56b',.25),hole:metal('#020102',.9,0)};
 const fans=[];
 const build=name=>{const g=new T.Group(),lid=new T.Group(),core=new T.Group(),f=D/2;g.add(core,lid);
  add(g,box(W,.06,D,.02),M.case,0,-H/2+.03,0);for(const s of[-1,1])add(g,box(.06,H,D,.02),M.case,s*(W/2-.03),0,0);add(g,box(W,H,.06,.02),M.case,0,0,-f+.03);
  add(g,box(W,H,.14,.05),M.dark,0,0,f-.02);range(8).forEach(i=>{const x=-1.32+(i%4)*.72,y=i<4?.125:-.125;add(g,box(.67,.2,.08,.03),M.bay,x,y,f+.05);add(g,box(.4,.045,.03,.012),M.case,x-.06,y,f+.1)});
  const v=[];for(let i=0;i<9;i++)for(let j=0;j<6;j++)v.push([1.62+i*.062+(j%2)*.031,-.19+j*.076,f+.05,Math.PI/2]);many(g,new T.CylinderGeometry(.021,.021,.012,6),M.hole,v);
  add(g,new T.PlaneGeometry(.42,.24),new T.MeshBasicMaterial({map:picture(256,146,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='#0b090c';c.font='800 74px Unbounded,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(name,w/2,h/2+4)}),color:'#d8d0cc'}),-1.94,0,f+.056);
  const led=glow('#7dffb4',1.4);range(8).forEach(i=>add(g,new T.SphereGeometry(.018,10,8),led,-1.05+(i%4)*.72,i<4?.125:-.125,f+.095));
  const strip=glow(HOT,2);add(g,box(W-.3,.016,.02,.006),strip,0,-H/2+.035,f+.055);
  add(core,box(W-.3,.03,D-.5,.012),M.board,0,-.18,-.08);
  for(const x of[-.85,.75]){add(core,box(.86,.05,.78,.02),M.copper,x,-.13,-.5);many(core,new T.BoxGeometry(.012,.27,.76),M.fin,range(24).map(i=>[x-.4+i*.0348,.03,-.5]));const k=[-.62,-.56,-.5,.5,.56,.62];many(core,new T.BoxGeometry(.025,.22,.8),M.ram,k.map(q=>[x+q,0,-.5]));many(core,new T.BoxGeometry(.03,.02,.8),M.gold,k.map(q=>[x+q,.115,-.5]))}
  range(6).forEach(i=>{const x=-1.72+i*.69,fan=new T.Group();fan.position.set(x,0,.42);add(core,box(.6,.42,.2,.05),M.dark,x,0,.42);add(core,new T.TorusGeometry(.185,.016,8,32),M.case,x,0,.53);add(fan,new T.CylinderGeometry(.06,.06,.05,16).rotateX(Math.PI/2),M.copper,0,0,.12);range(7).forEach(k=>{const h=new T.Group();h.rotation.z=k/7*TAU;add(h,new T.BoxGeometry(.055,.12,.01),M.fin,0,.11,.115).rotation.y=.6;fan.add(h)});core.add(fan);fans.push(fan)});
  many(core,new T.BoxGeometry(.13,.05,.13),M.gold,range(14).map(i=>[-1.8+i*.28,-.14,-1.15]));
  // Mechanical details, shared geometries for repeated parts.
  const row=range(8).map(i=>[-1.32+(i%4)*.72,i<4?.125:-.125,f+.1]);
  many(g,new T.BoxGeometry(.4,.014,.006),M.hole,row.map(([x,y,z])=>[x-.06,y,z+.016]));
  many(g,new T.CylinderGeometry(.013,.013,.012,8),M.fin,[-2.13,2.13].flatMap(x=>[-.2,.2].map(y=>[x,y,f+.055,Math.PI/2])));
  many(g,new T.BoxGeometry(.018,.11,.016),M.hole,row.flatMap(([x,y,z])=>range(3).map(i=>[x-.32+i*.022,y,z])));
  many(core,new T.BoxGeometry(.63,.09,.63),M.bay,range(4).map(i=>[-1.32+i*.72,-.06,1.08]));
  many(core,new T.BoxGeometry(.59,.014,.58),M.case,range(4).map(i=>[-1.32+i*.72,0,1.08]));
  many(core,new T.BoxGeometry(.22,.012,.29),M.dark,range(4).map(i=>[-1.32+i*.72,.014,1.08]));
  many(core,new T.CylinderGeometry(.038,.038,.1,12),M.case,range(24).map(i=>[-1.9+i*.16,-.106,-1.02]));
  many(core,new T.BoxGeometry(.018,.09,.071),M.hole,[-.85,.75].flatMap(x=>[-.62,-.56,-.5,.5,.56,.62].flatMap(q=>range(7).map(i=>[x+q+.016,.035,-.79+i*.097]))));
  for(const x of [-1.85,1.8]){
    add(core,box(.48,.31,1.2,.025),M.case,x,.003,-.64);
    many(core,new T.BoxGeometry(.34,.007,.023),M.hole,range(16).map(i=>[x,.16,-1.1+i*.054]));
    add(g,box(.42,.27,.055),M.dark,x,0,-f);
    add(g,box(.22,.14,.045),M.hole,x,0,-f-.036);
    add(g,box(.27,.025,.08),M.copper,x,-.095,-f-.058);
  }
  many(g,new T.BoxGeometry(.23,.18,.06),M.fin,range(4).map(i=>[-.52+i*.33,0,-f]));
  many(g,new T.BoxGeometry(.18,.13,.06),M.hole,range(4).map(i=>[-.52+i*.33,0,-f-.01]));
  many(g,new T.BoxGeometry(.012,.024,.016),M.gold,range(32).map(i=>[-.59+Math.floor(i/8)*.33+i%8*.02,-.04,-f-.041]));
  many(g,new T.BoxGeometry(.1,.022,.021),M.hole,[-1,1].flatMap(q=>range(12).map(i=>[q*(.8+i*.066),.1,-f-.006])));
  const panel=metal('#a6adb7',.32,.85);
  add(lid,box(W-.02,.03,D-.1,.012),panel,0,H/2,-.04);
  many(lid,new T.BoxGeometry(.17,.004,.018),M.dark,[-1,1].flatMap(q=>range(60).map(i=>[q*(.9+(i%5)*.23),H/2+.016,-1.17+Math.floor(i/5)*.046])));
  add(lid,new T.PlaneGeometry(1.6,.38).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:picture(768,180,(c,w,h)=>{c.fillStyle='#19212a';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='bold 62px monospace';c.fillText('TR / '+name.toUpperCase(),24,75);c.font='34px monospace';c.fillText('VIRTUAL LAB   •   ALMALINUX 10',24,139)})}),0,H/2+.018,.93);
  for(const s of[-1,1])add(lid,box(.05,.04,D-.1,.015),M.case,s*(W/2-.03),H/2,-.04);
  world.add(g);return{g,lid,core,led,strip}};
 const S=['srv1','srv2','srv3'].map(build),v=a=>new T.Vector3(...a);

// On-demand product viewer. Geometry and environment are shared with the lab.
 const open=$('exploreRack'),dialog=$('rackViewer');
 if(open&&dialog&&dialog.showModal){
  let init=false,renderNow;
  open.hidden=false;
  open.onclick=()=>{
   dialog.showModal();
   if(init){renderNow();return}
   const el=$('rackCanvas'),view=new T.WebGLRenderer({canvas:el,alpha:true,antialias:true});
   view.setPixelRatio(Math.min(devicePixelRatio,1.8));view.toneMapping=T.ACESFilmicToneMapping;
   const studio=new T.Scene(),eye=new T.PerspectiveCamera(29,1,.05,60);
   const softbox=picture(1024,512,(c,w,h)=>{
    const sky=c.createLinearGradient(0,0,0,h);
    [[0,'#e1e9fa'],[.32,'#a4b3ce'],[.46,'#526079'],[.51,'#202536'],[.64,'#647086'],[1,'#272e40']].forEach(([p,col])=>sky.addColorStop(p,col));
    c.fillStyle=sky;c.fillRect(0,0,w,h);
    c.fillStyle='#fff9ee';c.fillRect(64,85,290,98);c.fillRect(620,172,140,110);
    c.fillStyle='#c2d7ff';c.fillRect(832,104,46,242);c.fillRect(425,190,84,95)
   });
   softbox.mapping=T.EquirectangularReflectionMapping;studio.environment=softbox;studio.environmentIntensity=1.45;view.toneMappingExposure=1.16;
   const model=S[0].g.clone(),[board,cover]=model.children;
   studio.add(model,new T.HemisphereLight(0xfffaff,0x596377,1.5));
   for(const [x,y,z,c] of [[4,6,3,0xffeee0],[-4,2,-3,0x83baff]]){
    const light=new T.DirectionalLight(c,3);light.position.set(x,y,z);studio.add(light)
   }
   let yaw=-.48,pitch=.36,lift=0,zoom=1,goal=[yaw,pitch,lift,zoom],raf=0,drag=null;
   const drawRack=()=>{
    raf=0;if(!dialog.open)return;
    const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;
    const vals=[yaw,pitch,lift,zoom],d=goal.map((v,i)=>v-vals[i]),moving=!calm&&d.some(x=>Math.abs(x)>.001);
    [yaw,pitch,lift,zoom]=goal.map((v,i)=>moving?v-d[i]*.87:v);
    if(eye.userData.w!==w||eye.userData.h!==h){view.setSize(w,h,false);eye.userData={w,h}}eye.aspect=w/h;eye.position.z=Math.max(9.8,11.8/eye.aspect)/zoom;eye.updateProjectionMatrix();
    model.position.set(0,-lift*.63,0);model.scale.setScalar(1);model.visible=true;model.rotation.set(pitch,yaw,0);
    cover.visible=!cover.userData.hidden;board.position.y=lift*.57;cover.position.set(0,lift*1.72,-lift*.84);cover.rotation.x=-lift*.19;
    view.render(studio,eye);if(moving)renderNow()
   };
   renderNow=()=>{if(!raf)raf=requestAnimationFrame(drawRack)};
   const presets=[[-.48,.36,0,1],[-.38,.57,1,.89],[0,.05,0,1.14],[Math.PI,.08,0,1.12],[0,1.42,1,1.07]];
   dialog.querySelectorAll('[data-view]').forEach((btn,i)=>btn.onclick=()=>{
    goal=presets[i].slice();cover.userData.hidden=i===4;
    dialog.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));
    dialog.querySelectorAll('[data-note]').forEach((p,j)=>p.hidden=j!==i);renderNow()
   });
   el.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,pitch];el.setPointerCapture(e.pointerId)};
   el.onpointermove=e=>{if(!drag)return;goal[0]=drag[2]+(e.clientX-drag[0])*.012;goal[1]=clamp(drag[3]+(e.clientY-drag[1])*.012,-1.45,1.55);renderNow()};
   el.onlostpointercapture=()=>drag=null;
   el.onkeydown=e=>{const a=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].indexOf(e.key);if(a<0)return;e.preventDefault();goal[a>>1]+=(a%2?1:-1)*.18;renderNow()};
   new ResizeObserver(renderNow).observe(el);init=true;renderNow()
  }
 }
 const curves=[[[0,4.6,0],[0,3,0],[0,1.9,0],[0,1.65,0]],[[-.5,1.05,0],[-.6,.4,.2],[-1.8,.2,.3],[-1.9,-.62,.3]],[[.5,1.05,0],[.6,.4,.2],[1.8,.2,.3],[1.9,-.62,.3]]].map(a=>new T.CubicBezierCurve3(...a.map(v)));
 const net=new T.Group();world.add(net);const pipe=glass('#ffd0c0',.3),pipes=curves.map(c=>add(net,new T.TubeGeometry(c,40,.055,12),pipe)),spark=glow(HOT,3),dots=range(24).map(()=>add(net,new T.SphereGeometry(.05,14,10),spark));
 const pose=[0,
  {p:[[0,1.8,0],[0,0,0],[0,-1.8,0]],l:[0,0,0],ry:.55,rx:.4,y:.1,n:0},{p:[[0,.3,0],[0,-10,0],[0,-13,0]],l:[1,0,0],ry:-.5,rx:.72,y:.5,n:0},{p:[[0,10,0],[0,.2,0],[0,-10,0]],l:[0,1,0],ry:.62,rx:.5,y:.4,n:0},{p:[[0,13,0],[0,10,0],[0,0,0]],l:[0,0,1],ry:-.32,rx:.3,y:.3,n:0},{p:[[0,1.35,0],[-1.9,-.95,.3],[1.9,-.95,.3]],l:[0,0,0],ry:-.3,rx:.34,y:.35,n:1}];
 rooms.push({i:1,last:5,g:holder,tick:(t,out,cur)=>{const c=clamp(cur,1,5),i=Math.min(4,Math.floor(c)),k=ease(clamp((c-i-.1)/.8)),A=pose[i],B=pose[i+1],m=q=>mix(A[q],B[q],k),cut=stage.classList.contains('cut'),n=m('n');
  S.forEach((s,j)=>{const a=A.p[j],b=B.p[j],l=mix(A.l[j],B.l[j],k);s.g.position.set(mix(a[0],b[0],k),mix(a[1],b[1],k)-m('y')+(calm?0:Math.sin(t*1.1+j)*.03),mix(a[2],b[2],k));s.g.scale.setScalar(mix(1,.74,n));s.g.visible=Math.abs(s.g.position.y)<6.5;s.lid.position.y=l*1.65;s.lid.position.z=-l*1.85;s.lid.rotation.x=-l*.24;s.core.position.y=l*.51;
   const off=cut&&j===1;s.led.color.set(off?'#ff2020':'#7dffb4').multiplyScalar(off?2:1.2+.5*Math.sin(t*5+j*2));s.strip.color.set(off?'#1b1518':HOT).multiplyScalar(2)});
  world.rotation.set(m('rx'),m('ry')+(calm?0:Math.sin(t*.35)*.07),0);net.position.y=-m('y');
  fans.forEach((f,j)=>{if(!calm&&!(cut&&j>5&&j<12))f.rotation.z=t*9});
  net.visible=n>.5;pipe.opacity=.3*clamp((n-.5)*2);pipes[1].visible=!cut;
  dots.forEach((d,j)=>{const lane=j<8?0:(cut?2:1+j%2),u=((calm?.3:t*.42)+(j%8)/8+(lane?.06*j:0))%1;d.position.copy(curves[lane].getPoint(u));d.scale.setScalar(clamp((n-.7)/.3)*(Math.sin(u*Math.PI)*.6+.45))})}})}

// 6. a cube that breaks and repairs itself
room(6,g=>{const mats=[chrome,chrome,metal('#19141b',.2)],hot=glow(HOT,2.4),bits=[];for(let x=-1;x<2;x++)for(let y=-1;y<2;y++)for(let z=-1;z<2;z++){const c=!x&&!y&&!z,b=add(g,box(.86,.86,.86,.12),c?hot:mats[Math.abs(x*2+y+z*3)%3]);b.userData={v:new T.Vector3(x,y,z),s:Math.random()};bits.push(b)}
 if(phone)bits.forEach(b=>b.scale.setScalar(.56));const q=phone?.56:1;return t=>{g.position.y=phone?1.15:0;const u=calm?.35:(Math.sin(t*.9)*.5+.5)**3;bits.forEach(b=>{const {v,s}=b.userData;b.position.copy(v).multiplyScalar(q*(.9+u*(.5+s*.7)));b.rotation.set(u*s*2.4,u*(1-s)*2.4,0)});g.rotation.set(.5+t*.12,t*.28,0)}});

// 7. administration tiers, T0 at the core
room(7,g=>{const tag=(n,y,q)=>{const s=new T.Sprite(new T.SpriteMaterial({map:picture(200,100,(k,w,h)=>{k.fillStyle='#fff';k.font='800 62px Unbounded,sans-serif';k.textAlign='center';k.textBaseline='middle';k.fillText(n,w/2,h/2)}),depthTest:false,fog:false}));s.scale.set(.7,.35,1);s.position.set(q+.42,y+.22,0);g.add(s)};
 const lv=[['T0',1.35,.75],['T1',.1,1.5],['T2',-1.15,2.25]].map(([n,y,q],i)=>{const o=new T.Group();o.position.y=y;g.add(o);if(i)add(o,new T.CylinderGeometry(q,q,.26,96),glass(i>1?'#ffb7a0':'#ffd0f0',.22));else{const b=liquid(.62,24);o.add(b);o.userData.b=b}
  add(o,new T.TorusGeometry(q,.06,16,128).rotateX(Math.PI/2),chrome,0,.13,0);add(o,new T.TorusGeometry(q,.025,10,128).rotateX(Math.PI/2),glow([HOT,ROSE,GOLD][i],2.4),0,-.12,0);many(o,new T.SphereGeometry(.09,20,14),chrome,range(5+i*4).map(k=>{const a=k/(5+i*4)*TAU;return[Math.cos(a)*q,.13,Math.sin(a)*q]}));tag(n,y,q);return o});
 return t=>{lv.forEach((o,i)=>{o.rotation.y=t*(i%2?-.35:.35)});lv[0].userData.b.userData.u.t.value=t;g.rotation.x=.36}});

// 9 to 13. one room per project
room(9,g=>{const shell=glass('#ffe2d8',.2),hot=glow(ROSE,3);add(g,new T.CylinderGeometry(.025,.025,30,8).rotateZ(Math.PI/2),glow('#ffb59f',.9));const b=range(12).map(i=>{const o=new T.Group();add(o,box(1,1,1,.16),shell);add(o,box(.42,.42,.42,.09),i%4===1?hot:chrome);g.add(o);return o});
 return t=>{b.forEach((o,i)=>{o.position.x=((i*1.5+t*.8)%18)-9;o.children[1].rotation.set(t*.8,t+i,0);o.position.y=calm?0:Math.sin(t*1.2+i)*.08});g.rotation.set(.3,-1.12,.1)}});
room(10,g=>{const k=new T.Group();g.add(k);k.scale.setScalar(1.3);add(k,box(3.4,.1,2.1,.04),new T.MeshPhysicalMaterial({color:'#5a1030',roughness:.3,metalness:.4,clearcoat:1}));add(k,box(.72,.12,.72,.03),chrome,-.5,.1,.1);add(k,box(.5,.1,.5,.03),metal('#141016',.3),.4,.1,.35);
 const pins=[];for(let i=0;i<20;i++)for(let j=0;j<2;j++)pins.push([-1.5+i*.13,.14,-.92+j*.12]);many(k,new T.BoxGeometry(.035,.24,.035),metal('#ffc56b',.2),pins);for(const z of[-.35,.3,.8])add(k,box(.5,.34,.42,.03),metal('#efe7e3',.18),1.5,.22,z);
 const tr=[];for(let i=0;i<16;i++)tr.push([-1.4+i*.17,.053,.75-(i%5)*.11]);many(k,new T.BoxGeometry(.12,.004,.012),glow(GOLD,1.2),tr);
 const s=new T.Group();s.position.set(-1.25,.55,.55);k.add(s);add(s,box(.55,.75,.26,.05),metal('#f6f1ee',.35,.2));const h=[];for(let i=0;i<4;i++)for(let j=0;j<5;j++)h.push([-.165+i*.11,-.22+j*.11,.135]);many(s,new T.BoxGeometry(.07,.06,.02),metal('#141016',.7),h);
 const w=range(4).map(()=>{const m=glow(HOT,2.4);m.transparent=true;return add(k,new T.TorusGeometry(.5,.016,8,64).rotateX(Math.PI/2),m,-1.25,1,.55)});
 return t=>{w.forEach((o,i)=>{const u=((calm?.3:t*.35)+i/4)%1;o.scale.setScalar(.4+u*2.6);o.material.opacity=1-u;o.position.y=1+u*.9});g.rotation.set(.55,-.5+(calm?0:Math.sin(t*.5)*.35),0)}});
room(11,g=>{add(g,new T.CylinderGeometry(2.3,2.45,.24,96),metal('#1a151c',.22));add(g,new T.TorusGeometry(2.36,.07,16,128).rotateX(Math.PI/2),chrome,0,.1,0);for(const q of[.7,1.35,2])add(g,new T.TorusGeometry(q,.012,8,96).rotateX(Math.PI/2),glow(GOLD,1.1),0,.13,0);
 const sw=add(g,new T.CircleGeometry(2.2,48,0,1.1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:new T.Color(HOT).multiplyScalar(1.2),transparent:true,opacity:.5,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}),0,.14,0);
 const c=[[1.2,.7],[1.7,2.6],[.8,4.4],[1.5,5.5]].map(([q,a])=>{const o=new T.Group();o.position.set(Math.cos(a)*q,.14,-Math.sin(a)*q);o.userData.a=a;add(o,new T.CylinderGeometry(.018,.018,1,8),glow(ROSE,2),0,.5,0);add(o,new T.SphereGeometry(.1,20,14),glow(ROSE,3),0,1,0);g.add(o);return o});const b=liquid(.32,20);b.position.y=.4;g.add(b);
 return t=>{const a=calm?1:t*1.1;sw.rotation.y=a;c.forEach(o=>{const d=((a+1.1-o.userData.a)%TAU+TAU)%TAU;o.scale.y=.12+1.1*Math.exp(-d*.8)});b.userData.u.t.value=t;g.rotation.set(.62,.2,0)}});
room(12,g=>{const n=new T.Group();g.add(n);const q=new T.IcosahedronGeometry(1.9,1),P=q.attributes.position,seen=new Map();for(let i=0;i<P.count;i++){const a=[P.getX(i),P.getY(i),P.getZ(i)];seen.set(a.map(x=>x.toFixed(2)).join(),a)}const pts=[...seen.values()];many(n,new T.SphereGeometry(.13,24,16),chrome,pts);
 const bars=[],A=new T.Vector3,B=new T.Vector3;pts.forEach((a,i)=>pts.slice(i+1).forEach(b=>{A.set(...a);B.set(...b);if(A.distanceTo(B)<1.25)bars.push([A.clone(),B.clone()])}));const im=new T.InstancedMesh(new T.CylinderGeometry(.018,.018,1,8),glow('#ffb59f',.9),bars.length),o=new T.Object3D();bars.forEach(([a,b],i)=>{o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());o.scale.set(1,a.distanceTo(b),1);o.updateMatrix();im.setMatrixAt(i,o.matrix)});n.add(im);
 const b=liquid(.95,phone?24:40);b.userData.u.a.value=.2;g.add(b);const sat=range(14).map(i=>add(n,new T.SphereGeometry(.05,12,8),glow(HOT,3)));
 return t=>{b.userData.u.t.value=t*1.2;n.rotation.set(t*.15,t*.25,0);sat.forEach((s,i)=>{const [a,c]=bars[(i*7+Math.floor(t*.7+i*.3))%bars.length];s.position.lerpVectors(a,c,(t*.7+i*.3)%1)})}});
room(13,g=>{const lines=[['$ ./etat.sh','#fff'],['srv1 : VERT','#8dffbd'],['srv2 : VERT','#8dffbd'],['srv3 : VERT','#8dffbd'],['$ git commit etat.sh','#fff']];
 const pane=(txt,z,x,y,s)=>{const o=new T.Group();o.position.set(x,y,z);o.scale.setScalar(s);add(o,box(4.1,2.4,.16,.1),glass('#ffd9cc',.24));add(o,new T.TorusGeometry(.001,.001,3,3),chrome);const m=new T.MeshBasicMaterial({transparent:true,map:picture(1024,600,(c,w,h)=>{c.fillStyle='rgba(8,6,9,.86)';c.fillRect(0,0,w,h);['#ff4a2b','#ffb067','#efe7e3'].forEach((k,i)=>{c.fillStyle=k;c.beginPath();c.arc(50+i*44,48,13,0,7);c.fill()});c.font='46px ui-monospace,Menlo,Consolas,monospace';txt.forEach(([s,k],i)=>{c.fillStyle=k;c.fillText(s,48,156+i*84)})})});add(o,new T.PlaneGeometry(3.84,2.2),m,0,0,.09);g.add(o);return o};
 const a=pane(lines,.6,.1,-.2,1),b=pane([['cron','#ffb067'],['bilan de sante','#fff'],['connexions refusees','#fff'],['fichiers modifies','#fff']],-1.1,-.9,.95,.85),c=pane([['comptes.csv','#ffb067'],['creer','#8dffbd'],['bloquer','#ff7a5c']],-2.6,1.3,1.5,.8);
 return t=>{[a,b,c].forEach((o,i)=>o.position.y=[-.2,.95,1.7][i]+(calm?0:Math.sin(t*.8+i*1.3)*.09));g.rotation.set(.1,-.5+(calm?0:Math.sin(t*.5)*.2),.02)}});
// 15. the liquid drop closes the page
room(15,g=>{const b=liquid(2.1,phone?32:60);b.userData.u.a.value=.2;b.position.set(0,phone?2.2:1.7,-4);b.scale.setScalar(phone?.8:.92);g.add(b);return t=>{b.userData.u.t.value=t*.7;b.rotation.y=t*.12}});

// ---------- post-processing ----------
const target=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:phone?2:4}),fx=new EffectComposer(r,target);
fx.addPass(new RenderPass(scene,cam));const bloom=new UnrealBloomPass(new T.Vector2(4,4),.13,.45,1.1);fx.addPass(bloom);fx.addPass(new OutputPass());

// ---------- scroll, layout, loop ----------
const secs=[...document.querySelectorAll('[data-s]')].map(e=>({e,s:+e.dataset.s})),ring=$('ring'),cards=ring?[...ring.children]:[];
let W=1,H=1,tops=[],cur=0,fresh=true,mx=0,my=0,ax=0,ay=0,last=0,slow=0,ry=0,fit=1;
const measure=()=>{tops=secs.map(({e})=>{const b=e.getBoundingClientRect();return{y:b.top+scrollY,h:b.height}})};
const size=()=>{W=innerWidth;H=innerHeight;if(phone||W<860)H=Math.max(H,canvas.clientHeight);r.setPixelRatio(dpr);r.setSize(W,H,false);fx.setPixelRatio(dpr);fx.setSize(W,H);cam.aspect=W/H;
 cam.fov=W>860?32*Math.max(1,1.72/cam.aspect):clamp(32*Math.pow(1.2/cam.aspect,.72),32,64);
 heroScale=clamp(2*Math.tan(cam.fov*Math.PI/360)*dist[0]*cam.aspect*.88/8.5,.3,1.45);measure();
 if(cards.length){const w=cards[0].offsetWidth;ring.style.setProperty('--r',w*2.02+'px');fit=Math.min(1,(innerHeight-90)/Math.max(...cards.map(c=>c.offsetHeight))*.97)}};
// position on the road: a section is "reached" when its middle meets the middle of the screen
const where=()=>{const y=scrollY,a=tops.map(q=>q.y+Math.max(0,q.h-innerHeight)*.0);let i=0;while(i<secs.length-1&&y>=a[i+1])i++;if(i===secs.length-1)return secs[i].s;
 const hold=Math.max(0,tops[i].h-innerHeight*1.0),k=clamp((y-a[i]-hold)/Math.max(1,a[i+1]-a[i]-hold));return mix(secs[i].s,secs[i+1].s,k)};
const frame=now=>{const raw=(now-last)/1000||.016,dt=Math.min(.25,raw),t=calm?2:now/1000;last=now;
 const goal=where();cur=fresh||calm?goal:cur+(goal-cur)*(1-Math.exp(-dt*5));fresh=false;
 const i=Math.min(slot.length-2,Math.floor(cur)),k=ease(clamp(cur-i)),z=mix(zOf(i)+dist[i],zOf(i+1)+dist[i+1],k),wide=W>860,s=mix(side[i],side[i+1],k),c=mix(Math.abs(side[i]),Math.abs(side[i+1]),k);
 ax+=(mx-ax)*(1-Math.exp(-dt*4));ay+=(my-ay)*(1-Math.exp(-dt*4));
 cam.position.set(ax*1.1,-ay*.7+Math.sin(cur*2.1)*.12,z);cam.rotation.set(ay*.045,ax*.07,Math.sin(k*Math.PI)*(i%2?.05:-.05)*(slot[i]!==slot[i+1]));
 if(wide)cam.setViewOffset(W,H,-W*.215*s,0,W,H);else cam.setViewOffset(W,H,0,H*.2*c,W,H);cam.updateProjectionMatrix();
 lamp.position.set(ax*7+2,-ay*5+3,z-dist[i]+5);scene.environmentRotation.set(ay*.25,cur*.5+ax*.5+(calm?0:Math.sin(t*.16)*.35),0);
 for(const o of rooms){const end=o.last||o.i,d=z-o.g.position.z;o.g.visible=d>-1&&d<46;if(!o.g.visible)continue;const out=clamp(cur-end),e=ease(clamp(out*1.5));
  // objects step aside when the camera flies past
  if(o.i&&o.i<15){o.g.position.x=(side[end]||1)*e*13;o.g.position.y=e*2.5}
  o.tick(t,o.i?0:clamp(out*1.25),cur)}
 portals.forEach((p,j)=>{const d=z-p.g.position.z;p.g.visible=d>-1&&d<60;p.ring.rotation.z=t*.1;p.h.material.opacity=.34*clamp((d-4)/10)*(slot[i]===8||cur>13.4&&cur<14.6?.45:1)});
 dust.position.z=0;{const P=dust.geometry.attributes.position,A=P.array;for(let q=2;q<A.length;q+=3){if(A[q]>z+1)A[q]-=80;else if(A[q]<z-80)A[q]+=80}P.needsUpdate=true}
 if(cards.length&&root.classList.contains('spin')){const q=$('ats-ring').getBoundingClientRect(),u=clamp(-q.top/(q.height-innerHeight)),g=u*(cards.length-1);ry+=(g-ry)*(1-Math.exp(-dt*7));ring.style.transform=`scale(${fit}) translateZ(calc(var(--r)*-1)) rotateY(${-ry*30}deg)`;cards.forEach((c,j)=>{const d=Math.abs(j-ry);c.style.opacity=clamp(1.45-d*.62);c.style.visibility=d>2.4?'hidden':'visible'})}
 fx.render(dt);
 // keep it smooth on modest machines: lower the resolution when frames are slow
 if(raw<.4){slow=slow*.95+raw*.05;if(slow>.03&&dpr>.8&&now>4000){dpr=Math.max(.8,dpr-.25);slow=.016;size();if(dpr<1.1)bloom.enabled=dpr>.85}}};

let lenis=null;if(!calm){lenis=new Lenis({anchors:true,lerp:.09});root.classList.add('spin')}
root.classList.add('gl');
const loop=now=>{requestAnimationFrame(loop);if(document.hidden||document.getElementById("rackViewer")?.open)return;lenis&&lenis.raf(now);if(calm&&!fresh&&where()===cur&&!dirty)return;dirty=false;frame(now)};let dirty=true;
addEventListener('resize',()=>{size();dirty=true});new ResizeObserver(measure).observe(document.body);
new MutationObserver(()=>{dirty=true;measure()}).observe(stage,{attributes:true,attributeFilter:['class']});
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){mx=e.clientX/innerWidth*2-1;my=e.clientY/innerHeight*2-1}},{passive:true});
canvas.addEventListener('webglcontextlost',()=>root.classList.remove('gl','spin'));
await Promise.race([document.fonts.load('800 40px Unbounded'),new Promise(f=>setTimeout(f,1500))]).catch(()=>{});
size();requestAnimationFrame(loop);
