
/* BERGER GLOBAL EXPO — immersive WebGL edition. Procedural concept architecture. */
const bridge=window.BergerExpo;
const host=document.getElementById('expoWebgl');
const fallback=document.getElementById('tourCanvas');
const mode=document.getElementById('expoEngine');
const view=document.getElementById('expoView');
const quality=document.getElementById('expoQuality');
const motion=document.getElementById('expoMotion');
const sound=document.getElementById('expoSound');
const status=document.getElementById('expoEngineStatus');
let T,renderer,scene,camera,world,environment,frame=0,last=0,visible=false,active=false,loading=false,failed=false,sceneKey='',generation=0,pitch=0,viewMode='walk',lastView='walk',pointer=null,keys=new Set(),audio=null,walkTick=0,animated=[],hitTargets=[],textures=[],globalTextures=[],materials={},geometries=new Map(),observer,resizeObserver,needsResize=true;
const lang=()=>bridge.snapshot().language;
const L=(ru,en,zh)=>({ru,en,zh}[lang()]||en);
const setStatus=(kind)=>{status.textContent=kind==='ready'?L('WebGL · интерактивная архитектурная концепция','WebGL · interactive architectural concept','WebGL · 交互建筑概念'):kind==='loading'?L('Загрузка 3D-движка…','Loading 3D engine…','正在加载3D引擎…'):kind==='error'?L('WebGL недоступен. Используется стандартный тур.','WebGL unavailable. Standard tour is active.','WebGL不可用，已启用标准漫游。'):L('Стандартный режим','Standard mode','标准模式');};
function material(color,roughness=.55,metalness=0,extra={}){return new T.MeshStandardMaterial({color,roughness,metalness,...extra});}
function geo(w,h,d){const k=[w,h,d].join('/');if(!geometries.has(k))geometries.set(k,new T.BoxGeometry(w,h,d));return geometries.get(k);}
function mesh(g,m,x,y,z,parent=world,cast=true){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=true;parent.add(o);return o;}
function box(w,h,d,x,y,z,m,parent=world,cast=true){return mesh(geo(w,h,d),m,x,y,z,parent,cast);}
function cyl(r1,r2,h,x,y,z,m,parent=world,segments=20){return mesh(new T.CylinderGeometry(r1,r2,h,segments),m,x,y,z,parent);}
function sphere(r,x,y,z,m,parent=world){return mesh(new T.SphereGeometry(r,16,10),m,x,y,z,parent);}
function pipe(a,b,r,m,parent=world){let v=new T.Vector3(...a),end=new T.Vector3(...b),d=end.clone().sub(v);let o=cyl(r,r,d.length(),0,0,0,m,parent,12);o.position.copy(v.add(end).multiplyScalar(.5));o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o;}
function group(x=0,y=0,z=0,parent=world){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;}
function canvasTexture(draw,w=1024,h=512,global=false){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());(global?globalTextures:textures).push(tex);return tex;}
function seeded(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
function initMaterials(){
 const stone=canvasTexture((c,w,h)=>{const rand=seeded(71);c.fillStyle='#b8b9b5';c.fillRect(0,0,w,h);for(let i=0;i<14000;i++){const k=Math.floor(135+rand()*65);c.fillStyle='rgba('+k+','+k+','+(k-4)+',.16)';c.fillRect(rand()*w,rand()*h,1+rand()*4,1+rand()*3);}for(let n=0;n<34;n++){c.beginPath();const y=rand()*h;c.moveTo(0,y);c.bezierCurveTo(w*.25,y+rand()*80-40,w*.7,y-rand()*90,w,y+rand()*30);c.strokeStyle='rgba(84,91,92,.13)';c.lineWidth=.5+rand()*2;c.stroke();}c.strokeStyle='#8c9698';c.lineWidth=2;c.strokeRect(0,0,w,h);},512,512,true);
 stone.wrapS=stone.wrapT=T.RepeatWrapping;stone.repeat.set(8,16);
 const wood=canvasTexture((c,w,h)=>{const r=seeded(12);c.fillStyle='#80614a';c.fillRect(0,0,w,h);for(let i=0;i<220;i++){c.beginPath();const x=r()*w;c.moveTo(x,0);c.bezierCurveTo(x+7,h*.3,x-12,h*.7,x,h);c.strokeStyle=r()>.5?'#9b795a66':'#513b2b55';c.lineWidth=.5+r()*2;c.stroke();}},256,512,true);wood.wrapS=wood.wrapT=T.RepeatWrapping;wood.repeat.set(3,1);
 materials={stone:material(0xffffff,.29,.12,{map:stone,envMapIntensity:.85}),navy:material(0x102b40,.38,.16),navy2:material(0x18394f,.48,.12),gold:material(0xc3a475,.25,.78),white:material(0xece9e2,.55,.04),grey:material(0x74818a,.5,.22),black:material(0x17232b,.4,.18),glass:new T.MeshPhysicalMaterial({color:0xbad7e4,roughness:.13,metalness:.1,transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide}),wood:material(0xffffff,.57,.03,{map:wood}),fabric:material(0x536d78,.9),green:material(0x3e7054,.9),light:new T.MeshStandardMaterial({color:0xfff0d7,emissive:0xffdcb0,emissiveIntensity:2.4,roughness:.45}),blueLight:new T.MeshStandardMaterial({color:0x9bd3f4,emissive:0x69c2ff,emissiveIntensity:1.6}),rubber:material(0x202527,.86),metal:material(0xb7c4c9,.26,.7)};
 const env=canvasTexture((c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#edf5ff');g.addColorStop(.4,'#a8b5c3');g.addColorStop(.53,'#344e61');g.addColorStop(1,'#171f27');c.fillStyle=g;c.fillRect(0,0,w,h);for(let i=0;i<8;i++){c.fillStyle=i%2?'#fff1d2':'#f6fbff';c.fillRect(i*w/8+20,h*.12,38,h*.22);}c.fillStyle='#ccdce7';c.fillRect(w*.1,h*.4,w*.3,h*.08);},1024,512,true);env.mapping=T.EquirectangularReflectionMapping;
 const pmrem=new T.PMREMGenerator(renderer);environment=pmrem.fromEquirectangular(env);pmrem.dispose();
}
function textTexture(title,sub='',variant='dark',w=1024,h=256){return canvasTexture((c,W,H)=>{const grad=c.createLinearGradient(0,0,W,H);grad.addColorStop(0,variant==='light'?'#f2ede4':'#0a1e30');grad.addColorStop(1,variant==='light'?'#dcd3c3':'#23465c');c.fillStyle=grad;c.fillRect(0,0,W,H);c.strokeStyle='#c5aa7d';c.lineWidth=3;c.strokeRect(12,12,W-24,H-24);c.fillStyle=variant==='light'?'#183247':'#e6cfa6';c.font='600 25px Arial';c.fillText('BERGER GLOBAL EXPO',38,48);c.fillStyle=variant==='light'?'#102b40':'#ffffff';let size=62;c.font='600 '+size+'px Arial';while(c.measureText(title).width>W-80&&size>22){size-=2;c.font='600 '+size+'px Arial';}c.fillText(title,38,H*.56);c.fillStyle=variant==='light'?'#4b6175':'#b9d1df';c.font='24px Arial';let line=sub;while(c.measureText(line).width>W-80&&line.length>2)line=line.slice(0,-2)+'…';c.fillText(line,38,H*.81);},w,h);}
function sign(title,sub,w,h,x,y,z,rotation=0,parent=world,target=null,variant='dark'){const m=new T.MeshBasicMaterial({map:textTexture(title,sub,variant),side:T.DoubleSide});const o=mesh(new T.PlaneGeometry(w,h),m,x,y,z,parent,false);o.rotation.y=rotation;if(target){o.userData.target=target;hitTargets.push(o);}return o;}
function plant(x,z,parent=world){const g=group(x,0,z,parent);cyl(.29,.22,.47,0,.235,0,materials.navy,g);for(let i=0;i<7;i++){const a=i*2.399;pipe([0,.44,0],[Math.cos(a)*.37,1.02+(.08*(i%3)),Math.sin(a)*.37],.025,materials.green,g);const o=sphere(.22,Math.cos(a)*.37,1.04+(.08*(i%3)),Math.sin(a)*.37,materials.green,g);o.scale.set(.55,1.25,1.6);o.rotation.y=a;}return g;}
function sofa(x,z,rot=0,parent=world){const g=group(x,0,z,parent);g.rotation.y=rot;box(2.1,.38,.8,0,.29,0,materials.fabric,g);box(2.1,.5,.17,0,.7,.32,materials.fabric,g);for(const a of [-1,1]){box(.18,.36,.78,a*.96,.58,0,materials.fabric,g);box(.10,.12,.10,a*.85,.07,.29,materials.gold,g);}return g;}
function table(x,z,parent=world){cyl(.44,.44,.07,x,.65,z,materials.wood,parent);cyl(.045,.045,.58,x,.32,z,materials.gold,parent);cyl(.28,.28,.045,x,.035,z,materials.black,parent);}
function person(x,z,rot=0,parent=world,coat=0x46525c){const g=group(x,0,z,parent);g.rotation.y=rot;const suit=material(coat,.85),skin=material(0xb68e73,.9);for(const a of [-1,1]){cyl(.075,.085,.73,a*.12,.43,0,suit,g,12);box(.17,.13,.29,a*.12,.08,-.06,materials.black,g);pipe([a*.22,1.33,0],[a*.31,.91,-.06],.067,suit,g);}cyl(.24,.17,.55,0,1.17,0,suit,g,12);sphere(.128,0,1.62,0,skin,g);return g;}
function architecture(isLobby){const h=isLobby?7.4:5.5,M=materials;
 const floor=box(15,.16,25,0,-.08,12.5,M.stone);floor.receiveShadow=true;
 box(15,.18,25,0,h+.09,12.5,M.white,world,false);
 for(const side of [-1,1]){
  box(.22,h,25,side*7.58,h/2,12.5,M.white);
  box(.08,.14,25,side*7.42,.09,12.5,M.gold);
  for(let z=1;z<25;z+=4){box(.28,h,.36,side*7.23,h/2,z,M.navy);if(isLobby){box(.035,3.8,3.4,side*7.40,4.4,z+1.6,M.glass,world,false);}}
  box(.055,.016,24.3,side*2.4,.013,12.5,M.gold,world,false);
  box(.08,.045,24,side*2.56,h-.64,12.5,M.light,world,false);
 }
 for(let z=2;z<25;z+=4){box(14.8,.26,.22,0,h-.23,z,M.navy);box(9.5,.075,.09,0,h-.46,z,M.light,world,false);for(const x of [-4.7,4.7]){cyl(.12,.12,.15,x,h-.55,z,M.black);const bulb=cyl(.075,.075,.025,x,h-.64,z,M.light);bulb.castShadow=false;}}
 for(const z of [-.1,25.1])box(15,h,.20,0,h/2,z,M.white);
 box(4.5,.02,23.8,0,.006,12.5,material(0x9daeb4,.38,.05),world,false);
 const ambient=new T.HemisphereLight(0xe9f3ff,0x8e7862,2.0);scene.add(ambient);
 const fill=new T.DirectionalLight(0xe2efff,1.3);fill.position.set(-5,9,3);scene.add(fill);
 const key=new T.DirectionalLight(0xffebce,2.25);key.position.set(6,9,13);key.target.position.set(0,0,12);scene.add(key,key.target);key.castShadow=quality.value!=='low';key.shadow.mapSize.set(quality.value==='high'?2048:1024,quality.value==='high'?2048:1024);Object.assign(key.shadow.camera,{left:-10,right:10,top:15,bottom:-15,near:.5,far:36});key.shadow.normalBias=.035;key.shadow.bias=-.00015;key.shadow.radius=4;
 if(isLobby){for(let z=4;z<24;z+=5){box(2.5,.075,2.1,0,h-.19,z,M.blueLight,world,false);for(const x of [-1.25,1.25])box(.075,.08,2.24,x,h-.26,z,M.gold,world,false);}}const front=new T.PointLight(0xffe6c3,36,17,2);front.position.set(0,h-1,4);scene.add(front);
 const back=new T.PointLight(0xc8e5ff,30,17,2);back.position.set(0,h-1,21);scene.add(back);
}
function displayModel(h,b,x,z,snap){const M=materials,g=group(x,.13,z);const theme=snap.hallGroup;
 box(2.05,.17,2.85,0,.08,0,M.navy,g);box(2.06,.025,2.86,0,.18,0,M.gold,g);
 const stand=(label)=>{box(1.37,1.24,.55,0,.8,.08,M.white,g);box(1.4,.075,.6,0,1.46,.08,M.metal,g);sign(label,L('Демонстрационная концепция','Concept exhibit','概念展品'),1.2,.64,0,1.02,-.21,Math.PI,g,null,'light');};
 const vehicle=(tall=false)=>{box(1.45,.42,2.3,0,.6,0,M.navy2,g);box(1.33,tall?.91:.46,tall?2.16:1.35,0,tall?1.26:1.03,.05,M.metal,g);box(1.26,tall?.48:.35,.035,0,tall?1.4:1.08,-(tall?1.05:.65),M.glass,g);for(const side of [-1,1])for(const zz of [-.75,.75]){const wheel=cyl(.28,.28,.18,side*.73,.43,zz,M.rubber,g,24);wheel.rotation.z=Math.PI/2;const hub=cyl(.13,.13,.19,side*.74,.43,zz,M.metal,g,16);hub.rotation.z=Math.PI/2;}for(const a of [-1,1])box(.25,.095,.025,a*.48,.72,-1.16,M.blueLight,g);};
 if(h===0&&b===0){cyl(.49,.57,.28,0,.36,0,M.metal,g);const arm=group(0,.50,0,g);const p=[[0,0,0],[0,.91,.03],[.22,1.55,-.48],[.35,1.06,-.97]];for(let i=0;i<p.length-1;i++){pipe(p[i],p[i+1],.13,M.gold,arm);sphere(.17,...p[i+1],M.metal,arm);}box(.24,.12,.30,.35,1.04,-.99,M.black,arm);animated.push({type:'arm',object:arm,base:0});}
 else if(h===0&&b===1){box(1.45,.31,2,0,.38,0,M.navy2,g);box(1.4,.045,1.85,0,.565,0,M.white,g);cyl(.13,.13,.12,0,.65,-.42,M.black,g);for(const side of [-1,1])box(.1,.085,.34,side*.67,.42,-.75,M.blueLight,g);}
 else if(h===1||h===8||h===9||h===6||h===7||theme===3){vehicle(h===8||h===9||h===6);if(h===7){pipe([0,.8,0],[0,1.9,-.5],.12,M.gold,g);pipe([0,1.9,-.5],[0,.72,-1.1],.10,M.gold,g);}}
 else if(h===2){sofa(0,.1,Math.PI,g);table(0,-.8,g);}
 else if(h===3&&b===0){cyl(.42,.45,.5,0,.43,0,M.metal,g);box(.78,.20,1.45,0,.79,0,M.navy2,g);const back=box(.78,.68,.18,0,1.03,.61,M.navy2,g);back.rotation.x=.45;box(.46,.20,.25,0,1.35,.88,M.navy2,g);pipe([-.7,.23,.7],[-.7,2.1,.7],.043,M.metal,g);pipe([-.7,2.1,.7],[.15,2.1,.12],.04,M.metal,g);box(.42,.10,.26,.15,2.07,.12,M.light,g);}
 else if(h===4){box(1.6,1.13,2.15,0,.76,0,M.white,g);box(1.66,.08,2.22,0,1.38,0,M.navy,g);box(.015,.6,1.45,.81,.94,-.06,M.glass,g);box(.55,.89,.02,-.35,.72,-1.085,M.wood,g);}
 else if(h===10){box(1.55,.29,2.62,0,.45,0,M.navy,g);const bow=mesh(new T.ConeGeometry(.68,.76,4),M.navy,0,.45,-1.40,g);bow.rotation.x=-Math.PI/2;box(1.20,.36,1.43,0,.78,.26,M.white,g);box(.98,.33,.84,0,1.12,.34,M.glass,g);}
 else if(h===11&&b===2){for(const x of [-.45,.45]){const panel=box(.78,.05,1.82,x,.92,0,M.navy2,g);panel.rotation.x=-.30;for(let j=0;j<5;j++){const line=box(.78,.015,.012,x,.95+j*.1,-.82+j*.32,M.metal,g);line.rotation.x=-.30;}}}
 else if(h===11&&b===3){pipe([0,.2,0],[0,2.0,0],.06,M.white,g);const rotor=group(0,2,0,g);sphere(.15,0,0,0,M.white,rotor);for(let i=0;i<3;i++){let a=i*Math.PI*2/3;pipe([0,0,0],[Math.sin(a)*.85,Math.cos(a)*.85,0],.055,M.white,rotor);}animated.push({type:'rotor',object:rotor});}
 else if(h===12||h===0){box(1.35,.82,2.35,0,.65,0,M.metal,g);for(let zz=-.95;zz<1;zz+=.23){let r=cyl(.065,.065,1.24,0,1.11,zz,M.black,g);r.rotation.z=Math.PI/2;}box(.7,.5,.6,0,1.36,-.62,M.gold,g);}
 else if(theme===7||theme===11){for(const a of [-.5,.5]){box(.70,1.2,.7,a,.8,.17,M.white,g);box(.60,.54,.60,a,1.47,.17,M.glass,g);sphere(.19,a,1.45,.17,M.gold,g);}}
 else stand(snap.products[b]);
 return g;
}
function booth(snap,b){const M=materials,side=b%2===0?-1:1,z=b<2?7:17,x=side*5,front=side*2.73,back=side*7.13,g=group(0,0,0);
 const accent=material([0x315e76,0x8b7352,0x426b65,0x43546c][b],.42,.16);
 box(4.35,.12,5.8,x,.06,z,M.white,g);box(.12,3.8,5.8,back,1.95,z,M.navy,g);
 for(const dz of [-2.84,2.84]){box(4.4,2.45,.09,x,1.29,z+dz,M.white,g);box(.12,3.9,.12,front,2.02,z+dz,M.gold,g);}
 box(4.45,.14,5.8,x,3.93,z,M.navy,g);box(.16,.66,5.8,front,3.56,z,accent,g);
 const rot=side===-1?Math.PI/2:-Math.PI/2;
 sign(snap.products[b],L('Стенд ','Stand ','展位 ')+String(b+1).padStart(2,'0'),5.28,.58,front-side*.09,3.55,z,rot,g,{type:'booth',id:b});
 sign(snap.title,L('Продукция · каталог · запрос','Products · catalogue · enquiry','产品 · 目录 · 咨询'),4.6,1.60,back-side*.10,2.65,z,rot,g,{type:'booth',id:b});
 for(const dz of [-1.9,0,1.9])box(.75,.045,.10,x,3.83,z+dz,M.light,g,false);
 const counter=group(side*3.44,0,z-1.6,g);box(.78,1.03,1.16,0,.63,0,M.wood,counter);box(.86,.06,1.22,0,1.17,0,M.white,counter);box(.025,.055,1.02,-side*.41,.35,0,M.light,counter,false);
 sign('BERGER',L('Запрос','Enquiry','咨询'),1.01,.32,-side*.40,.79,0,rot,counter,{type:'booth',id:b},'light');
 box(.025,2.14,.79,front,.0+1.22,z+2.35,M.glass,g,false);
 displayModel(snap.hall,b,side*5.0,z-.30,snap);
 sofa(side*6.32,z+1.83,side===-1?-Math.PI/2:Math.PI/2,g);table(side*5.55,z+2.05,g);plant(side*6.72,z-2.27,g);
 const p=person(side*3.93,z-1.65,rot,g,0x263e50);p.scale.setScalar(.94);animated.push({type:'person',object:p,base:rot});
 const target=box(3.2,2.45,2.9,side*5,1.3,z-.30,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),g,false);target.userData.target={type:'booth',id:b};hitTargets.push(target);
}
function lobby(snap){const M=materials;
 const entries=snap.entries;const rows=Math.ceil(entries.length/2),step=Math.min(5,19/Math.max(1,rows));
 entries.forEach((entry,j)=>{const side=j%2===0?-1:1,z=2.4+Math.floor(j/2)*step,x=side*5.72,w=Math.min(3.3,step*.86),rot=side===-1?Math.PI/2:-Math.PI/2,g=group(0,0,0);box(.12,3.5,w,x,1.75,z,M.navy,g);for(const dz of [-w/2,w/2])box(.34,3.7,.16,x-side*.1,1.85,z+dz,M.gold,g);box(.30,.20,w+.2,x-side*.08,3.65,z,M.gold,g);box(.06,.08,w,x-side*.25,3.35,z,M.light,g,false);sign(entry.name,(snap.grand?L('Комплекс ','Complex ','展区 '):L('Павильон ','Pavilion ','展馆 '))+String(entry.id+1).padStart(2,'0'),w-.13,1.20,x-side*.13,2.64,z,rot,g,{type:snap.grand?'complex':'portal',id:entry.id});sign(L('ВОЙТИ','ENTER','进入'),'BERGER GLOBAL EXPO',w-.32,.58,x-side*.14,1.04,z,rot,g,{type:snap.grand?'complex':'portal',id:entry.id},'light');});
 box(4.4,1.05,.91,0,.58,22.03,M.wood);box(4.55,.08,1.0,0,1.15,22.03,M.white);box(4.0,.07,.03,0,.27,21.56,M.light,world,false);
 sign('BERGER GLOBAL EXPO',L('Международный выставочный центр','International exhibition centre','国际展览中心'),8.1,1.65,0,4.4,24.94,Math.PI);
 sign(snap.title,L('Ресепшен · переговоры · VIP','Reception · meeting lounge · VIP','接待 · 洽谈 · VIP'),5.6,.68,0,2.6,24.93,Math.PI);
 sign(L('РЕСЕПШЕН','RECEPTION','接待处'),L('Деловой запрос','Business enquiry','商务咨询'),2.8,.50,0,.76,21.55,Math.PI,world,{type:'service',id:'reception'});
 for(const side of [-1,1]){sofa(side*4.4,22.1,0);table(side*4.4,21.02);plant(side*6.5,23.6);sign(side===-1?'MEETING LOUNGE':'VIP LOUNGE',L('Запросить встречу','Request a meeting','预约会谈'),2.25,.64,side*4.4,2.1,24.94,Math.PI,world,{type:'service',id:side===-1?'meeting':'vip'});person(side*3.8,20.5,side*Math.PI/3,world,0x536575);}
 person(0,22.9,Math.PI,world,0x25394b);
}
function disposeScene(){if(!scene)return;const ms=new Set(),gs=new Set();scene.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m);}if(o.shadow?.map)o.shadow.map.dispose();});for(const g of gs)g.dispose();for(const m of ms)if(!Object.values(materials).includes(m))m.dispose();for(const t of textures)t.dispose();textures=[];geometries.clear();scene.clear();}
function build(snap){disposeScene();scene=new T.Scene();scene.background=new T.Color(0xdce6eb);scene.environment=environment.texture;scene.fog=new T.Fog(0xdce6eb,25,55);world=new T.Group();scene.add(world);animated=[];hitTargets=[];architecture(snap.hall===-1);if(snap.hall===-1)lobby(snap);else {sign(snap.title,'BERGER GLOBAL EXPO',7.4,1.5,0,3.55,24.94,Math.PI);for(let b=0;b<4;b++)booth(snap,b);plant(-2.8,22.6);plant(2.8,22.6);}
 sceneKey=[snap.hall,snap.complex,snap.language,quality.value].join('/');renderer.shadowMap.needsUpdate=true;
}
function resize(){if(!renderer||!active)return;const r=host.getBoundingClientRect();if(!r.width||!r.height)return;const cap=quality.value==='high'?1.8:quality.value==='low'?1:1.35;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,cap));renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();needsResize=false;}
function draw(ts){try{drawScene(ts);}catch(e){console.warn('EXPO scene fallback',e);failed=true;disable(true);}}
function drawScene(ts){frame=0;if(!active||!visible||document.hidden)return;let dt=Math.min(.05,(ts-last)/1000||.016);last=ts;const s=bridge.snapshot(),key=[s.hall,s.complex,s.language,quality.value].join('/');if(key!==sceneKey){build(s);pitch=0;viewMode='walk';view.value='walk';}
 if(needsResize)resize();
 if(keys.size){walkTick+=dt;if(walkTick>.12){walkTick=0;for(const k of keys)bridge.move(k);}}else walkTick=.12;
 if(motion.checked&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){for(const a of animated){if(a.type==='rotor')a.object.rotation.z+=dt*.32;else if(a.type==='person')a.object.rotation.y=a.base+Math.sin(ts*.00065)*.055;else a.object.rotation.y=Math.sin(ts*.00036)*.26;}}
 let target,look;
 if(viewMode==='overview'){target=new T.Vector3(0,s.hall===-1?6.6:4.8,1.0);look=new T.Vector3(0,0.7,17);}
 else if(viewMode==='presentation'&&s.booth>=0){target=new T.Vector3(0,1.9,s.booth<2?7:17);look=new T.Vector3(s.booth%2===0?-5:5,1.35,s.booth<2?7:17);}
 else {target=new T.Vector3(s.pose.x,1.67,s.pose.z);look=new T.Vector3(target.x+Math.sin(s.pose.yaw)*Math.cos(pitch)*8,target.y+Math.sin(pitch)*8,target.z+Math.cos(s.pose.yaw)*Math.cos(pitch)*8);}
 camera.position.lerp(target,1-Math.exp(-dt*12));if(camera.position.distanceTo(target)>10)camera.position.copy(target);camera.lookAt(look);const fov=63/(s.pose.zoom||1);if(Math.abs(camera.fov-fov)>.1){camera.fov=fov;camera.updateProjectionMatrix();}
 renderer.render(scene,camera);frame=requestAnimationFrame(draw);
}
function wake(){if(active&&visible&&!document.hidden&&!frame){last=performance.now();frame=requestAnimationFrame(draw);}}
function pick(e){const r=renderer.domElement.getBoundingClientRect(),mouse=new T.Vector2((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);const ray=new T.Raycaster();ray.setFromCamera(mouse,camera);const hit=ray.intersectObjects(hitTargets,false)[0];if(!hit)return;const a=hit.object.userData.target;if(a.type==='complex'){viewMode='walk';view.value='walk';bridge.complex(a.id);}else if(a.type==='portal'){viewMode='walk';view.value='walk';bridge.enter(a.id);}else if(a.type==='booth'){bridge.select(a.id);viewMode='presentation';view.value='presentation';}else bridge.service(a.id);}
function bindCanvas(c){c.tabIndex=0;c.setAttribute('aria-label','Interactive WebGL exhibition');c.addEventListener('pointerdown',e=>{c.focus({preventScroll:true});pointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};c.setPointerCapture(e.pointerId);});c.addEventListener('pointermove',e=>{if(!pointer||pointer.id!==e.pointerId)return;const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;pointer.x=e.clientX;pointer.y=e.clientY;if(Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)>5){viewMode='walk';view.value='walk';pitch=Math.max(-.55,Math.min(.55,pitch-dy*.004));bridge.look(-dx*.004);}});c.addEventListener('pointerup',e=>{if(pointer&&Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)<6)pick(e);pointer=null;});c.addEventListener('pointercancel',()=>pointer=null);c.addEventListener('lostpointercapture',()=>pointer=null);
 const map={ArrowUp:'forward',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right',w:'forward',s:'back',a:'left',d:'right'};
 c.addEventListener('keydown',e=>{const k=map[e.key]||map[e.key.toLowerCase()];if(k){e.preventDefault();viewMode='walk';view.value='walk';keys.add(k);wake();}});c.addEventListener('keyup',e=>keys.delete(map[e.key]||map[e.key.toLowerCase()]));c.addEventListener('blur',()=>keys.clear());c.addEventListener('webglcontextlost',e=>{e.preventDefault();failed=true;disable(true);});
}
async function enable(){if(loading||active)return;const ticket=++generation;loading=true;failed=false;setStatus('loading');try{if(!T)T=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js');if(ticket!==generation||mode.value!=='webgl')return;if(!renderer){renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;camera=new T.PerspectiveCamera(63,1,.08,90);camera.position.set(0,1.67,1.6);host.append(renderer.domElement);bindCanvas(renderer.domElement);initMaterials();if('ResizeObserver'in window){resizeObserver=new ResizeObserver(()=>{needsResize=true;wake();});resizeObserver.observe(host);}else window.addEventListener('resize',()=>{needsResize=true;wake();});}
 active=true;host.hidden=false;fallback.hidden=true;mode.value='webgl';view.disabled=false;quality.disabled=false;motion.disabled=false;needsResize=true;sceneKey='';setStatus('ready');bridge.refresh();wake();
 }catch(e){console.warn('EXPO WebGL fallback',e);failed=true;disable(true);}finally{loading=false;}}
function disable(error=false){generation++;active=false;keys.clear();if(frame)cancelAnimationFrame(frame);frame=0;host.hidden=true;fallback.hidden=false;mode.value='standard';view.disabled=true;quality.disabled=true;motion.disabled=true;setStatus(error?'error':'standard');bridge.refresh();bridge.redraw();}
function startAudio(){if(audio)return;try{const A=window.AudioContext||window.webkitAudioContext;if(!A)throw Error('audio');const ctx=new A(),buf=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate),d=buf.getChannelData(0),rand=seeded(123);let v=0;for(let i=0;i<d.length;i++){v=(v+(rand()*2-1)*.025)/1.025;d[i]=v*2.5;}const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();source.buffer=buf;source.loop=true;filter.type='lowpass';filter.frequency.value=300;gain.gain.value=.045;source.connect(filter).connect(gain).connect(ctx.destination);source.start();ctx.resume();audio={ctx,source};}catch(e){sound.checked=false;}}
function stopAudio(){if(audio){audio.source.stop();audio.ctx.close();audio=null;}}
if(bridge&&host){mode.onchange=()=>mode.value==='webgl'?enable():disable();view.onchange=()=>{viewMode=view.value;pitch=0;wake();};quality.onchange=()=>{sceneKey='';needsResize=true;wake();};sound.onchange=()=>sound.checked?startAudio():stopAudio();
 document.querySelectorAll('[data-tour-move]').forEach(b=>b.addEventListener('click',()=>{viewMode='walk';view.value='walk';if(b.dataset.tourMove==='reset')pitch=0;wake();}));
 document.getElementById('expoGrand').addEventListener('click',()=>{viewMode='walk';view.value='walk';pitch=0;wake();});window.addEventListener('blur',()=>keys.clear());document.addEventListener('visibilitychange',()=>{keys.clear();if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;if(audio)audio.ctx.suspend();}else{if(audio&&sound.checked)audio.ctx.resume();wake();}});
 window.addEventListener('berger-expo-render',()=>{setStatus(active?'ready':loading?'loading':failed?'error':'standard');wake();});
 if('IntersectionObserver' in window){observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible){if(!active&&!failed&&mode.value==='webgl')enable();wake();}else if(frame){cancelAnimationFrame(frame);frame=0;}},{rootMargin:'160px'});observer.observe(host.parentElement);}else{visible=true;enable();}
}
