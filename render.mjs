import {battleFrame} from './battle-camera.mjs?v=08';
import * as T from './vendor/three.module.min.js';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {clone} from './vendor/SkeletonUtils.js';
import {SoftwareRenderer} from './software.mjs?v=04';
import {ARENAS,ROSTER} from './sim.mjs?v=09';
let canvas=document.querySelector('#arena');
export const view=new T.Scene();
view.background=new T.Color(0x192839);
view.fog=new T.FogExp2(0x1a2b3b,.030);
const camera=new T.PerspectiveCamera(38,1,.1,150);
let renderer;
try{renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.23;
 renderer.outputColorSpace=T.SRGBColorSpace;
 document.documentElement.dataset.renderer='webgl';
}catch{renderer=new SoftwareRenderer(canvas);canvas=renderer.canvas;document.documentElement.dataset.renderer='canvas';}
view.add(new T.HemisphereLight(0xe9f7ff,0x57627b,2.5));
const key=new T.DirectionalLight(0xffe5c2,3.15);key.position.set(-5,12,10);view.add(key);
const rim=new T.DirectionalLight(0x91dcff,2.0);rim.position.set(9,6,-10);view.add(rim);
const root=new T.Group(), actors=new T.Group(), effects=new T.Group(), show=new T.Group();
view.add(root,actors,effects,show);
let stage='', seed=31;
const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
const boxGeo=new T.BoxGeometry(1,1,1), ballGeo=new T.SphereGeometry(1,16,11), ringGeo=new T.TorusGeometry(1,.065,8,36), discGeo=new T.CircleGeometry(1,32);
const mat=(color,metalness=0,roughness=.75)=>new T.MeshStandardMaterial({color,metalness,roughness});
const glow=(color)=>new T.MeshBasicMaterial({color});
function mesh(geo, m,x,y,z,g=root){const o=new T.Mesh(geo,m);o.position.set(x,y,z);g.add(o);return o;}
function box(x,y,z,w,h,d,m,g=root){const o=mesh(boxGeo,m,x,y,z,g);o.scale.set(w,h,d);return o;}
function ball(x,y,z,w,h,d,m,g=root){const o=mesh(ballGeo,m,x,y,z,g);o.scale.set(w,h,d);return o;}
let stageMaterials=[];
function labelTexture(text,type){
 const c=document.createElement('canvas');c.width=512;c.height=160;const g=c.getContext('2d');
 g.fillStyle=type==='factory'?'#15364b':'#344a31';g.fillRect(0,0,512,160);
 g.strokeStyle=type==='factory'?'#73d8e8':'#bed47f';g.lineWidth=6;g.strokeRect(5,5,502,150);
 g.textAlign='center';g.fillStyle='#e2f2e6';g.font='900 53px system-ui';g.fillText(text,256,101);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}
export function arena(name){
 if(name===stage)return;
 for(const m of stageMaterials){if(m.map)m.map.dispose();m.dispose();}stageMaterials=[];root.clear();stage=name;seed=name==='factory'?47:16;
 const factory=name==='factory';
 view.background.set(factory?0x1e334b:0x2c4060);view.fog.color.copy(view.background);view.fog.density=factory?.023:.027;
 const make=(...args)=>{const m=mat(...args);stageMaterials.push(m);return m};
 const hot=(c)=>{const m=glow(c);stageMaterials.push(m);return m};
 const slab=make(factory?0x334e65:0x5e503b,.30,.46), deck=make(factory?0x7597a8:0x8b9557,.15,.62), base=make(factory?0x253449:0x413f36,.23,.7);
 const edge=hot(factory?0x69ddea:0xc5e992), bolt=make(factory?0x94b5be:0xabb47a,.25), stripe=hot(factory?0xe0a44a:0xb5a66b);
 for(const [a,b,y] of ARENAS[name].plats){
  const w=b-a,x=(a+b)/2, depth=y===0?4.2:2.6;
  box(x,y-.38,0,w,.55,depth,slab);box(x,y-.055,0,w,.11,depth+.14,deck);
  box(x,y-.30,depth/2+.04,w,.11,.055,edge);
  box(x,y-.76,0,w-.45,.36,depth-.5,base);
  for(let i=a+.45;i<b-.30;i+=1.45){box(i,y-.14,depth/2+.04,.12,.06,.07,bolt);if(y===0)box(i,y-.01,1.55,.52,.025,.12,stripe);}
  for(const sign of [-1,1]){box(x+sign*(w/2-.15),y-.26,0,.22,.34,depth+.21,bolt);if(factory)box(x+sign*(w/2-.19),y-.80,0,.34,.60,1.8,base);}
 }
 if(factory){
  const col=[make(0x273e53),make(0x3a556b),make(0x213649)], lights=[hot(0x417e9a),hot(0xe89c5b),hot(0x83d6de)];
  box(0,-7.4,-12,80,.55,32,base);
  for(let k=0;k<17;k++){
   const x=(k-8)*3.25+(rand()-.5)*2,z=-9-rand()*19,h=4+rand()*14;
   box(x,h/2-6,z,1.7+rand()*1.4,h,2.0+rand()*2.4,col[k%3]);
   for(let j=0;j<3;j++){const y=-5+j*1.6+rand()*2;if(y<h-6)box(x,y,z+1.44,.8,.14,.04,lights[(k+j)%3]);}
   if(k%3===0){box(x,h-5,z,.12,2.4,.12,col[1]);ball(x,h-3.7,z,.1,.1,.1,lights[1]);}
  }
  const beam=make(0x35546f,.64);box(0,9,-8.2,46,.4,.7,beam);box(0,11.5,-8.2,46,.28,.7,beam);
  for(let x=-21;x<22;x+=3){const o=box(x,10.2,-8.2,.18,2.8,.25,beam);o.rotation.z=x%2?-.74:.74;}
  for(const x of [-13,13]){box(x,-1.3,-4,1.2,10,1.2,beam);box(x,3.8,-4,1.35,.35,1.5,lights[2]);}
  const tm=new T.MeshBasicMaterial({map:labelTexture('ETTY FOUNDRY',name),toneMapped:false});stageMaterials.push(tm);
  const sign=mesh(new T.PlaneGeometry(8,2.5),tm,-.8,12.0,-10);sign.userData.label=true;
  for(let x=-22;x<=22;x+=1.3)box(x,-7,-4,.60,.08,6,lights[1]);
 }else{
  const bark=make(0x5b4c44), leaf=[make(0x4e7964),make(0x3d6b63),make(0x6d9069),make(0x426779)], firefly=hot(0xb8ef6f);
  for(let k=0;k<23;k++){
   const x=(k-11)*3.1+(rand()-.5)*3,z=-6-rand()*29,h=10+rand()*10;
   box(x,-4+h/3,z,1.25+rand(),h,1.45,bark).rotation.z=(rand()-.5)*.24;
   for(let j=0;j<3;j++)ball(x+(rand()-.5)*5,h-6+(rand()-.5)*4,z+(rand()-.5)*3,3+rand()*3,1.9+rand()*2,2.3+rand()*3,leaf[(k+j)%4]);
  }
  for(let j=0;j<48;j++)ball((rand()-.5)*42,-4+rand()*15,-1-rand()*16,.031,.031,.031,firefly);
  for(const x of [-5.5,5.5])box(x,-2.6,-.25,1.05,5.2,1.25,bark).rotation.z=x*.03;
  const tm=new T.MeshBasicMaterial({map:labelTexture('EREE’S TREETOPS',name),toneMapped:false});stageMaterials.push(tm);mesh(new T.PlaneGeometry(8,2.5),tm,0,11.4,-10);
 }
}
const loader=new GLTFLoader(), loaded={};
export async function preload(){await Promise.all(Object.keys(ROSTER).map(async id=>{const r=await loader.loadAsync(new URL('assets/'+id+'.glb'+(id==='eree'?'?v=07':id==='bob'?'?v=04':''),import.meta.url).href);loaded[id]=r.scene;}));}
const pColor=[0x5ce4f4,0xffbe5e], shotGeo=new T.IcosahedronGeometry(.25,1), fxColors={swing:[0xff8dc6,0x75baff,0x72e6ff,0xff896b],ko:0xffa065,hit:0xfff4b1,guard:0x72dfe9,jump:0xa2c9f6,shot:0x88c4ff};
const markerMat=pColor.map(glow);
const tag=(i)=>{
 const c=document.createElement('canvas');c.width=128;c.height=72;const g=c.getContext('2d');
 g.fillStyle=i?'#ffb55a':'#65e9f7';g.beginPath();g.roundRect(12,6,104,48,10);g.fill();g.beginPath();g.moveTo(55,52);g.lineTo(73,52);g.lineTo(64,65);g.closePath();g.fill();
 g.textAlign='center';g.font='900 32px system-ui';g.fillStyle='#13202a';g.fillText('P'+(i+1),64,39);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const o=new T.Sprite(new T.SpriteMaterial({map:t,depthTest:false}));o.scale.set(1.02,.59,1);o.position.set(0,2.54,0);return o;
};
function modelFor(id){
 const model=clone(loaded[id]);
 // Smooth fallback lighting for these models too when WebGL isn't available.
 if(id==='bob'||id==='eree')model.traverse(o=>{if(o.isMesh)o.userData.smoothCanvas=true;});
 return model;
}
let hero=null,heroId='', arr=[], fxMap=new Map(), proj=new Map();
const actor=(id,i)=>{
 const g=new T.Group(), body=new T.Group();g.add(body);
 const model=modelFor(id);body.add(model);
 const limbs=[];
 model.traverse(o=>{if(/shoulder|hip|Branch_[LR]|Root_[LR]|[Ll]eft.hoop|[Rr]ight.hoop/i.test(o.name))limbs.push({o,r:o.rotation.clone(),side:/left|_L|\.L/i.test(o.name)?-1:1});});
 const shield=ball(0,1.0,0,1.12,1.27,1.10,new T.MeshBasicMaterial({color:pColor[i],transparent:true,opacity:.22,depthWrite:false}),g);
 const hoop=mesh(ringGeo,markerMat[i],0,.023,0,g);hoop.rotation.x=Math.PI/2;hoop.scale.set(.57,.57,.57);
 const lbl=tag(i);g.add(lbl);actors.add(g);return {g,body,model,limbs,shield,hoop,lbl,id};
};
export function preview(id){
 if(!loaded[id])return;if(heroId===id&&hero)return;
 show.clear();heroId=id;hero=modelFor(id);show.add(hero);
 const shadow=mesh(discGeo,new T.MeshBasicMaterial({color:0x0a2235,transparent:true,opacity:.55}),0,.015,0,show);shadow.rotation.x=-Math.PI/2;shadow.scale.set(1.45,.95,1);
}
function clearFx(){for(const o of [...fxMap.values(),...proj.values()]){o.material.dispose();o.removeFromParent();}fxMap.clear();proj.clear();}
export function match(s){
 if(!s)return;arena(s.arena);arr.forEach(a=>{a.g.removeFromParent();a.shield.material.dispose();a.lbl.material.map.dispose();a.lbl.material.dispose();});
 arr=s.p.map((p,i)=>{const a=actor(p.fighter,i);a.g.position.set(p.x,p.y,0);a.body.rotation.y=.81*p.face;return a;});clearFx();
}
function fit(){
 const w=innerWidth,h=innerHeight,aspect=w/h;
 if(canvas.dataset.w===String(w)&&canvas.dataset.h===String(h))return;
 canvas.dataset.w=w;canvas.dataset.h=h;renderer.setSize(w,h,false);camera.aspect=aspect;camera.updateProjectionMatrix();
}
const lerp=(a,b,t)=>a+(b-a)*t;
let battleCamera=null,battleCameraTime=0,battleCameraArena='';
export function render(time,s=null,alpha=.36){
 fit();
 const a=camera.aspect, portrait=a<.94;actors.visible=!!s;show.visible=!s;effects.visible=!!s;
 if(!s){
   battleCamera=null;
   camera.fov=38;camera.position.set(0,7.1,portrait?24:22);camera.lookAt(0,3.1,0);camera.updateProjectionMatrix();
   if(hero){show.position.set(portrait?0:Math.min(5.0,a*2.15),portrait?3.45:3.1,portrait?5.6:10.5);show.rotation.y=.14+Math.sin(time*.85)*.37;show.scale.setScalar(portrait?1.80:1.72);hero.position.y=.03+.035*Math.sin(time*3);}
 }else{
   const dt=time-battleCameraTime;
   battleCamera=battleFrame(a,s.p,dt<.3&&s.t>.06&&battleCameraArena===s.arena?battleCamera:null,dt);
   battleCameraTime=time;battleCameraArena=s.arena;
   const {x,y,halfH}=battleCamera,dist=halfH/Math.tan(T.MathUtils.degToRad(19));
   camera.position.set(x,y+dist*.16,dist);camera.lookAt(x,y,0);camera.updateProjectionMatrix();
   s.p.forEach((p,i)=>{
     const b=arr[i];if(!b)return;
     if(Math.abs(b.g.position.x-p.x)>4.4||Math.abs(b.g.position.y-p.y)>4.4)b.g.position.set(p.x,p.y,0);
     b.g.visible=p.stock>0&&p.out<=0;
     b.g.position.x=lerp(b.g.position.x,p.x,alpha);b.g.position.y=lerp(b.g.position.y,p.y,alpha);
     const stride=p.land>=0?Math.min(1,Math.abs(p.vx)/7):0;
     const phase=time*15*(p.vx*p.face<0?-1:1)+i*1.7;
     const tilt=p.stun>0?.24*Math.sign(p.vx):p.pose>0?p.attack===3?.38*p.face:-.19*p.face:-.09*p.vx/10;
     b.body.position.y=Math.abs(Math.sin(phase))*.08*stride;
     b.body.rotation.y=lerp(b.body.rotation.y,.77*p.face,.25);
     b.body.rotation.z=lerp(b.body.rotation.z,tilt,.28);
     b.body.visible=p.inv<.5||Math.floor(time*28)%5!==0;
     for(const {o,r,side} of b.limbs){o.rotation.copy(r);o.rotation.x+=side*(Math.sin(phase)*.21*stride+(p.pose>0?.45:0));}
     b.shield.visible=p.guard;b.shield.scale.setScalar(.84+p.shield*.3);b.hoop.visible=p.land>=0;
   });
   const wanted=new Set();
   for(const b of s.shots){let o=proj.get(b.id);if(!o){o=mesh(shotGeo,new T.MeshBasicMaterial({color:new T.Color(ROSTER[s.p[b.i].fighter].color)}),b.x,b.y,.13,effects);proj.set(b.id,o);}o.position.set(b.x,b.y,.13);o.rotation.y=time*11;o.scale.set(1.7,.8,.83);wanted.add(b.id);}
   for(const [id,o] of proj)if(!wanted.has(id)){o.removeFromParent();o.material.dispose();proj.delete(id);}
   const active=new Set();
   for(const e of s.events){const d=s.t-e.t,dur=e.kind==='ko'?.72:e.kind==='swing'?.28:.3;if(d>dur||d<0)continue;
    let o=fxMap.get(e.id);if(!o){let color=fxColors[e.kind]??0xffffff;if(Array.isArray(color))color=color[e.move]??0xffab91;
      o=mesh(ringGeo,new T.MeshBasicMaterial({color,transparent:true,depthWrite:false}),e.x,e.y,.4,effects);fxMap.set(e.id,o);}
    const f=d/dur,mag=e.kind==='ko'?1.15+f*4.0:e.kind==='swing'?.48+f*1.35:.22+f*1.33;
    o.material.opacity=(1-f)*.93;o.scale.set(mag,mag*(e.kind==='ko'?1.55:.74),mag);
    o.rotation.x=e.kind==='jump'?1.13:.17;o.rotation.z=time*.8;o.rotation.y=e.kind==='swing'?time*.6:0;active.add(e.id);
   }
   for(const [id,o] of fxMap)if(!active.has(id)){o.removeFromParent();o.material.dispose();fxMap.delete(id);}
 }
 renderer.render(view,camera);
}
