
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
let T,Reflector,GLTFLoader,RGBELoader,areaLightingReady=false,renderer,scene,camera,world,environment,frame=0,last=0,visible=false,active=false,loading=false,failed=false,sceneKey='',generation=0,pitch=0,viewMode='walk',lastView='walk',pointer=null,keys=new Set(),audio=null,walkTick=0,animated=[],hitTargets=[],textures=[],globalTextures=[],materials={},geometries=new Map(),observer,resizeObserver,needsResize=true;
let joystick={x:0,y:0,id:null},transition=null,mirrors=[],lastScene=null,modelSlots=new Map(),localModels=new Map(),modelEpoch=0,sceneEpoch=0;const maxModelBytes=12*1024*1024;let studioEnvironment=null,richMaterialMaps=null,richPending=null,richEnabled=false;const furnishingCache=new Map();let leatherMaps=null,leatherPending=null,loadedFurnishings=0;let guideClock=0,guideLastUpdate=0;let walkPose=null,walkVelocity=0,strafeVelocity=0,turnVelocity=0,lastSync=0,lastBridgePose=null;const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;const lang=()=>bridge.snapshot().language;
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
 // Directional brushed metal, woven textile and timber grain maps, generated locally.
 const surfaceMap=(w,h,seed,draw)=>{const tex=canvasTexture((c,W,H)=>draw(c,W,H,seeded(seed)),w,h,true);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=T.NoColorSpace;return tex;};
 const brushed=surfaceMap(256,128,831,(c,w,h,r)=>{c.fillStyle='#b9b9b9';c.fillRect(0,0,w,h);for(let y=0;y<h;y++){const v=155+Math.floor(r()*75);c.fillStyle='rgb('+v+','+v+','+v+')';c.fillRect(0,y,w,1);for(let x=0;x<w;x+=12){c.fillStyle='rgba(255,255,255,'+(r()*.12)+')';c.fillRect(x,y,8+r()*15,1);}}});
 brushed.repeat.set(2,3);materials.metal.roughnessMap=brushed;materials.metal.roughness=.38;materials.gold.roughnessMap=brushed;materials.gold.roughness=.34;
 const cloth=surfaceMap(128,128,624,(c,w,h,r)=>{c.fillStyle='#999999';c.fillRect(0,0,w,h);for(let y=0;y<h;y+=4){c.fillStyle=y%8?'#b9b9b9':'#777777';c.fillRect(0,y,w,2);}for(let x=0;x<w;x+=4)for(let y=0;y<h;y+=4){const v=105+Math.floor(r()*75);c.fillStyle='rgb('+v+','+v+','+v+')';c.fillRect(x,y+(x%8?0:2),2,2);}});
 cloth.repeat.set(12,12);materials.fabric.bumpMap=cloth;materials.fabric.bumpScale=.009;materials.fabric.roughnessMap=cloth;
 const grain=surfaceMap(256,512,932,(c,w,h,r)=>{c.fillStyle='#8c8c8c';c.fillRect(0,0,w,h);for(let i=0;i<180;i++){const x=r()*w,v=100+Math.floor(r()*75);c.strokeStyle='rgb('+v+','+v+','+v+')';c.lineWidth=.5+r()*1.8;c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x+7,h*.3,x-12,h*.7,x,h);c.stroke();}});
 grain.repeat.set(3,1);materials.wood.bumpMap=grain;materials.wood.bumpScale=.007;materials.wood.roughnessMap=grain;
 // Thin glass uses environment reflections and a small clearcoat highlight.
 materials.glass.clearcoat=.65;materials.glass.clearcoatRoughness=.15;materials.glass.envMapIntensity=1.15;
 // Subtle procedural normal detail for painted panels and brushed metal.
 const micro=canvasTexture((c,w,h)=>{const a=c.createImageData(w,h),r=seeded(281);for(let i=0;i<a.data.length;i+=4){a.data[i]=128+Math.round((r()-.5)*18);a.data[i+1]=128+Math.round((r()-.5)*18);a.data[i+2]=255;a.data[i+3]=255;}c.putImageData(a,0,0);},128,128,true);micro.colorSpace=T.NoColorSpace;micro.wrapS=micro.wrapT=T.RepeatWrapping;micro.repeat.set(3,3);
 for(const key of ['white','navy','metal','gold']){materials[key].normalMap=micro;materials[key].normalScale.set(.12,.12);materials[key].needsUpdate=true;}
 const env=canvasTexture((c,w,h)=>{const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,'#edf5ff');g.addColorStop(.4,'#a8b5c3');g.addColorStop(.53,'#344e61');g.addColorStop(1,'#171f27');c.fillStyle=g;c.fillRect(0,0,w,h);for(let i=0;i<8;i++){c.fillStyle=i%2?'#fff1d2':'#f6fbff';c.fillRect(i*w/8+20,h*.12,38,h*.22);}c.fillStyle='#ccdce7';c.fillRect(w*.1,h*.4,w*.3,h*.08);},1024,512,true);env.mapping=T.EquirectangularReflectionMapping;
 const pmrem=new T.PMREMGenerator(renderer);environment=pmrem.fromEquirectangular(env);pmrem.dispose();
}
// Optional CC0 photographic materials: Poly Haven, Marble 01 and Art Studio.
const materialSource='https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/marble_01/marble_01_';
const hdrSource='https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/art_studio_1k.hdr';
async function realisticAssets(){if(quality.value!=='high')return;if(richMaterialMaps){applyRichMaterials();return;}if(richPending)return richPending;
richPending=(async()=>{const loader=new T.TextureLoader().setCrossOrigin('anonymous');const names=['diff','nor_gl','rough'];const loaded=await Promise.allSettled(names.map(n=>packedTexture(loader,'marble-'+n+'.jpg',materialSource+n+'_1k.jpg')));if(loaded.every(x=>x.status==='fulfilled')){richMaterialMaps=loaded.map(x=>x.value);for(let i=0;i<richMaterialMaps.length;i++){const t=richMaterialMaps[i];t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(5,8);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.colorSpace=i===0?T.SRGBColorSpace:T.NoColorSpace;globalTextures.push(t);}}else for(const x of loaded)if(x.status==='fulfilled')x.value.dispose();
applyRichMaterials(); // Apply successful texture downloads immediately; do not wait for HDR.
try{if(!RGBELoader)({RGBELoader}=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/RGBELoader.js'));const hdr=await new RGBELoader().setCrossOrigin('anonymous').loadAsync(hdrSource);const generator=new T.PMREMGenerator(renderer);studioEnvironment=generator.fromEquirectangular(hdr);hdr.dispose();generator.dispose();}catch(e){console.warn('Optional HDR environment unavailable',e);}applyRichMaterials();})().catch(e=>console.warn('Optional photographic materials unavailable',e)).finally(()=>{richPending=null;});return richPending;}
function applyRichMaterials(){const use=quality.value==='high';richEnabled=use&&!!richMaterialMaps;if(richMaterialMaps){const stone=materials.stone;stone.map=use?richMaterialMaps[0]:globalTextures[0];stone.normalMap=use?richMaterialMaps[1]:null;stone.roughnessMap=use?richMaterialMaps[2]:null;stone.normalScale.set(.15,.15);stone.roughness=.29;stone.needsUpdate=true;}if(scene){scene.environment=environment.texture;const seen=new Set();scene.traverse(o=>{for(const m of Array.isArray(o.material)?o.material:[o.material]){if(!m||seen.has(m))continue;seen.add(m);if(use&&richMaterialMaps&&m.userData.photoStone){m.map=richMaterialMaps[0];m.bumpMap=null;m.normalMap=richMaterialMaps[1];m.roughnessMap=null;m.normalScale.set(.12,.12);m.needsUpdate=true;}if(use&&leatherMaps&&m.userData.leather){m.map=leatherMaps[0];m.normalMap=leatherMaps[1];m.roughnessMap=leatherMaps[2];m.normalScale.set(.22,.22);m.needsUpdate=true;}}});}if(renderer)renderer.domElement.dataset.photoMaterials=use&&richMaterialMaps?'marble'+(leatherMaps?'+leather':''):'procedural';wake();}
function loadLeather(){if(quality.value!=='high'||leatherMaps||leatherPending)return;const loader=new T.TextureLoader().setCrossOrigin('anonymous');const base='https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/leather_white/leather_white_';leatherPending=Promise.allSettled(['diff','nor_gl','rough'].map(n=>packedTexture(loader,'leather-'+n+'.jpg',base+n+'_1k.jpg'))).then(list=>{if(list.every(x=>x.status==='fulfilled')){leatherMaps=list.map(x=>x.value);leatherMaps.forEach((t,i)=>{t.colorSpace=i===0?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(2,2);globalTextures.push(t);});applyRichMaterials();}else list.forEach(x=>{if(x.status==='fulfilled')x.value.dispose();});}).finally(()=>leatherPending=null);}
function photoStone(m,tone){m.userData.photoStone=tone;return m;}
function leatherMaterial(){const m=material(0xdac9b1,.56,.02,{bumpMap:materials.fabric.bumpMap,bumpScale:.004});m.userData.leather=true;return m;}
// Rounded upholstery: geometry with bevels instead of sharp boxes.
function cushion(w,h,d,x,y,z,m,parent){const r=Math.min(w,d)*.13,shape=new T.Shape(),a=-w/2,b=-d/2;shape.moveTo(a+r,b);shape.lineTo(a+w-r,b);shape.quadraticCurveTo(a+w,b,a+w,b+r);shape.lineTo(a+w,b+d-r);shape.quadraticCurveTo(a+w,b+d,a+w-r,b+d);shape.lineTo(a+r,b+d);shape.quadraticCurveTo(a,b+d,a,b+d-r);shape.lineTo(a,b+r);shape.quadraticCurveTo(a,b,a+r,b);const g=new T.ExtrudeGeometry(shape,{depth:Math.max(.025,h-.04),bevelEnabled:true,bevelThickness:.02,bevelSize:.02,bevelSegments:2,steps:1,curveSegments:5});g.rotateX(-Math.PI/2);g.translate(0,-(h-.04)/2,0);return mesh(g,m,x,y,z,parent);}

function textTexture(title,sub='',variant='dark',w=1024,h=256){return canvasTexture((c,W,H)=>{const grad=c.createLinearGradient(0,0,W,H);grad.addColorStop(0,variant==='light'?'#f2ede4':'#0a1e30');grad.addColorStop(1,variant==='light'?'#dcd3c3':'#23465c');c.fillStyle=grad;c.fillRect(0,0,W,H);c.strokeStyle='#c5aa7d';c.lineWidth=3;c.strokeRect(12,12,W-24,H-24);c.fillStyle=variant==='light'?'#183247':'#e6cfa6';c.font='600 25px Arial';c.fillText('BERGER GLOBAL EXPO',38,48);c.fillStyle=variant==='light'?'#102b40':'#ffffff';let size=62;c.font='600 '+size+'px Arial';while(c.measureText(title).width>W-80&&size>22){size-=2;c.font='600 '+size+'px Arial';}c.fillText(title,38,H*.56);c.fillStyle=variant==='light'?'#4b6175':'#b9d1df';c.font='24px Arial';let line=sub;while(c.measureText(line).width>W-80&&line.length>2)line=line.slice(0,-2)+'…';c.fillText(line,38,H*.81);},w,h);}
function sign(title,sub,w,h,x,y,z,rotation=0,parent=world,target=null,variant='dark'){const m=new T.MeshBasicMaterial({map:textTexture(title,sub,variant),side:T.DoubleSide});const o=mesh(new T.PlaneGeometry(w,h),m,x,y,z,parent,false);o.rotation.y=rotation;if(target){o.userData.target=target;hitTargets.push(o);}return o;}
// CC0 interior assets from Poly Haven; high quality only, with procedural fallback.
const furnishingSources={
 chair:{name:'modern_arm_chair_01',bin:'modern_arm_chair_01.bin',maps:['pillow_nor_gl','legs_nor_gl','pillow_arm','legs_diff','legs_arm','pillow_diff']},
 table:{name:'modern_coffee_table_01',bin:'modern_coffee_table_01.bin',maps:['rough','diff','nor_gl']},
 plant:{name:'potted_plant_02',bin:'potted_plant_02.bin',maps:['leaves_diff','pot_rough','leaves_rough','pot_diff','leaves_nor_gl','pot_nor_gl']},drill:{name:'drill_press_01',bin:'drill_press_01.bin',maps:['nor_gl','diff','arm']},laptop:{name:'classic_laptop',bin:'classic_laptop.bin',maps:['nor_gl','diff','arm']},toolbox:{name:'metal_toolbox',bin:'metal_toolbox.bin',binQuality:'4k',maps:['nor_gl','diff','arm']},handtruck:{name:'hand_truck',bin:'hand_truck.bin',maps:['nor_gl','diff','arm']}
};
const assetBase='https://dl.polyhaven.org/file/ph-assets/Models/';
const packedBase='assets/models/expo-v24/',packedRemote='https://raw.githubusercontent.com/neo11134/berger-global/main/assets/models/expo-v24/';
function packedUrls(name){return [packedBase+name,...(location.hostname==='berger-global.com'||location.hostname==='www.berger-global.com'?[packedRemote+name]:[])];}
async function packedModel(name){for(const url of packedUrls(name+'.glb')){try{const response=await fetch(url,{credentials:'omit',signal:AbortSignal.timeout(15000)});if(!response.ok)continue;const buffer=await response.arrayBuffer();validateGLB(buffer);const gltf=await new Promise((ok,no)=>new GLTFLoader().parse(buffer,'',ok,no));return gltf.scene;}catch(e){/* next source */}}return null;}
async function packedTexture(loader,name,fallback){for(const url of packedUrls(name)){try{return await loader.loadAsync(url);}catch(e){/* next source */}}return loader.loadAsync(fallback);}
async function furnishingTemplate(kind){if(furnishingCache.has(kind))return furnishingCache.get(kind);const info=furnishingSources[kind];const promise=(async()=>{if(!GLTFLoader)({GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js'));if(['plant','chair','table','reception'].includes(kind)){const model=await packedModel(kind);if(model)return model;}if(!info)return null;const manager=new T.LoadingManager();const files=new Map([[info.bin,assetBase+'gltf/'+(info.binQuality||'8k')+'/'+info.name+'/'+info.bin],...info.maps.map(k=>[info.name+'_'+k+'_1k.jpg',assetBase+'jpg/1k/'+info.name+'/'+info.name+'_'+k+'_1k.jpg'])]);manager.setURLModifier(u=>files.get(u.split('/').pop())||u);const model=await new GLTFLoader(manager).setCrossOrigin('anonymous').loadAsync(assetBase+'gltf/1k/'+info.name+'/'+info.name+'_1k.gltf');return model.scene;})().catch(e=>{console.warn('Optional furnishing unavailable:',kind,e);return null;});furnishingCache.set(kind,promise);return promise;}
async function upgradeFurnishing(kind,holder,w,h,d,offset=0,oldOverride=null){if(quality.value!=='high')return;const epoch=sceneEpoch,old=oldOverride||holder.children.slice();const template=await furnishingTemplate(kind);if(!template||epoch!==sceneEpoch||quality.value!=='high'||!holder.parent)return;const obj=template.clone(true);const bounds=new T.Box3().setFromObject(obj),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());if(!Number.isFinite(size.length())||size.length()<.001)return;const scale=Math.min(w/Math.max(.001,size.x),h/Math.max(.001,size.y),d/Math.max(.001,size.z));const wrapper=group(0,offset,0,holder);wrapper.scale.setScalar(scale);obj.position.set(-center.x,-bounds.min.y,-center.z);obj.traverse(n=>{if(n.isMesh){n.geometry=n.geometry.clone();n.material=Array.isArray(n.material)?n.material.map(m=>m.clone()):n.material.clone();n.castShadow=true;n.receiveShadow=true;}});wrapper.add(obj);old.forEach(n=>n.visible=false);loadedFurnishings++;renderer.domElement.dataset.furnishingModels=String(loadedFurnishings);if(kind==='reception')renderer.domElement.dataset.receptionModels=String(Number(renderer.domElement.dataset.receptionModels||0)+1);renderer.shadowMap.needsUpdate=true;wake();}
function plant(x,z,parent=world){const g=group(x,0,z,parent),M=materials,r=seeded(912);const pot=material(0x92734a,.36,.66);cyl(.29,.22,.47,0,.235,0,pot,g,32);cyl(.28,.28,.035,0,.47,0,M.gold,g,32);cyl(.25,.25,.025,0,.47,0,material(0x352c24,.95),g,24);
 const leaf=new T.BufferGeometry();leaf.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.055,.10,.018,0,.24,.025,.055,.10,.018,0,.105,.055],3));leaf.setIndex([0,1,4,1,2,4,2,3,4,3,0,4]);leaf.computeVertexNormals();
 const foliage=material(0xffffff,.62,.01,{side:T.DoubleSide});const count=quality.value==='low'?54:126,leaves=new T.InstancedMesh(leaf,foliage,count),o=new T.Object3D(),color=new T.Color();let n=0;
 for(let j=0;j<9;j++){const a=j*2.399,h=.70+r()*.55,rad=.20+r()*.19,px=Math.cos(a)*rad,pz=Math.sin(a)*rad;pipe([0,.47,0],[px,h,pz],.009,M.wood,g);for(let k=0;k<count/9;k++){const t=k/(count/9),phi=a+k*2.399;const rr=.09+r()*.10;o.position.set(px*t+Math.cos(phi)*rr,h*.50+t*h*.50, pz*t+Math.sin(phi)*rr);o.rotation.set(.65+r()*.7,phi,(r()-.5)*.8);o.scale.setScalar(.60+r()*.65);o.updateMatrix();leaves.setMatrixAt(n,o.matrix);color.setHSL(.24+r()*.10,.33+r()*.23,.21+r()*.18);leaves.setColorAt(n++,color);}}
 leaves.castShadow=false;leaves.receiveShadow=true;g.add(leaves);upgradeFurnishing('plant',g,.93,1.45,.93);return g;}
function palmPlanter(x,z,parent=world,scale=1){const g=group(x,0,z,parent),M=materials;g.scale.setScalar(scale);const brass=material(0xb89762,.38,.72);cyl(.32,.27,.68,0,.34,0,brass,g,24);cyl(.325,.325,.035,0,.68,0,M.gold,g,24);cyl(.29,.29,.03,0,.68,0,material(0x3e3225,.95),g,20);const r=seeded(9128),verts=[],idx=[],colors=[];for(let stem=0;stem<3;stem++){const a=stem*2.399,tx=Math.cos(a)*.12,tz=Math.sin(a)*.12,h=1.34+r()*.24;pipe([tx,.68,tz],[tx,h,tz],.024,M.wood,g);for(let fr=0;fr<7;fr++){const ang=fr*.898+a,len=.58+r()*.27;for(let k=1;k<=10;k++){const t=k/11,rad=len*t,cy=h+.35*Math.sin(t*Math.PI)-.21*t,cx=tx+Math.cos(ang)*rad,cz=tz+Math.sin(ang)*rad;for(const sign of [-1,1]){const spread=(.12+.10*Math.sin(t*Math.PI))*(1-t*.58),dx=Math.cos(ang+sign*1.05)*spread,dz=Math.sin(ang+sign*1.05)*spread,vi=verts.length/3;verts.push(cx,cy,cz,cx+dx*.42-Math.sin(ang)*.035,cy-.025,cz+dz*.42+Math.cos(ang)*.035,cx+dx,cy-.10,cz+dz,cx+dx*.42+Math.sin(ang)*.035,cy-.035,cz+dz*.42-Math.cos(ang)*.035);idx.push(vi,vi+1,vi+2,vi,vi+2,vi+3);const c=new T.Color().setHSL(.23+r()*.08,.48+r()*.22,.19+r()*.16);for(let j=0;j<4;j++)colors.push(c.r,c.g,c.b);}}}}const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(idx);geo.computeVertexNormals();mesh(geo,material(0xffffff,.62,0,{vertexColors:true,side:T.DoubleSide}),0,0,0,g,false);return g;}
function sofa(x,z,rot=0,parent=world){const g=group(x,0,z,parent),m=leatherMaterial(),M=materials;g.rotation.y=rot;cushion(2.04,.22,.80,0,.23,0,m,g);for(const a of [-1,1]){cushion(.86,.19,.61,a*.44,.43,-.04,m,g);cushion(.87,.43,.20,a*.44,.69,.28,m,g);cushion(.17,.37,.75,a*.96,.53,0,m,g);for(const b of [-1,1])cyl(.036,.024,.15,a*.85,.08,b*.27,M.gold,g,12);}return g;}
function table(x,z,parent=world,hospitality=false){const g=group(x,0,z,parent);cyl(.44,.44,.07,0,.65,0,materials.wood,g);cyl(.045,.045,.58,0,.32,0,materials.gold,g);cyl(.28,.28,.045,0,.035,0,materials.black,g);const initial=g.children.slice();const pending=upgradeFurnishing('table',g,1.0,.72,.95);if(hospitality){const drinks=hospitalitySet(0,.685,-.07,g,true),notes=deskAccessories(-.10,.685,.18,g,.12);pending.then(()=>{if(!g.parent||!initial.every(o=>!o.visible))return;const model=g.children.find(o=>!initial.includes(o)&&o!==drinks&&o!==notes);if(!model)return;g.updateWorldMatrix(true,true);const bounds=new T.Box3().setFromObject(model);const local=g.worldToLocal(new T.Vector3(0,bounds.max.y,0));if(Number.isFinite(local.y)&&local.y>.35&&local.y<.85){drinks.position.y=local.y;notes.position.y=local.y;wake();}}).catch(()=>{});}return g;}
function loungeChair(x,z,rot,parent=world){const g=group(x,0,z,parent),m=leatherMaterial(),M=materials;g.rotation.y=rot;cushion(.78,.24,.75,0,.43,0,m,g);cushion(.75,.49,.19,0,.75,.29,m,g);for(const a of [-1,1]){cushion(.14,.28,.71,a*.36,.56,0,m,g);for(const b of [-1,1])cyl(.034,.026,.29,a*.30,.15,b*.25,M.gold,g,12);}upgradeFurnishing('chair',g,.9,1.05,.95);return g;}
// Licensed optional GLB assets. High profile only, never blocking initial scene rendering.
const professionalSources={
 executive:{url:'https://berger-global.com/assets/models/businessman-with-briefcase.glb',name:'Businessman with Briefcase'},
 consultant:{url:'https://berger-global.com/assets/models/businesswoman-with-tablet.glb',name:'Businesswoman with Tablet'},
 excavator:{url:'https://berger-global.com/assets/models/excavator.glb',name:'Tracked Excavator',clip:'Dig'},
 dozer:{url:'https://berger-global.com/assets/models/bulldozer.glb',name:'Bulldozer',clip:'Push'},
 roller:{url:'https://berger-global.com/assets/models/road-roller.glb',name:'Road Roller',clip:'Roll'},
 sedan:{url:'https://berger-global.com/assets/models/executive-sedan.glb',name:'Executive Sedan'},
 robot:{url:'https://berger-global.com/assets/models/robot-arm.glb',name:'Industrial Robot Arm'}
};
const professionalCache=new Map();let skeletonClone=null,professionalInstances=[],professionalSceneCount=0;
async function professionalTemplate(kind){
 if(professionalCache.has(kind))return professionalCache.get(kind);
 const task=(async()=>{if(!GLTFLoader)({GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js'));const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),18000);try{
 const res=await fetch(professionalSources[kind].url,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});if(!res.ok)throw Error('HTTP '+res.status);const size=Number(res.headers.get('content-length'));if(size>8*1024*1024)throw Error('asset exceeds budget');const buffer=await res.arrayBuffer();if(buffer.byteLength>8*1024*1024)throw Error('asset exceeds budget');validateGLB(buffer);
 return await new Promise((ok,no)=>new GLTFLoader().parse(buffer,'',ok,no));
 }finally{clearTimeout(timer);}})().catch(e=>{console.warn('Optional licensed GLB unavailable:',kind,e);return null;});
 professionalCache.set(kind,task);return task;
}
async function professionalUpgrade(kind,holder,w,h,d,offset=0,character=false){
 if(quality.value!=='high'||professionalSceneCount>=20)return;professionalSceneCount++;
 const epoch=sceneEpoch,old=holder.children.slice(),template=await professionalTemplate(kind);
 if(!template||epoch!==sceneEpoch||quality.value!=='high'||!holder.parent||!active)return;
 try{
 if(character&&!skeletonClone)({clone:skeletonClone}=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/utils/SkeletonUtils.js'));
 if(epoch!==sceneEpoch||!holder.parent||!active)return;
 const obj=character?skeletonClone(template.scene):template.scene.clone(true);const bounds=new T.Box3().setFromObject(obj),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
 if(!Number.isFinite(size.length())||size.length()<.001)return;
 const scale=Math.min(w/Math.max(.001,size.x),h/Math.max(.001,size.y),d/Math.max(.001,size.z));const wrapper=group(0,offset,0,holder);wrapper.scale.setScalar(scale);if(character)wrapper.rotation.y=Math.PI;
 obj.position.set(-center.x,-bounds.min.y,-center.z);obj.traverse(n=>{if(n.isMesh){n.geometry=n.geometry.clone();n.material=Array.isArray(n.material)?n.material.map(m=>m.clone()):n.material.clone();n.castShadow=!character;n.receiveShadow=true;}});
 wrapper.add(obj);const mixer=new T.AnimationMixer(obj),find=name=>template.animations.find(c=>c.name.toLowerCase()===name.toLowerCase())||template.animations.find(c=>c.name.toLowerCase().includes(name.toLowerCase()));
 const idle=character&&(find('Idle')||find('Stand')),walk=character&&find('Walk'),clip=professionalSources[kind].clip&&find(professionalSources[kind].clip);
 const idleAction=idle?mixer.clipAction(idle):null,walkAction=walk?mixer.clipAction(walk):null,productAction=clip?mixer.clipAction(clip):null;
 if(idleAction)idleAction.play();if(productAction)productAction.play();
 // Keep the original demonstration if an uploaded local model already replaced it.
 if(holder.visible===false||epoch!==sceneEpoch){holder.remove(wrapper);freeModel(wrapper);return;}
 old.forEach(n=>n.visible=false);const joints=kind==='robot'?['Turret','Upper_Arm','Forearm','Wrist'].map(name=>{const node=obj.getObjectByName(name);return node?{node,base:node.rotation.clone()}:null;}):null;professionalInstances.push({kind,holder,wrapper,old,mixer,idleAction,walkAction,productAction,character,joints,clock:0,lastX:holder.position.x,lastZ:holder.position.z,moving:false});
 if(renderer){renderer.shadowMap.needsUpdate=true;renderer.domElement.dataset.characterModels=String(professionalInstances.filter(p=>p.character).length);}wake();
 }catch(e){console.warn('Optional GLB fitting failed:',kind,e);}
}
function professionalTick(dt){
 for(const a of professionalInstances){let visible=a.wrapper.visible;for(let p=a.holder;p;p=p.parent)if(!p.visible){visible=false;break;}if(!visible)continue;
 const speed=Math.hypot(a.holder.position.x-a.lastX,a.holder.position.z-a.lastZ)/Math.max(.001,dt);a.lastX=a.holder.position.x;a.lastZ=a.holder.position.z;
 a.smoothSpeed=(a.smoothSpeed??0)+(speed-(a.smoothSpeed??0))*(1-Math.exp(-dt*12));const moving=a.character&&!!a.walkAction&&a.smoothSpeed>(a.moving?.045:.10);
 if(moving!==a.moving){const from=moving?a.idleAction:a.walkAction,to=moving?a.walkAction:a.idleAction;if(from)from.fadeOut(.22);if(to)to.reset().fadeIn(.22).play();a.moving=moving;}
 if(a.walkAction)a.walkAction.setEffectiveTimeScale(Math.max(.42,Math.min(1.35,a.smoothSpeed/.75)));
 if(motion.checked&&!reduced()){a.mixer.update(dt);a.clock+=dt;if(a.joints)for(let i=0;i<a.joints.length;i++){const j=a.joints[i];if(j)j.node.rotation[i===0?'y':'x']=j.base[i===0?'y':'x']+Math.sin(a.clock*.8+i*.55)*.17;}}
 }
}
function person(x,z,rot=0,parent=world,coat=0x46525c,profile={}){
 const g=group(x,0,z,parent);g.rotation.y=rot;
 const r=seeded((Math.round((x+33)*1137+(z+44)*1759+coat*3))>>>0),skinTones=[0xe0b49a,0xc99c7d,0xa87957,0x855b43,0xf0c7ae],hairTones=[0x302722,0x584337,0x92745b,0x222124,0x77716b];
 const style=profile.style||['suit','blazer','smart'][Math.floor(r()*3)],woman=profile.woman??r()>.5;const suit=material(coat,.83,.01,{bumpMap:materials.fabric.bumpMap,bumpScale:.004}),trousers=material(style==='smart'?0x323944:style==='blazer'?0x55585e:coat,.87,.01,{bumpMap:materials.fabric.bumpMap,bumpScale:.003}),skin=material(skinTones[Math.floor(r()*skinTones.length)],.82),hair=material(hairTones[Math.floor(r()*hairTones.length)],.88),shirt=material(profile.shirt||0xf3eee6,.82);g.userData.personStyle={woman,style};
 const build=.93+r()*.14,stature=.96+r()*.08;g.scale.set(build,stature,build);g.userData.personPhase=r()*Math.PI*2;
 const torso=sphere(.27,0,1.22,0,suit,g);torso.scale.set(.85,1.13,.53);
 const pelvis=sphere(.18,0,.92,0,suit,g);pelvis.scale.set(1.1,.66,.8);
 box(.13,.25,.04,0,1.33,-.138,shirt,g);if(style==='suit'&&!woman)box(.035,.20,.045,0,1.29,-.16,materials.gold,g);else if(style==='smart')box(.15,.16,.035,0,1.35,-.145,shirt,g);if(quality.value!=='low'){for(let n=0;n<3;n++)sphere(.009,.025,1.10+n*.07,-.15,materials.metal,g);box(.10,.018,.009,-.15,1.28,-.15,shirt,g,false);}
 cyl(.058,.065,.13,0,1.47,0,skin,g,12);const headPivot=group(0,1.47,0,g),eyes=[];const head=mesh(new T.SphereGeometry(.122,quality.value==='high'?32:16,quality.value==='high'?24:10),skin,0,.16,0,headPivot);head.scale.set(.84,1.15,.88);let mouth=null;
 const hairstyle=profile.hair|| (woman?['bob','bun','waves','ponytail'][Math.floor(r()*4)]:['crop','sidepart','swept'][Math.floor(r()*3)]);const cap=sphere(.123,0,.21,.016,hair,headPivot);cap.scale.set(.87,hairstyle==='crop'?.58:.76,.91);if(hairstyle==='bob'||hairstyle==='waves'){for(const side of [-1,1]){const lock=sphere(.081,side*.075,.11,.025,hair,headPivot);lock.scale.set(.58,hairstyle==='waves'?1.65:1.04,.92);}const back=sphere(.092,0,.10,.072,hair,headPivot);back.scale.set(1.05,hairstyle==='waves'?1.5:1.1,.64);}else if(hairstyle==='bun'){sphere(.063,0,.245,.09,hair,headPivot);}else if(hairstyle==='ponytail'){const tail=sphere(.065,0,.075,.10,hair,headPivot);tail.scale.set(.65,1.9,.7);tail.rotation.x=-.22;}else if(hairstyle==='sidepart'||hairstyle==='swept'){const lock=sphere(.077,.035,.25,.004,hair,headPivot);lock.scale.set(1.05,.42,.90);lock.rotation.z=.2;}
 // Small facial and tailoring details only in the high-quality profile.
 if(quality.value==='high'){
  const eye=material(0x302a27,.42),sclera=material(0xece3d8,.57),lip=material(0x946a58,.83);
  for(const a of [-1,1]){const white=sphere(.013,a*.041,.172,-.092,sclera,headPivot);white.scale.set(1.35,.65,.6);eyes.push(white);const e=sphere(.007,a*.041,.172,-.101,eye,headPivot);e.scale.set(.95,.65,.45);eyes.push(e);const brow=box(.037,.008,.007,a*.041,.187,-.096,hair,headPivot,false);brow.rotation.z=a*.12;const ear=sphere(.026,a*.102,.155,.008,skin,headPivot);ear.scale.set(.55,1,.65);}
  const nose=sphere(.022,0,.143,-.104,skin,headPivot);nose.scale.set(.63,1.05,1);mouth=sphere(.019,0,.113,-.101,lip,headPivot);mouth.scale.set(1,.17,.25);
  const lapel=material(coat,.77);for(const a of [-1,1]){const p=box(.049,.22,.025,a*.09,1.34,-.143,lapel,g);p.rotation.z=a*.30;}box(.085,.045,.009,-.14,1.30,-.143,shirt,g);
 }

 const arms=[],legs=[],elbows=[],knees=[];
 for(const a of [-1,1]){const arm=group(a*.215,1.38,0,g);pipe([0,0,0],[a*.035,-.27,0],.065,suit,arm);const elbow=group(a*.035,-.27,0,arm);sphere(.053,0,0,0,suit,elbow);pipe([0,0,0],[a*.017,-.22,-.035],.052,suit,elbow);const hand=sphere(.046,a*.017,-.24,-.035,skin,elbow);hand.scale.set(.70,1.16,.65);arms.push(arm);elbows.push(elbow);
 const leg=group(a*.105,.9,0,g);pipe([0,0,0],[0,-.40,0],.077,trousers,leg);const knee=group(0,-.40,0,leg);sphere(.058,0,0,0,trousers,knee);pipe([0,0,0],[0,-.38,0],.057,trousers,knee);box(.13,.10,.25,0,-.43,-.06,materials.black,knee);legs.push(leg);knees.push(knee);}
 g.userData.gait={arms,legs,elbows,knees};g.userData.face={head:headPivot,eyes,mouth};return g;
}
// Subtle conversation gestures; figures stay outside the pedestrian corridor.
function animatePersonFace(g,t,working=false){const f=g.userData.face;if(!f||!f.head.visible)return;const phase=g.userData.personPhase||0,clock=t+phase,period=3.4+phase*.28,blink=clock%period;const open=blink<.14?Math.max(.06,Math.abs(blink-.07)/.07):1;for(const e of f.eyes)e.scale.y=.65*open;f.head.rotation.y=working?.06*Math.sin(clock*.8):.13*Math.sin(clock*.57);f.head.rotation.x=working?-.12-.045*Math.sin(clock*.7):.035*Math.sin(clock*.83);}
function seatReceptionStaff(staff,side,z,parent){
 const M=materials;const chair=group(side*5.48,0,z,parent);cyl(.23,.26,.055,0,.08,0,M.black,chair,16);cyl(.038,.038,.34,0,.24,0,M.metal,chair,12);cushion(.46,.095,.46,0,.43,0,M.black,chair);cushion(.10,.43,.45,side*.23,.68,0,M.black,chair);
 staff.position.set(side*5.48,-.39,z);const p=staff.userData.gait;for(let i=0;i<2;i++){p.legs[i].rotation.x=1.48;p.knees[i].rotation.x=-1.42;p.arms[i].rotation.x=1.22;p.elbows[i].rotation.x=.64;}staff.userData.seated=true;
}
// Role-specific props follow the articulated forearm rather than floating in world space.
function visitorActivity(g,role){const p=g.userData.gait,M=materials;g.userData.activity=role;
 const hand=group(-.017,-.24,-.035,p.elbows[0]);if(role==='phone'){box(.072,.139,.014,0,-.045,-.025,M.black,hand);box(.062,.12,.004,0,-.045,-.034,M.navy2,hand,false);const bag=group(.02,-.35,0,p.elbows[1]);box(.13,.21,.23,0,0,0,M.wood,bag);const handle=mesh(new T.TorusGeometry(.062,.008,8,20,Math.PI),M.gold,0,.10,0,bag,false);handle.rotation.y=Math.PI/2;}else if(role==='documents'){box(.22,.015,.29,0,-.025,-.10,M.white,hand);for(let n=0;n<5;n++)box(.15,.002,.006,0,-.016,-.17+n*.025,M.grey,hand,false);}else if(role==='tablet'){box(.20,.015,.27,0,-.025,-.10,M.black,hand);box(.18,.003,.24,0,-.016,-.10,M.navy2,hand,false);}else if(role==='briefcase'){const bag=group(0,-.14,0,hand);box(.11,.23,.30,0,0,0,M.black,bag);box(.06,.05,.13,0,.13,0,M.metal,bag);}}
function animateVisitorActivity(g,t){const p=g.userData.gait,role=g.userData.activity;if(!p)return;const q=t+(g.userData.personPhase||0);if(role==='phone'||role==='tablet'||role==='documents'){p.arms[0].rotation.x=.48+.045*Math.sin(q*.8);p.elbows[0].rotation.x=.96+.055*Math.sin(q*2.7);p.arms[1].rotation.x=role==='phone'?.12:.35;p.elbows[1].rotation.x=role==='phone'?.22:.78;if(g.userData.face)g.userData.face.head.rotation.x=-.18-.04*Math.sin(q*.6);}else if(role==='talk'||role==='greet'){const greeting=role==='greet'?Math.max(0,Math.sin(t*.38)):0;p.arms[0].rotation.x=.12+.22*Math.max(0,Math.sin(q*1.3));p.elbows[0].rotation.x=.28+.38*Math.max(0,Math.sin(q*1.1));p.arms[1].rotation.z=.055*Math.sin(q*.8);if(role==='greet'){const reach=Math.pow(greeting,5);p.arms[0].rotation.x+=(.82-p.arms[0].rotation.x)*reach;p.elbows[0].rotation.x+=(.48-p.elbows[0].rotation.x)*reach;p.arms[0].rotation.z=.22*reach;}if(g.userData.face?.mouth)g.userData.face.mouth.scale.y=.17+.28*Math.max(0,Math.sin(q*5))*Math.max(0,Math.sin(q*.7));}else if(role==='observe'){if(g.userData.face)g.userData.face.head.rotation.y=.27*Math.sin(q*.45);}}
// Real photographic scans are static. Only replace matching stationary activities;
// walking and seated staff retain their articulated characters until rigged scans exist.
async function installExhibitionScans(){
 if(quality.value!=='high')return;
 const epoch=sceneEpoch,slots=animated.filter(a=>a.type==='activityGuest'&&['phone','documents','observe'].includes(a.object.userData.activity)),used=new Set();
 try{
 const base=new URL('assets/models/scans/',document.baseURI),res=await fetch(new URL('manifest.json',base),{cache:'no-cache'});if(!res.ok)return;
 const manifest=await res.json();if(epoch!==sceneEpoch||!active||manifest.version!==1||!Array.isArray(manifest.models))return;
 if(!GLTFLoader)({GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js'));
 let loaded=0;for(const entry of manifest.models.slice(0,4)){
 if(epoch!==sceneEpoch||!active)return;
 if(entry.license!=='CC BY 4.0'||!/^HSR[0-9]+-Body-[0-9]+\.glb$/.test(entry.file)||!['phone','documents','observe'].includes(entry.role))continue;
 const slot=slots.find(a=>!used.has(a)&&a.object.userData.activity===entry.role);if(!slot)continue;
 try{const response=await fetch(new URL(entry.file,base));if(!response.ok)continue;const buffer=await response.arrayBuffer();if(buffer.byteLength>8*1024*1024)continue;validateGLB(buffer);
 const gltf=await new Promise((ok,no)=>new GLTFLoader().parse(buffer,'',ok,no));if(epoch!==sceneEpoch||!active||!slot.object.parent){freeModel(gltf.scene);return;}
 const size=new T.Box3().setFromObject(gltf.scene).getSize(new T.Vector3());if(size.y<1.3||size.y>2.2||size.y<Math.max(size.x,size.z)*1.1){freeModel(gltf.scene);continue;}
 const holder=slot.object;holder.children.forEach(n=>n.visible=false);holder.scale.setScalar(1);gltf.scene.traverse(n=>{if(n.isMesh){n.castShadow=quality.value==='high';n.receiveShadow=true;}});
 holder.add(gltf.scene);holder.userData.scan=true;used.add(slot);loaded++;renderer.domElement.dataset.scannedPeople=String(loaded);renderer.shadowMap.needsUpdate=true;
 let credit=document.getElementById('expoScanCredit');if(!credit){credit=document.createElement('a');credit.id='expoScanCredit';credit.href='https://huggingface.co/datasets/digitalrealitylab/HSRD-100';credit.target='_blank';credit.rel='noopener';credit.textContent='HSRD-100 · Digital Reality Lab · CC BY 4.0 (modified)';credit.style.cssText='display:block;font-size:11px;padding:4px 8px;';host.insertAdjacentElement('afterend',credit);}credit.hidden=false;wake();
 }catch(e){console.warn('EXPO scan asset skipped',entry.id,e);}
 }
 }catch(e){console.warn('EXPO scan pack unavailable; animated fallback retained',e);}
}
function atriumActivityGuests(){if(quality.value==='low')return;const guests=[
 {x:-3.52,z:5.2,rot:.35,coat:0x9c806e,woman:true,style:'blazer',hair:'bob',role:'phone'},
 {x:3.52,z:5.2,rot:-.35,coat:0x293d53,woman:false,style:'suit',hair:'sidepart',role:'documents'},
 {x:-3.55,z:15.05,rot:Math.PI,coat:0x42565a,woman:false,style:'smart',hair:'swept',role:'greet'},
 {x:-3.55,z:16.05,rot:0,coat:0x75667b,woman:true,style:'blazer',hair:'bun',role:'greet'},
 {x:3.55,z:15.2,rot:-.4,coat:0xc2aa91,woman:true,style:'smart',hair:'waves',role:'tablet'}
 ];for(const v of guests){const g=person(v.x,v.z,v.rot,world,v.coat,v);visitorActivity(g,v.role);animateVisitorActivity(g,0);animated.push({type:'activityGuest',object:g,base:v.rot});}}
function conversationGroup(x,z){
 if(quality.value==='low')return;
 for(let i=0;i<2;i++){const p=person(x,z+(i-.5)*.85,i===0?Math.PI:0,world,i===0?0x4d6170:0x73695d);p.scale.setScalar(i===0?1:.96);p.traverse(n=>{if(n.isMesh)n.castShadow=false;});animated.push({type:'conversation',object:p,base:p.rotation.y,phase:i*Math.PI});}
}
function automotiveActivityGuests(){if(quality.value==='low')return;const guests=[{x:-3.35,z:7.85,rot:Math.PI/2,coat:0x344653,woman:false,style:'smart',hair:'crop',role:'tablet'},{x:3.18,z:4.65,rot:-Math.PI/2,coat:0xb1a18e,woman:true,style:'blazer',hair:'waves',role:'observe'}];for(const v of guests){const guest=person(v.x,v.z,v.rot,world,v.coat,v);visitorActivity(guest,v.role);animateVisitorActivity(guest,0);animated.push({type:'activityGuest',object:guest,base:v.rot});}}
function pavilionVisitors(){
 // Stay outside the central visitor navigation corridor and the four booth footprints.
 if(quality.value==='low')return;
 const routes=[{x:-3.04,z:12,span:1.35,phase:.7,coat:0x334c61,scale:1.02},{x:3.04,z:12,span:1.35,phase:3.5,coat:0x827464,scale:.94}];
 if(quality.value==='high')routes.push({x:-3.06,z:2.55,span:.75,phase:2.1,coat:0x49575a,scale:.98},{x:3.06,z:21.8,span:.85,phase:4.7,coat:0x354357,scale:1.04});
 for(const r of routes){
  const g=person(r.x,r.z,0,world,r.coat);g.scale.setScalar(r.scale);
  // Briefcase and conference badge, generic not linked to any manufacturer.
  const bag=group(.29,.48,.015,g);box(.12,.25,.30,0,0,0,materials.black,bag);box(.08,.05,.14,0,.15,0,materials.metal,bag);
  box(.065,.092,.012,-.11,1.31,-.158,materials.white,g,false);
  g.traverse(n=>{if(n.isMesh)n.castShadow=false;});
  animated.push({type:'pavilionVisitor',object:g,...r,yaw:0});professionalUpgrade(r.x<0?'executive':'consultant',g,1.85,1.76,1.0,0,true);
 }
 if(quality.value==='high'){if(bridge.snapshot().hall===1){const pair=[{z:11.85,rot:Math.PI,coat:0x304459,woman:false,style:'suit',hair:'sidepart'},{z:12.85,rot:0,coat:0x82766f,woman:true,style:'blazer',hair:'bun'}];for(const v of pair){const guest=person(-5.3,v.z,v.rot,world,v.coat,v);visitorActivity(guest,'talk');animateVisitorActivity(guest,0);animated.push({type:'activityGuest',object:guest,base:v.rot});}}else conversationGroup(-4.65,13.2);}
}
function gait(g,phase,strength){const a=g.userData.gait;if(!a)return;const t=phase+(g.userData.personPhase||0);for(let i=0;i<2;i++){const q=t+i*Math.PI,v=Math.sin(q)*strength;a.legs[i].rotation.x=v;a.arms[i].rotation.x=-v*.65;if(a.knees)a.knees[i].rotation.x=Math.max(0,-Math.cos(q))*strength*1.25;if(a.elbows)a.elbows[i].rotation.x=-.14-Math.max(0,Math.sin(q))*strength*.48;}}
function polishedFloor(premium=false,atrium=false){if(!Reflector||quality.value==='low'||matchMedia('(pointer:coarse)').matches)return;const size=quality.value==='high'?512:256;const mirror=new Reflector(new T.PlaneGeometry(premium?14.65:4.44,23.7),{textureWidth:size,textureHeight:size,color:premium?0x596573:0x9ca8af,clipBias:.003,multisample:0});mirror.rotation.x=-Math.PI/2;mirror.position.set(0,.022,12.5);mirror.material.transparent=true;mirror.material.depthWrite=false;const fs=mirror.material.fragmentShader;mirror.material.fragmentShader=fs.replace(/gl_FragColor\s*=\s*vec4\(([^;]*),\s*1\.0\s*\)\s*;/,atrium?'gl_FragColor = vec4($1, 0.12);':premium?'gl_FragColor = vec4($1, 0.16);':'gl_FragColor = vec4($1, 0.30);');if(mirror.material.fragmentShader===fs){mirror.dispose();return;}mirror.renderOrder=1;const reflect=mirror.onBeforeRender;let lastReflect=-Infinity,lastPosition=new T.Vector3(),lastRotation=new T.Quaternion();mirror.onBeforeRender=function(r,sc,cam,...args){if(adaptiveStep>=2)return;const now=performance.now(),elapsed=now-lastReflect,moved=cam.position.distanceToSquared(lastPosition)>.015||cam.quaternion.angleTo(lastRotation)>.025;if(elapsed<120||(!moved&&elapsed<650))return;reflect.call(this,r,sc,cam,...args);lastReflect=now;lastPosition.copy(cam.position);lastRotation.copy(cam.quaternion);};world.add(mirror);mirrors.push(mirror);}
function contactShadow(x,z,w,d,parent=world){const tex=canvasTexture((c,W,H)=>{const a=c.createRadialGradient(W/2,H/2,0,W/2,H/2,W/2);a.addColorStop(0,'rgba(12,21,30,.30)');a.addColorStop(.5,'rgba(12,21,30,.12)');a.addColorStop(1,'rgba(12,21,30,0)');c.fillStyle=a;c.fillRect(0,0,W,H);},128,128);const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});const o=mesh(new T.PlaneGeometry(w,d),m,x,.027,z,parent,false);o.rotation.x=-Math.PI/2;}

// Architectural detail pass: small-scale construction features, not new obstacles.
// Repeated static elements use one draw call per material and cast no extra shadows.
function detailInstances(w,h,d,positions,mat,parent=world){
 if(!positions.length)return;
 const o=new T.InstancedMesh(new T.BoxGeometry(w,h,d),mat,positions.length);
 const matrix=new T.Matrix4();positions.forEach((p,i)=>{matrix.makeTranslation(p[0],p[1],p[2]);o.setMatrixAt(i,matrix);});
 o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();o.receiveShadow=true;parent.add(o);return o;
}
function cinematicArchitecture(isLobby){
 const M=materials,h=isLobby?9:6.4;
 const joint=material(0x69757a,.82,.04),trim=material(0x879294,.37,.45);
 const dark=material(0x26323b,.58,.22);
 const seams=[],cross=[],panels=[],fasteners=[],louvers=[],recesses=[],lamps=[];
 for(const side of [-1,1]){
  // Porcelain joints and brushed perimeter skirting.
  box(4.78,.008,.018,side*4.92,.008,12.5,joint,world,false);
  for(let z=1.2;z<24.5;z+=1.2)seams.push([side*4.94,.008,z]);
  for(let x=3.6;x<7.3;x+=1.2)cross.push([side*x,.008,12.5]);
  box(.035,.22,24.7,side*7.42,.22,12.5,trim,world,false);
  box(.023,.018,24.7,side*7.40,.34,12.5,M.light,world,false);
  // Wall-panel expansion joints and HVAC grilles above the exhibits.
  for(let z=1.5;z<24.5;z+=1.5)panels.push([side*7.445,1.65,z]);
  for(let z=3.8;z<24;z+=6){
   box(.055,.34,1.18,side*7.37,h-.91,z,dark,world,false);
   for(let j=0;j<7;j++)louvers.push([side*7.33,h-1.04+j*.043,z]);
  }
  for(let z=2.2;z<24;z+=4.5){
   for(const x of [side*3.1,side*5.6]){
    recesses.push([x,h-.37,z]);
    lamps.push([x,h-.405,z]);
   }
  }
  // Fine fixing plates on the lower metal ribs.
  for(let z=1;z<25;z+=4)for(const y of [.48,1.05])fasteners.push([side*7.07,y,z]);
 }
 detailInstances(4.65,.004,.012,seams,joint);
 detailInstances(.012,.004,24.5,cross,joint);
 detailInstances(.012,2.50,.009,panels,joint);
 detailInstances(.025,.027,.88,louvers,trim);
 detailInstances(.32,.08,.32,recesses,dark);
 detailInstances(.20,.025,.20,lamps,M.light);
 detailInstances(.028,.07,.07,fasteners,M.metal);
 // Warm, localized indirect lighting for the atrium and pavilion ends.
 // Keep the low and balanced profiles free of additional dynamic lights.
 if(quality.value==='high'){
  for(const z of [5.2,19.5]){
   const light=new T.PointLight(0xffe6c9,13,9,2);
   light.position.set(0,h-1.25,z);scene.add(light);
  }
 }
}

// Procedural precomputed light pools: no claim of offline baked GI.
// Precomputed gradient strips imitate soft occlusion at wall-floor junctions.
function junctionShadows(){
 if(quality.value==='low')return;
 const tex=canvasTexture((c,w,h)=>{const a=c.createLinearGradient(0,0,w,0);a.addColorStop(0,'rgba(22,31,38,.22)');a.addColorStop(.28,'rgba(22,31,38,.09)');a.addColorStop(1,'rgba(22,31,38,0)');c.fillStyle=a;c.fillRect(0,0,w,h);},128,8);
 const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,side:T.DoubleSide});
 for(const side of [-1,1]){const p=mesh(new T.PlaneGeometry(.72,24.3),m,side*7.04,.018,12.5,world,false);p.rotation.x=-Math.PI/2;if(side===1)p.scale.x=-1;}
}
function architecturalLightWash(isLobby){
 const M=materials;
 const tex=canvasTexture((c,w,h)=>{const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);g.addColorStop(0,'rgba(255,235,201,.24)');g.addColorStop(.35,'rgba(255,240,217,.12)');g.addColorStop(1,'rgba(255,240,217,0)');c.fillStyle=g;c.fillRect(0,0,w,h);},128,128);
 const mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 for(const z of [4,9,14,19]){const p=mesh(new T.PlaneGeometry(4.3,4.7),mat,0,.033,z,world,false);p.rotation.x=-Math.PI/2;}if(quality.value==='high')animated.push({type:'lightWash',object:world,material:mat,phase:0});
 if(quality.value==='high'&&areaLightingReady){for(const z of [6.8,17.7]){const l=new T.RectAreaLight(0xffeed9,3.8,4.5,2.1);l.position.set(0,isLobby?8.2:5.7,z);l.lookAt(0,0,z);scene.add(l);}}
}
function architecture(isLobby){const h=isLobby?9.0:6.4,M=materials;
 const floor=box(15,.16,25,0,-.08,12.5,M.stone);floor.receiveShadow=true;
 box(15,.18,25,0,h+.09,12.5,M.white,world,false);
 // Recessed coffered ceiling, architectural ribs and light coves.
 const ceiling=material(0xd8d3c8,.78,.02),slat=material(0x243849,.5,.18);
 for(let z=2.2;z<24;z+=4.5){for(const x of [-4.7,4.7]){box(4.5,.17,3.8,x,h-.18,z,ceiling,world,false);for(let j=0;j<5;j++)box(.055,.13,3.7,x-1.6+j*.8,h-.31,z,slat,world,false);box(4.35,.04,.055,x,h-.34,z-1.85,M.light,world,false);box(4.35,.04,.055,x,h-.34,z+1.85,M.light,world,false);}}
 if(isLobby){const chandelier=group(0,7.15,12.5);for(const radius of [1.12,1.65,2.1]){const ring=mesh(new T.TorusGeometry(radius,.028,8,64),M.gold,0,(radius-1.6)*.32,0,chandelier,false);ring.rotation.x=Math.PI/2;for(let i=0;i<12;i++){const a=i*Math.PI/6;const bulb=cyl(.038,.038,.24,Math.cos(a)*radius,(radius-1.6)*.32-.12,Math.sin(a)*radius,M.light,chandelier,8);bulb.castShadow=false;}}for(const x of [-1.6,1.6])pipe([x,7.42,12.5],[x,8.75,12.5],.012,M.gold);const skylight=material(0xdce9ef,.33,.15,{emissive:0xa9d2ec,emissiveIntensity:.75});box(4.7,.06,22.4,0,h-.10,12.5,skylight,world,false);for(let z=1.6;z<24;z+=2.2)box(4.8,.17,.10,0,h-.19,z,M.metal,world,false);for(const x of [-2.4,0,2.4])box(.10,.18,22.6,x,h-.20,12.5,M.metal,world,false);
 // Upper gallery and glazed balustrades, deliberately outside the walkable central aisle.
 for(const side of [-1,1]){box(2.15,.22,23.2,side*6.43,4.50,12.5,M.white);box(.10,.25,23.2,side*5.31,4.46,12.5,M.gold);box(.045,1.02,23.0,side*5.31,5.11,12.5,M.glass,world,false);box(.11,.07,23.1,side*5.31,5.64,12.5,M.gold);for(let z=1.2;z<24;z+=2.1)box(.045,1.02,.045,side*5.31,5.11,z,M.metal);}}

 for(const side of [-1,1]){
  box(.22,h,25,side*7.58,h/2,12.5,M.white);
  box(.08,.14,25,side*7.42,.09,12.5,M.gold);
  for(let z=1;z<25;z+=4){box(.28,h,.36,side*7.23,h/2,z,M.navy);if(isLobby){box(.035,3.2,3.4,side*7.40,6.45,z+1.6,M.glass,world,false);for(let j=0;j<3;j++)box(.07,3.3,.055,side*7.38,6.45,z+.45+j*1.12,M.metal);box(.07,.06,3.45,side*7.38,6.45,z+1.6,M.metal);}else{for(let j=0;j<7;j++)box(.06,3.6,.045,side*7.36,3.3,z+j*.42,M.wood,world,false);}}
  box(.055,.016,24.3,side*2.4,.013,12.5,M.gold,world,false);
  box(.08,.045,24,side*2.56,h-.64,12.5,M.light,world,false);
 }
 for(let z=2;z<25;z+=4){box(14.8,.26,.22,0,h-.23,z,M.navy);box(9.5,.075,.09,0,h-.46,z,M.light,world,false);for(const x of [-4.7,4.7]){cyl(.12,.12,.15,x,h-.55,z,M.black);const bulb=cyl(.075,.075,.025,x,h-.64,z,M.light);bulb.castShadow=false;}}
 for(const z of [-.1,25.1])box(15,h,.20,0,h/2,z,M.white);
 box(4.5,.02,23.8,0,.006,12.5,materials.stone,world,false);for(let z=1.1;z<24;z+=2.2){box(4.34,.005,.012,0,.019,z,M.gold,world,false);}const emblem=canvasTexture((c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle='#c2a678';c.lineWidth=7;c.beginPath();c.arc(w/2,h/2,w*.35,0,Math.PI*2);c.stroke();c.fillStyle='#b89b6c';c.font='bold 176px Georgia';c.textAlign='center';c.textBaseline='middle';c.fillText('BG',w/2,h/2-5);c.font='18px Arial';c.fillText('BERGER GLOBAL EXPO',w/2,h*.80);},512,512);const floorLogo=mesh(new T.PlaneGeometry(2.2,2.2),new T.MeshBasicMaterial({map:emblem,transparent:true,opacity:.73,depthWrite:false}),0,.032,3.8,world,false);floorLogo.rotation.x=-Math.PI/2;
 polishedFloor();const entrance=group(0,0,0);for(const x of [-2.7,2.7]){box(.28,4.4,.42,x,2.2,.65,M.gold,entrance);box(.10,4.18,.15,x,2.1,.88,M.light,entrance,false);}box(5.7,.35,.55,0,4.22,.65,M.navy,entrance);sign('BERGER GLOBAL EXPO',L('Добро пожаловать','Welcome','欢迎'),5.1,.59,0,3.98,.96,0,entrance);for(const z of [4,12,20]){const light=new T.SpotLight(0xffe6c6,quality.value==='low'?13:26,18,.65,.7,1.8);light.position.set(0,h-.6,z);light.target.position.set(0,0,z+1);scene.add(light,light.target);}const ambient=new T.HemisphereLight(0xe9f3ff,0x8e7862,1.02);scene.add(ambient,new T.AmbientLight(0xfff0de,.13));architecturalLightWash(isLobby);junctionShadows();
 const fill=new T.DirectionalLight(0xe2efff,.80);fill.position.set(-5,9,3);scene.add(fill);
 const key=new T.DirectionalLight(0xffebce,2.0);key.position.set(6,9,13);key.target.position.set(0,0,12);scene.add(key,key.target);key.castShadow=quality.value!=='low';key.shadow.mapSize.set(quality.value==='high'?2048:1024,quality.value==='high'?2048:1024);Object.assign(key.shadow.camera,{left:-10,right:10,top:15,bottom:-15,near:.5,far:36});key.shadow.normalBias=.035;key.shadow.bias=-.00015;key.shadow.radius=5;
 if(isLobby){for(let z=4;z<24;z+=5){box(2.5,.075,2.1,0,h-.19,z,M.blueLight,world,false);for(const x of [-1.25,1.25])box(.075,.08,2.24,x,h-.26,z,M.gold,world,false);}}const front=new T.PointLight(0xffe6c3,42,19,2);front.position.set(0,h-1,4);scene.add(front);
 const back=new T.PointLight(0xc8e5ff,30,17,2);back.position.set(0,h-1,21);scene.add(back);
}

/* Thematic concept exhibits. These are generic illustrative models, not
   representations of a manufacturer or an engineering specification. */
const exhibitFamilies={
13:['cabin','conveyor','cart','desk'],14:['screen','globe','screen','sensor'],15:['safety','sensor','cabinet','safety'],
16:['conveyor','oven','conveyor','fridge'],17:['conveyor','press','bins','water'],18:['oven','washer','coffee','cabin'],
19:['rack','antenna','desk','screen'],20:['metal','press','lathe','sensor'],21:['samples','conveyor','safety','sensor'],
22:['lab','lab','safety','sensor'],23:['samples','samples','press','bins'],24:['fabric','spools','loom','fabric'],
25:['wood','lathe','wood','samples'],26:['spools','boxes','samples','bins'],27:['boxes','boxes','conveyor','boxes'],
28:['electronics','electronics','sensor','desk'],29:['spools','cabinet','motor','safety'],30:['tools','tools','tools','sensor'],
31:['bottles','conveyor','lab','boxes'],32:['lab','lab','samples','lab'],33:['lab','desk','bottles','safety'],
34:['bottles','bottles','lab','chair'],35:['mobility','chair','fitness','ramp'],36:['lab','lab','bottles','boxes'],
37:['optics','lab','optics','chair'],38:['chair','chair','fitness','bottles'],39:['bins','water','cabin','cabinet'],
40:['greenhouse','water','lamp','sensor'],41:['water','bins','conveyor','water'],42:['bottles','samples','produce','boxes'],
43:['bottles','bottles','coffee','conveyor'],44:['screen','sensor','water','desk'],45:['samples','boxes','lab','desk'],
46:['cart','desk','desk','screen'],47:['shelf','shelf','cart','desk'],48:['containers','cabin','desk','water'],
49:['cabin','conveyor','ramp','desk'],50:['car','charger','tools','mobility'],51:['screen','lamp','ramp','desk'],
52:['bench','cabinet','tools','desk'],53:['water','water','water','lab'],54:['fabric','shoes','bags','fabric'],
55:['jewels','watch','jewels','samples'],56:['bags','fabric','art','jewels'],57:['dishes','fabric','art','boxes'],
58:['oven','washer','fridge','coffee'],59:['chair','toys','fabric','books'],60:['boxes','bags','bottles','cabin'],
61:['fitness','fitness','fabric','bags'],62:['buildings','screen','desk','screen'],63:['desk','terminal','desk','electronics'],
64:['buildings','desk','containers','screen'],65:['car','lathe','buildings','desk'],66:['buildings','buildings','buildings','screen'],
67:['globe','cabin','desk','screen'],68:['books','desk','electronics','books'],69:['desk','screen','screen','desk'],
70:['books','desk','books','desk'],71:['lab','lab','books','electronics'],72:['art','art','screen','screen'],
73:['terminal','screen','electronics','desk'],74:['safety','safety','cabinet','sensor']
};
const earlyExhibits=[
[null,null,'shelf','conveyor'],['lift',null,'bottles','sensor'],[null,'lamp','cabin','chair'],[null,'lab','samples','screen'],[null,'samples','water','buildings'],['screen','electronics','sensor','desk'],[null,'harvester','seeder','water'],[null,'crane','bulldozer','roller'],[null,'cabin','cabin','tools'],[null,null,null,'cabin'],[null,null,'motor','cabin'],['motor','cabinet',null,null],[null,'conveyor','conveyor','sensor']];
const verifiedExhibitAssets={'12-0':['drill',1.45,2.1,1.5],'30-2':['toolbox',1.45,.95,1.05],'47-2':['handtruck',1.1,1.85,1.1],'19-3':['laptop',1.0,.75,.9],'68-2':['laptop',1.0,.75,.9]};
function thematicExhibit(kind,g,label,b){const M=materials;const tone=material([0x3c6177,0x557962,0x977b58,0x647486][b%4],.44,.15);
const B=(w,h,d,x,y,z,m=M.white)=>box(w,h,d,x,y,z,m,g);
const C=(r1,r2,h,x,y,z,m=M.metal)=>cyl(r1,r2,h,x,y,z,m,g);
const P=(a,b,r,m=M.metal)=>pipe(a,b,r,m,g);
const S=(r,x,y,z,m=tone)=>sphere(r,x,y,z,m,g);
const display=(title=label)=>{B(1.48,.91,.08,0,1.37,.35,M.black);sign(title,L('Демонстрационная концепция','Concept exhibit','概念展品'),1.36,.79,0,1.37,.30,Math.PI,g);};
const counter=()=>{B(1.55,.72,.90,0,.59,0,M.white);B(1.64,.06,.98,0,.98,0,M.wood);};
const bottles=()=>{for(let i=0;i<5;i++){const x=(i%3-1)*.43,z=Math.floor(i/3)*.51-.25,h=.27+(i%3)*.13;C(.13,.15,h,x,1.02+h/2,z,i%2?M.white:tone);C(.055,.055,.10,x,1.02+h+.05,z,M.gold);B(.19,.12,.02,x,1.14+h*.25,z-.14,M.white);}};
switch(kind){
case 'lift':{const blue=material(0x194b8c,.38,.3);for(const x of [-.79,.79]){B(.19,2.45,.24,x,1.42,0,blue);B(.34,.08,.54,x,.25,0,M.metal);B(.045,1.75,.028,x*.91,1.42,-.128,M.black);B(.15,.31,.16,x*.91,1.05,0,M.metal);P([x, .38,.12],[x,2.48,.12],.025,M.metal);for(const z of [-.42,.42]){B(.52,.075,.085,x*.63,1.08,z,M.gold);B(.28,.055,.075,x*.25,1.08,z*1.35,M.metal);C(.085,.085,.035,x*.12,1.13,z*1.35,M.rubber);}for(const z of [-.2,.2])C(.024,.024,.025,x,.30,z,M.metal);}B(.16,.32,.12,.95,1.47,0,M.black);B(.12,.10,.018,.95,1.53,-.07,M.navy2);C(.036,.036,.025,.95,1.39,-.07,M.gold);break;}
case 'crane':B(1.45,.17,1.83,0,.33,0,M.black);P([0,.43,.38],[0,2.15,.38],.085,tone);P([0,2.15,.38],[0,2.15,-1.05],.07,M.gold);P([0,2.15,-.98],[0,1.12,-.98],.016,M.metal);B(.28,.11,.25,0,1.10,-.98,M.metal);break;
case 'harvester':case 'seeder':case 'bulldozer':case 'roller':{B(1.24,.42,1.65,0,.63,.1,tone);B(.70,.56,.67,0,1.13,.37,M.glass);for(const x of [-.58,.58])for(const z of [-.56,.60]){const wheel=C(.24,.24,.20,x,.42,z,M.rubber);wheel.rotation.z=Math.PI/2;}if(kind==='roller'){const r=C(.36,.36,1.54,0,.51,-1.0,M.metal);r.rotation.z=Math.PI/2;}else if(kind==='bulldozer'){B(1.56,.44,.16,0,.56,-1.02,M.gold);}else{B(1.57,.14,.42,0,.55,-1.01,M.gold);for(let i=0;i<7;i++)B(.055,.20,.32,(i-3)*.22,.47,-1.15,M.metal);}}break;
case 'screen':counter();display();break;
case 'desk':counter();display();B(.55,.025,.22,0,1.025,-.28,M.black);B(.13,.05,.22,.46,1.04,-.23,M.grey);break;
case 'lab':{
 counter();const liquid=new T.MeshPhysicalMaterial({color:0x75b4b1,roughness:.22,transparent:true,opacity:.65,depthWrite:false});
 for(const x of [-.55,.55]){C(.15,.16,.38,x,1.18,.20,M.glass);C(.135,.145,.19,x,1.085,.20,liquid);C(.16,.16,.05,x,1.39,.20,M.metal);B(.14,.085,.014,x,1.22,.045,M.white);}
 B(.43,.075,.49,0,1.05,-.10,M.white);P([-.13,1.08,.08],[-.13,1.65,.08],.075,M.white);P([-.13,1.65,.08],[.10,1.70,-.06],.067,M.white);
 const tube=C(.067,.067,.25,.13,1.67,-.10,M.black);tube.rotation.x=-.26;
 C(.11,.11,.07,.10,1.53,-.10,M.metal);for(let j=0;j<3;j++)C(.027,.027,.12,.02+j*.077,1.445,-.10,M.metal);
 B(.34,.045,.25,.10,1.32,-.10,M.black);B(.19,.012,.065,.10,1.35,-.10,M.glass);
 for(const side of [-1,1]){const knob=C(.058,.058,.045,side*.18-.05,1.33,.06,M.grey);knob.rotation.z=Math.PI/2;}
 B(.28,.11,.19,.52,1.07,-.30,M.white);for(let i=0;i<4;i++){C(.023,.023,.14,.42+i*.065,1.19,-.30,M.glass);C(.022,.022,.03,.42+i*.065,1.27,-.30,tone);}
 break;}
case 'bottles':counter();bottles();break;
case 'samples':counter();for(let i=0;i<6;i++)B(.32,.08+i*.045,.34,(i%3-1)*.43,1.02+( .08+i*.045)/2,Math.floor(i/3)*.49-.24,i%2?tone:M.gold);break;
case 'boxes':case 'containers':for(let i=0;i<5;i++){let x=i%2?.42:-.42,z=Math.floor(i/2)*.73-.75;B(.70,.56,.64,x,.49,z,i%2?M.wood:tone);B(.05,.56,.65,x,.49,z,M.white);B(.70,.05,.65,x,.79,z,M.gold);}break;
case 'conveyor':B(1.55,.22,2.30,0,.91,0,M.metal);for(let z=-.99;z<1.1;z+=.18){const r=C(.066,.066,1.47,0,1.06,z,M.grey);r.rotation.z=Math.PI/2;}for(const x of [-.62,.62])for(const z of [-.85,.85])B(.10,.70,.10,x,.52,z,M.metal);for(let i=0;i<3;i++){const parcel=B(.42,.28,.36,0,1.27,-.67+i*.67,tone);animated.push({type:'conveyorParcel',object:parcel,phase:i/3});}break;
case 'press':case 'lathe':B(1.6,.48,1.55,0,.48,0,tone);for(const x of [-.67,.67])B(.19,1.19,.25,x,1.29,.35,M.metal);B(1.60,.31,.78,0,1.97,.35,tone);C(.19,.19,.56,0,1.53,.1,M.metal);B(.75,.10,.6,0,.80,.1,M.metal);break;
case 'metal':for(let i=0;i<5;i++){const z=-.9+i*.42;const r=C(.16,.16,1.55,0,.43,z,M.metal);r.rotation.z=Math.PI/2;}B(1.55,.16,1.5,0,.73,0,tone);break;
case 'motor':B(1.42,.19,1.25,0,.31,0,M.black);{const body=C(.39,.39,1.05,0,.89,0,tone);body.rotation.z=Math.PI/2;for(let i=0;i<7;i++){const ring=C(.43,.43,.045,-.48+i*.16,.89,0,M.metal);ring.rotation.z=Math.PI/2;}const shaft=C(.11,.11,.44,.74,.89,0,M.metal);shaft.rotation.z=Math.PI/2;}break;
case 'rack':case 'cabinet':case 'charger':B(1.27,1.65,.66,0,1.03,0,M.black);for(let i=0;i<6;i++){B(1.15,.20,.035,0,.38+i*.26,-.35,tone);for(const x of [-.42,.42])B(.055,.045,.02,x,.38+i*.26,-.37,M.blueLight);}break;
case 'electronics':case 'sensor':counter();for(let i=0;i<3;i++){const x=(i-1)*.49;B(.42,.13,.56,x,1.08,0,M.black);B(.36,.012,.43,x,1.15,0,M.green);B(.15,.035,.15,x,1.18,0,M.black);
 for(let j=0;j<6;j++){for(const side of [-1,1])B(.045,.009,.012,x+side*.095,1.165,-.062+j*.025,M.gold);B(.015,.006,.10,x-.13+j*.05,1.16,.13,M.gold);}
 for(const a of [-1,1]){B(.055,.032,.075,x+a*.12,1.18,-.12,M.black);C(.023,.023,.055,x+a*.12,1.185,.08,M.metal);}
 B(.105,.045,.055,x,1.185,-.19,M.metal);B(.025,.025,.025,x+.14,1.183,.17,M.blueLight);
 }break;
case 'antenna':case 'lamp':P([0,.22,0],[0,2.1,0],.07);for(const a of [-1,1]){P([0,1.9,0],[a*.62,1.9,0],.04);B(.46,.13,.32,a*.62,1.9,0,kind==='lamp'?M.light:tone);}break;
case 'water':B(1.6,.22,1.6,0,.33,0,M.metal);for(const x of [-.47,.47]){C(.32,.32,1.15,x,1.02,0,M.glass);C(.34,.34,.08,x,1.64,0,M.metal);C(.34,.34,.08,x,.43,0,M.metal);}P([-.47,1.69,0],[-.47,1.91,0],.045);P([-.47,1.91,0],[.47,1.91,0],.045);P([.47,1.91,0],[.47,1.69,0],.045);break;
case 'greenhouse':B(1.68,.17,2.0,0,.29,0,M.wood);for(const x of [-.8,.8])for(const z of [-.93,.93])P([x,.38,z],[x,1.32,z],.035);for(const z of [-.93,.93]){P([-.8,1.32,z],[0,1.82,z],.035);P([0,1.82,z],[.8,1.32,z],.035);}P([0,1.82,-.93],[0,1.82,.93],.035);for(const x of [-.48,0,.48])for(const z of [-.60,0,.60]){const leaf=S(.17,x,.61,z,M.green);leaf.scale.set(1,1.3,1);}break;
case 'shelf':for(const x of [-.73,.73])for(const z of [-.47,.47])B(.07,1.88,.07,x,1.16,z,M.metal);for(let y=.4;y<2;y+=.49){B(1.52,.05,1.04,0,y,0,tone);for(const x of [-.42,.42])B(.62,.35,.72,x,y+.20,0,M.wood);}break;
case 'cart':B(.76,.11,1.40,0,.39,0,M.metal);for(const x of [-.35,.35])for(const z of [-.55,.55]){const r=C(.15,.15,.10,x,.24,z,M.rubber);r.rotation.z=Math.PI/2;}P([-.33,.44,.60],[-.33,1.26,.60],.036);P([.33,.44,.60],[.33,1.26,.60],.036);P([-.33,1.26,.60],[.33,1.26,.60],.036);B(.61,.55,.72,0,.73,-.17,M.wood);break;
case 'safety':counter();{const helmet=S(.26,-.42,1.27,0,M.gold);helmet.scale.set(1,.66,1.13);C(.31,.31,.035,-.42,1.13,0,M.gold);B(.54,.56,.13,.40,1.29,0,tone);B(.48,.06,.15,.40,1.22,0,M.light);B(.48,.06,.15,.40,1.40,0,M.light);}break;
case 'tools':counter();for(let i=0;i<4;i++){const x=(i-1.5)*.37;P([x,1.05,-.36],[x,1.05,.30],.035,M.metal);B(.10,.10,.24,x,1.06,.22,tone);}break;
case 'oven':case 'washer':case 'fridge':B(1.28,kind==='fridge'?1.72:1.04,.93,0,kind==='fridge'?1.08:.74,0,M.white);B(1.12,.72,.035,0,.72,-.48,M.black);if(kind==='washer'){const p=C(.31,.31,.045,0,.72,-.51,M.metal);p.rotation.x=Math.PI/2;}else B(.86,.43,.03,0,.72,-.51,M.glass);B(.85,.055,.055,0,1.12,-.54,M.metal);break;
case 'coffee':counter();B(.96,.55,.50,0,1.29,.1,M.metal);B(.77,.15,.55,0,1.57,.1,M.black);for(const x of [-.22,.22]){C(.06,.06,.19,x,1.14,-.24,M.black);C(.09,.08,.12,x,1.03,-.23,M.white);}break;
case 'fabric':case 'spools':case 'loom':counter();for(let i=0;i<4;i++){const x=(i-1.5)*.36;const roll=C(.14,.14,.67,x,1.14,0,i%2?tone:M.fabric);roll.rotation.x=Math.PI/2;}break;
case 'wood':counter();for(let i=0;i<6;i++)B(1.25,.065,.18,0,1.02+i*.08,-.42+i*.14,M.wood);break;
case 'produce':counter();for(let i=0;i<9;i++)S(.14,(i%3-1)*.38,1.12,Math.floor(i/3)*.27-.32,i%3?M.green:M.gold);break;
case 'bins':for(const x of [-.47,.47]){B(.72,.76,.72,x,.60,0,tone);B(.76,.08,.76,x,1.02,0,M.gold);}break;
case 'chair':case 'cabin':case 'bench':{const chair=sofa(0,.1,Math.PI,g);chair.scale.set(.72,.90,1);table(0,-.8,g);}break;
case 'mobility':{B(.60,.07,.63,0,.91,0,M.fabric);B(.61,.55,.08,0,1.19,.30,M.fabric);for(const a of [-.41,.41]){const w=C(.36,.36,.065,a,.66,.08,M.rubber);w.rotation.z=Math.PI/2;P([a,.66,.08],[a,1.15,.3],.035);const c=C(.13,.13,.065,a,.35,-.4,M.rubber);c.rotation.z=Math.PI/2;}}break;
case 'ramp':{const r=B(1.46,.08,1.83,0,.48,0,M.metal);r.rotation.x=.22;for(const x of [-.66,.66])P([x,.64,-.88],[x,.98,.88],.028,M.gold);}break;
case 'fitness':{B(1.24,.15,1.90,0,.35,0,M.black);for(const x of [-.51,.51])P([x,.42,.71],[x,1.30,.53],.05);B(1.14,.12,.34,0,1.33,.53,M.metal);}break;
case 'optics':case 'jewels':case 'watch':counter();B(1.37,.46,.74,0,1.24,0,M.glass);for(let i=0;i<3;i++){const x=(i-1)*.42;const ring=mesh(new T.TorusGeometry(.10,.026,10,24),i%2?M.gold:M.metal,x,1.13,0,g);ring.rotation.x=-.9;}break;
case 'bags':case 'shoes':case 'toys':case 'dishes':case 'art':counter();for(let i=0;i<3;i++){const x=(i-1)*.45;if(kind==='dishes'){C(.18,.12,.065,x,1.07,0,M.white);C(.10,.075,.15,x,1.18,0,tone);}else if(kind==='art'||kind==='toys'){const obj=S(.17,x,1.16,0,i%2?M.gold:tone);obj.scale.set(.75,1.3,1);}else{B(.34,.28,.28,x,1.15,0,tone);P([x-.10,1.28,0],[x-.10,1.40,0],.022);P([x-.10,1.40,0],[x+.10,1.40,0],.022);P([x+.10,1.40,0],[x+.10,1.28,0],.022);}}break;
case 'books':counter();for(let i=0;i<7;i++)B(.10,.38+(i%3)*.08,.29,(i-3)*.17,1.22,0,i%2?tone:M.gold);break;
case 'buildings':{
 B(1.75,.10,2.1,0,.32,0,M.wood);B(1.63,.02,1.98,0,.38,0,M.grey);
 for(let i=0;i<3;i++){const x=(i-1)*.50,h=.55+(i%3)*.38;B(.42,h,.65,x,.39+h/2,.27,M.white);
 for(let j=0;j<h-.12;j+=.18){B(.34,.075,.018,x,.46+j,-.06,tone);B(.018,.075,.48,x+.218,.46+j,.27,M.glass);}
 B(.44,.035,.67,x,.40+h,.27,M.metal);}
 B(1.59,.015,.29,0,.395,-.66,M.black);
 for(let x=-.66;x<.7;x+=.25)B(.13,.006,.02,x,.408,-.66,M.white);
 for(const x of [-.63,.63])for(const z of [-.25,.78]){C(.018,.018,.14,x,.47,z,M.wood);S(.095,x,.59,z,M.green);}
 break;}
case 'globe':counter();{const globe=S(.43,0,1.48,0,tone);const ring=mesh(new T.TorusGeometry(.47,.018,10,32),M.gold,0,1.48,0,g);ring.rotation.y=.5;}break;
case 'terminal':counter();B(.48,.64,.31,0,1.31,0,M.black);sign(label,L('Информация','Information','信息'),.40,.41,0,1.34,-.16,Math.PI,g);break;
default:counter();display();break;
}
}

// Illustrative robot demonstrator; not a manufacturer's model or motion specification.
function robotDemonstrator(g){
 const M=materials,paint=material(0xc89342,.34,.45);
 cyl(.49,.57,.28,0,.36,0,M.metal,g);
 const base=group(0,.50,0,g);
 cyl(.37,.40,.16,0,.08,0,M.black,base);
 const shoulder=group(0,.16,0,base);
 sphere(.18,0,0,0,M.metal,shoulder);
 for(const side of [-1,1]){const cap=cyl(.145,.145,.06,side*.16,0,0,paint,shoulder,24);cap.rotation.z=Math.PI/2;const screw=cyl(.048,.048,.025,side*.2,0,0,M.black,shoulder,16);screw.rotation.z=Math.PI/2;}
 pipe([.10,.10,.03],[.17,.35,.08],.022,M.black,shoulder);pipe([.17,.35,.08],[.13,.63,.03],.022,M.black,shoulder);
 pipe([0,0,0],[0,.72,0],.13,paint,shoulder);
 const elbow=group(0,.72,0,shoulder);
 sphere(.17,0,0,0,M.metal,elbow);
 for(const side of [-1,1]){const cap=cyl(.132,.132,.055,side*.145,0,0,paint,elbow,24);cap.rotation.z=Math.PI/2;}
 pipe([.11,.07,.02],[.13,.28,-.04],.018,M.black,elbow);pipe([.13,.28,-.04],[.09,.48,-.19],.018,M.black,elbow);
 pipe([0,0,0],[0,.55,-.24],.105,paint,elbow);
 const wrist=group(0,.55,-.24,elbow);
 sphere(.105,0,0,0,M.metal,wrist);
 box(.19,.12,.19,0,-.10,0,M.black,wrist);
 const jaws=[-1,1].map(side=>{const j=group(side*.065,-.16,0,wrist);box(.055,.18,.065,0,-.08,0,M.metal,j);return j;});
 const indicator=material(0x64d9b2,.35,.15,{emissive:0x35bb82,emissiveIntensity:1.0});
 sphere(.045,0,.18,.39,indicator,base);
 shoulder.rotation.x=-.30;elbow.rotation.x=-.45;
 animated.push({type:'robotCycle',object:base,shoulder,elbow,wrist,jaws,indicator});
}
function agvDemonstrator(g){
 const M=materials;
 const cart=group(0,0,0,g);
 box(1.45,.31,2,0,.38,0,M.navy2,cart);box(1.4,.045,1.85,0,.565,0,M.white,cart);
 cyl(.13,.13,.12,0,.65,-.42,M.black,cart);
 for(const side of [-1,1]){box(.10,.085,.34,side*.67,.42,-.75,M.blueLight,cart);for(const z of [-.65,.65]){const wheel=cyl(.11,.11,.08,side*.68,.28,z,M.rubber,cart,16);wheel.rotation.z=Math.PI/2;}}
 box(.61,.35,.63,0,.76,.22,M.wood,cart);
 animated.push({type:'agvCycle',object:cart});
}
// Generic concept car with a hollow passenger cabin and individually hinged doors.
const carDemos=new Map();let carDoorButton=null,carLightButton=null,carAssetButton=null,carScanButton=null,carScanCredit=null;
async function installCarScan(holder){
 if(quality.value!=='high')return;const epoch=sceneEpoch;
 try{
 const base=new URL('assets/models/automotive-scans/',document.baseURI),res=await fetch(new URL('manifest.json',base));if(!res.ok)return;const manifest=await res.json();if(!manifest.models?.some(m=>m.file==='artec-car.glb'&&m.license==='CC BY 4.0'&&m.source==='https://www.artec3d.com/3d-models/car'))return;
 const response=await fetch(new URL('artec-car.glb',base));if(!response.ok)return;const buffer=await response.arrayBuffer();if(buffer.byteLength>8*1024*1024)return;validateGLB(buffer);
 if(!GLTFLoader)({GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js'));
 const gltf=await new Promise((ok,no)=>new GLTFLoader().parse(buffer,'',ok,no));if(epoch!==sceneEpoch||!active||!holder.parent){freeModel(gltf.scene);return;}
 const bounds=new T.Box3().setFromObject(gltf.scene),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());if(size.y<.8||size.y>2.1||size.z<3||size.z>5.5||size.x>2.6){freeModel(gltf.scene);return;}
 const wrapper=group(0,.21,0,holder),scale=Math.min(2.45/size.x,1.85/size.y,4.35/size.z);wrapper.scale.setScalar(scale);gltf.scene.position.set(-center.x,-bounds.min.y,-center.z);gltf.scene.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true;}});wrapper.add(gltf.scene);wrapper.visible=false;holder.userData.artecScan=wrapper;wake();
 }catch(e){console.warn('Optional Artec scan unavailable; existing vehicle retained',e);}
}
function toggleCarScan(a,s){if(!a||!a.root.parent?.visible)return;const holder=a.root.parent,scan=holder.userData.artecScan;if(!scan)return;const fitted=professionalInstances.find(p=>p.kind==='sedan'&&p.holder===holder);if(!scan.visible){holder.userData.scanPrevious=holder.children.filter(n=>n!==scan&&n.visible);for(const n of holder.userData.scanPrevious)n.visible=false;scan.visible=true;}else{scan.visible=false;for(const n of holder.userData.scanPrevious||[])n.visible=true;holder.userData.scanPrevious=[];}renderer.shadowMap.needsUpdate=true;carDemoControls(s);wake();}

function carDemoControls(s){
 const a=active&&carDemos.get(s.hall+'-'+s.booth);
 const fitted=a&&professionalInstances.find(p=>p.kind==='sedan'&&p.holder===a.root.parent);const scan=a&&a.root.parent?.userData.artecScan,scanning=!!scan?.visible;if(carScanButton){carScanButton.hidden=!(a&&scan&&a.root.parent.visible);if(!carScanButton.hidden)carScanButton.textContent=scanning?L('Вернуться к демонстрации','Return to demo','返回演示'):L('Реальный 3D-скан','Real 3D scan','真实三维扫描');}if(carScanCredit)carScanCredit.hidden=!scanning;if(carAssetButton){carAssetButton.hidden=scanning||!(active&&fitted&&fitted.holder.visible);if(!carAssetButton.hidden)carAssetButton.textContent=fitted.wrapper.visible?L('Интерактивная концепция','Interactive concept','互动概念车'):L('Детальная модель','Detailed model','精细模型');}
 if(renderer)renderer.domElement.dataset.carModel=fitted?.wrapper.visible&&fitted.holder.visible?'detailed':a&&a.root.visible&&a.root.parent?.visible?'concept':'none';
 const enabled=!!(!scanning&&a&&a.root.visible&&a.root.parent?.visible);
 if(!enabled){for(const button of [carDoorButton,carLightButton])if(button)button.hidden=true;return;}
 const door=a.open?L('Закрыть двери','Close doors','关闭车门'):L('Открыть двери','Open doors','打开车门');
 const lights=a.lit?L('Выключить фары','Turn off headlights','关闭车灯'):L('Включить фары','Turn on headlights','打开车灯');
 if(carDoorButton.textContent!==door)carDoorButton.textContent=door;
 if(carLightButton.textContent!==lights)carLightButton.textContent=lights;
 carDoorButton.setAttribute('aria-pressed',String(a.open));carLightButton.setAttribute('aria-pressed',String(a.lit));
 carDoorButton.hidden=false;carLightButton.hidden=false;
}
function conceptCar(g,h,b){
 const M=materials,paint=new T.MeshPhysicalMaterial({color:h===1?0x123f84:[0x1d3448,0x263e48,0x34383d][(h+b)%3],roughness:.19,metalness:.72,clearcoat:1,clearcoatRoughness:.095});
 const windowMat=new T.MeshStandardMaterial({color:0x688795,transparent:true,opacity:.27,depthWrite:false,roughness:.16,side:T.DoubleSide});
 const leather=material(0x9a795d,.64,.02,{bumpMap:M.fabric.bumpMap,bumpScale:.006}),rubber=M.rubber,lights=material(0xc9e7ff,.2,.1,{emissive:0x9dd8ff,emissiveIntensity:2.1}),rear=material(0x8e2222,.35,.15,{emissive:0xf02b24,emissiveIntensity:1});
 const root=group(0,0,0,g);if(h===1){root.scale.setScalar(1.28);root.position.y=-.04;}
 const profile=new T.Shape();profile.moveTo(-1.16,.43);profile.quadraticCurveTo(-1.23,.57,-1.15,.69);profile.lineTo(-.92,.80);profile.lineTo(-.50,.79);profile.lineTo(.65,.79);profile.lineTo(.92,.83);profile.quadraticCurveTo(1.13,.83,1.18,.67);profile.lineTo(1.18,.43);profile.closePath();
 const body=mesh(new T.ExtrudeGeometry(profile,{depth:1.26,bevelEnabled:true,bevelSize:.065,bevelThickness:.045,bevelSegments:3,steps:1,curveSegments:12}),paint,.63,0,0,root);body.rotation.y=-Math.PI/2;
 // Hood highlights, bumper trim and subtle panel joints.
 for(const side of [-1,1]){
 const crease=box(.012,.012,.63,side*.39,.812,-.82,M.grey,root,false);crease.rotation.y=side*.09;
 box(.035,.065,1.99,side*.648,.445,0,M.black,root,false);
 box(.013,.025,.34,side*.655,.70,.99,M.metal,root,false);
 }
 box(.95,.045,.045,0,.465,-1.235,M.grey,root,false);
 box(.98,.045,.045,0,.448,1.235,M.grey,root,false);
 // Roof, pillars and glazing leave the side openings clear for the doors.
 box(1.16,.07,.87,0,1.23,.15,paint,root);
 for(const side of [-1,1]){pipe([side*.62,.78,-.47],[side*.54,1.22,-.28],.035,paint,root);pipe([side*.62,.78,.85],[side*.54,1.22,.58],.038,paint,root);}
 for(const z of [-.40,.73]){const glass=box(1.09,.40,.025,0,1.005,z,windowMat,root,false);glass.rotation.x=z<0?-.38:.48;}
 // Interior fittings, front seats, rear bench, dashboard and steering wheel.
 for(const x of [-.30,.30]){box(.40,.10,.41,x,.83,.03,leather,root);const back=box(.38,.34,.10,x,1.00,.20,leather,root);back.rotation.x=-.13;box(.20,.10,.09,x,1.18,.22,leather,root);}
 box(1.0,.13,.31,0,.84,.57,leather,root);box(.99,.31,.10,0,1.00,.73,leather,root);
 box(1.12,.13,.22,0,.92,-.38,M.black,root);box(.14,.08,.54,0,.85,.07,M.black,root);
 const steering=mesh(new T.TorusGeometry(.105,.018,8,24),M.black,-.31,1.02,-.26,root);steering.rotation.x=-.24;
 box(.25,.08,.024,0,1.0,-.254,M.blueLight,root,false);box(.17,.075,.025,-.31,1.03,-.39,M.navy2,root,false);for(let n=0;n<4;n++){box(.033,.014,.026,.12+n*.058,.92,-.255,M.metal,root,false);}for(const x of [-.30,.30])for(const dx of [-.13,.13])box(.008,.015,.32,x+dx,.885,.03,M.wood,root,false);box(.12,.022,.13,0,.91,.03,M.metal,root,false);
 const doors=[];
 for(const side of [-1,1]){
  const pivot=group(side*.65,.79,-.43,root);doors.push({pivot,side});
  box(.065,.30,.71,0,.015,.36,paint,pivot);box(.036,.16,.68,-side*.045,.075,.36,leather,pivot);
  box(.026,.27,.68,0,.28,.36,windowMat,pivot,false);box(.05,.035,.71,0,.42,.36,paint,pivot);
  box(.029,.026,.13,side*.046,.11,.58,M.metal,pivot,false);
  const mirror=sphere(.07,side*.085,.23,.08,paint,pivot);mirror.scale.set(1.3,.65,1);
  for(const z of [-.77,.76]){
   const wheel=cyl(.29,.29,.19,side*.71,.43,z,rubber,root,48);wheel.rotation.z=Math.PI/2;const shoulder=mesh(new T.TorusGeometry(.252,.038,12,48),rubber,side*.802,.43,z,root,false);shoulder.rotation.y=Math.PI/2;const tread=[];for(let n=0;n<36;n++){const a=n*Math.PI/18;const block=box(.16,.008,.024,side*.71,.43+Math.cos(a)*.289,z+Math.sin(a)*.289,M.black,root,false);block.rotation.x=a;}const caliper=box(.03,.085,.065,side*.846,.49,z+.09,material(0xb22f28,.34,.3),root,false);
   const hub=cyl(.195,.195,.20,side*.72,.43,z,M.metal,root,24);hub.rotation.z=Math.PI/2;
 const brake=cyl(.125,.125,.014,side*.832,.43,z,M.grey,root,24);brake.rotation.z=Math.PI/2;
 const cap=cyl(.054,.054,.024,side*.849,.43,z,M.metal,root,16);cap.rotation.z=Math.PI/2;
 for(let j=0;j<5;j++){const a=j*Math.PI*2/5;const bolt=cyl(.012,.012,.015,side*.852,.43+Math.cos(a)*.078,z+Math.sin(a)*.078,M.black,root,8);bolt.rotation.z=Math.PI/2;}
   for(let i=0;i<10;i++){const a=i*Math.PI/5;pipe([side*.843,.43+Math.cos(a)*.055,z+Math.sin(a)*.055],[side*.843,.43+Math.cos(a+.13)*.177,z+Math.sin(a+.13)*.177],.012,M.metal,root);}
   const ring=mesh(new T.TorusGeometry(.24,.012,8,32),M.grey,side*.81,.43,z,root,false);ring.rotation.y=Math.PI/2;
  }
  box(.35,.105,.026,side*.42,.70,-1.232,M.black,root,false);box(.32,.026,.031,side*.42,.73,-1.249,lights,root,false);for(const dx of [-.078,.078]){const lens=cyl(.034,.034,.024,side*.42+dx,.683,-1.249,M.metal,root,24);lens.rotation.x=Math.PI/2;box(.036,.024,.014,side*.42+dx,.683,-1.265,lights,root,false);}box(.30,.055,.028,side*.42,.65,1.23,rear,root,false);box(.27,.015,.029,side*.42,.665,1.247,rear,root,false);
 }
 box(.74,.19,.035,0,.55,-1.22,M.black,root);for(let i=0;i<13;i++)box(.012,.17,.036,-.32+i*.053,.55,-1.244,M.metal,root,false);box(.77,.015,.04,0,.65,-1.244,M.metal,root,false);box(.77,.015,.04,0,.45,-1.244,M.metal,root,false);
 box(.42,.12,.026,0,.51,1.23,M.black,root);
 carDemos.set(h+'-'+b,{root,doors,lights,rear,lit:true,open:false});
}
// Generic dental treatment unit; concept geometry, not a medical-device specification.
function dentalDemonstrator(g){
 const M=materials,pad=material(0x244352,.64,.03),shell=material(0xe4e9e9,.31,.05);
 const base=box(.94,.11,1.45,0,.28,.05,shell,g);
 cyl(.26,.35,.44,0,.52,.06,M.metal,g);
 const seat=sphere(.40,0,.80,.02,pad,g);seat.scale.set(.93,.24,1.40);
 const foot=sphere(.39,0,.74,-.54,pad,g);foot.scale.set(.85,.21,1.20);foot.rotation.x=.12;
 const back=group(0,.82,.39,g);back.rotation.x=-.57;
 const cushion=sphere(.38,0,.29,0,pad,back);cushion.scale.set(.96,1.37,.28);
 box(.28,.10,.09,0,.73,.01,M.metal,back);
 const head=sphere(.19,0,.82,-.025,pad,back);head.scale.set(1,.75,.49);
 for(const side of [-1,1]){pipe([side*.36,.76,.19],[side*.48,1.0,.07],.036,M.metal,g);box(.105,.075,.39,side*.48,1.03,-.08,pad,g);}
 box(.40,.66,.45,-.66,.61,.58,shell,g);cyl(.20,.15,.07,-.66,1.00,.55,M.white,g);
 cyl(.10,.10,.025,-.66,1.045,.55,M.metal,g);
 pipe([-.72,.84,.74],[-.72,1.96,.74],.042,M.metal,g);
 pipe([-.72,1.96,.74],[.20,2.04,.42],.037,M.metal,g);
 pipe([.20,2.04,.42],[.25,1.91,.16],.029,M.metal,g);
 const lamp=sphere(.24,.25,1.88,.16,shell,g);lamp.scale.set(1.2,.26,.72);
 const glow=sphere(.21,.25,1.845,.16,M.light,g);glow.scale.set(1.15,.10,.65);
 pipe([-.68,1.13,.38],[-.60,1.29,-.25],.035,M.metal,g);
 box(.55,.07,.40,-.44,1.30,-.31,shell,g);box(.26,.035,.16,-.44,1.35,-.32,M.navy2,g);
 for(let i=0;i<4;i++){const x=-.66+i*.12;pipe([x,1.26,-.46],[x,1.14,-.50],.020,M.metal,g);pipe([x,1.14,-.50],[x,1.02,-.40],.010,M.rubber,g);}
 box(.24,.035,.19,.52,.37,-.75,M.black,g);
}
// Generic designer furniture display with individual cushions and polished frame.
function designerFurniture(g){
 const M=materials,sofaGroup=group(0,.20,.43,g);sofaGroup.rotation.y=Math.PI;
 const upholstery=M.fabric;
 box(1.75,.13,.76,0,.25,0,M.wood,sofaGroup);
 for(const x of [-.70,.70])for(const z of [-.27,.27])box(.065,.19,.065,x,.10,z,M.gold,sofaGroup);
 for(const x of [-.42,.42]){
 const seat=sphere(.40,x,.43,-.04,upholstery,sofaGroup);seat.scale.set(1,.30,.87);
 const back=sphere(.39,x,.72,.28,upholstery,sofaGroup);back.scale.set(1,.88,.31);
 const cushion=sphere(.19,x,.67,.085,M.white,sofaGroup);cushion.scale.set(1,.9,.35);cushion.rotation.z=x*.30;
 }
 for(const x of [-.87,.87]){const arm=sphere(.33,x,.52,0,upholstery,sofaGroup);arm.scale.set(.30,.66,1.19);}
 const t=group(0,.20,-.77,g);
 cyl(.38,.38,.045,0,.43,0,M.stone,t);
 for(let a=0;a<3;a++){const r=a*Math.PI*2/3;pipe([Math.sin(r)*.16,.41,Math.cos(r)*.16],[Math.sin(r)*.28,.025,Math.cos(r)*.28],.022,M.gold,t);}
 box(.22,.025,.27,-.11,.47,0,M.navy,t);box(.18,.02,.22,-.095,.495,.01,M.white,t);
 cyl(.065,.085,.12,.19,.51,.04,M.white,t);sphere(.045,.19,.59,.04,M.green,t);
}
// Small cutaway-style modular building on an exhibition plinth.
function modularBuilding(g){
 const M=materials,wall=material(0xdce0dd,.65,.04);
 box(1.83,.08,2.48,0,.245,0,M.wood,g);box(1.60,.07,2.13,0,.32,0,M.grey,g);
 box(1.6,1.12,.08,0,.92,1.04,wall,g);
 box(.075,1.12,2.10,-.77,.92,0,wall,g);
 for(const z of [-1.04,1.04])box(.10,1.12,.09,.77,.92,z,M.metal,g);
 box(.075,.21,2.10,.77,.46,0,wall,g);box(.075,.20,2.10,.77,1.37,0,wall,g);
 for(const z of [-.68,0,.68]){box(.022,.70,.60,.77,.92,z,M.glass,g,false);box(.035,.76,.025,.78,.92,z-.33,M.metal,g);}
 box(.52,1.12,.075,-.53,.92,-1.04,wall,g);box(.50,1.12,.075,.53,.92,-1.04,wall,g);
 box(.50,.90,.026,0,.82,-1.06,M.glass,g,false);box(.035,.92,.035,0,.82,-1.09,M.metal,g);
 box(1.70,.10,2.23,0,1.52,0,M.navy,g);
 for(let z=-.94;z<1;z+=.18)box(1.71,.015,.018,0,1.58,z,M.metal,g,false);
 for(let y=.43;y<1.38;y+=.18){box(.01,.012,2.11,-.81,y,0,M.grey,g,false);box(1.58,.012,.01,0,y,1.09,M.grey,g,false);}
 const bench=box(.52,.12,.58,-.40,.48,-.29,M.wood,g);box(.50,.24,.055,-.40,.61,-.02,M.fabric,g);
 box(.39,.035,.43,.20,.67,.22,M.white,g);for(const x of [.05,.35])box(.035,.34,.035,x,.49,.22,M.metal,g);
 for(const x of [-.78,.78]){box(.14,.08,.23,x,.37,-1.16,M.stone,g);sphere(.12,x,.50,-1.16,M.green,g);}
}
function displayModel(h,b,x,z,snap){const M=materials,g=group(x,.13,z);const theme=snap.hallGroup,hero=h===1&&b===1;
 if(hero){const podium=photoStone(material(0x6a6765,.31,.08),'dark');const base=cyl(2.35,2.35,.17,0,.08,0,podium,g,64);base.scale.x=.70;const top=cyl(2.36,2.36,.025,0,.18,0,M.metal,g,64);top.scale.x=.70;const glow=cyl(2.37,2.37,.035,0,.015,0,M.light,g,64);base.add(glow);glow.position.y=-.065;const edge=cyl(2.36,2.36,.025,0,.153,0,M.gold,g,64);edge.scale.x=.70;sign('BERGER GLOBAL EXPO','',1.72,.13,0,.095,-2.36,Math.PI,g);
 }else{box(2.05,.17,2.85,0,.08,0,M.navy,g);box(2.06,.025,2.86,0,.18,0,M.gold,g);}
 const stand=(label)=>{box(1.37,1.24,.55,0,.8,.08,M.white,g);box(1.4,.075,.6,0,1.46,.08,M.metal,g);sign(label,L('Демонстрационная концепция','Concept exhibit','概念展品'),1.2,.64,0,1.02,-.21,Math.PI,g,null,'light');};
 const vehicle=()=>conceptCar(g,h,b);
 if(h<13&&earlyExhibits[h][b]){thematicExhibit(earlyExhibits[h][b],g,snap.products[b],b);}
 else if(h===0&&b===0){robotDemonstrator(g);}
 else if(h===0&&b===1){agvDemonstrator(g);}
 else if(h===8||h===9){const train=h===8;box(1.38,.18,2.55,0,.40,0,M.black,g);box(1.42,.91,2.48,0,.94,0,M.white,g);box(1.43,.09,2.35,0,1.44,.02,M.navy,g);for(const side of [-1,1]){for(let j=0;j<4;j++)box(.025,.38,.43,side*.72,1.12,-.87+j*.56,M.navy2,g);box(.03,.13,2.35,side*.73,.66,0,M.gold,g);}box(1.22,.39,.025,0,1.14,-1.25,M.navy2,g);for(const a of [-1,1]){box(.19,.10,.03,a*.46,.61,-1.27,M.blueLight,g);for(const zz of [-.85,.85]){const wheel=cyl(train?.19:.25,train?.19:.25,.18,a*.68,.40,zz,M.rubber,g,24);wheel.rotation.z=Math.PI/2;}}if(train){for(const x of [-.51,.51])box(.09,.07,2.75,x,.24,0,M.metal,g);for(let z=-1.25;z<=1.25;z+=.32)box(1.35,.04,.08,0,.22,z,M.wood,g);}}
 else if(h===6){
 box(.95,.50,1.9,0,.76,0,M.green,g);box(.83,.78,.85,0,1.35,.48,M.glass,g);box(1,.08,.91,0,1.78,.48,M.green,g);
 for(const x of [-.42,.42])for(const z of [.06,.90])box(.045,.77,.045,x,1.37,z,M.green,g);
 box(.84,.34,.025,0,.80,-.965,M.black,g);
 for(let i=0;i<8;i++)box(.74,.012,.02,0,.66+i*.038,-.985,M.metal,g,false);
 box(.27,.19,.30,0,1.15,.62,M.black,g);box(.26,.26,.055,0,1.31,.75,M.black,g);
 pipe([.22,.98,-.49],[.22,1.69,-.49],.036,M.metal,g);
 for(const side of [-1,1]){
 box(.16,.07,.65,side*.51,.97,.56,M.green,g);box(.19,.05,.22,side*.55,.68,.19,M.metal,g);
 box(.18,.085,.025,side*.30,.99,-.93,M.light,g,false);
 for(const z of [-.65,.67]){const r=z>0?.49:.32;const w=cyl(r,r,.31,side*.58,r+.21,z,M.rubber,g,28);w.rotation.z=Math.PI/2;const hub=cyl(r*.47,r*.47,.33,side*.58,r+.21,z,M.gold,g);hub.rotation.z=Math.PI/2;
 for(let j=0;j<18;j++){const a=j*Math.PI/9;const tread=box(.32,.048,.095,side*.58,r+.21+Math.cos(a)*r,z+Math.sin(a)*r,M.rubber,g);tread.rotation.x=a;}
 }}
 }
 else if(h===7){for(const a of [-.55,.55]){box(.40,.34,1.96,a,.43,0,M.rubber,g);for(let z=-.87;z<1;z+=.16)box(.42,.06,.05,a,.62,z,M.metal,g);}box(1.31,.45,1.48,0,.85,.12,M.gold,g);box(.58,.68,.67,.29,1.4,.31,M.glass,g);box(.65,.07,.74,.29,1.78,.31,M.gold,g);
 for(const x of [.0,.58])for(const z of [-.01,.63])box(.035,.64,.035,x,1.43,z,M.metal,g);
 for(const side of [-1,1]){for(const z of [-.64,0,.64]){const hub=cyl(.125,.125,.035,side*.77,.43,z,M.metal,g,16);hub.rotation.z=Math.PI/2;}box(.015,.21,.53,side*.67,.91,.17,M.black,g,false);}
 const points=[[0,1.05,-.10],[-.2,2.12,-.44],[-.2,1.25,-1.02]];for(let i=0;i<2;i++)pipe(points[i],points[i+1],.105,M.gold,g);box(.51,.28,.40,-.2,1.09,-1.17,M.metal,g);pipe([.04,1.01,.08],[-.03,1.80,-.31],.045,M.metal,g);pipe([-.11,1.91,-.44],[-.13,1.37,-.92],.038,M.metal,g);for(let i=0;i<4;i++)box(.065,.055,.12,-.38+i*.12,.97,-1.39,M.grey,g);}
 else if(h===1||(h===50&&b===0)||(h===65&&b===0)){vehicle(false);}
 else if(h===2){designerFurniture(g);}
 else if(h===3&&b===0){dentalDemonstrator(g);}
 else if(h===4){modularBuilding(g);}
 else if(h===10){const shape=new T.Shape();shape.moveTo(-.72,.99);shape.lineTo(-.72,-.44);shape.quadraticCurveTo(-.64,-1.12,0,-1.48);shape.quadraticCurveTo(.64,-1.12,.72,-.44);shape.lineTo(.72,.99);shape.closePath();const hull=mesh(new T.ExtrudeGeometry(shape,{depth:.30,bevelEnabled:true,bevelSize:.06,bevelThickness:.05,bevelSegments:2,steps:1}),M.navy,0,.45,0,g);hull.rotation.x=-Math.PI/2;box(1.20,.25,1.40,0,.78,.24,M.white,g);box(.99,.33,.84,0,1.10,.32,M.glass,g);box(1.04,.07,.87,0,1.31,.32,M.white,g);for(const a of [-.59,.59])pipe([a,.93,-.62],[a,.93,.91],.018,M.metal,g);}
 else if(h===11&&b===2){for(const x of [-.45,.45]){
 const p=group(x,.92,0,g);p.rotation.x=-.30;
 box(.79,.06,1.82,0,0,0,M.metal,p);box(.73,.018,1.75,0,.039,0,M.black,p);
 for(let i=0;i<4;i++)for(let j=0;j<9;j++){const cell=box(.169,.009,.181,-.265+i*.176,.052,-.79+j*.195,M.navy2,p,false);for(let k=0;k<2;k++)box(.002,.003,.17,cell.position.x-.035+k*.07,.058,cell.position.z,M.grey,p,false);}
 for(const a of [-1,1])pipe([x+a*.28,.23,.56],[x+a*.28,.75,.56],.03,M.metal,g);
 }}
 else if(h===11&&b===3){
 cyl(.13,.25,.13,0,.26,0,M.metal,g);cyl(.055,.095,1.73,0,1.16,0,M.white,g,24);
 const nacelle=sphere(.18,0,2.03,.04,M.white,g);nacelle.scale.set(.70,.65,1.6);
 const rotor=group(0,2.03,-.21,g);sphere(.105,0,0,0,M.white,rotor);
 const blade=new T.Shape();blade.moveTo(-.035,.10);blade.quadraticCurveTo(-.095,.26,-.063,.50);blade.quadraticCurveTo(-.015,.76,.01,.86);blade.quadraticCurveTo(.045,.59,.06,.33);blade.lineTo(.035,.10);blade.closePath();
 for(let i=0;i<3;i++){const bladeGroup=group(0,0,0,rotor);bladeGroup.rotation.z=i*Math.PI*2/3;mesh(new T.ExtrudeGeometry(blade,{depth:.014,bevelEnabled:true,bevelSize:.008,bevelThickness:.004,bevelSegments:2,steps:1,curveSegments:8}),M.white,0,0,-.007,bladeGroup);}
 animated.push({type:'rotor',object:rotor});
 }
 else if(h===12||h===0){box(1.35,.82,2.35,0,.65,0,M.metal,g);for(let zz=-.95;zz<1;zz+=.23){let r=cyl(.065,.065,1.24,0,1.11,zz,M.black,g);r.rotation.z=Math.PI/2;}box(.7,.5,.6,0,1.36,-.62,M.gold,g);}
 else if(exhibitFamilies[h]){thematicExhibit(exhibitFamilies[h][b],g,snap.products[b],b);}
 else if(theme===7||theme===11){for(const a of [-.5,.5]){box(.70,1.2,.7,a,.8,.17,M.white,g);box(.60,.54,.60,a,1.47,.17,M.glass,g);sphere(.19,a,1.45,.17,M.gold,g);}}
 else stand(snap.products[b]);
 const content=g.children.slice(2),holder=group(0,0,0,g);for(const item of content)holder.add(item);const slot={root:g,procedural:[holder],external:null};modelSlots.set(h+'-'+b,slot);const stored=localModels.get(h+'-'+b);const asset=verifiedExhibitAssets[h+'-'+b];if(asset)upgradeFurnishing(asset[0],holder,asset[1],asset[2],asset[3],.21);const pro={'0-0':'robot','1-1':'sedan','7-0':'excavator','7-2':'dozer','7-3':'roller'}[h+'-'+b];if(hero){for(const item of holder.children)item.scale.multiplyScalar(1.55);}if(pro&&!stored){const loading=professionalUpgrade(pro,holder,hero?2.45:1.85,hero?1.85:2.1,hero?4.45:2.55,.21);if(hero)loading.then(()=>{if(holder.parent&&holder.parent.parent)installCarScan(holder);});}if(stored)loadLocalModel(h+'-'+b,stored);return g;
}
function sectorDesign(snap){if(snap.hall<0)return;const g=snap.hallGroup,M=materials;
 const tones=[0x30414d,0xc3e1e2,0x849775,0x304e63,0x35446d,0x548276,0xb7a58d,0xa58c76,0x273b4d,0x7f969f,0x6a7192,0x836742];const accent=material(tones[g]||0x304e63,.48,.13);
 // Twelve architectural families: structural trusses, hygiene panels, timber,
 // transit bands, digital fins, green ribs, masonry, retail display, brass,
 // international wayfinding, learning panels, and luxury arches.
 for(let z=3;z<25;z+=6){for(const side of [-1,1]){
 const x=side*6.8;
 if([0,3].includes(g)){pipe([x,4.2,z-1.6],[x,5.75,z+1.6],.065,M.metal);pipe([x,5.75,z-1.6],[x,4.2,z+1.6],.065,M.metal);}
 else if([2,5,6].includes(g)){for(let j=0;j<7;j++)box(.14,1.60,.07,x,5.15,z-1.5+j*.5,g===6?M.wood:accent,world,false);}
 else if([8,11].includes(g)){for(let i=0;i<12;i++){const a=i*Math.PI/12,b=(i+1)*Math.PI/12;pipe([x,4.25+Math.sin(a)*1.25,z+Math.cos(a)*1.65],[x,4.25+Math.sin(b)*1.25,z+Math.cos(b)*1.65],.055,M.gold);}}
 else {box(.08,1.4,3.3,x,5.05,z,accent);for(let j=0;j<3;j++)box(.09,.045,3.15,x-side*.05,4.54+j*.48,z,g===4?M.blueLight:M.light,world,false);}
 }}
 sign(snap.title,L('Отраслевой павильон · демонстрационная экспозиция','Industry pavilion · concept exhibition','行业展馆 · 概念展览'),4.6,.65,0,4.65,24.90,Math.PI);
}
let businessPanel=null,businessTitle=null,businessNote=null,businessButtons=[],businessKey='';
function businessControls(s){
 if(!businessPanel)return;
 const valid=active&&s.hall>=0&&s.booth>=0&&s.booth<s.products.length;
 if(!valid){businessPanel.hidden=true;businessKey='';return;}
 const key=[s.hall,s.booth,s.language].join('/');if(key===businessKey){businessPanel.hidden=false;return;}businessKey=key;
 businessTitle.textContent=L('Деловой контакт: ','Business enquiry: ','商务咨询：')+s.products[s.booth];
 businessNote.textContent=L('Виртуальный консультант стенда. Подготовьте запрос в BERGER GLOBAL; участие поставщика и встреча требуют подтверждения.','Virtual booth assistant. Prepare an enquiry to BERGER GLOBAL; supplier participation and meetings require confirmation.','虚拟展位助手。向 BERGER GLOBAL 准备咨询；供应商参与和会议需要确认。');
 const labels=[L('Запросить каталог','Request catalogue','索取目录'),L('Запросить коммерческое предложение','Request quotation','询价'),L('Запросить переговоры','Request meeting','预约洽谈')];
 businessButtons.forEach((b,i)=>b.textContent=labels[i]);businessPanel.hidden=false;
}
function installBusinessControls(help){
 businessPanel=document.createElement('section');businessPanel.id='expoBusinessDesk';businessPanel.hidden=true;businessPanel.setAttribute('aria-labelledby','expoBusinessTitle');businessPanel.style.cssText='padding:14px;margin:12px 0;border:1px solid var(--line);border-radius:8px;background:var(--panel)';
 businessTitle=document.createElement('h3');businessTitle.id='expoBusinessTitle';businessTitle.style.margin='0 0 6px';
 businessNote=document.createElement('p');businessNote.style.margin='0 0 12px';
 const actions=document.createElement('div');actions.className='actions';
 ['catalogue','quotation','meeting'].forEach(kind=>{const b=document.createElement('button');b.type='button';b.className='btn secondary';b.dataset.businessRequest=kind;b.onclick=()=>{const s=bridge.snapshot();if(active&&s.hall>=0&&s.booth>=0)bridge.business(kind,s.hall,s.booth);};actions.append(b);businessButtons.push(b);});
 businessPanel.append(businessTitle,businessNote,actions);help.after(businessPanel);
}
// Sector-specific concept graphics, rendered as digital display textures.
function expoDisplayTexture(snap,b,page){
 const colors=['#527f98','#6daca9','#789b66','#547994','#7479ae','#69a99c','#ad9471','#a98473','#607eaa','#669ca8','#8a81b2','#c0a16c'];
 const fit=window.BergerExpoFitting?.get(snap.hall,b);const accent=fit?['#527f98','#9baab4','#c0a16c'][fit.theme]||colors[0]:colors[Math.max(0,snap.hallGroup)%colors.length];
 const subtitle=[L('ОТРАСЛЕВОЙ ПАВИЛЬОН','INDUSTRY PAVILION','行业展馆'),L('ДЕМОНСТРАЦИОННЫЙ ЭКСПОНАТ','CONCEPT EXHIBIT','概念展品'),L('ДЕЛОВЫЕ ПЕРЕГОВОРЫ','BUSINESS ENQUIRIES','商务洽谈')][page];
 return canvasTexture((c,w,h)=>{
 const grad=c.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#081a2b');grad.addColorStop(1,'#24394c');c.fillStyle=grad;c.fillRect(0,0,w,h);
 c.strokeStyle=accent;c.lineWidth=2;for(let i=0;i<8;i++){c.globalAlpha=.10;c.beginPath();c.arc(w*.84,h*.52,45+i*29,0,Math.PI*2);c.stroke();}c.globalAlpha=1;
 c.fillStyle=accent;c.fillRect(38,42,8,h-84);c.font='600 25px Arial';c.fillText('BERGER GLOBAL EXPO  /  '+String(snap.hall+1).padStart(2,'0')+'.'+String(b+1).padStart(2,'0'),66,71);
 const image=fit?.media?.[page===0?'Logo':'Photo']?.img;
 const hasImage=!!(image?.naturalWidth&&image?.naturalHeight),available=hasImage?w*.61-80:w-150;
 if(hasImage){const W=w*.30,H=h*.63,k=Math.min(W/image.naturalWidth,H/image.naturalHeight);const dw=image.naturalWidth*k,dh=image.naturalHeight*k;c.fillStyle='#f2f4f4';c.fillRect(w*.65, h*.20,W,H);c.drawImage(image,w*.65+(W-dw)/2,h*.20+(H-dh)/2,dw,dh);}
 if(snap.hall===1&&!hasImage){c.save();c.translate(w*.76,h*.63);c.strokeStyle='rgba(121,198,246,.38)';c.lineWidth=4;c.beginPath();c.moveTo(-145,35);c.quadraticCurveTo(-146,-9,-82,-14);c.quadraticCurveTo(-25,-75,43,-50);c.lineTo(99,-13);c.quadraticCurveTo(149,-3,145,35);c.lineTo(-145,35);c.stroke();for(const x of [-86,86]){c.beginPath();c.arc(x,35,23,0,Math.PI*2);c.stroke();}c.restore();}
 c.fillStyle='#f7f5ef';let title=fit?.brand||(page===0&&snap.hall!==1?snap.title:snap.products[b]),size=66;while(size>22){c.font='600 '+size+'px Arial';if(c.measureText(title).width<available)break;size-=2;}c.fillText(title,66,h*.49,available);
 c.fillStyle=accent;c.font='600 23px Arial';c.fillText(fit?L('ЛОКАЛЬНАЯ ПРИМЕРКА','LOCAL FITTING','本地预览'):subtitle,68,h*.68);
 c.fillStyle='#d2e0e6';c.font='21px Arial';c.fillText(L('Каталог · информация · запрос предложения','Catalogue · information · request quotation','目录 · 信息 · 询价'),68,h*.84);
 c.strokeStyle=accent;c.lineWidth=2;c.strokeRect(11,11,w-22,h-22);
 },1024,384);
}
// Dedicated automotive showroom, based on the approved premium concept.
function autoHeroScreen(snap){
 const M=materials,tex=canvasTexture((c,w,h)=>{const grad=c.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#061527');grad.addColorStop(1,'#184b78');c.fillStyle=grad;c.fillRect(0,0,w,h);c.strokeStyle='#69b9ff';c.lineWidth=5;c.beginPath();c.moveTo(w*.18,h*.83);c.quadraticCurveTo(w*.30,h*.69,w*.39,h*.68);c.quadraticCurveTo(w*.49,h*.46,w*.63,h*.61);c.lineTo(w*.78,h*.69);c.quadraticCurveTo(w*.85,h*.73,w*.87,h*.83);c.stroke();for(const x of [.33,.74]){c.beginPath();c.arc(w*x,h*.83,h*.079,0,Math.PI*2);c.stroke();}c.strokeStyle='#e9bb78';c.lineWidth=4;for(let n=0;n<4;n++){c.beginPath();c.moveTo(0,h*(.78+n*.045));c.lineTo(w*.24,h*(.75+n*.033));c.stroke();}c.textAlign='center';c.fillStyle='#f6d29b';c.font='bold 45px Arial';c.fillText('BERGER GLOBAL EXPO',w/2,h*.23);c.fillStyle='#f4f6fb';c.font='32px Arial';c.fillText(L('АВТОМОБИЛЬНАЯ ОТРАСЛЬ','AUTOMOTIVE INDUSTRY','汽车行业'),w/2,h*.39);},1024,512);
 box(8.7,2.67,.12,0,4.35,24.78,M.black,world,false);const panel=mesh(new T.PlaneGeometry(8.5,2.48),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide}),0,4.35,24.69,world,false);panel.rotation.y=Math.PI;for(const y of [3.06,5.64])box(8.72,.045,.045,0,y,24.62,M.gold,world,false);
}
function autoArchitecture(){
 const M=materials;
 const tex=canvasTexture((c,w,h)=>{const r=seeded(497);c.fillStyle='#24282e';c.fillRect(0,0,w,h);for(let i=0;i<13000;i++){c.fillStyle=r()>.5?'rgba(130,142,150,.035)':'rgba(0,0,0,.06)';c.fillRect(r()*w,r()*h,2+r()*13,1+r()*6);}for(let n=0;n<11;n++){let x=r()*w,y=r()*h;c.beginPath();c.moveTo(x,y);for(let j=0;j<15;j++){x+=r()*46-10;y+=r()*34-17;c.lineTo(x,y);}c.strokeStyle=n%3?'rgba(185,180,167,.18)':'rgba(219,192,145,.29)';c.lineWidth=.6+r()*1.5;c.stroke();}c.strokeStyle='#4b4c4e';c.lineWidth=2;c.strokeRect(0,0,w,h);},512,512);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(10,17);
 const stone=photoStone(material(0x42464e,.24,.08,{map:tex,bumpMap:tex,bumpScale:.006,envMapIntensity:1.12}),'dark'),ceiling=material(0x171d24,.72,.10),wall=material(0x222b35,.57,.15);
 box(15,.16,25,0,-.08,12.5,stone,world,false);box(15,.18,25,0,6.49,12.5,ceiling,world,false);const gold=material(0xb89a63,.28,.75),warm=new T.MeshStandardMaterial({color:0xffe6bc,emissive:0xffce8f,emissiveIntensity:2.4});for(const z of [4.6,12.5,20.4]){for(const [radius,y] of [[2.10,5.75],[1.37,5.30]]){const rim=mesh(new T.TorusGeometry(radius,.075,10,64),gold,0,y,z,world,false);rim.rotation.x=Math.PI/2;const strip=mesh(new T.TorusGeometry(radius,.032,8,64),warm,0,y-.045,z,world,false);strip.rotation.x=Math.PI/2;for(const dx of [-radius*.7,radius*.7])pipe([dx,y,z],[dx,6.35,z],.009,M.metal);}}for(const side of [-1,1]){const stripe=mesh(new T.TorusGeometry(2.18,.012,6,64,Math.PI),gold,side*4.85,.013,7,world,false);stripe.rotation.set(-Math.PI/2,0,side<0?Math.PI/2:-Math.PI/2);}
 for(const side of [-1,1]){
 // Architectural glazed bands above the digital displays, not transparent external scenery.
 box(.18,6.4,25,side*7.58,3.2,12.5,wall);
 for(let z=1.5;z<25;z+=3){box(.035,2.1,2.85,side*7.43,4.92,z,M.glass,world,false);box(.10,2.25,.075,side*7.35,4.92,z-1.47,M.metal,world,false);box(.08,.07,2.92,side*7.35,3.84,z,M.gold,world,false);}
 box(.08,.05,24,side*2.35,.014,12.5,M.gold,world,false);box(.10,.07,24,side*6.4,6.22,12.5,M.light,world,false);
 }
 for(const z of [-.1,25.1])box(15,6.4,.20,0,3.2,z,wall);
 for(let z=2;z<25;z+=4){box(14.8,.22,.15,0,6.12,z,M.black,world,false);box(10,.035,.045,0,5.98,z,M.light,world,false);}for(const side of [-1,1]){const fins=[];for(let z=1;z<24;z+=.45)fins.push([side*5.2,6.17,z]);detailInstances(3.8,.14,.045,fins,ceiling);}
 polishedFloor(true);junctionShadows();
 scene.add(new T.HemisphereLight(0xdce9fa,0x80694f,.75),new T.AmbientLight(0xffefd7,.12));
 const key=new T.DirectionalLight(0xffedd5,1.35);key.position.set(-5,9,3);key.target.position.set(0,0,12);scene.add(key,key.target);key.castShadow=quality.value!=='low';key.shadow.mapSize.set(quality.value==='high'?2048:1024,quality.value==='high'?2048:1024);Object.assign(key.shadow.camera,{left:-10,right:10,top:15,bottom:-15,near:.5,far:36});key.shadow.normalBias=.035;key.shadow.bias=-.00015;key.shadow.radius=5;
 const fill=new T.DirectionalLight(0xb8d9ff,.6);fill.position.set(7,6,18);scene.add(fill);
}
function autoServiceDetails(x,z,g){
 const M=materials;const cart=group(x,0,z,g),paint=material(0x202c38,.36,.46);
 box(.75,.75,.49,0,.53,0,paint,cart);for(let i=0;i<5;i++){box(.70,.10,.018,0,.25+i*.12,-.255,M.metal,cart);box(.34,.018,.035,0,.25+i*.12,-.279,M.black,cart);}
 box(.79,.045,.53,0,.93,0,M.black,cart);for(const a of [-1,1])for(const b of [-1,1]){const wheel=cyl(.075,.075,.045,a*.30,.075,b*.19,M.rubber,cart,16);wheel.rotation.z=Math.PI/2;}
 for(let n=0;n<4;n++){const socket=cyl(.027,.027,.055,-.24+n*.13,.986,.05,M.metal,cart,12);box(.10,.018,.025,-.23+n*.15,.962,-.12,M.black,cart,false);}const scanner=group(0,0,1.0,cart);box(.45,.82,.39,0,.47,0,paint,scanner);box(.45,.32,.045,0,1.10,-.04,M.black,scanner);const diagnostic=canvasTexture((c,w,h)=>{c.fillStyle='#102a42';c.fillRect(0,0,w,h);c.fillStyle='#a5dfff';c.font='bold 34px Arial';c.fillText('DIAGNOSTICS',24,44);c.strokeStyle='#4ac6f1';c.lineWidth=4;c.beginPath();for(let x=0;x<20;x++){const y=120+35*Math.sin(x*1.7);x?c.lineTo(24+x*23,y):c.moveTo(24,y);}c.stroke();c.fillStyle='#e6edee';c.font='23px Arial';c.fillText('SYSTEM CHECK · DEMO',24,210);},512,256);const display=mesh(new T.PlaneGeometry(.40,.26),new T.MeshBasicMaterial({map:diagnostic,side:T.DoubleSide}),0,1.10,-.071,scanner,false);display.rotation.y=Math.PI;for(let n=0;n<4;n++)box(.045,.018,.012,-.12+n*.08,.92,-.207,M.metal,scanner,false);
 for(const a of [-1,1]){const curve=new T.CatmullRomCurve3([new T.Vector3(a*.21,.80,0),new T.Vector3(a*.33,.56,.05),new T.Vector3(a*.36,.22,.02),new T.Vector3(a*.24,.13,-.06)]);mesh(new T.TubeGeometry(curve,12,.017,6,false),a<0?M.rubber:material(0x983f38,.6),0,0,0,scanner);}
}
function autoBooth(snap,b){
 const M=materials,side=b%2===0?-1:1,z=b<2?7:17,x=side*4.85,back=side*7.18,rot=side===-1?Math.PI/2:-Math.PI/2,g=group();
 const fit=window.BergerExpoFitting?.get(snap.hall,b);
 const bronze=material(0xa98b60,.32,.72),panel=material(0x0d2032,.4,.18),warm=material(0xd0bfa5,.86),bright=new T.MeshStandardMaterial({color:0xffe6bc,emissive:0xffcf8b,emissiveIntensity:2.6});
 // Open bay: back wall only, no opaque side partitions or low booth roof.
 box(.11,3.5,6.2,back,1.85,z,panel,g);
 for(const dz of [-2.95,2.95])for(let n=0;n<5;n++)box(.085,3.6,.045,back-side*.10,1.85,z+dz+n*.075*(dz<0?1:-1),M.wood,g,false);
 const slides=[0,1,2].map(page=>expoDisplayTexture(snap,b,page));
 box(.09,1.92,5.3,back-side*.12,2.92,z,M.black,g);
 const screen=mesh(new T.PlaneGeometry(5.15,1.78),new T.MeshBasicMaterial({map:slides[0],side:T.DoubleSide,color:new T.Color().setScalar(1.23)}),back-side*.18,2.92,z,g,false);screen.rotation.y=rot;screen.userData.target={type:'booth',id:b};hitTargets.push(screen);animated.push({type:'screen',object:screen,slides,phase:b});
 for(const dy of [-.96,.96])box(.04,.04,5.33,back-side*.19,2.92+dy,z,M.blueLight,g,false);
 for(const dz of [-2.65,2.65])box(.035,1.91,.045,back-side*.19,2.92,z+dz,M.blueLight,g,false);
 // Suspended circular luminaires over each display.
 for(const [radius,y] of [[2.10,5.0],[1.50,4.72]]){const ring=mesh(new T.TorusGeometry(radius,.038,8,64),bright,x,y,z,g,false);ring.rotation.x=Math.PI/2;for(const dx of [-radius*.7,radius*.7])pipe([x+dx,y,z],[x+dx,6.23,z],.009,M.metal,g);}
 for(const dz of [-1.4,1.4]){const light=new T.SpotLight(0xffe7c8,52,10,.48,.6,1.65);light.position.set(side*3.1,4.7,z+dz);light.target.position.set(x,.85,z);g.add(light,light.target);}
 displayModel(snap.hall,b,x,z,snap);if(b===0)autoServiceDetails(side*6.22,z+.45,g);
 // Compact consultation desk moved away from the product sightline.
 const cz=z-3.68,cx=side*4.1,counter=group(cx,0,cz,g);
 box(.75,.92,1.10,0,.50,0,M.wood,counter);box(.81,.075,1.18,0,1.00,0,photoStone(material(0xd0c6b7,.30,.12),'light'),counter);box(.025,.055,1.12,-side*.39,.15,0,bright,counter,false);
 for(let i=0;i<12;i++)box(.018,.73,.021,-side*.38,.55,-.49+i*.09,bronze,counter,false);
 sign('BERGER GLOBAL',L('Консультант','Consultant','顾问'),.97,.28,-side*.40,.65,0,rot,counter,{type:'business',id:b});
 box(.32,.025,.27,0,1.06,.14,M.metal,counter);box(.035,.22,.29,side*.11,1.17,.14,M.black,counter);
 const p=person(side*4.94,cz,rot,g,b%2?0x374555:0x263e50,{woman:b%2===1,style:b%2?'blazer':'suit',hair:b%2?'bob':'sidepart'});animated.push({type:'person',object:p,base:rot,phase:b*1.73});professionalUpgrade(b%2?'consultant':'executive',p,1.85,1.76,1,0,true);
 // Angled information kiosk, independent of the product click surface.
 const k=group(side*3.02,0,z+2.36,g);box(.28,.92,.44,0,.48,0,bronze,k);box(.46,.045,.58,0,.035,0,M.black,k);box(.39,.055,.46,0,.98,0,M.black,k);
 sign(L('КАТАЛОГ','CATALOGUE','目录'),L('Запрос','Enquiry','咨询'),.47,.38,-side*.16,1.04,0,rot,k,{type:'business',id:b});
 // Glass display of a generic wheel and brake disc, behind the exhibit.
 const dx=side*6.82,dz=z-2.27;box(.46,.65,.82,dx,.325,dz,M.black,g);box(.44,1.03,.82,dx,1.18,dz,M.glass,g,false);
 for(const [dy,r] of [[.98,.25],[1.47,.27]]){const rim=mesh(new T.TorusGeometry(r,.039,8,28),M.metal,dx-side*.05,dy,dz,g);rim.rotation.y=Math.PI/2;const hub=cyl(r*.57,r*.57,.045,dx,dy,dz,bronze,g,24);hub.rotation.z=Math.PI/2;}
 // Open lounge at the rear edge rather than beside the vehicle.
 loungeChair(side*6.15,z+3.45,side===-1?Math.PI/2:-Math.PI/2,g);loungeChair(side*4.22,z+3.45,side===-1?-Math.PI/2:Math.PI/2,g);table(side*5.21,z+3.46,g);atriumFlowers(side*5.21,.70,z+3.46,g);box(.20,.018,.27,side*5.20,.705,z+3.25,M.navy,g,false);palmPlanter(side*6.8,z+3.8,g,.95);if(quality.value!=='low'&&b<2){const guest=person(side*3.35,z+3.55,rot+Math.PI,g,b?0x9a8474:0x3e4c61,{woman:b===1,style:'blazer'});visitorActivity(guest,b?'phone':'documents');animateVisitorActivity(guest,0);animated.push({type:'activityGuest',object:guest,base:guest.rotation.y});}
 const target=box(3.2,1.75,4.65,x,.95,z,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),g,false);target.userData.target={type:'booth',id:b};hitTargets.push(target);
}
function booth(snap,b){const M=materials,side=b%2===0?-1:1,z=b<2?7:17,x=side*5,front=side*2.73,back=side*7.13,g=group(0,0,0);
 const palette=[0x315e76,0x8b7352,0x426b65,0x43546c,0x536785,0x526d50,0x795948,0x604e74,0x35646c,0x7d6851,0x46647f,0x705568];const fit=window.BergerExpoFitting?.get(snap.hall,b);const accent=material(fit?([0x315e76,0x8d9ba4,0xb99c6b][fit.theme]||palette[0]):palette[(Math.max(0,snap.hallGroup)+b)%palette.length],.42,.16);contactShadow(side*5,z,4.0,5.3,g);
 box(4.35,.12,5.8,x,.06,z,M.white,g);box(.12,3.8,5.8,back,1.95,z,M.navy,g);
 for(const dz of [-2.84,2.84]){box(4.4,2.45,.09,x,1.29,z+dz,M.white,g);box(.12,3.9,.12,front,2.02,z+dz,M.gold,g);}
 box(4.45,.14,5.8,x,3.93,z,M.navy,g);box(.16,.66,5.8,front,3.56,z,accent,g);
 const rot=side===-1?Math.PI/2:-Math.PI/2;
 sign(fit?.brand||snap.products[b],(fit?L('Локальная примерка · ','Local fitting · ','本地预览 · '):L('Стенд ','Stand ','展位 '))+String(b+1).padStart(2,'0'),5.28,.58,front-side*.09,3.55,z,rot,g,{type:'booth',id:b});
 const slides=[0,1,2].map(page=>expoDisplayTexture(snap,b,page));
 box(.09,1.70,4.74,back-side*.08,2.65,z,M.black,g);
 const screen=mesh(new T.PlaneGeometry(4.6,1.60),new T.MeshBasicMaterial({map:slides[0],side:T.DoubleSide,color:new T.Color().setScalar(quality.value==='high'?1.35:1)}),back-side*.14,2.65,z,g,false);screen.rotation.y=rot;screen.userData.target={type:'booth',id:b};hitTargets.push(screen);animated.push({type:'screen',object:screen,slides,phase:b});
 for(const dy of [-.85,.85])box(.04,.035,4.66,back-side*.14,2.65+dy,z,M.blueLight,g,false);
 // Backlit panels and fine edge trim give each stand its own sector identity.
 for(const dz of [-2.49,2.49]){
 box(.10,2.77,.27,back-side*.11,1.68,z+dz,accent,g,false);
 box(.02,2.52,.045,back-side*.18,1.68,z+dz,M.light,g,false);
 }
 box(.025,.075,5.64,front-side*.09,3.21,z,accent,g,false);
 for(const dz of [-1.9,0,1.9])box(.75,.045,.10,x,3.83,z+dz,M.light,g,false);if(quality.value!=='low'){const spot=new T.SpotLight(0xffeed9,20,6,.48,.7,1.6);spot.position.set(side*4.3,3.72,z-.45);spot.target.position.set(side*5,.7,z-.3);g.add(spot,spot.target);}
 // Visible, clickable product-information plate beside the demonstration.
 sign(L('КАТАЛОГ И ЦЕНА','CATALOGUE & QUOTE','目录与报价'),L('Нажмите для запроса','Click to enquire','点击咨询'),1.10,.44,front-side*.11,1.5,z-2.0,rot,g,{type:'business',id:b},'light');
 const counter=group(side*3.44,0,z-1.6,g);box(.78,1.03,1.16,0,.63,0,M.wood,counter);box(.86,.06,1.22,0,1.17,0,M.white,counter);box(.025,.055,1.02,-side*.41,.35,0,M.light,counter,false);
 sign('BERGER',L('Консультант · запрос','Assistant · enquiry','助手 · 咨询'),1.01,.32,-side*.40,.79,0,rot,counter,{type:'business',id:b},'light');
 // Information display case: neutral samples, not representations of brands.
 const vx=side*3.35,vz=z+2.14;
 box(.76,.80,.69,vx,.48,vz,accent,g);box(.78,.045,.71,vx,.90,vz,M.white,g,false);
 box(.72,.49,.65,vx,1.16,vz,M.glass,g,false);
 for(const dx of [-.36,.36])for(const dz of [-.32,.32])box(.017,.50,.017,vx+dx,1.17,vz+dz,M.metal,g,false);
 box(.68,.025,.61,vx,1.415,vz,M.metal,g,false);
 for(let i=0;i<3;i++){const sz=vz-.18+i*.18;box(.19,.12+i*.045,.13,vx,1.0+i*.0225,sz,i%2?M.metal:accent,g);}
 const info=sign(L('ИНФОРМАЦИЯ','INFORMATION','展品信息'),L('Образцы · каталог','Samples · catalogue','样品 · 目录'),.64,.25,vx-side*.39,.64,vz,rot,g,{type:'booth',id:b},'light');
 displayModel(snap.hall,b,side*5.0,z-.30,snap);
 sofa(side*6.32,z+1.83,side===-1?-Math.PI/2:Math.PI/2,g);table(side*5.55,z+2.05,g);plant(side*6.72,z-2.27,g);
 const p=person(side*3.93,z-1.65,rot,g,0x263e50);p.scale.setScalar(.94);animated.push({type:'person',object:p,base:rot});professionalUpgrade(b%2?'consultant':'executive',p,1.85,1.76,1.0,0,true);
 const assistantTarget=box(.68,1.8,.7,side*3.93,.90,z-1.65,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),g,false);assistantTarget.userData.target={type:'business',id:b};hitTargets.push(assistantTarget);
 sign(L('ПЕРЕГОВОРЫ','MEETING AREA','洽谈区'),L('Запросить встречу','Request a meeting','预约会谈'),1.5,.38,side*6.70,2.0,z+2.10,rot,g,{type:'business',id:b},'light');
 const target=box(3.2,2.45,2.9,side*5,1.3,z-.30,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),g,false);target.userData.target={type:'booth',id:b};hitTargets.push(target);
}
// Transparent lettering applied directly to the continuous atrium wall.
function receptionLettering(title,w,h,x,y,z,rot,parent,target=null,colour='#f4e3bc'){
 const tex=canvasTexture((c,W,H)=>{
  c.clearRect(0,0,W,H);c.textAlign='center';c.textBaseline='middle';c.fillStyle=colour;
  let size=232,lines=[title];
  const words=title.split(/\s+/);
  const measure=()=>{c.font='600 '+size+'px Arial';return Math.max(...lines.map(line=>c.measureText(line).width));};
  if(measure()>W-100&&words.length>1){let best=Infinity;for(let i=1;i<words.length;i++){const candidate=[words.slice(0,i).join(' '),words.slice(i).join(' ')];const score=Math.max(...candidate.map(line=>c.measureText(line).width));if(score<best){best=score;lines=candidate;}}}
  while(measure()>W-90&&size>26)size-=2;
  for(let i=0;i<lines.length;i++)c.fillText(lines[i],W/2,H/2+(i-(lines.length-1)/2)*size*1.12);
 },2048,1024);
 const m=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
 const lettering=mesh(new T.PlaneGeometry(w,h),m,x,y,z,parent,false);lettering.rotation.y=rot;
 if(target){lettering.userData.target=target;hitTargets.push(lettering);}return lettering;
}
function navigationCue(x,y,z,rot,parent){
 const m=new T.MeshBasicMaterial({color:0xe9cd99,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide});
 const arrow=new T.Shape();arrow.moveTo(-.12,.06);arrow.lineTo(0,-.065);arrow.lineTo(.12,.06);arrow.lineTo(.08,.095);arrow.lineTo(0,.01);arrow.lineTo(-.08,.095);arrow.closePath();
 const o=mesh(new T.ShapeGeometry(arrow),m,x,y,z,parent,false);o.rotation.y=rot;
 if(quality.value!=='low')animated.push({type:'wayfinding',object:o,base:y,phase:z});
}
// World-class grand atrium: retain the original circulation and twelve wall targets.
// The previously blank entrance end is now a transparent, clickable facade.
// Real geometry is visible through the glazing. The exterior tour remains a separate scene.
function entranceWaterFeature(x,z,parent=world){
 const g=group(x,0,z,parent),edge=material(0x85827a,.65,.14),water=material(0x739daf,.22,.35),spray=new T.MeshBasicMaterial({color:0xe1f6ff,transparent:true,opacity:.66,depthWrite:false});
 cyl(1.12,1.12,.25,0,.125,0,edge,g,40);cyl(1.02,1.02,.022,0,.258,0,water,g,40);
 for(let i=0;i<9;i++){const a=i*2.399,r=i===0?0:.72,h=i===0?1.32:.55+.14*(i%3);const jet=cyl(.012,.023,h,Math.cos(a)*r,.27+h/2,Math.sin(a)*r,spray,g,8);jet.castShadow=false;jet.receiveShadow=false;animated.push({type:'entranceJet',object:jet,base:h,phase:i*.9});}
}
function grandEntrance(graphite,stone,bronze,warm){
 const M=materials,g=group(),sky=new T.MeshBasicMaterial({color:0xc9dfea,side:T.DoubleSide}),paving=material(0x9b9d96,.72),grass=material(0x526a4a,.95),glazing=new T.MeshPhysicalMaterial({color:0xd9edf5,roughness:.08,metalness:.08,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide,clearcoat:1,envMapIntensity:1});
 // Approved entrance concept: layered black stone and bronze ceremonial portal.
 const portalStone=material(0x45413c,.42,.12,{map:referenceMarble()}),trim=material(0xb59058,.32,.76),cream=material(0xd5c4aa,.85),navy=material(0x26374d,.89);
 for(const side of [-1,1]){
  box(.98,8.48,1.04,side*5.68,4.24,.40,portalStone,g);for(const y of [.23,3.8,7.94,8.25]){box(1.13,.19,1.18,side*5.68,y,.40,trim,g);}box(.10,7.34,.04,side*5.34,4.08,.94,trim,g,false);box(.10,7.34,.04,side*6.02,4.08,.94,trim,g,false);
  box(.15,8.46,.78,side*5.04,4.23,.38,trim,g);
  box(.048,8.25,.04,side*5.14,4.26,.80,warm,g,false);
  box(.12,8.46,.10,side*5.81,4.23,.68,trim,g);
  palmPlanter(side*4.85,1.35,g,1.55);
  const lounge=group(side*4.34,0,2.50,g);lounge.rotation.y=side*.16;
  box(2.36,.018,1.78,0,.026,0,navy,lounge,false);
  for(const a of [-1,1]){const chair=group(a*.64,0,.22,lounge);cushion(.86,.22,.78,0,.43,0,cream,chair);cushion(.84,.49,.20,0,.76,-.28,cream,chair);for(const b of [-1,1]){cushion(.14,.28,.72,b*.38,.56,0,cream,chair);cyl(.034,.026,.29,b*.31,.15,.25,trim,chair,12);}cushion(.34,.32,.10,0,.72,-.15,navy,chair);}
  cyl(.36,.36,.065,0,.53,.74,trim,lounge,24);cyl(.26,.26,.49,0,.25,.74,trim,lounge,24);cyl(.12,.10,.15,0,.64,.74,cream,lounge,16);
  for(let n=0;n<7;n++){const a=n*2.399;sphere(.073,Math.cos(a)*.12,.76+(n%2)*.045,.74+Math.sin(a)*.12,M.white,lounge);}
 }
 box(11.95,.58,1.08,0,8.42,.34,trim,g);box(11.66,.15,1.18,0,8.08,.34,graphite,g);box(11.74,.045,.06,0,8.0,.95,warm,g,false);box(11.12,.05,.04,0,8.14,.75,warm,g,false);
 box(10.03,1.84,.46,0,7.23,.24,portalStone,g);
 box(10.72,.44,2.18,0,6.12,.88,trim,g);box(10.62,.12,2.05,0,5.84,.88,graphite,g);box(10.45,.06,1.93,0,5.75,.88,trim,g);
 box(10.43,.045,.045,0,5.92,1.94,warm,g,false);
 for(let x=-4.5;x<=4.5;x+=1.5){box(.036,.035,1.86,x,5.93,.89,warm,g,false);cyl(.045,.045,.025,x,5.92,1.65,warm,g,12);}
 // Front wall has an opening 10.4 m wide and 6.2 m high.
 for(const side of [-1,1]){box(2.3,9,.22,side*6.35,4.5,-.10,graphite,g);box(.31,6.2,.36,side*5.2,3.10,-.01,stone,g);box(.055,6.16,.055,side*5.04,3.08,.20,warm,g,false);}
 box(10.4,2.8,.22,0,7.6,-.10,graphite,g);
 box(10.55,.22,.38,0,6.12,.02,bronze,g);box(10.45,.12,.38,0,3.18,.02,bronze,g);
 // Tall fixed panes, narrow mullions and four central sliding-door leaves.
 for(let i=0;i<8;i++){const x=-4.55+i*1.30;box(1.25,2.77,.035,x,4.65,.03,glazing,g,false);box(.085,2.94,.22,x-.65,4.65,.03,bronze,g);}
 for(const side of [-1,1])for(const x of [3.30,4.59]){box(1.22,3.03,.035,side*x,1.56,.03,glazing,g,false);box(.085,3.12,.20,side*(x-.64),1.56,.03,bronze,g);}
 const entranceDoors=[];for(const x of [-1.95,-.65,.65,1.95]){const leaf=group(x,0,0,g);box(1.25,3.00,.035,0,1.54,.08,glazing,leaf,false);for(const dx of [-.63,.63])box(.045,3.08,.07,dx,1.56,.09,M.metal,leaf);box(.055,.37,.09,x<0?.44:-.44,1.18,.15,bronze,leaf);if(Math.abs(x)<1)entranceDoors.push({panel:leaf,axis:'x',start:x,direction:Math.sign(x),distance:1.28});}
 box(5.24,.035,.16,0,3.11,.16,trim,g,false);
 box(5.25,.075,.35,0,3.05,.10,M.black,g);
 box(5.28,.035,.28,0,.022,.08,bronze,g,false);
 // Layered plaza visible through the glazing, with branded pylons and tiled paths.
 const joints=[];for(let z=-1;z>-12;z-=1.4)for(let x=-5.6;x<=5.6;x+=1.4)joints.push([x,.012,z]);detailInstances(1.38,.006,.014,joints,materials.grey,g);
 for(const side of [-1,1]){
  for(const z of [-5.0,-10.0]){palmPlanter(side*4.55,z,g,1.5);box(.10,3.8,.10,side*3.9,1.9,z,bronze,g);box(.75,1.30,.09,side*3.9,2.9,z,navy,g);sign('EXPO','BERGER GLOBAL',.71,1.26,side*3.9,2.9,z+.055,0,g);}
  for(const z of [-2.8,-4.2,-5.6]){cyl(.06,.08,.72,side*2.65,.36,z,bronze,g,12);cyl(.07,.07,.07,side*2.65,.70,z,warm,g,12);}
  box(1.4,.28,4.1,side*3.65,.14,-8.1,portalStone,g);
  for(let n=0;n<9;n++){const leaf=sphere(.27,side*3.65,.40,-9.85+n*.43,M.green,g);leaf.scale.set(1.65,.85,1);}
 }
 // A compact exterior forecourt with daylight, canopy and planted borders.
 box(24,.14,18,0,-.08,-9,paving,g,false);box(24,.06,3.2,0,.005,-13.5,material(0x515b62,.83),g,false);
 for(const side of [-1,1]){box(4.0,.07,10,side*8.0,.018,-5.5,grass,g,false);box(.18,3.7,.18,side*4.8,1.85,-3.2,bronze,g);
 for(const z of [-4.6,-8.4]){const tr=group(side*6.4,0,z,g);cyl(.075,.12,1.75,0,.875,0,M.wood,tr,12);for(let n=0;n<5;n++){const a=n*2.399;const leaf=sphere(.54,Math.cos(a)*.35,1.93+(n%3)*.23,Math.sin(a)*.35,M.green,tr);leaf.scale.set(.9,1.3,.85);}}}
 box(10.1,.18,4.1,0,3.72,-2.05,stone,g);box(9.8,.045,.045,0,3.59,-4.02,warm,g,false);
 // Original procedural daylight backdrop, layered with actual plaza geometry.
 const skyMap=canvasTexture((c,w,h)=>{const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#548fc6');grad.addColorStop(.58,'#b0d1ea');grad.addColorStop(1,'#e0e8e7');c.fillStyle=grad;c.fillRect(0,0,w,h);const r=seeded(436);for(let n=0;n<36;n++){const x=r()*w,y=h*(.08+r()*.42),rx=w*(.025+r()*.075),ry=h*(.014+r()*.04);c.save();c.translate(x,y);c.scale(rx,ry);const haze=c.createRadialGradient(0,0,0,0,0,1);haze.addColorStop(0,'rgba(255,255,255,.52)');haze.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=haze;c.fillRect(-1,-1,2,2);c.restore();}},1024,512);sky.map=skyMap;sky.color.setHex(0xffffff);sky.needsUpdate=true;
 mesh(new T.PlaneGeometry(46,17),sky,0,7.0,-17.9,g,false);
 entranceWaterFeature(0,-11.2,g);
 // Distant abstract city silhouette; no actual location is implied.
 const skyline=material(0x8499a5,.9),windows=material(0x476780,.44,.18);for(let i=0;i<12;i++){const h=2.2+(i*17%7)*.55,x=-15+i*2.65;box(2.1,h,1.8,x,h/2,-16.3,skyline,g,false);const panes=[];for(let y=.45;y<h-.18;y+=.42)for(let k=0;k<4;k++)panes.push([x-.76+k*.50,y,-15.385]);detailInstances(.34,.26,.025,panes,windows,g);box(2.2,.09,1.85,x,h+.045,-16.3,materials.grey,g,false);}
 const target={type:'exitToPlaza'};
 const brandTexture=canvasTexture((c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle='#f8d49a';c.lineWidth=7;c.beginPath();c.arc(w/2,80,54,0,Math.PI*2);c.stroke();for(const offset of [-21,0,21]){c.beginPath();c.moveTo(w/2-47,80+offset);c.quadraticCurveTo(w/2,40+offset,w/2+47,80+offset);c.stroke();}c.textAlign='center';c.fillStyle='#fff0cd';c.shadowColor='#e3b66b';c.shadowBlur=12;c.font='bold 69px Arial';c.fillText('BERGER GLOBAL EXPO',w/2,208);c.shadowBlur=0;c.font='26px Arial';c.fillStyle='#e7c894';c.fillText('T H E   W O R L D   M E E T S   H E R E',w/2,260);},1024,300);const brand=mesh(new T.PlaneGeometry(9.55,1.65),new T.MeshBasicMaterial({map:brandTexture,transparent:true,depthWrite:false}),0,7.25,.49,g,false);brand.userData.target=target;brand.userData.doors=entranceDoors;hitTargets.push(brand);
 box(6.7,.74,.18,0,3.52,.24,trim,g);sign(L('ГЛАВНЫЙ ВХОД / ВНЕШНЯЯ ПЛОЩАДЬ','MAIN ENTRANCE / OUTDOOR PLAZA','主入口 / 室外广场'),L('MAIN ENTRANCE / OUTDOOR PLAZA','Tap to go outside','点击前往室外'),6.5,.67,0,3.52,.35,0,g,target);
 const hit=box(5.15,3.02,.04,0,1.54,.22,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),g,false);hit.userData.target=target;hitTargets.push(hit);
 for(const o of hitTargets)if(o.userData.target===target)o.userData.doors=entranceDoors;
 entranceSensor={doors:entranceDoors,z:.08,open:false,amount:0};
}
// Reference finish: visible grey marble even when the optional photo texture is unavailable.
function referenceMarble(){const tex=canvasTexture((c,w,h)=>{
 const r=seeded(8351),n=128,noise=Array.from({length:n*n},()=>r()),smooth=t=>t*t*(3-2*t);
 function sample(x,y){const X=Math.floor(x),Y=Math.floor(y),a=smooth(x-X),b=smooth(y-Y),v=(i,j)=>noise[((j%n+n)%n)*n+(i%n+n)%n];return (v(X,Y)*(1-a)+v(X+1,Y)*a)*(1-b)+(v(X,Y+1)*(1-a)+v(X+1,Y+1)*a)*b;}
 const im=c.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let u=x/w,v=y/h;const f=sample(u*6,v*6)*.52+sample(u*17,v*17)*.28+sample(u*43,v*43)*.14+sample(u*97,v*97)*.06;const warp=sample(u*5+12,v*5+7)*.34+sample(u*14+31,v*14)*.09;const line=Math.abs(Math.sin((u*.74+v*.49+warp)*Math.PI*5.7));const vein=Math.exp(-line*line*240)*.25+Math.exp(-line*line*19)*.075;const k=64+f*60+vein*142,i=(y*w+x)*4;im.data[i]=k+2;im.data[i+1]=k+3;im.data[i+2]=k+6;im.data[i+3]=255;}c.putImageData(im,0,0);
 c.strokeStyle='rgba(36,38,43,.48)';c.lineWidth=2;c.strokeRect(0,0,w,h);c.strokeStyle='rgba(228,222,210,.48)';c.lineWidth=1;c.strokeRect(2,2,w-4,h-4);
 },512,512);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(5,8);return tex;}
function grandCeiling(graphite,bronze,warm){
 const M=materials;const glass=new T.MeshPhysicalMaterial({color:0xb8d9ef,roughness:.14,metalness:.04,transparent:true,opacity:.22,depthWrite:false,side:T.DoubleSide});
 // Raised glass canopy over the boulevard, with a bright sky beyond the transparent panels.
 const skyMat=new T.MeshBasicMaterial({color:0x96bad9,side:T.DoubleSide});
 box(5.1,.04,24.4,0,9.34,12.5,skyMat,world,false);
 for(let z=1;z<25;z+=2.0){for(const side of [-1,1]){const a=[side*2.50,8.75,z],b=[0,9.25,z];pipe(a,b,.105,M.metal);const pane=box(2.53,.022,1.93,side*1.25,9.0,z+.96,glass,world,false);pane.rotation.z=-side*Math.atan2(.5,2.5);}
 box(5.18,.16,.17,0,8.70,z,bronze,world,false);if(Math.round((z-1)/2)%3===0){for(const side of [-1,1]){pipe([side*2.50,8.64,z],[0,9.16,z],.065,bronze);box(.24,.25,.24,side*2.47,8.70,z,graphite,world,false);}box(.28,.18,.24,0,9.12,z,bronze,world,false);}}
 for(const x of [-2.5,-1.25,0,1.25,2.5])pipe([x,9.25-Math.abs(x)*.20,.3],[x,9.25-Math.abs(x)*.20,24.7],.075,M.metal);
 // Sculpted longitudinal walnut/bronze fins following a gentle wave.
 const wood=material(0x795638,.38,.28);for(const side of [-1,1]){
 for(let i=0;i<17;i++){const pts=[];for(let j=0;j<=32;j++){const z=.35+j*24.3/32;const wave=.30*Math.sin(z*.39)+.16*Math.sin(z*.71);pts.push(new T.Vector3(side*(2.70+i*.25+wave),8.43-.25*Math.sin(z*.32+i*.08),z));}
 const curve=new T.CatmullRomCurve3(pts);mesh(new T.TubeGeometry(curve,64,.074,6,false),i%4===0?bronze:wood,0,0,0,world,false);
 if(i===1||i===8||i===15){const c=new T.CatmullRomCurve3(pts.map(p=>p.clone().add(new T.Vector3(0,-.073,0))));mesh(new T.TubeGeometry(c,64,.023,6,false),warm,0,0,0,world,false);}}
 const points=[];for(let z=1.5;z<24;z+=2)points.push([side*6.66,4.34,z]);detailInstances(.18,.024,.18,points,M.black);detailInstances(.11,.028,.11,points.map(p=>[p[0],p[1]-.018,p[2]]),warm);
 }
}
// Architectural visualization only: side stairs are decorative, not a second-floor navigation route.
function monumentalSideStructure(graphite,stone,bronze,warm){
 const M=materials;
 for(const side of [-1,1]){
 // Place stair flights in rear side bays, away from the central walk corridor and entrance lounges.
 const x=side*6.23,w=1.65,start=21.4,end=15.4,steps=24,rise=4.63/steps,run=(start-end)/steps;
 for(let i=0;i<steps;i++){
 const y=(i+1)*rise,z=start-(i+.5)*run;
 box(w,rise+.07,run+.028,x,y-(rise+.07)/2,z,stone,world,false);
 box(w+.025,.045,run+.018,x,y+.015,z,graphite,world,false);
 box(w-.10,.025,.025,x,y+.041,z+run*.48,warm,world,false);
 }
 for(const dx of [-w*.5,w*.5]){
 const px=x+dx;
 pipe([px,.98,start],[px,5.63,end],.055,bronze);
 for(let i=0;i<=steps;i+=3){const z=start-i*run,y=i*rise;box(.055,1,.055,px,y+.50,z,bronze,world,false);}
 const length=Math.hypot(start-end,4.63),glass=box(.026,.85,length,px,2.79,(start+end)/2,M.glass,world,false);glass.rotation.x=Math.atan2(4.63,start-end);
 }
 box(1.74,.34,1.05,x,4.46,end-.46,stone,world,false);
 // Recessed structural bays and deeper roof perimeter soffits.
 for(const z of [3.2,9.2,15.2,21.2]){
 box(4.52,.25,.28,side*5.17,8.70,z,graphite,world,false);
 box(4.47,.07,.38,side*5.17,8.53,z,bronze,world,false);
 box(4.32,.025,.035,side*5.17,8.47,z,warm,world,false);
 }
 for(let tier=0;tier<3;tier++){const xx=side*(7.04-tier*.36),y=8.88-tier*.17;box(.31,.18,24,xx,y,12.5,graphite,world,false);box(.35,.052,24,xx,y-.11,12.5,bronze,world,false);box(.035,.025,23.8,xx-side*.13,y-.15,12.5,warm,world,false);}
 }
 // Heavy exterior canopy bracing above fixed glazing; no obstruction of moving door leaves.
 for(const z of [-.6,-2.0,-3.45]){box(9.8,.18,.17,0,3.82,z,bronze,world,false);for(const side of [-1,1])pipe([side*4.85,3.69,z],[side*2.5,3.91,z],.06,bronze);}
}
function grandArchitecture(){
 const M=materials;
 const stoneTex=referenceMarble();
 const stone=photoStone(material(0xe4e0d9,.29,.02,{map:stoneTex,bumpMap:stoneTex,bumpScale:.003,envMapIntensity:.82}),'floor'),graphite=material(0x1e252e,.50,.30),shell=material(0xc9c5bb,.55,.06),bronze=material(0xb39465,.29,.76),warm=new T.MeshStandardMaterial({color:0xffe6bc,emissive:0xffce8f,emissiveIntensity:2.5});
 box(15,.16,25,0,-.08,12.5,stone,world,false);const grout=[];for(let z=1.5;z<25;z+=1.5)grout.push([0,.004,z]);detailInstances(14.9,.004,.014,grout,graphite);const longJoints=[];for(let x=-6;x<=6;x+=1.5)longJoints.push([x,.004,12.5]);detailInstances(.014,.004,24.8,longJoints,graphite);for(const side of [-1,1])box(4.85,.18,25,side*5.075,9.09,12.5,graphite,world,false);
 // Wide open central boulevard edged in champagne metal.
 for(const side of [-1,1]){
 box(.09,.014,24.2,side*2.35,.014,12.5,bronze,world,false);
 box(.22,9,25,side*7.58,4.5,12.5,graphite);
 box(2.15,.50,24,side*6.43,4.38,12.5,shell);box(.22,.55,24,side*5.31,4.37,12.5,graphite);box(.25,.095,24,side*5.30,4.59,12.5,bronze);box(.23,.095,24,side*5.30,4.15,12.5,bronze);box(.05,.035,24,side*5.17,4.13,12.5,warm,world,false);box(1.65,.11,24,side*6.58,4.07,12.5,graphite,world,false);box(.065,.04,24,side*5.82,4.0,12.5,warm,world,false);
 box(.045,1.05,23.8,side*5.31,5.16,12.5,M.glass,world,false);box(.095,.06,24,side*5.31,5.71,12.5,bronze);
 for(let z=1.5;z<25;z+=3){box(.065,1.05,.05,side*5.31,5.16,z,M.metal);box(.64,8.9,.52,side*7.18,4.45,z,graphite);box(.08,8.85,.56,side*6.83,4.43,z,bronze,world,false);for(const y of [.20,4.16,8.55])box(.80,.18,.66,side*7.13,y,z,bronze,world,false);box(.07,3.8,2.78,side*7.40,6.93,z+1.35,material(0x6a8fa8,.24,.25,{emissive:0x658ba3,emissiveIntensity:.32}),world,false);box(.035,3.75,2.70,side*7.35,6.93,z+1.35,M.glass,world,false);box(.19,3.9,.085,side*7.27,6.93,z+1.35,bronze,world,false);for(const dy of [-1.96,1.96])box(.27,.11,2.77,side*7.24,6.93+dy,z+1.35,bronze,world,false);}
 box(.08,.07,24,side*6.6,8.73,12.5,warm,world,false);
 }
 box(15,9,.20,0,4.5,25.1,graphite);grandEntrance(graphite,shell,bronze,warm);
 grandCeiling(graphite,bronze,warm);monumentalSideStructure(graphite,shell,bronze,warm);
 // Suspended light sculpture: three tiers of large luminous rings.
 for(const z of [6.8,13.2,19.5])for(const [r,y] of [[2.28,7.50],[1.68,6.75]]){const rim=mesh(new T.TorusGeometry(r,.104,12,80),bronze,0,y,z,world,false);rim.rotation.x=Math.PI/2;const lamp=mesh(new T.TorusGeometry(r,.046,10,80),warm,0,y-.06,z,world,false);lamp.rotation.x=Math.PI/2;for(const dx of [-r*.76,r*.76])pipe([dx,y,z],[dx,8.72,z],.009,M.metal);}
 polishedFloor(true,true);junctionShadows();scene.add(new T.HemisphereLight(0xe4f0ff,0xb6a28e,1.06),new T.AmbientLight(0xffead5,.14));
 const key=new T.DirectionalLight(0xfff2df,1.53);key.position.set(-5,12,4);key.target.position.set(0,0,12);scene.add(key,key.target);key.castShadow=quality.value!=='low';key.shadow.mapSize.set(quality.value==='high'?2048:1024,quality.value==='high'?2048:1024);Object.assign(key.shadow.camera,{left:-10,right:10,top:15,bottom:-15,near:.5,far:40});key.shadow.normalBias=.035;key.shadow.bias=-.00015;key.shadow.radius=4;
 const fill=new T.DirectionalLight(0xdce9ff,.52);fill.position.set(7,8,20);scene.add(fill);
 for(const z of [5,13,21]){const light=new T.SpotLight(0xffd6a0,125,16,.76,.82,1.7);light.position.set(0,8.2,z);light.target.position.set(0,0,z);scene.add(light,light.target);}
}
// Reuse existing site-owned sector artwork in real in-world media panels.
function sectorMedia(url,w,h,x,y,z,rot,parent,target=null){
 const fallbackMat=new T.MeshBasicMaterial({color:0x173b58,side:T.DoubleSide,toneMapped:false});
 const panel=mesh(new T.PlaneGeometry(w,h),fallbackMat,x,y,z,parent,false);panel.rotation.y=rot;
 if(target){panel.userData.target=target;hitTargets.push(panel);}
 if(!url)return panel;const epoch=sceneEpoch;
 new T.TextureLoader().load(url,t=>{if(epoch!==sceneEpoch){t.dispose();return;}t.colorSpace=T.SRGBColorSpace;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());textures.push(t);fallbackMat.map=t;fallbackMat.color.setHex(0xffffff);fallbackMat.needsUpdate=true;wake();},undefined,()=>{});
 return panel;
}
function atriumFlowers(x,y,z,parent=world){
 const g=group(x,y,z,parent),M=materials,ivory=material(0xfff5e1,.82),green=material(0x42633c,.88);cyl(.075,.055,.16,0,.08,0,M.gold,g,16);const r=seeded(826);for(let n=0;n<6;n++){const a=n*2.399,dx=Math.cos(a)*.075,dz=Math.sin(a)*.075,h=.23+r()*.08;pipe([0,.12,0],[dx,h,dz],.008,green,g);for(let k=0;k<5;k++){const b=k*1.257;const petal=sphere(.033,dx+Math.cos(b)*.029,h,dz+Math.sin(b)*.029,ivory,g);petal.scale.set(1,.66,1);}}return g;
}
// High-resolution, unlit LED textures preserve brand colours and sharp typography.
function ledMap(draw,w,h){
 const limit=Math.min(renderer.capabilities.maxTextureSize,4096),scale=Math.min(1,limit/Math.max(w,h));
 const t=canvasTexture((ctx,W,H)=>{ctx.save();ctx.scale(W/w,H/h);draw(ctx,w,h);ctx.restore();},Math.round(w*scale),Math.round(h*scale));
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=Math.min(16,renderer.capabilities.getMaxAnisotropy());return t;
}
function brandEmblem(c,x,y,r,color='#e7c894'){
 c.save();c.translate(x,y);c.strokeStyle=color;c.lineWidth=r*.11;c.lineCap='round';c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();for(const k of [-.38,0,.38]){c.beginPath();c.moveTo(-r*.82,r*k);c.quadraticCurveTo(0,r*(k-.72),r*.82,r*k);c.stroke();}c.restore();
}
const receptionContinents=[[[.09,.29],[.16,.19],[.24,.19],[.25,.25],[.33,.24],[.31,.34],[.24,.36],[.21,.48],[.15,.42]],[[.25,.45],[.33,.46],[.36,.55],[.33,.69],[.28,.84],[.25,.68],[.22,.55]],[[.44,.25],[.49,.18],[.55,.21],[.56,.31],[.49,.37],[.44,.32]],[[.46,.40],[.57,.38],[.61,.50],[.56,.72],[.51,.77],[.46,.60],[.43,.48]],[[.56,.23],[.68,.17],[.78,.22],[.88,.18],[.94,.30],[.88,.42],[.79,.44],[.74,.56],[.69,.43],[.60,.39]],[[.78,.65],[.86,.61],[.94,.68],[.91,.79],[.82,.78]]];
function dottedWorld(c,x,y,w,h,colour,step=12){
 c.save();c.translate(x,y);c.fillStyle=colour;for(const poly of receptionContinents){c.save();c.beginPath();poly.forEach(([a,b],i)=>i?c.lineTo(a*w,b*h):c.moveTo(a*w,b*h));c.closePath();c.clip();for(let yy=0;yy<h;yy+=step)for(let xx=0;xx<w;xx+=step){c.beginPath();c.arc(xx,yy,step*.27,0,Math.PI*2);c.fill();}c.restore();}c.restore();
}
function grandMedia(){
 const M=materials;
 const tex=ledMap((c,w,h)=>{
 const grad=c.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#061329');grad.addColorStop(.64,'#09284d');grad.addColorStop(1,'#064476');c.fillStyle=grad;c.fillRect(0,0,w,h);
 // Original schematic continents and decorative network arcs; not geographic data.
 dottedWorld(c,w*.07,h*.39,w*.86,h*.58,'#268ed8',15);
 const horizon=c.createRadialGradient(w*.50,h*1.50,h*.68,w*.50,h*1.50,h*1.00);horizon.addColorStop(0,'#061a37');horizon.addColorStop(.87,'#0b467a');horizon.addColorStop(.95,'#54c9ff');horizon.addColorStop(1,'rgba(28,114,208,0)');c.fillStyle=horizon;c.fillRect(0,h*.53,w,h*.47);
 c.strokeStyle='#55baffaa';c.lineWidth=3;for(const [a,b] of [[.18,.68],[.49,.76],[.71,.31],[.36,.86]]){c.beginPath();c.moveTo(w*a,h*.79);c.quadraticCurveTo(w*(a+b)/2,h*.46,w*b,h*.84);c.stroke();for(const v of [a,b]){c.beginPath();c.arc(w*v,h*.81,7,0,Math.PI*2);c.fillStyle='#b8eaff';c.fill();}}
 brandEmblem(c,w/2,h*.14,h*.083);c.textAlign='center';c.textBaseline='middle';c.fillStyle='#ffffff';c.font='700 '+Math.round(h*.145)+'px Arial';c.fillText('BERGER GLOBAL EXPO',w/2,h*.34);c.fillStyle='#d5e6f4';c.font='600 '+Math.round(h*.056)+'px Arial';c.fillText('T H E   W O R L D   M E E T S   H E R E',w/2,h*.46);
 },4096,1252);
 box(11.25,3.60,.14,0,5.75,24.78,M.black,world,false);
 const screen=mesh(new T.PlaneGeometry(11.05,3.38),new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,toneMapped:false}),0,5.75,24.69,world,false);screen.rotation.y=Math.PI;
 renderer.domElement.dataset.mainLedResolution=tex.image.width+'x'+tex.image.height;
 const backdrop=photoStone(material(0xd0c2ae,.42,.04),'light');box(6.7,3.72,.10,0,1.93,24.76,backdrop,world,false);
 const mural=ledMap((c,w,h)=>{c.clearRect(0,0,w,h);dottedWorld(c,w*.05,h*.04,w*.90,h*.92,'#c4a26a',15);},2048,1024);
 const map=mesh(new T.PlaneGeometry(5.35,2.50),new T.MeshBasicMaterial({map:mural,transparent:true,depthWrite:false,toneMapped:false}),0,2.12,24.68,world,false);map.rotation.y=Math.PI;
 const ribs=[];for(const side of [-1,1]){for(let n=0;n<13;n++)ribs.push([side*(3.52+n*.17),1.93,24.73]);box(.055,3.72,.055,side*3.4,1.93,24.62,M.light,world,false);}
 detailInstances(.065,3.72,.09,ribs,M.gold,world);box(6.7,.04,.055,0,3.79,24.63,M.light,world,false);
 for(const y of [4.03,7.47])box(11.2,.045,.045,0,y,24.64,M.gold,world,false);
 for(const side of [-1,1])box(.045,3.42,.045,side*5.58,5.75,24.64,M.gold,world,false);
}
// Lightweight hospitality accessories: real-sized geometry, no additional image downloads.
function hospitalitySet(x,y,z,parent=world,meeting=false){
 const g=group(x,y,z,parent),M=materials,glass=new T.MeshStandardMaterial({color:0xc9e7ee,roughness:.20,metalness:.08,transparent:true,opacity:.38,depthWrite:false}),water=material(0x9ecbd9,.32,.04),cap=material(0xc8ab76,.36,.48);
 const round=(r1,r2,h,x,y,z,m,open=false)=>mesh(new T.CylinderGeometry(r1,r2,h,12,1,open),m,x,y,z,g,false);
 box(.43,.014,.26,0,.007,0,M.black,g,false);
 for(const bx of (meeting?[-.145,-.057]:[-.13])){
  round(.032,.032,.18,bx,.105,-.035,water);
  round(.036,.036,.185,bx,.107,-.035,glass);
  round(.016,.036,.041,bx,.220,-.035,glass);
  round(.016,.016,.028,bx,.249,-.035,cap);
  round(.0365,.0365,.042,bx,.112,-.035,M.navy2,true);
 }
 for(const gx of (meeting?[.046,.145]:[.015,.123])){
  round(.033,.027,.012,gx,.021,.022,glass);
  round(.038,.027,.087,gx,.068,.022,glass,true);
  round(.030,.027,.029,gx,.038,.022,water);
  const rim=mesh(new T.TorusGeometry(.038,.002,5,16),glass,gx,.112,.022,g,false);rim.rotation.x=Math.PI/2;
 }
 return g;
}
function deskAccessories(x,y,z,parent=world,rot=0){
 const g=group(x,y,z,parent),M=materials;g.rotation.y=rot;
 box(.22,.012,.16,0,.006,0,M.navy2,g,false);
 box(.19,.012,.14,0,.018,0,M.white,g,false);
 box(.14,.009,.007,.015,.029,-.025,M.black,g,false);
 box(.052,.025,.089,.16,.012,.015,M.gold,g,false);
 box(.043,.008,.075,.16,.028,.015,M.white,g,false);
 return g;
}
function premiumMainReception(grandStone,grandTop){
 const M=materials,z=22.40,front=21.78,trim=material(0xb59058,.33,.72),cream=photoStone(material(0xe4d9c9,.39,.04),'light'),body=group();
 // Broad central stone face, angled bronze wings, recessed plinth and thin light lines.
 box(4.96,.97,.94,0,.60,z,grandStone,body);box(5.08,.085,1.08,0,1.12,z,grandTop,body);
 box(3.82,.78,.045,0,.64,front+.10,cream,body,false);
 box(4.85,.13,.85,0,.095,z,M.black,body,false);
 for(const side of [-1,1]){
 const wing=box(.61,.86,.12,side*2.15,.61,front+.13,trim,body);wing.rotation.y=side*.16;
 pipe([side*1.85,.25,front+.068],[side*2.18,1.02,front+.068],.015,M.light,body);
 box(.028,.80,.028,side*2.43,.65,front+.065,M.gold,body,false);
 }
 for(const y of [.23,1.05])box(4.96,.027,.035,0,y,front+.056,M.light,body,false);
 const brand=ledMap((c,w,h)=>{c.clearRect(0,0,w,h);brandEmblem(c,w/2,h*.24,h*.17,'#89642f');c.textAlign='center';c.textBaseline='middle';c.fillStyle='#20272d';c.font='bold 112px Arial';c.fillText('BERGER GLOBAL EXPO',w/2,h*.61);c.font='600 40px Arial';c.fillText('THE WORLD MEETS HERE',w/2,h*.83);},2048,512);
 const logo=mesh(new T.PlaneGeometry(3.50,.70),new T.MeshBasicMaterial({map:brand,transparent:true,depthWrite:false,toneMapped:false}),0,.64,front+.071,body,false);logo.rotation.y=Math.PI;logo.userData.target={type:'service',id:'reception'};hitTargets.push(logo);
 const click=box(4.94,.96,.035,0,.63,front+.04,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),body,false);click.userData.target=logo.userData.target;hitTargets.push(click);
 for(const side of [-1,1]){
 const x=side*1.05;box(.33,.025,.22,x,1.18,z,M.black,body,false);box(.055,.20,.055,x,1.28,z+.04,M.black,body,false);box(.56,.34,.055,x,1.49,z+.05,M.black,body,false);
 box(.42,.015,.15,x,1.175,z-.24,M.grey,body,false);box(.13,.015,.18,x+side*.37,1.175,z-.22,M.white,body,false);
 const bouquet=atriumFlowers(side*2.07,1.165,z+.03,body);bouquet.scale.setScalar(1.70);
 }
 hospitalitySet(.37,1.163,z-.18,body);deskAccessories(-.36,1.163,z-.19,body,.08);
 contactShadow(0,z,5.45,1.48,body);
}
function lobby(snap){const M=materials;
 const entries=snap.entries;const grandStone=snap.grand?photoStone(material(0xb1a99a,.30,.12),'light'):M.wood,grandTop=snap.grand?photoStone(material(0xe4ded2,.27,.10),'light'):M.white;const rows=Math.ceil(entries.length/2),step=Math.min(5,19/Math.max(1,rows));
 if(snap.grand){
 // Continuous wall cladding, no individual booth panels, partitions or portal frames.
 for(const side of [-1,1]){box(.30,3.8,24.5,side*7.23,1.9,12.5,M.navy,world,false);box(.055,.055,24.4,side*7.055,3.72,12.5,M.gold,world,false);box(.035,.035,24.4,side*7.04,3.62,12.5,M.light,world,false);}
 // The main atrium is a directory of reception desks, never an exhibition hall.
 entries.forEach((entry,j)=>{
 const side=j%2===0?-1:1,z=2.4+Math.floor(j/2)*step,rot=side===-1?Math.PI/2:-Math.PI/2,g=group(0,0,0),w=Math.min(2.90,step*.86),back=side*7.065,desk=side*4.85;
 const target={type:'complex',id:entry.id};
 // Large section name on the wall itself, immediately behind its reception desk.
 receptionLettering(entry.name.toLocaleUpperCase(),w-.08,1.55,back,2.85,z,rot,g,target);navigationCue(back-side*.035,2.03,z,rot,g);
 box(.055,.035,w*.67,back-side*.015,2.13,z,M.gold,g,false);
 // The industry illustration is below the wall lettering and is independently clickable.
 box(.06,.91,w-.32,back-side*.06,1.52,z,M.black,g,false);sectorMedia(bridge.artwork?.(entry.id,true),w-.40,.83,back-side*.10,1.52,z,rot,g,target);
 for(const a of [-1,1])box(.065,3.55,.035,back-side*.07,1.85,z+a*(w+.07)/2,M.gold,g,false);
 // Open reception desk: white stone top, walnut front and subtle lighting.
 const deskStart=g.children.length;
 box(.86,1.02,w-.32,desk,.55,z,grandStone,g);box(.028,.76,w-.77,desk-side*.442,.57,z,M.wood,g,false);
 box(.96,.075,w-.20,desk,1.10,z,grandTop,g);
 // Angled satin-metal end caps give the desk a more sculptural profile.
 for(const a of [-1,1]){const cap=box(.85,.90,.13,desk,.56,z+a*(w-.38)/2,M.gold,g);cap.rotation.x=a*.09;}box(.035,.055,w-.44,desk-side*.45,.99,z,M.gold,g,false);
 box(.025,.035,w-.44,desk-side*.447,.18,z,M.light,g,false);box(.026,.030,w-.48,desk-side*.474,1.036,z,M.light,g,false);
 // Recessed plinth, chamfer-like edge strips and fine joinery on the open counter.
 box(.78,.11,w-.42,desk,.115,z,M.black,g,false);
 box(.028,.026,w-.20,desk-side*.493,1.135,z,M.gold,g,false);
 for(const dz of [-(w-.23)/2,(w-.23)/2])box(.91,.028,.025,desk,1.135,z+dz,M.gold,g,false);
 // Indirect accent beneath the wall inscription; no new partitions or pavilion walls.
 contactShadow(desk,z,1.45,w+.28,g);
 if(quality.value!=='low'){const ribs=[];for(let n=0;n<Math.floor((w-.85)/.065);n++)ribs.push([desk-side*.464,.57,z-(w-.85)/2+n*.065]);detailInstances(.015,.72,.018,ribs,M.gold,g);}

 const deskParts=g.children.slice(deskStart).filter(o=>o.isInstancedMesh||o.position.y>.06);const deskModel=group(desk,0,z,g);deskModel.rotation.y=rot;upgradeFurnishing('reception',deskModel,w-.20,1.14,.96,0,deskParts);
 receptionLettering('BERGER GLOBAL',w-.46,.47,desk-side*.477,.73,z,rot,g,target,'#f5e7cc');
 const click=box(.10,1.02,w-.22,desk-side*.47,.55,z,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),g,false);click.userData.target=target;hitTargets.push(click);
 const staffRot=rot+Math.PI,staff=person(side*5.65,z,staffRot,g,j%2?0x3c4656:0x263e50,{woman:j%2===1,style:j%2?'blazer':'suit',hair:j%2?(j%4===1?'bun':'bob'):(j%4===0?'sidepart':'crop')});staff.scale.multiplyScalar(.95);if(j%3===0&&quality.value!=='low'){seatReceptionStaff(staff,side,z,g);animated.push({type:'deskStaff',object:staff,base:staffRot,phase:j*1.93});}else{animated.push({type:'person',object:staff,base:staffRot,phase:j*1.93});professionalUpgrade(j%2?'consultant':'executive',staff,1.85,1.76,1.0,0,true);}
 // Reception desktop monitor, articulated support and keyboard.
 box(.24,.025,.31,desk,1.16,z+.51,M.metal,g,false);
 box(.045,.15,.05,desk,1.24,z+.51,M.metal,g,false);
 box(.055,.32,.49,desk,1.43,z+.51,M.metal,g);
 box(.006,.275,.445,desk-side*.031,1.43,z+.51,M.navy2,g,false);box(.008,.20,.39,desk+side*.031,1.45,z+.51,M.black,g,false);box(.010,.022,.10,desk-side*.034,1.34,z+.51,M.gold,g,false);
 box(.19,.012,.34,desk-side*.27,1.151,z+.51,M.black,g,false);const keys=[];for(let k=0;k<4;k++)for(let n=0;n<10;n++)keys.push([desk-side*.27+(k-1.5)*.032,1.161,z+.51+(n-4.5)*.028]);detailInstances(.023,.007,.021,keys,M.grey,g);const mouse=sphere(.043,desk-side*.27,1.168,z+.77,M.black,g);mouse.scale.set(.74,.38,1.15);box(.22,.012,.15,desk-side*.13,1.151,z-.63,M.white,g,false);if(j%2===0&&quality.value!=='low')atriumFlowers(desk,1.14,z-.76,g);if(j%3===1&&w>2.2){const drinks=hospitalitySet(desk,1.138,z-.46,g);drinks.rotation.y=rot;}if(j%3===2&&w>2.2)deskAccessories(desk,1.138,z-.35,g,rot);
 if(j%4===0||j%4===1){palmPlanter(side*6.52,z+1.00,g,1.0);if(quality.value!=='low'&&j%4===0){const upper=group(side*6.50,4.64,z+.90,g);palmPlanter(0,0,upper,.72);}}

 });
 }else entries.forEach((entry,j)=>{const side=j%2===0?-1:1,z=2.4+Math.floor(j/2)*step,x=side*5.72,w=Math.min(3.3,step*.86),rot=side===-1?Math.PI/2:-Math.PI/2,g=group(0,0,0);box(.12,3.5,w,x,1.75,z,M.navy,g);for(const dz of [-w/2,w/2])box(.34,3.7,.16,x-side*.1,1.85,z+dz,M.gold,g);box(.30,.20,w+.2,x-side*.08,3.65,z,M.gold,g);box(.06,.08,w,x-side*.25,3.35,z,M.light,g,false);sign(entry.name,(snap.grand?L('Комплекс ','Complex ','展区 '):L('Павильон ','Pavilion ','展馆 '))+String(entry.id+1).padStart(2,'0'),w-.13,1.20,x-side*.13,2.64,z,rot,g,{type:snap.grand?'complex':'portal',id:entry.id});const enter=sign(L('ВОЙТИ','ENTER','进入'),'BERGER GLOBAL EXPO',w-.32,.58,x-side*.14,1.04,z,rot,g,{type:snap.grand?'complex':'portal',id:entry.id},'light');const doors=[-1,1].map(a=>{const panel=box(.055,1.88,w*.43,x-side*.17,1.01,z+a*w*.22,M.glass,g,false);return {panel,start:panel.position.z,direction:a,distance:w*.49};});for(const hit of hitTargets){if(hit.userData.target?.id===entry.id&&hit.userData.target?.type===(snap.grand?'complex':'portal'))hit.userData.doors=doors;}enter.position.x-=side*.05;});
 if(snap.grand)premiumMainReception(grandStone,grandTop);else{box(4.4,1.05,.91,0,.58,22.03,grandStone);for(let n=0;n<36;n++)box(.026,.85,.025,-2.14+n*.122,.59,21.56,M.gold,world,false);box(4.55,.08,1.0,0,1.15,22.03,grandTop);box(4.0,.07,.03,0,.27,21.56,M.light,world,false);}
 if(snap.grand){grandMedia();for(const side of [-1,1]){const lounge=group(side*3.75,0,1.15);lounge.rotation.y=side*Math.PI/6;loungeChair(0,0,0,lounge);table(side*.83,.20,lounge);atriumFlowers(side*.83,.70,.20,lounge);plant(side*6.35,.72);}}else sign('BERGER GLOBAL EXPO',L('Международный выставочный центр','International exhibition centre','国际展览中心'),8.1,1.65,0,4.4,24.94,Math.PI);
 if(!snap.grand)sign(snap.title,L('Ресепшен · переговоры · VIP','Reception · meeting lounge · VIP','接待 · 洽谈 · VIP'),5.6,.68,0,2.6,24.93,Math.PI);
 if(!snap.grand)sign(L('РЕСЕПШЕН','RECEPTION','接待处'),L('Деловой запрос','Business enquiry','商务咨询'),2.8,.50,0,.76,21.55,Math.PI,world,{type:'service',id:'reception'});
 for(const side of [-1,1]){sofa(side*4.4,22.1,0);table(side*4.4,21.02,world,snap.grand);loungeChair(side*5.7,20.7,-side*Math.PI/2);plant(side*6.5,23.6);sign(side===-1?'MEETING LOUNGE':'VIP LOUNGE',L('Запросить встречу','Request a meeting','预约会谈'),2.25,.64,side*4.4,2.1,snap.grand?24.61:24.94,Math.PI,world,{type:'service',id:side===-1?'meeting':'vip'});const waiting=person(side*3.8,20.5,side*Math.PI/3,world,0x536575,{woman:side>0,style:'smart',hair:side>0?'waves':'sidepart'});if(snap.grand&&quality.value!=='low'){visitorActivity(waiting,side<0?'briefcase':'observe');animated.push({type:'activityGuest',object:waiting,base:waiting.rotation.y});}}
 if(snap.grand){atriumActivityGuests();for(const side of [-1,1])palmPlanter(side*3.50,23.85,world,1.25);if(quality.value!=='low'){for(const side of [-1,1]){const balcony=group(side*6.02,4.64,8.2+(side+1)*3.2);const guest=person(0,0,-side*Math.PI/2,balcony,side<0?0x354357:0x73695d,{woman:side>0});animated.push({type:'conversation',object:guest,base:-side*Math.PI/2,phase:side});professionalUpgrade(side<0?'executive':'consultant',guest,1.85,1.76,1,0,true);const second=person(0,2.1,-side*Math.PI/2,balcony,side<0?0xb7a18d:0x42546a,{woman:side<0,style:'blazer',hair:side<0?'ponytail':'crop'});visitorActivity(second,side<0?'phone':'documents');animateVisitorActivity(second,0);animated.push({type:'activityGuest',object:second,base:second.rotation.y});}}}const mainStaff=person(0,snap.grand?23.22:22.9,Math.PI,world,0x25394b,{woman:true,style:'blazer',hair:'bun'});if(snap.grand){professionalUpgrade('consultant',mainStaff,1.85,1.76,1,0,true);if(quality.value!=='low'){for(const side of [-1,1]){const p=person(side*3.25,10,0,world,side<0?0x34445b:0x797267);animated.push({type:'pavilionVisitor',object:p,x:side*3.25,z:10,span:3.1,phase:side<0?.8:3.2,yaw:0});professionalUpgrade(side<0?'executive':'consultant',p,1.85,1.76,1,0,true);}}}for(const side of [-1,1]){const p=person(side*3.05,19.5,Math.PI,world,side<0?0x34445b:0x626568);animated.push({type:'visitor',object:p,x:side*3.05,z:19.5,phase:side});if(snap.grand)professionalUpgrade(side<0?'executive':'consultant',p,1.85,1.76,1,0,true);}
}
function disposeScene(){const scanCredit=document.getElementById('expoScanCredit');if(scanCredit)scanCredit.hidden=true;disposeCinema();sceneEpoch++;for(const a of professionalInstances){a.mixer.stopAllAction();a.mixer.uncacheRoot(a.mixer.getRoot());}professionalInstances=[];professionalSceneCount=0;loadedFurnishings=0;carDemos.clear();if(!scene){modelSlots.clear();return;}for(const m of mirrors)m.dispose();mirrors=[];const ms=new Set(),gs=new Set();for(const slot of modelSlots.values()){if(slot.external){slot.root.remove(slot.external);freeModel(slot.external);}}scene.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material])ms.add(m);}if(o.shadow?.map)o.shadow.map.dispose();});for(const g of gs)g.dispose();for(const m of ms)if(!Object.values(materials).includes(m))m.dispose();for(const t of textures)t.dispose();textures=[];geometries.clear();modelSlots.clear();scene.clear();}
// Outdoor concept plaza. Uses the same bounded pedestrian path as the atrium.
let exterior=false,exteriorButton=null,entranceSensor=null;
// Use the actual walking pose, not camera orbit or a click, to detect visitors.
function tickEntranceSensor(p,dt){if(!entranceSensor)return;const a=entranceSensor,distance=Math.abs(p.z-a.z),near=Math.abs(p.x)<(a.open?2.45:2.1)&&distance<(a.open?3.9:3.1);a.open=viewMode==='walk'&&near;const target=a.open?1:0;const k=(!motion.checked||reduced())?1:1-Math.exp(-dt*7);a.amount+=(target-a.amount)*k;if(Math.abs(a.amount-target)<.005)a.amount=target;for(const d of a.doors)d.panel.position.x=d.start+d.direction*d.distance*a.amount;if(renderer)renderer.domElement.dataset.entranceDoorState=a.amount>.95?'open':a.amount<.05?'closed':a.open?'opening':'closing';}
function exteriorControls(s){
 if(!exteriorButton)return;
 exteriorButton.hidden=!active;
 const label=exterior?L('Войти в главный атриум','Enter grand atrium','进入中央大厅'):L('Внешняя территория EXPO','EXPO outdoor plaza','展览中心外广场');
 if(exteriorButton.textContent!==label)exteriorButton.textContent=label;
 exteriorButton.setAttribute('aria-pressed',String(exterior));
}
function setExterior(next){
 if(!active)return;
 document.getElementById('expoGrand').click();
 exterior=next;sceneKey='';stopWalk();pitch=0;viewMode='walk';view.value='walk';exteriorControls(bridge.snapshot());wake();
}
function outdoorPlaza(){
 const M=materials;
 scene.background=new T.Color(0xc9dfea);scene.fog=new T.Fog(0xc9dfea,42,110);
 const asphalt=material(0x42494d,.96,.02),paving=material(0xbfc4c1,.87,.02),grass=material(0x5d7454,.96),concrete=material(0xd2d0c8,.66),whiteLine=material(0xece9df,.8);
 const sun=new T.DirectionalLight(0xffefd4,2.4);sun.position.set(-15,22,6);sun.target.position.set(0,0,13);scene.add(sun,sun.target);sun.castShadow=quality.value!=='low';sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-22,right:22,top:25,bottom:-25,near:1,far:65});sun.shadow.normalBias=.035;
 scene.add(new T.HemisphereLight(0xe4f2ff,0xa9a48d,1.8));
 box(52,.16,48,0,-.12,12,grass,world,false);
 box(42,.06,8,0,-.025,-3,asphalt,world,false);
 box(5.2,.08,24,0,.005,12,paving,world,false);
 const joints=[];for(let z=1;z<23;z+=1.2)joints.push([0,.05,z]);detailInstances(5.15,.008,.018,joints,M.grey);const crossJoints=[];for(let z=1.6;z<22;z+=1.2)for(const x of [-1.3,0,1.3])crossJoints.push([x,.05,z]);detailInstances(.014,.007,1.18,crossJoints,M.grey);
 for(let x=-20;x<=20;x+=2.4)box(1.2,.007,.065,x,.018,-2.8,whiteLine,world,false);
 for(const side of [-1,1]){
  box(11,.06,18,side*9.5,-.015,10.5,asphalt,world,false);
  box(.14,.14,18,side*3.1,.07,10.5,concrete,world,false);
  for(let z=3;z<20;z+=3.1)box(4.4,.009,.045,side*8.6,.024,z,whiteLine,world,false);
  for(const z of [4.6,10.8,17]){
   const car=group(side*8.7,0,z);car.rotation.y=side*Math.PI/2;
   const paint=material(z>15?0x435769:z>8?0xb7bdbe:0x27323b,.29,.55);
   box(1.68,.56,3.8,0,.63,0,paint,car);
   box(1.44,.45,1.92,0,1.08,.12,M.navy2,car);
   box(1.48,.06,1.8,0,1.34,.12,paint,car);
   for(const a of [-1,1])for(const w of [-1.23,1.23]){const tyre=cyl(.34,.34,.19,a*.86,.35,w,M.rubber,car,16);tyre.rotation.z=Math.PI/2;const hub=cyl(.20,.20,.205,a*.86,.35,w,M.metal,car,16);hub.rotation.z=Math.PI/2;}
   for(const a of [-1,1])box(.40,.12,.04,a*.51,.75,-1.92,M.blueLight,car,false);
   professionalUpgrade('sedan',car,1.9,1.5,4.2);
  }
  for(const z of [4,11,18]){
   const tree=group(side*3.35,0,z);cyl(.075,.12,1.8,0,.9,0,M.wood,tree,10);
   const foliage=[material(0x456747,.94),material(0x597c4f,.91),material(0x75915b,.94)];for(let n=0;n<9;n++){const a=n*2.399,rad=n<3?.24:.48;const cx=Math.cos(a)*rad,cz=Math.sin(a)*rad,cy=2.05+(n%3)*.25;pipe([0,1.35,0],[cx,cy,cz],.025,M.wood,tree);const crown=sphere(.43+(n%3)*.05,cx,cy,cz,foliage[n%3],tree);crown.scale.set(.88,1.15,.84);}box(1.15,.13,1.15,0,.065,0,concrete,tree,false);box(.94,.025,.94,0,.14,0,M.wood,tree,false);
   pipe([side*5,0,z],[side*5,3.7,z],.05,M.metal);box(.6,.11,.25,side*4.8,3.7,z,M.light,world,false);
  }
  // Two architectural wings, visible from the approach and connected to the main entrance.
  box(10,5.4,8,side*11,2.7,25,concrete);
  for(let x=6.5;x<15.5;x+=1.4)box(1.12,3.6,.04,side*x,2.8,20.98,M.navy2,world,false);
  sign(side<0?'EXHIBITION WING A':'EXHIBITION WING B',L('Отраслевые павильоны','Industry pavilions','行业展馆'),5.1,.65,side*11,4.75,20.92,Math.PI,world,{type:'exteriorEntrance'});
 }
 // Landscaped approach with clear central pedestrian circulation.
 if(quality.value!=='low'){for(const side of [-1,1]){for(const z of [6.8,14.4,19.5])palmPlanter(side*3.55,z,world,1.15);const x=side*1.94,z=14;const p=person(x,z,0,world,side<0?0x34445b:0x797267);animated.push({type:'pavilionVisitor',object:p,x,z,span:3.1,phase:side<0?.8:3.2,yaw:0});professionalUpgrade(side<0?'executive':'consultant',p,1.85,1.76,1,0,true);}}
 // Main glazed facade and a sheltered entrance.
 box(13,7.2,5.2,0,3.6,25.9,M.navy);
 box(13.4,.25,5.4,0,7.28,25.8,M.gold);
 for(let x=-6;x<=6;x+=1.2){box(1.07,5.2,.05,x,3.05,23.27,M.glass,world,false);box(.08,5.4,.12,x-.58,3.0,23.2,M.metal,world,false);}
 box(6.6,.25,3.4,0,3.7,22.0,M.white);box(6.62,.075,.09,0,3.58,20.33,M.gold,world,false);for(let x=-2.6;x<=2.6;x+=1.3)box(.38,.025,.20,x,3.56,21.4,M.light,world,false);
 for(const x of [-3.1,3.1])box(.16,3.55,.16,x,1.78,20.5,M.metal);
 box(4.25,2.65,.10,0,1.32,23.12,M.black);
 const outsideDoors=[];for(const x of [-1.55,-.52,.52,1.55]){const leaf=group(x,0,23.02);box(.92,2.35,.04,0,1.22,0,M.glass,leaf,false);for(const dx of [-.46,.46])box(.04,2.38,.065,dx,1.22,0,M.metal,leaf);if(Math.abs(x)<1)outsideDoors.push({panel:leaf,axis:'x',start:x,direction:Math.sign(x),distance:1.02});}
 sign('BERGER GLOBAL EXPO',L('Международный выставочный центр','International exhibition centre','国际展览中心'),9.6,1.3,0,6.12,23.14,Math.PI);
 sign(L('ГЛАВНЫЙ ВХОД','MAIN ENTRANCE','主入口'),L('Нажмите, чтобы войти','Tap to enter','点击进入'),4.1,.78,0,2.98,22.93,Math.PI,world,{type:'exteriorEntrance'});
 const entry=box(4.2,2.6,.08,0,1.3,22.91,new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false}),world,false);entry.userData.target={type:'exteriorEntrance'};hitTargets.push(entry);for(const o of hitTargets)if(o.userData.target?.type==='exteriorEntrance')o.userData.doors=outsideDoors;
 entranceSensor={doors:outsideDoors,z:23.02,open:false,amount:0};
 for(const side of [-1,1])entranceWaterFeature(side*3.65,19,world);
}
function build(snap){transition=null;entranceSensor=null;delete renderer.domElement.dataset.entranceDoorState;disposeScene();scene=new T.Scene();scene.background=new T.Color(0xdce6eb);scene.environment=environment.texture;scene.fog=new T.Fog(0xdce6eb,25,55);world=new T.Group();scene.add(world);animated=[];hitTargets=[];if(exterior)outdoorPlaza();else {if(snap.grand)grandArchitecture();else if(snap.hall===1)autoArchitecture();else{architecture(snap.hall===-1);cinematicArchitecture(snap.hall===-1);}if(snap.hall===-1)lobby(snap);else {sign(snap.title,'BERGER GLOBAL EXPO',7.4,snap.hall===1?.60:1.5,0,snap.hall===1?5.95:3.55,24.94,Math.PI);for(let b=0;b<4;b++)(snap.hall===1?autoBooth:booth)(snap,b);if(snap.hall!==1)sectorDesign(snap);else {autoHeroScreen(snap);const end=group();box(4.0,1.0,.75,0,.53,23.2,materials.wood,end);box(4.12,.075,.85,0,1.07,23.2,photoStone(material(0xe4ded2,.27,.10),'light'),end);box(3.8,.04,.025,0,.20,22.80,materials.light,end,false);sign('BERGER GLOBAL EXPO',L('Деловой контакт','Business enquiry','商务咨询'),2.8,.37,0,.67,22.79,Math.PI,end,{type:'business',id:1});/* Central automotive branding is provided by autoHeroScreen. */const p=person(0,23.95,Math.PI,end,0x263e50);professionalUpgrade('consultant',p,1.85,1.76,1,0,true);}plant(-2.8,22.6);plant(2.8,22.6);pavilionVisitors();if(snap.hall===1)automotiveActivityGuests();}}
 sceneKey=[snap.hall,snap.complex,snap.language,quality.value,exterior,window.BergerExpoFitting?.revision()||0].join('/');renderer.domElement.dataset.layout=snap.hall===1&&!exterior?'premium-auto':exterior?'exterior':snap.grand?'atrium':'standard';renderer.domElement.dataset.characterModels='0';renderer.domElement.dataset.scannedPeople='0';if((snap.grand||snap.hall===1)&&!exterior)installExhibitionScans();renderer.domElement.dataset.furnishingModels='0';renderer.domElement.dataset.receptionModels='0';renderer.shadowMap.needsUpdate=true;applyRichMaterials();realisticAssets();loadLeather();
}
// Optional cinematic post-processing: high-quality profile, with direct WebGL fallback.
let fxModules=null,fxLoading=null,fx=null,fxFailed=false,fxSlow=0,fxLast=0,fxStarted=0;
function disposeCinema(){if(!fx)return;for(const p of fx.passes)p.dispose?.();fx.composer.dispose();fx=null;fxSlow=0;fxLast=0;fxStarted=0;}
function loadCinema(){
 if(fxModules||fxLoading||fxFailed)return;
 const root='https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/postprocessing/';
 fxLoading=Promise.all(['EffectComposer','RenderPass','SSAOPass','UnrealBloomPass','OutputPass'].map(n=>import(root+n+'.js'))).then(mods=>{fxModules=Object.assign({},...mods);wake();}).catch(e=>{fxFailed=true;console.warn('Optional cinematic effects unavailable:',e);}).finally(()=>fxLoading=null);
}
function sizeCinema(){if(!fx)return;const r=host.getBoundingClientRect();const ratio=Math.min(renderer.getPixelRatio(),1.15,1280/Math.max(1,r.width),900/Math.max(1,r.height));fx.composer.setPixelRatio(ratio);fx.composer.setSize(Math.max(1,r.width),Math.max(1,r.height));}
function renderCinema(dt,ts){
 // Render the same native-resolution image in all quality modes. The previous
 // reduced-resolution composer, SSAO and bloom altered sharpness and exposure.
 const wanted=false;
 if(!wanted){disposeCinema();renderer.toneMappingExposure=1;renderer.domElement.dataset.postfx='direct';renderer.render(scene,camera);return;}
 if(!fxModules){loadCinema();renderer.domElement.dataset.postfx='loading';renderer.render(scene,camera);return;}
 try{
 if(!fx){const {EffectComposer,RenderPass,SSAOPass,UnrealBloomPass,OutputPass}=fxModules;const composer=new EffectComposer(renderer);const passes=[];fx={composer,passes,ao:null,bloom:null};const add=p=>{passes.push(p);composer.addPass(p);return p;};
 add(new RenderPass(scene,camera));const ao=add(new SSAOPass(scene,camera,512,512,16));ao.kernelRadius=3;ao.minDistance=.0015;ao.maxDistance=.045;fx.ao=ao;
 fx.bloom=add(new UnrealBloomPass(new T.Vector2(512,512),.16,.45,1.05));add(new OutputPass());sizeCinema();fxStarted=ts;fxLast=ts;}
 // If the device struggles, turn off the expensive extra pass, then bloom.
 const elapsed=ts-fxLast;fxLast=ts;if(ts-fxStarted>1800){fxSlow=elapsed>85?fxSlow+1:Math.max(0,fxSlow-2);if(fxSlow>24&&fx.ao.enabled){fx.ao.enabled=false;fxSlow=0;}else if(fxSlow>24&&fx.bloom.enabled){fx.bloom.enabled=false;fxSlow=0;}}
 renderer.toneMappingExposure=.87;fx.composer.render(dt);renderer.domElement.dataset.postfx=fx.ao.enabled?'bloom-ssao':fx.bloom.enabled?'bloom':'color';
 }catch(e){console.warn('Optional cinematic effects bypassed:',e);disposeCinema();fxFailed=true;renderer.setRenderTarget(null);renderer.toneMappingExposure=1;renderer.domElement.dataset.postfx='direct';renderer.render(scene,camera);}
}
let lastViewport='',adaptiveStep=0,perfLast=0,perfSamples=0,perfElapsed=0,perfGood=0,lastShadowRefresh=0;
function qualityPixelRatio(w,h){const cap=quality.value==='high'?2:quality.value==='low'?1:1.35,mobile=matchMedia('(pointer:coarse)').matches,budget=(mobile?1350000:2400000)*[1,.76,.55,.42][adaptiveStep];return Math.max(.60,Math.min(window.devicePixelRatio||1,cap,Math.sqrt(budget/Math.max(1,w*h))));}
function tunePerformance(ts){if(perfLast&&ts-perfLast<1500){perfElapsed+=ts-perfLast;perfSamples++;}perfLast=ts;if(perfElapsed<2200||perfSamples<3)return;const fps=1000*perfSamples/perfElapsed;perfSamples=0;perfElapsed=0;let next=adaptiveStep;if(fps<26){next=Math.min(3,adaptiveStep+1);perfGood=0;}else if(fps>48){if(++perfGood>=4){next=Math.max(0,adaptiveStep-1);perfGood=0;}}else perfGood=0;if(next!==adaptiveStep){adaptiveStep=next;needsResize=true;for(const m of mirrors)m.visible=adaptiveStep<2;}renderer.domElement.dataset.renderFps=String(Math.round(fps));renderer.domElement.dataset.performanceTier=String(adaptiveStep);}
function resize(){if(!renderer||!active)return;const canvas=renderer.domElement,r=canvas.getBoundingClientRect();if(r.width<1||r.height<1)return;const w=Math.max(1,Math.round(r.width)),h=Math.max(1,Math.round(r.height)),dpr=qualityPixelRatio(w,h),key=[w,h,dpr].join('/');if(key!==lastViewport){renderer.setPixelRatio(dpr);renderer.setSize(w,h,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();lastViewport=key;renderer.domElement.dataset.viewport=key;renderer.domElement.dataset.viewportAspect=String(camera.aspect);sizeCinema();}needsResize=false;}
function invalidateViewport(){needsResize=true;wake();requestAnimationFrame(()=>{needsResize=true;wake();});}
function draw(ts){try{drawScene(ts);}catch(e){console.warn('EXPO scene fallback',e);failed=true;disable(true);}}
// Walkable floor is kept clear of counters, display plinths, glass and walls.
function walkAllowed(h,x,z){if(!Number.isFinite(x)||!Number.isFinite(z)||Math.abs(x)>2.2||z<.85||z>24.15)return false;if(h===-1&&z>21.13)return false;return true;}
function advanceWalk(h,p,forward,turn,dt,strafe=0){const d=Math.min(.05,Math.max(0,dt)),yaw=Math.atan2(Math.sin(p.yaw+turn*d),Math.cos(p.yaw+turn*d));const dx=(Math.sin(yaw)*forward-Math.cos(yaw)*strafe)*d,dz=(Math.cos(yaw)*forward+Math.sin(yaw)*strafe)*d;let x=p.x,z=p.z;if(walkAllowed(h,x+dx,z))x+=dx;if(walkAllowed(h,x,z+dz))z+=dz;return {x,z,yaw};}
function approachPose(b){return {x:b%2===0?-2.02:2.02,z:(b<2?7:17)-.25,yaw:b%2===0?-Math.PI/2:Math.PI/2};}
function syncWalk(p){bridge.guidePose(p);lastBridgePose={x:p.x,z:p.z,yaw:p.yaw};}
function stopWalk(){walkVelocity=strafeVelocity=turnVelocity=0;walkPose=null;lastBridgePose=null;}
function guidePose(t){const progress=Math.min(1,Math.max(0,t/34));const z=1.6+19.4*progress;const yaw=.65*Math.sin(progress*Math.PI*4);return {x:0,z,yaw,done:progress===1};}
function drawScene(ts){frame=0;if(!active||!visible||document.hidden)return;tunePerformance(ts);let dt=Math.min(.10,(ts-last)/1000||.016);last=ts;const s=bridge.snapshot();if(exterior&&!s.grand)exterior=false;const key=[s.hall,s.complex,s.language,quality.value,exterior,window.BergerExpoFitting?.revision()||0].join('/');if(key!==sceneKey){const old=sceneKey;build(s);for(const m of mirrors)m.visible=adaptiveStep<2;stopWalk();pitch=0;viewMode='walk';view.value='walk';camera.position.set(s.pose.x,1.67,s.pose.z);camera.lookAt(s.pose.x+Math.sin(s.pose.yaw)*8,1.67,s.pose.z+Math.cos(s.pose.yaw)*8);if(motion.checked&&!reduced())host.animate([{opacity:old ? .45 : .2},{opacity:1}],{duration:old?480:650,easing:'ease-out'});}
 const viewport=renderer.domElement.getBoundingClientRect();if(needsResize||Math.abs(camera.aspect-viewport.width/Math.max(1,viewport.height))>.002||Math.abs(renderer.domElement.width-Math.round(viewport.width)*renderer.getPixelRatio())>2||Math.abs(renderer.domElement.height-Math.round(viewport.height)*renderer.getPixelRatio())>2)resize();if(transition){const u=Math.min(1,(ts-transition.start)/420),k=u*u*(3-2*u);for(const d of transition.doors){const axis=d.axis||'z',from=d.from??d.start;d.panel.position[axis]=from+(d.start+d.direction*d.distance-from)*k;}if(u>=1){const next=transition.go;transition=null;next();}}
 // Frame-rate-independent movement with acceleration and continuous turning.
 if(viewMode==='walk'){const f=(keys.has('forward')?1:0)-(keys.has('back')?1:0)+(joystick.id!==null?-joystick.y:0),side=(keys.has('strafeRight')?1:0)-(keys.has('strafeLeft')?1:0)+(joystick.id!==null?joystick.x:0),r=(keys.has('left')?1:0)-(keys.has('right')?1:0);const norm=Math.max(1,Math.hypot(f,side)),speed=keys.has('fast')?2.8:1.65,desired=f/norm*speed,desiredStrafe=side/norm*speed,desiredTurn=r*1.75;
 if(!walkPose||!lastBridgePose&&(Math.abs(walkVelocity)+Math.abs(strafeVelocity)+Math.abs(turnVelocity)<.015))walkPose={x:s.pose.x,z:s.pose.z,yaw:s.pose.yaw};if(lastBridgePose&&(Math.abs(s.pose.x-lastBridgePose.x)>.06||Math.abs(s.pose.z-lastBridgePose.z)>.06||Math.abs(Math.atan2(Math.sin(s.pose.yaw-lastBridgePose.yaw),Math.cos(s.pose.yaw-lastBridgePose.yaw)))>.03)){walkPose={x:s.pose.x,z:s.pose.z,yaw:s.pose.yaw};lastBridgePose=null;}
 const k=1-Math.exp(-dt*13);walkVelocity+=(desired-walkVelocity)*k;strafeVelocity+=(desiredStrafe-strafeVelocity)*k;turnVelocity+=(desiredTurn-turnVelocity)*k;
 if(Math.abs(walkVelocity)+Math.abs(strafeVelocity)+Math.abs(turnVelocity)>.015){walkPose=advanceWalk(s.hall,walkPose,walkVelocity,turnVelocity,dt,strafeVelocity);if(ts-lastSync>55){syncWalk(walkPose);lastSync=ts;}}else if(lastBridgePose){syncWalk(walkPose);lastBridgePose=null;walkPose=null;walkVelocity=strafeVelocity=turnVelocity=0;}
 }else stopWalk();
 if(!transition&&sceneKey===key)tickEntranceSensor(walkPose||s.pose,dt);
 if(motion.checked&&!reduced()){for(const a of animated){let visibleExhibit=true;for(let p=a.object;p;p=p.parent)if(!p.visible){visibleExhibit=false;break;}if(!visibleExhibit||a.object?.userData.scan)continue;if(a.object)animatePersonFace(a.object,ts*.001,a.type==='deskStaff');if(a.type==='deskStaff'){const p=a.object.userData.gait,t=ts*.001+a.phase;for(let i=0;i<2;i++){p.arms[i].rotation.x=1.22+.035*Math.sin(t*7+i*1.5);p.elbows[i].rotation.x=.64+.055*Math.sin(t*9+i*2);}}else if(a.type==='activityGuest'){animateVisitorActivity(a.object,ts*.001);}else if(a.type==='screen'){a.object.material.map=a.slides[Math.floor(ts/4200+a.phase)%a.slides.length];}else if(a.type==='rotor')a.object.rotation.z+=dt*.32;else if(a.type==='person'){const t=ts*.001+(a.phase??a.object.userData.personPhase??0);a.object.rotation.y=a.base+Math.sin(t*.65)*.055;const pose=a.object.userData.gait;if(pose&&quality.value!=='low'){pose.arms[0].rotation.x=-.06-.10*Math.max(0,Math.sin(t*1.2));if(pose.elbows)pose.elbows[0].rotation.x=-.12-.20*Math.max(0,Math.sin(t*.9));}}else if(a.type==='conversation'){a.object.rotation.y=a.base+Math.sin(ts*.0009+a.phase)*.12;const arms=a.object.userData.gait?.arms;if(arms){arms[0].rotation.x=-.08-.32*Math.max(0,Math.sin(ts*.0016+a.phase));arms[1].rotation.z=.04*Math.sin(ts*.0011+a.phase);}}else if(a.type==='entranceJet'){const k=.85+.15*Math.sin(ts*.003+a.phase);a.object.scale.y=k;a.object.position.y=.27+a.base*k/2;}else if(a.type==='wayfinding'){a.object.position.y=a.base+.025*Math.sin(ts*.0018+a.phase);a.object.material.opacity=.75+.20*Math.sin(ts*.0013+a.phase);}else if(a.type==='mediaPulse'){const v=(ts*.00018)%1;a.object.position.x=-4.5+9*v;a.object.scale.setScalar(.75+v*1.1);a.object.material.opacity=.35*Math.sin(v*Math.PI);}else if(a.type==='lightWash'){a.material.opacity=.83+.12*Math.sin(ts*.00055);}else if(a.type==='robotCycle'){const t=ts*.0006,k=Math.sin(t),v=Math.cos(t);a.object.rotation.y=k*.55;a.shoulder.rotation.x=-.30+.24*v;a.elbow.rotation.x=-.50+.32*Math.sin(t+.8);a.wrist.rotation.x=.20*Math.sin(t-.5);const grip=.025+.032*(1+Math.sin(t*2))/2;a.jaws[0].position.x=-grip-.04;a.jaws[1].position.x=grip+.04;a.indicator.emissiveIntensity=.9+.45*(1+v);}else if(a.type==='agvCycle'){a.object.position.z=.25*Math.sin(ts*.00065);}else if(a.type==='conveyorParcel'){a.object.position.z=-.85+1.70*((ts*.00012+a.phase)%1);}else if(a.type==='pavilionVisitor'){const clock=ts*.00044+a.phase,velocity=Math.cos(clock),z=a.z+Math.sin(clock)*a.span;a.object.position.z=z;const facing=velocity>0?Math.PI:0;const delta=Math.atan2(Math.sin(facing-a.yaw),Math.cos(facing-a.yaw));a.yaw+=delta*(1-Math.exp(-dt*5));a.object.rotation.y=a.yaw;gait(a.object,ts*.0044+a.phase,Math.abs(velocity)*.32);}else if(a.type==='visitor'){const v=Math.sin(ts*.00035+a.phase),speed=Math.cos(ts*.00035+a.phase);a.object.position.z=a.z+v*1.1;a.object.rotation.y=speed>0?Math.PI:0;gait(a.object,ts*.004+a.phase,Math.abs(speed)*.27);}else a.object.rotation.y=Math.sin(ts*.00036)*.26;}}
 professionalTick(dt);for(const a of carDemos.values()){const ease=motion.checked&&!reduced()?1-Math.exp(-dt*5):1;for(const d of a.doors)d.pivot.rotation.y+=(d.side*(a.open?1.02:0)-d.pivot.rotation.y)*ease;a.lights.emissiveIntensity=a.lit?2.1:0;a.rear.emissiveIntensity=a.lit?1:0;}
 carDemoControls(s);businessControls(s);exteriorControls(s);
 let target,look;
 if(viewMode==='guide'){guideClock+=dt;const pose=guidePose(guideClock);target=new T.Vector3(pose.x,1.67,pose.z);look=new T.Vector3(pose.x+Math.sin(pose.yaw)*8,1.70,pose.z+Math.cos(pose.yaw)*8);if(ts-guideLastUpdate>100||pose.done){bridge.guidePose(pose);guideLastUpdate=ts;}if(pose.done){viewMode='walk';view.value='walk';}}
 else if(viewMode==='overview'){target=new T.Vector3(0,exterior?12:s.hall===-1?6.6:4.8,1.0);look=new T.Vector3(0,exterior?2.8:.7,17);}
 else if(viewMode==='presentation'&&s.booth>=0){const p=approachPose(s.booth);if(s.hall===1){const side=s.booth%2===0?-1:1,z=s.booth<2?7:17;target=new T.Vector3(side*.85,1.70,z-2.0);look=new T.Vector3(side*4.85,1.23,z);}else{target=new T.Vector3(p.x,1.67,p.z);look=new T.Vector3(s.booth%2===0?-5:5,1.32,(s.booth<2?7:17)-.30);}}
 else {const p=walkPose||s.pose;const movement=Math.hypot(walkVelocity,strafeVelocity);audioWalk(movement);walkTick+=dt*movement*7.2;const bob=motion.checked&&!reduced()?Math.sin(walkTick)*Math.min(.024,movement*.012):0;target=new T.Vector3(p.x,1.67+bob,p.z);look=new T.Vector3(target.x+Math.sin(p.yaw)*Math.cos(pitch)*8,target.y+Math.sin(pitch)*8,target.z+Math.cos(p.yaw)*Math.cos(pitch)*8);}
 camera.position.lerp(target,reduced()?1:1-Math.exp(-dt*12));if(camera.position.distanceTo(target)>10)camera.position.copy(target);const q=new T.Quaternion(),m=new T.Matrix4();m.lookAt(camera.position,look,camera.up);q.setFromRotationMatrix(m);camera.quaternion.slerp(q,reduced()?1:1-Math.exp(-dt*15));const fov=63/(s.pose.zoom||1);if(Math.abs(camera.fov-fov)>.1){camera.fov=fov;camera.updateProjectionMatrix();}
 // Static architecture shadows are cached; moving doors and exhibits refresh at a controlled rate.
 if(ts-lastShadowRefresh>350&&(transition||entranceSensor&&Math.abs(entranceSensor.amount-(entranceSensor.open?1:0))>.005||carDemos.size>0)){renderer.shadowMap.needsUpdate=true;lastShadowRefresh=ts;}
 renderCinema(dt,ts);
 // Read-only browser-test coordinates of real projected wall lettering, never synthetic clicks.
 if(new URLSearchParams(location.search).get('expo-test')==='1'){
 const a=hitTargets.find(o=>o.userData.target?.type==='complex'&&o.userData.target.id===0&&o.geometry?.type==='PlaneGeometry'&&o.position.y>2);
 if(a){const p=a.getWorldPosition(new T.Vector3()).project(camera);renderer.domElement.dataset.testWallPoint=JSON.stringify({x:(p.x+1)/2,y:(1-p.y)/2,z:p.z});}else delete renderer.domElement.dataset.testWallPoint;
 const exit=hitTargets.find(o=>o.userData.target?.type==='exitToPlaza'&&o.geometry?.type==='BoxGeometry');if(exit){const p=exit.getWorldPosition(new T.Vector3()).project(camera);renderer.domElement.dataset.testExitPoint=JSON.stringify({x:(p.x+1)/2,y:(1-p.y)/2,z:p.z});}else delete renderer.domElement.dataset.testExitPoint;
 }
 if(!frame)frame=requestAnimationFrame(draw);
}
function wake(){if(active&&visible&&!document.hidden&&!frame){last=performance.now();frame=requestAnimationFrame(draw);}}
function pick(e){const r=renderer.domElement.getBoundingClientRect(),mouse=new T.Vector2((e.clientX-r.left)/r.width*2-1,-((e.clientY-r.top)/r.height)*2+1);const ray=new T.Raycaster();ray.setFromCamera(mouse,camera);const hit=ray.intersectObjects(hitTargets,false)[0];if(!hit||transition)return;const a=hit.object.userData.target;if(a.type==='exitToPlaza'||a.type==='exteriorEntrance'){const go=()=>setExterior(a.type==='exitToPlaza');if(motion.checked&&!reduced()&&hit.object.userData.doors)transition={start:performance.now(),doors:hit.object.userData.doors.map(d=>({...d,from:d.panel.position[d.axis||'z']})),go};else go();}else if(a.type==='complex'||a.type==='portal'){viewMode='walk';view.value='walk';const go=()=>a.type==='complex'?bridge.complex(a.id):bridge.enter(a.id);if(motion.checked&&!reduced()&&hit.object.userData.doors){transition={start:performance.now(),doors:hit.object.userData.doors,go};}else go();}else if(a.type==='booth'||a.type==='business'){bridge.select(a.id);syncWalk(approachPose(a.id));stopWalk();viewMode='presentation';view.value='presentation';if(a.type==='business'){businessControls(bridge.snapshot());const request=document.querySelector('#expoHudActions [data-scene-action="request"]');if(request&&!request.hidden)request.click();else{businessPanel?.scrollIntoView({block:'nearest'});businessButtons[0]?.focus({preventScroll:true});}}}else bridge.service(a.id);}
function bindCanvas(c){c.tabIndex=0;c.setAttribute('aria-label','Interactive WebGL exhibition');c.addEventListener('pointerdown',e=>{c.focus({preventScroll:true});pointer={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};c.setPointerCapture(e.pointerId);});c.addEventListener('pointermove',e=>{if(!pointer||pointer.id!==e.pointerId)return;const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;pointer.x=e.clientX;pointer.y=e.clientY;if(Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)>5){viewMode='walk';view.value='walk';pitch=Math.max(-.65,Math.min(.65,pitch-dy*.004));const p=walkPose||bridge.snapshot().pose;walkPose={x:p.x,z:p.z,yaw:Math.atan2(Math.sin(p.yaw-dx*.004),Math.cos(p.yaw-dx*.004))};syncWalk(walkPose);wake();}});c.addEventListener('pointerup',e=>{if(pointer&&Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)<6)pick(e);pointer=null;});c.addEventListener('pointercancel',()=>pointer=null);c.addEventListener('lostpointercapture',()=>pointer=null);
 const map={ArrowUp:'forward',ArrowDown:'back',ArrowLeft:'left',ArrowRight:'right',KeyW:'forward',KeyS:'back',KeyA:'strafeLeft',KeyD:'strafeRight',KeyQ:'left',KeyE:'right',ShiftLeft:'fast',ShiftRight:'fast'};const keyAction=e=>map[e.code]||map[e.key];
 c.addEventListener('keydown',e=>{const k=keyAction(e);if(k){e.preventDefault();viewMode='walk';view.value='walk';keys.add(k);wake();}});c.addEventListener('keyup',e=>keys.delete(keyAction(e)));c.addEventListener('blur',()=>keys.clear());c.addEventListener('webglcontextlost',e=>{e.preventDefault();failed=true;disable(true);});
}
async function enable(){if(loading||active)return;const ticket=++generation;loading=true;failed=false;setStatus('loading');try{if(!T){T=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js');try{({Reflector}=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/objects/Reflector.js'));}catch(e){console.warn('EXPO optional reflections unavailable',e);}try{const {RectAreaLightUniformsLib}=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/lights/RectAreaLightUniformsLib.js');RectAreaLightUniformsLib.init();areaLightingReady=true;}catch(e){console.warn('EXPO optional area lighting unavailable',e);}}if(ticket!==generation||mode.value!=='webgl')return;if(!renderer){renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false});renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=T.PCFSoftShadowMap;camera=new T.PerspectiveCamera(63,1,.08,90);camera.position.set(0,1.67,1.6);host.append(renderer.domElement);bindCanvas(renderer.domElement);initMaterials();if('ResizeObserver'in window){resizeObserver=new ResizeObserver(invalidateViewport);resizeObserver.observe(host);resizeObserver.observe(host.parentElement);}window.addEventListener('resize',invalidateViewport,{passive:true});window.visualViewport?.addEventListener('resize',invalidateViewport,{passive:true});document.addEventListener('fullscreenchange',invalidateViewport);document.addEventListener('expo-viewport-change',invalidateViewport);}
 active=true;host.hidden=false;fallback.hidden=true;mode.value='webgl';view.disabled=false;quality.disabled=false;motion.disabled=false;needsResize=true;sceneKey='';setStatus('ready');bridge.refresh();wake();
 }catch(e){console.warn('EXPO WebGL fallback',e);failed=true;disable(true);}finally{loading=false;}}
function disable(error=false){disposeCinema();exterior=false;if(exteriorButton)exteriorButton.hidden=true;stopWalk();viewMode='walk';view.value='walk';generation++;transition=null;active=false;joystick={x:0,y:0,id:null};keys.clear();if(frame)cancelAnimationFrame(frame);frame=0;host.hidden=true;fallback.hidden=false;mode.value='standard';view.disabled=true;quality.disabled=true;motion.disabled=true;setStatus(error?'error':'standard');bridge.refresh();bridge.redraw();}
function startAudio(){if(audio)return;try{
 const A=window.AudioContext||window.webkitAudioContext;if(!A)throw Error('audio');const ctx=new A(),rand=seeded(123);
 const buf=ctx.createBuffer(2,ctx.sampleRate*5,ctx.sampleRate);
 for(let c=0;c<2;c++){let v=0;const d=buf.getChannelData(c);for(let i=0;i<d.length;i++){v=(v+(rand()*2-1)*.025)/1.025;const t=i/ctx.sampleRate,phase=2*Math.PI*t/5;const murmur=(Math.sin(phase*3+c*.7)*.18+Math.sin(phase*7+c*1.1)*.10+Math.sin(phase*11)*.06);d[i]=v*2.0*(.85+.15*Math.sin(phase+c*.8)+murmur);}}
 const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain(),reverb=ctx.createConvolver(),wet=ctx.createGain(),dry=ctx.createGain();
 const ir=ctx.createBuffer(2,Math.floor(ctx.sampleRate*1.35),ctx.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=(rand()*2-1)*Math.pow(1-i/d.length,3.2);}
 reverb.buffer=ir;source.buffer=buf;source.loop=true;filter.type='lowpass';filter.frequency.value=480;gain.gain.value=.028;dry.gain.value=.7;wet.gain.value=.3;source.connect(filter).connect(gain);gain.connect(dry).connect(ctx.destination);gain.connect(reverb).connect(wet).connect(ctx.destination);source.start();ctx.resume();audio={ctx,source,gain,wet,dry,room:reverb,lastStep:0,rand};
 }catch(e){sound.checked=false;}}
// Quiet synthetic footsteps and distant crowd-like ambience, no recorded voices.
function audioWalk(speed){
 if(!audio||audio.ctx.state!=='running'||quality.value==='low'||!motion.checked||reduced()||speed<.35)return;
 const {ctx,room,rand}=audio,t=ctx.currentTime,interval=Math.max(.31,.66-speed*.12);
 if(t-audio.lastStep<interval)return;audio.lastStep=t;
 const b=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.095),ctx.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++){const u=i/d.length;d[i]=((rand()*2-1)*.5+Math.sin(i/ctx.sampleRate*2*Math.PI*92)*.5)*Math.exp(-u*8);}
 const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();source.buffer=b;filter.type='lowpass';filter.frequency.value=650;gain.gain.value=.028;source.connect(filter).connect(gain);gain.connect(ctx.destination);gain.connect(room);source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};source.start();
}
function stopAudio(){if(audio){audio.source.stop();audio.ctx.close();audio=null;}}
function modelNote(msg){const o=document.getElementById('expoModelStatus');if(o)o.textContent=msg;}
function freeModel(o){const gs=new Set(),ms=new Set(),ts=new Set();o.traverse(n=>{if(n.geometry)gs.add(n.geometry);for(const m of (Array.isArray(n.material)?n.material:n.material?[n.material]:[])){ms.add(m);for(const v of Object.values(m))if(v?.isTexture)ts.add(v);}});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());ts.forEach(t=>t.dispose());}
function validateGLB(buffer){if(buffer.byteLength<20||buffer.byteLength>maxModelBytes)throw Error('size');const v=new DataView(buffer);if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==buffer.byteLength)throw Error('GLB format');const len=v.getUint32(12,true);if(len>buffer.byteLength-20||v.getUint32(16,true)!==0x4e4f534a)throw Error('JSON chunk');const json=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,len)).trim());if([...(json.buffers||[]),...(json.images||[])].some(x=>x.uri&&!x.uri.startsWith('data:')))throw Error('external references');if((json.nodes||[]).length>1000||(json.meshes||[]).length>250||(json.accessors||[]).reduce((n,a)=>n+(a.count||0),0)>4000000)throw Error('complexity');return json;}
async function loadLocalModel(key,record){const slot=modelSlots.get(key),epoch=sceneEpoch;if(!slot||!record||!active)return;try{validateGLB(record.buffer);if(!GLTFLoader)({GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/loaders/GLTFLoader.js'));const gltf=await new Promise((ok,no)=>new GLTFLoader().parse(record.buffer,'',ok,no));if(epoch!==sceneEpoch||modelSlots.get(key)!==slot||localModels.get(key)!==record){freeModel(gltf.scene);return;}const o=gltf.scene;const bounds=new T.Box3().setFromObject(o),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());if(!Number.isFinite(size.length())||size.length()<.001){freeModel(o);throw Error('empty model');}const hero=key==='1-1';const scale=Math.min((hero?2.45:1.85)/Math.max(.001,size.x),(hero?1.85:2.3)/Math.max(.001,size.y),(hero?4.45:2.55)/Math.max(.001,size.z));o.scale.multiplyScalar(scale);o.position.set(-center.x*scale,.21-bounds.min.y*scale,-center.z*scale);o.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true;}});if(slot.external){slot.root.remove(slot.external);freeModel(slot.external);}slot.procedural.forEach(n=>n.visible=false);slot.external=o;slot.root.add(o);modelNote(L('Модель открыта локально: ','Local model preview: ','本地模型预览：')+record.name);wake();}catch(e){if(epoch===sceneEpoch&&localModels.get(key)===record)modelNote(L('Не удалось открыть GLB. Используйте самодостаточную модель без внешних файлов.','Unable to open GLB. Use a self-contained model without external assets.','无法打开GLB，请使用无外部资源的独立模型。'));}}
function bindModelControls(){const file=document.getElementById('expoModelFile'),clear=document.getElementById('expoModelClear');if(!file||!clear)return;file.onchange=async()=>{const f=file.files?.[0],s=bridge.snapshot();file.value='';if(!f||s.hall<0||s.booth<0||!active){modelNote(L('Сначала выберите стенд в режиме WebGL.','Select a booth in WebGL mode first.','请先在WebGL模式选择展位。'));return;}const token=++modelEpoch,key=s.hall+'-'+s.booth;try{if(f.size>maxModelBytes)throw Error('size');const buffer=await f.arrayBuffer();validateGLB(buffer);if(token!==modelEpoch)return;const record={buffer,name:f.name};if(!localModels.has(key)&&localModels.size>=4){modelNote(L('Можно хранить до четырёх моделей в текущей вкладке. Удалите одну перед загрузкой новой.','Up to four previews per tab. Remove one before loading another.','当前标签页最多保存四个预览，请先移除一个。'));return;}localModels.set(key,record);await loadLocalModel(key,record);}catch(e){modelNote(L('Нужен корректный GLB 2.0 до 12 МБ, без внешних файлов.','A valid self-contained GLB 2.0 up to 12 MB is required.','需要不超过12MB的独立GLB 2.0文件。'));}};clear.onclick=()=>{const s=bridge.snapshot(),key=s.hall+'-'+s.booth,slot=modelSlots.get(key);modelEpoch++;localModels.delete(key);if(slot){if(slot.external){slot.root.remove(slot.external);freeModel(slot.external);slot.external=null;}slot.procedural.forEach(n=>n.visible=true);}modelNote(L('Возвращён демонстрационный экспонат.','Concept exhibit restored.','已恢复概念展品。'));};}
function installJoystick(){const joy=document.getElementById('expoJoystick'),thumb=joy?.querySelector('span');if(!joy||!thumb)return;const reset=()=>{joystick={x:0,y:0,id:null};thumb.style.transform='translate(-50%,-50%)';};const update=e=>{const r=joy.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/(r.width*.34),dy=(e.clientY-r.top-r.height/2)/(r.height*.34),d=Math.max(1,Math.hypot(dx,dy));joystick.x=dx/d;joystick.y=dy/d;thumb.style.transform='translate(calc(-50% + '+(joystick.x*r.width*.28)+'px),calc(-50% + '+(joystick.y*r.height*.28)+'px))';};joy.addEventListener('pointerdown',e=>{if(!active)return;e.preventDefault();joystick.id=e.pointerId;joy.setPointerCapture(e.pointerId);viewMode='walk';view.value='walk';update(e);wake();});joy.addEventListener('pointermove',e=>{if(e.pointerId===joystick.id)update(e);});for(const event of ['pointerup','pointercancel','lostpointercapture'])joy.addEventListener(event,reset);window.addEventListener('blur',reset);}
if(bridge&&host){const help=document.createElement('p');help.className='immersive-status';help.id='expoGameHelp';status.after(help);exteriorButton=document.createElement('button');exteriorButton.id='expoExterior';exteriorButton.type='button';exteriorButton.className='btn secondary';exteriorButton.hidden=true;exteriorButton.onclick=()=>setExterior(!exterior);help.after(exteriorButton);installBusinessControls(help);carDoorButton=document.createElement('button');carLightButton=document.createElement('button');for(const button of [carDoorButton,carLightButton]){button.type='button';button.className='btn secondary';button.hidden=true;help.after(button);}carDoorButton.id='expoCarDoors';carLightButton.id='expoCarLights';carAssetButton=document.createElement('button');carAssetButton.type='button';carAssetButton.className='btn secondary';carAssetButton.id='expoCarAsset';carAssetButton.hidden=true;help.after(carAssetButton);carScanButton=document.createElement('button');carScanButton.id='expoCarScan';carScanButton.type='button';carScanButton.className='btn secondary';carScanButton.hidden=true;help.after(carScanButton);carScanButton.onclick=()=>{const s=bridge.snapshot();toggleCarScan(carDemos.get(s.hall+'-'+s.booth),s);};carScanCredit=document.createElement('a');carScanCredit.href='https://www.artec3d.com/3d-models/car';carScanCredit.target='_blank';carScanCredit.rel='noopener';carScanCredit.textContent='Car by Artec 3D · CC BY 4.0 · modified GLB';carScanCredit.hidden=true;help.after(carScanCredit);carAssetButton.onclick=()=>{const s=bridge.snapshot(),a=carDemos.get(s.hall+'-'+s.booth),p=a&&professionalInstances.find(p=>p.kind==='sedan'&&p.holder===a.root.parent);if(!p||!p.holder.visible)return;p.wrapper.visible=!p.wrapper.visible;p.old.forEach(n=>n.visible=!p.wrapper.visible);renderer.shadowMap.needsUpdate=true;carDemoControls(s);wake();};const toggleCar=key=>{const s=bridge.snapshot(),a=carDemos.get(s.hall+'-'+s.booth);if(!a||!active||!a.root.parent?.visible)return;a[key]=!a[key];carDemoControls(s);wake();};carDoorButton.onclick=()=>toggleCar('open');carLightButton.onclick=()=>toggleCar('lit');const updateHelp=()=>{help.hidden=!active;if(!active){carDoorButton.hidden=true;carLightButton.hidden=true;carAssetButton.hidden=true;carScanButton.hidden=true;carScanCredit.hidden=true;if(businessPanel)businessPanel.hidden=true;businessKey='';}help.textContent=matchMedia('(pointer:coarse)').matches?L('Джойстик — ходьба в любом направлении. Свайп по залу — обзор. Нажмите на стенд, чтобы открыть его.','Joystick: move in any direction. Swipe the scene to look around. Tap a booth to open.','摇杆：全向移动。滑动场景环顾。点击展位打开。'):L('Нажмите на 3D-зал: WASD — ходьба, Q/E или ←/→ — поворот, Shift — быстрее, перетаскивание мышью — обзор.','Click the 3D hall: WASD to move, Q/E or ←/→ to turn, Shift to walk faster, mouse drag to look.','点击三维展厅：WASD移动，Q/E或方向键转向，Shift加速，拖动鼠标环顾。');};window.addEventListener('berger-expo-render',updateHelp);installJoystick();bindModelControls();mode.onchange=()=>mode.value==='webgl'?enable():disable();view.onchange=()=>{stopWalk();viewMode=view.value;pitch=0;if(viewMode==='presentation'&&bridge.snapshot().booth>=0)syncWalk(approachPose(bridge.snapshot().booth));if(viewMode==='guide'){guideClock=0;guideLastUpdate=0;bridge.guidePose(guidePose(0));}wake();};quality.onchange=()=>{sceneKey='';needsResize=true;applyRichMaterials();realisticAssets();wake();};sound.onchange=()=>sound.checked?startAudio():stopAudio();
 document.querySelectorAll('[data-tour-move]').forEach(b=>b.addEventListener('click',()=>{stopWalk();viewMode='walk';view.value='walk';if(b.dataset.tourMove==='reset')pitch=0;wake();}));
 document.getElementById('expoGrand').addEventListener('click',()=>{exterior=false;viewMode='walk';view.value='walk';pitch=0;wake();});window.addEventListener('blur',()=>{keys.clear();stopWalk();});document.addEventListener('visibilitychange',()=>{keys.clear();stopWalk();if(document.hidden){if(frame)cancelAnimationFrame(frame);frame=0;if(audio)audio.ctx.suspend();}else{if(audio&&sound.checked)audio.ctx.resume();wake();}});
 window.addEventListener('berger-expo-render',()=>{setStatus(active?'ready':loading?'loading':failed?'error':'standard');const s=bridge.snapshot();businessControls(s);carDemoControls(s);exteriorControls(s);wake();});
 if('IntersectionObserver' in window){observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible){if(!active&&!failed&&mode.value==='webgl')enable();wake();}else if(frame){cancelAnimationFrame(frame);frame=0;}},{rootMargin:'160px'});observer.observe(host.parentElement);}else{visible=true;enable();}
}

window.addEventListener('berger-expo-brand-fit',()=>{sceneKey='';wake();});
