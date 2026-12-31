// 3D scenes: the three lab servers driven by scroll, and one small object per project.
{
const T=window.THREE,root=document.documentElement,$=i=>document.getElementById(i);
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t);

// ---------- shared helpers ----------
const mk=(canvas,ratio)=>{const r=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
  r.setPixelRatio(Math.min(devicePixelRatio||1,ratio));r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.15;return r};
// Studio softboxes: reflections on the metal come from these panels
const studio=r=>{const s=new T.Scene(),p=(c,k,w,h,x,y,z)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
  s.background=new T.Color('#04081a');p('#ffffff',9,9,3,0,8,1);p('#dfe8ff',5,2,9,-9,2,3);p('#ff2f7d',5,1.4,8,9,1,-4);p('#4d7dff',6,10,1.4,0,1,-9);p('#ffffff',3,8,.6,2,3,9);
  const g=new T.PMREMGenerator(r),t=g.fromScene(s,.03).texture;g.dispose();return t};
const metal=(c,rough=.32,m=1)=>new T.MeshStandardMaterial({color:c,roughness:rough,metalness:m});
const glow=(c,k=1)=>new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),toneMapped:false});
const glass=(c='#a9c4ff',o=.16)=>new T.MeshPhysicalMaterial({color:c,roughness:.06,metalness:0,transparent:true,opacity:o,clearcoat:1,envMapIntensity:1.6,depthWrite:false,side:T.DoubleSide});
const add=(g,geo,mat,x=0,y=0,z=0)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);g.add(m);return m};
const slab=(w,h,d,r=.05)=>{const s=new T.Shape(),x=w/2,y=h/2;r=Math.min(r,x*.98,y*.98);s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r);s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y);s.lineTo(-x+r,y);s.quadraticCurveTo(-x,y,-x,y-r);s.lineTo(-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y);
  const b=Math.min(.018,d*.2),g=new T.ExtrudeGeometry(s,{depth:d-2*b,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:2,curveSegments:5});g.translate(0,0,-d/2+b);return g};
const many=(g,geo,mat,pts)=>{const m=new T.InstancedMesh(geo,mat,pts.length),o=new T.Object3D();pts.forEach((p,i)=>{o.position.set(p[0],p[1],p[2]);o.rotation.set(p[3]||0,p[4]||0,p[5]||0);o.updateMatrix();m.setMatrixAt(i,o.matrix)});g.add(m);return m};
const picture=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t};
const range=n=>Array.from({length:n},(_,i)=>i);

// ---------- the three servers ----------
const stage=$('lab'),view=$('stage');
const servers=()=>{
  const r=mk(view,innerWidth<700?1.75:2),scene=new T.Scene(),cam=new T.PerspectiveCamera(30,1,.1,80);
  scene.environment=studio(r);
  const key=new T.DirectionalLight('#fff',1.6);key.position.set(-3,7,5);scene.add(key);
  const rim=new T.PointLight('#ff2f7d',50,14);rim.position.set(5,1.5,-3);scene.add(rim);
  const world=new T.Group();scene.add(world);
  const W=4.4,H=.56,D=3;
  const M={case:metal('#8d9ab8',.3),dark:metal('#1a2340',.42),bay:metal('#39476f',.34),fin:metal('#dfe6f5',.22),copper:metal('#e08a5a',.25),board:new T.MeshStandardMaterial({color:'#0f3f86',roughness:.5,metalness:.35}),ram:metal('#24345f',.4),gold:metal('#ffcf6b',.3),hole:new T.MeshStandardMaterial({color:'#050a1a',roughness:.9})};
  const fans=[];
  const build=name=>{
    const g=new T.Group(),lid=new T.Group(),core=new T.Group();g.add(core,lid);
    add(g,slab(W,.06,D),M.case,0,-H/2+.03,0);
    for(const s of[-1,1])add(g,slab(.06,H,D,.02),M.case,s*(W/2-.03),0,0);
    add(g,slab(W,H,.06,.03),M.case,0,0,-D/2+.03);
    // front: bezel, eight drive bays, perforated vent, name plate
    const f=D/2;add(g,slab(W,H,.12,.06),M.dark,0,0,f-.02);
    range(8).forEach(i=>{const x=-1.32+(i%4)*.72,y=i<4?.125:-.125;add(g,slab(.67,.2,.07,.03),M.bay,x,y,f+.05);add(g,slab(.4,.05,.03,.02),M.case,x-.06,y,f+.1)});
    const vent=[];for(let i=0;i<9;i++)for(let j=0;j<6;j++)vent.push([1.62+i*.062+(j%2)*.031,-.19+j*.076,f+.047,Math.PI/2]);
    many(g,new T.CylinderGeometry(.021,.021,.012,6),M.hole,vent);
    const plate=add(g,new T.PlaneGeometry(.42,.24),new T.MeshBasicMaterial({map:picture(256,146,(c,w,h)=>{c.fillStyle='#0b1f4b';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='700 86px "Red Hat Display",sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(name,w/2,h/2+4)}),toneMapped:false}),-1.94,0,f+.048);
    const led=glow('#3dffb0',1.5),leds=range(8).map(i=>add(g,new T.SphereGeometry(.017,10,8),led,-1.05+(i%4)*.72,i<4?.125:-.125,f+.09));
    const strip=glow('#ff2f7d',1.6);add(g,slab(W-.3,.014,.02,.006),strip,0,-H/2+.035,f+.05);
    // inside: board, two heatsinks, memory, five fans
    add(core,slab(W-.3,.03,D-.5,.03),M.board,0,-.18,-.08);
    for(const x of[-.85,.75]){add(core,slab(.86,.05,.78,.02),M.copper,x,-.13,-.5);many(core,new T.BoxGeometry(.012,.27,.76),M.fin,range(24).map(i=>[x-.4+i*.0348,.03,-.5]));
      many(core,new T.BoxGeometry(.025,.22,.8),M.ram,[-.62,-.56,-.5,.5,.56,.62].map(k=>[x+k,.0,-.5]));many(core,new T.BoxGeometry(.03,.02,.8),M.gold,[-.62,-.56,-.5,.5,.56,.62].map(k=>[x+k,.115,-.5]))}
    range(6).forEach(i=>{const x=-1.72+i*.69,fan=new T.Group();fan.position.set(x,.0,.42);add(core,slab(.6,.42,.2,.05),M.dark,x,0,.42);add(core,new T.TorusGeometry(.185,.016,8,32),M.case,x,0,.53);
      add(fan,new T.CylinderGeometry(.06,.06,.05,16).rotateX(Math.PI/2),M.fin,0,0,.12);range(7).forEach(k=>{const b=add(fan,new T.BoxGeometry(.055,.12,.01),M.fin,0,.11,.115);b.rotation.y=.6;const h=new T.Group();h.rotation.z=k/7*Math.PI*2;h.add(b);fan.add(h)});core.add(fan);fans.push(fan)});
    many(core,new T.BoxGeometry(.13,.05,.13),M.dark,range(14).map(i=>[-1.8+i*.28,-.14,-1.15]));
    add(lid,slab(W-.02,.03,D-.1,.02).clone(),glass(),0,H/2,-.04);
    for(const s of[-1,1])add(lid,slab(.05,.04,D-.1,.015),M.case,s*(W/2-.03),H/2,-.04);
    world.add(g);return{g,lid,core,led,strip,leds}};
  const S=['srv1','srv2','srv3'].map(build);
  // cables of the last chapter
  const P=[[0,1.35,0],[-1.9,-.95,.3],[1.9,-.95,.3]],v=a=>new T.Vector3(...a);
  const curves=[[v([0,3.6,0]),v([0,2.6,0]),v([0,1.9,0]),v([0,1.65,0])],[v([-.5,1.05,0]),v([-.6,.4,.2]),v([-1.8,.2,.3]),v([-1.9,-.62,.3])],[v([.5,1.05,0]),v([.6,.4,.2]),v([1.8,.2,.3]),v([1.9,-.62,.3])]].map(a=>new T.CubicBezierCurve3(...a));
  const net=new T.Group();world.add(net);const tube=glass('#8fb0ff',.35);tube.depthWrite=true;
  const tubes=curves.map(c=>add(net,new T.TubeGeometry(c,40,.045,12),tube));
  const dot=glow('#ff5c96',2),dots=range(24).map(i=>add(net,new T.SphereGeometry(.052,14,10),dot));
  // soft reflection of light on the ground
  const pool=add(scene,new T.PlaneGeometry(14,14),new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity:.55,map:picture(256,256,(c,w)=>{const g=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w/2);g.addColorStop(0,'rgba(70,110,255,.75)');g.addColorStop(.45,'rgba(40,60,170,.28)');g.addColorStop(1,'rgba(10,20,60,0)');c.fillStyle=g;c.fillRect(0,0,w,w)})}),0,-1.7,0);pool.rotation.x=-Math.PI/2;
  // one pose per chapter: server positions, lid lift, turn, tilt, distance, height looked at, network
  const pose=[
    {p:[[0,.6,0],[0,0,0],[0,-.6,0]],l:[0,0,0],ry:-.62,rx:.3,d:11.2,y:0,n:0},
    {p:[[0,1.75,0],[0,0,0],[0,-1.75,0]],l:[.55,.55,.55],ry:.55,rx:.42,d:14.5,y:.1,n:0},
    {p:[[0,.3,0],[0,-9,0],[0,-12,0]],l:[1,0,0],ry:-.5,rx:.58,d:12.4,y:.5,n:0},
    {p:[[0,9,0],[0,.2,0],[0,-9,0]],l:[0,1,0],ry:.62,rx:.52,d:12.4,y:.4,n:0},
    {p:[[0,12,0],[0,9,0],[0,0,0]],l:[0,0,1],ry:-.32,rx:.3,d:11.8,y:.3,n:0},
    {p:P,l:[0,0,0],ry:-.3,rx:.36,d:15.5,y:.35,n:1}];
  const chapters=[...stage.querySelectorAll('.chapter')];
  let cur=0,w=0,h=0,seen=true,mx=0,my=0,ax=0,ay=0,last=0,shown=calm;
  const size=()=>{w=view.clientWidth;h=view.clientHeight;r.setSize(w,h,false);cam.aspect=w/h;const wide=w>860;
    if(wide)cam.setViewOffset(w,h,-w*.215,0,w,h);else cam.setViewOffset(w,h,0,h*.22,w,h);cam.fov=wide?30:clamp(30*Math.pow(1.15/cam.aspect,.75),30,62);cam.updateProjectionMatrix()};
  const where=()=>{if(calm)return 5;const y=-stage.getBoundingClientRect().top;let i=0;while(i<chapters.length-2&&y>=chapters[i+1].offsetTop)i++;const a=chapters[i].offsetTop,b=chapters[i+1].offsetTop;return i+clamp((y-a)/(b-a),0,1)};
  const frame=now=>{
    const dt=Math.min(.05,(now-last)/1000||.016),t=now/1000;last=now;
    const goal=where();cur=shown?cur+(goal-cur)*(1-Math.exp(-dt*7)):goal;shown=true;if(calm)cur=5;
    const i=Math.min(pose.length-2,Math.floor(cur)),k=ease(clamp((cur-i-.12)/.76,0,1)),A=pose[i],B=pose[i+1],m=q=>mix(A[q],B[q],k),cut=stage.classList.contains('cut');
    ax+=(mx-ax)*.06;ay+=(my-ay)*.06;
    S.forEach((s,j)=>{const a=A.p[j],b=B.p[j],l=mix(A.l[j],B.l[j],k),n=m('n');s.g.position.set(mix(a[0],b[0],k),mix(a[1],b[1],k)+(calm?0:Math.sin(t*1.1+j)*.025),mix(a[2],b[2],k));s.g.scale.setScalar(mix(1,.74,n));s.g.visible=Math.abs(s.g.position.y)<5.5;
      s.lid.position.y=l*.95;s.lid.rotation.x=-l*.1;s.core.position.y=l*.3;
      const off=cut&&j===1;s.led.color.set(off?'#ff2f5c':'#3dffb0').multiplyScalar(off?1.4:1+.5*Math.sin(t*5+j*2));s.strip.color.set(off?'#26305a':'#ff2f7d').multiplyScalar(1.6)});
    world.rotation.set(m('rx')+ay*.08,m('ry')+ax*.18+(calm?0:Math.sin(t*.35)*.05),0);
    fans.forEach((f,j)=>{if(!calm&&!(cut&&j>5&&j<12))f.rotation.z=t*9});
    const n=m('n');net.visible=n>.55;tube.opacity=.35*clamp((n-.55)/.45,0,1);tubes[1].visible=!cut;
    dots.forEach((d,j)=>{const lane=j<8?0:(cut?2:1+j%2),u=((calm?.3:t*.42)+(j%8)/8+(lane?.06*j:0))%1;d.position.copy(curves[lane].getPoint(u));d.scale.setScalar(clamp((n-.7)/.3,0,1)*(Math.sin(u*Math.PI)*.6+.4))});
    pool.position.y=mix(A.p[2][1],B.p[2][1],k)<-3?-2.4:-1.9;
    cam.position.set(0,m('y'),m('d'));cam.lookAt(0,m('y'),0);r.render(scene,cam)};
  const loop=now=>{if(seen&&!document.hidden)frame(now);if(!calm)requestAnimationFrame(loop)};
  new ResizeObserver(()=>{size();if(calm)frame(0)}).observe(view);
  new IntersectionObserver(e=>{seen=e[0].isIntersecting}).observe(stage);
  addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){mx=e.clientX/innerWidth*2-1;my=e.clientY/innerHeight*2-1}},{passive:true});
  new MutationObserver(()=>{if(calm)frame(0)}).observe(stage,{attributes:true,attributeFilter:['class']});
  view.addEventListener('webglcontextlost',()=>root.classList.remove('gl'));
  size();requestAnimationFrame(loop)};

// ---------- one object per project ----------
const objects=()=>{
  const arts=[...document.querySelectorAll('canvas[data-art]')];if(!arts.length)return;
  const r=mk(document.createElement('canvas'),1),env=studio(r),cam=new T.PerspectiveCamera(28,1.8,.1,40);
  const set=(fill)=>{const s=new T.Scene(),g=new T.Group();s.environment=env;const l=new T.DirectionalLight('#fff',1.8);l.position.set(-3,6,4);s.add(l,g);return{s,g,tick:fill(g)}};
  const make={
    // three administration levels: T0 at the core, T1 and T2 around it
    tiers:g=>{const lv=[['T0',.95,.95,'#ff2f7d'],['T1',1.5,.1,'#8fb0ff'],['T2',2.05,-.75,'#8fb0ff']].map(([n,q,y,c],i)=>{const o=new T.Group();o.position.y=y;g.add(o);add(o,new T.CylinderGeometry(q,q,.2,72),i?glass('#7fa2ff',.42):metal('#e0115f',.28,.7));add(o,new T.TorusGeometry(q,.022,10,96).rotateX(Math.PI/2),glow(c,1.5),0,.1,0);add(o,new T.TorusGeometry(q,.014,10,96).rotateX(Math.PI/2),metal('#dfe6f5',.2),0,-.1,0);
        const tag=new T.Sprite(new T.SpriteMaterial({map:picture(160,90,(k,w,h)=>{k.fillStyle='#fff';k.font='700 70px "Red Hat Display",sans-serif';k.textAlign='center';k.textBaseline='middle';k.fillText(n,w/2,h/2)}),toneMapped:false,depthTest:false}));tag.scale.set(.62,.35,1);tag.position.set(q+.45,.05,0);g.userData.tags=(g.userData.tags||[]).concat([[tag,q,y]]);g.add(tag);
        many(o,new T.SphereGeometry(.06,14,10),metal('#fff',.15),range(i?6+i*3:1).map(k=>{const a=k/(6+i*3)*Math.PI*2,z=i?q-.22:0;return[Math.cos(a)*z,.15,Math.sin(a)*z]}));return o});
      return t=>{lv.forEach((o,i)=>{o.rotation.y=t*(i%2?-.25:.25);o.position.y=[.95,.1,-.75][i]+Math.sin(t*1.1+i)*.04});g.userData.tags.forEach(([k,q],i)=>k.position.y=lv[i].position.y);g.rotation.set(.42,0,0)}},
    // packets on a line, one of them carrying a hidden message
    packets:g=>{const shell=glass('#9fc0ff',.3),hot=glow('#ff2f7d',1.8);add(g,new T.CylinderGeometry(.02,.02,9,8).rotateZ(Math.PI/2),metal('#8ea6e6'));
      const box=range(8).map(i=>{const b=new T.Group();add(b,slab(.72,.72,.72,.1),shell);add(b,slab(.3,.3,.3,.05),i%4===1?hot:metal('#5d78c9',.25));g.add(b);return b});
      return t=>{box.forEach((b,i)=>{b.position.x=((i*1.05+t*.5)%8.4)-4.2;b.children[1].rotation.set(t*.7,t*.9+i,0)});g.rotation.set(.35,-.5,.06)}},
    // board, header pins, chips and blue DHT11 sensor sending radio rings
    board:g=>{add(g,slab(3.4,.09,2.1,.03),new T.MeshStandardMaterial({color:'#12833f',roughness:.45,metalness:.3}));add(g,slab(.72,.1,.72,.03),metal('#c9d2e6',.25),-.5,.1,.1);add(g,slab(.5,.08,.5,.03),metal('#151b2e',.4),.4,.09,.35);
      const pins=[];for(let i=0;i<20;i++)for(let j=0;j<2;j++)pins.push([-1.5+i*.13,.14,-.92+j*.12]);many(g,new T.BoxGeometry(.035,.24,.035),metal('#ffcf6b',.25),pins);
      for(const z of[-.35,.3,.8])add(g,slab(.5,.34,.42,.03),metal('#d5dbea',.25),1.5,.22,z);
      const s=new T.Group();s.position.set(-1.25,.55,.55);g.add(s);add(s,slab(.55,.75,.26,.04),new T.MeshStandardMaterial({color:'#2f8bff',roughness:.4}));const holes=[];for(let i=0;i<4;i++)for(let j=0;j<5;j++)holes.push([-.165+i*.11,-.22+j*.11,.135]);many(s,new T.BoxGeometry(.07,.06,.02),metal('#0a2a5e',.7),holes);
      const rings=range(3).map(()=>{const m=glow('#ff5c96',1.3);m.transparent=true;return add(g,new T.TorusGeometry(.5,.014,8,48),m,-1.25,.75,.55)});
      return t=>{rings.forEach((o,i)=>{const u=(t*.4+i/3)%1;o.scale.setScalar(.5+u*2);o.material.opacity=1-u;o.rotation.x=Math.PI/2;o.position.y=1+u*.35});g.rotation.set(.62,-.5+Math.sin(t*.5)*.22,0)}},
    // radar dish: sweep passing over three contacts
    radar:g=>{add(g,new T.CylinderGeometry(1.75,1.85,.16,72),metal('#22315f',.3));for(const q of[.5,1,1.5])add(g,new T.TorusGeometry(q,.012,8,72).rotateX(Math.PI/2),glow('#7fa2ff',1),0,.09,0);
      const sweep=add(g,new T.CircleGeometry(1.6,40,0,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#6f9bff',transparent:true,opacity:.45,side:T.DoubleSide,depthWrite:false}),0,.1,0);
      const c=[[.9,.7],[1.2,2.6],[.6,4.4]].map(([q,a])=>{const m=glow('#ff2f7d',2);const o=add(g,new T.SphereGeometry(.075,16,12),m,Math.cos(a)*q,.2,-Math.sin(a)*q);o.userData.a=a;return o});
      add(g,new T.SphereGeometry(.13,24,16),metal('#fff',.15),0,.17,0);
      return t=>{const a=t*1.1;sweep.rotation.y=a;c.forEach(o=>{const d=((a+1-o.userData.a)%6.283+6.283)%6.283;o.scale.setScalar(.7+1.3*Math.exp(-d*1.1))});g.rotation.set(.68,.2,0)}},
    // containers around a small neural core
    core:g=>{const cols=['#2b5bd7','#0b2f86','#e0115f'];const c=[[-1.25,-.55,0],[1.25,-.55,0],[0,-.55,-.95]].map((p,i)=>{const b=new T.Group();b.position.set(...p);add(b,slab(1.7,.72,.78,.03),metal(cols[i],.4,.6));many(b,new T.BoxGeometry(.045,.6,.82),metal(cols[i],.3,.7),range(13).map(k=>[-.72+k*.12,0,0]));g.add(b);return b});
      const n=new T.Group();n.position.y=.7;g.add(n);add(n,new T.IcosahedronGeometry(.62,1),new T.MeshBasicMaterial({color:'#9fc0ff',wireframe:true}));add(n,new T.IcosahedronGeometry(.3,3),glow('#ff5c96',1.5));const q=new T.IcosahedronGeometry(.62,1).attributes.position,pts=[];for(let i=0;i<q.count;i+=3)pts.push([q.getX(i),q.getY(i),q.getZ(i)]);many(n,new T.SphereGeometry(.04,10,8),metal('#fff',.2),pts);
      return t=>{n.rotation.set(t*.25,t*.45,0);n.position.y=.7+Math.sin(t*1.2)*.06;g.rotation.set(.32,-.35+Math.sin(t*.4)*.2,0)}},
    // terminal showing the lab status page
    term:g=>{add(g,slab(3.9,2.2,.16,.14),metal('#2a3761',.3));const tex=picture(1024,560,(c,w,h)=>{c.fillStyle='#070f26';c.fillRect(0,0,w,h);['#ff5c96','#8fd3ff','#dfe6f5'].forEach((k,i)=>{c.fillStyle=k;c.beginPath();c.arc(48+i*44,44,13,0,7);c.fill()});c.font='46px ui-monospace,Menlo,Consolas,monospace';[['$ ./etat.sh','#fff'],['srv1 : VERT','#59f0b4'],['srv2 : VERT','#59f0b4'],['srv3 : VERT','#59f0b4'],['$ git commit etat.sh','#fff']].forEach(([s,k],i)=>{c.fillStyle=k;c.fillText(s,46,146+i*82)})});
      add(g,new T.PlaneGeometry(3.7,2.02),new T.MeshBasicMaterial({map:tex,toneMapped:false}),0,0,.084);const caret=add(g,new T.PlaneGeometry(.09,.18),glow('#ff5c96',1.4),.62,-.71,.1);
      return t=>{caret.visible=calm||t%1<.55;g.rotation.set(.12+Math.sin(t*.5)*.06,-.5+Math.sin(t*.6)*.25,.03)}}};
  const items=arts.map(c=>{const o=set(make[c.dataset.art]);o.c=c;o.x=c.getContext('2d');o.on=false;o.done=false;return o});
  const io=new IntersectionObserver(es=>es.forEach(e=>{items.find(o=>o.c===e.target).on=e.isIntersecting}),{rootMargin:'80px'});items.forEach(o=>io.observe(o.c));
  const loop=now=>{requestAnimationFrame(loop);if(document.hidden)return;
    for(const o of items){if(!o.on||(calm&&o.done))continue;const q=Math.min(devicePixelRatio||1,1.75),w=Math.round(o.c.clientWidth*q),h=Math.round(o.c.clientHeight*q);if(!w)continue;if(o.c.width!==w||o.c.height!==h){o.c.width=w;o.c.height=h}
      r.setSize(w,h,false);cam.aspect=w/h;cam.position.set(0,.1,w/h<1.7?9.6:8.2);cam.lookAt(0,0,0);cam.updateProjectionMatrix();o.tick(calm?1.5:now/1000);r.render(o.s,cam);o.x.clearRect(0,0,w,h);o.x.drawImage(r.domElement,0,0);o.done=true}};
  requestAnimationFrame(loop)};

const start=()=>{if(!T)return;try{const c=document.createElement('canvas');if(!c.getContext('webgl2'))return;root.classList.add('gl');if(calm)root.classList.add('calm');servers();objects()}catch(e){root.classList.remove('gl');console.warn('3D off:',e)}};
// fonts first, so the names engraved on the servers use the right one
Promise.race([document.fonts?document.fonts.load('700 40px "Red Hat Display"'):0,new Promise(f=>setTimeout(f,1200))]).then(start,start);

// cards lean towards the pointer
if(!calm&&matchMedia('(hover:hover)').matches)document.querySelectorAll('article').forEach(a=>{
  a.addEventListener('pointermove',e=>{const b=a.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height;a.style.transform=`perspective(1100px) rotateX(${(.5-y)*7}deg) rotateY(${(x-.5)*8}deg)`;a.style.setProperty('--gx',x*100+'%');a.style.setProperty('--gy',y*100+'%')});
  a.addEventListener('pointerleave',()=>a.style.transform='')});
}
