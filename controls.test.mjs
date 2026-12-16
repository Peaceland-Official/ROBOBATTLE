import assert from 'node:assert/strict';
import {bindStick} from './public/stick.mjs';
import {battleFrame} from './public/battle-camera.mjs';
import {PerspectiveCamera,Vector3} from './public/vendor/three.module.min.js';

function fixture(){
 const handlers={},knob={style:{}};
 let capture=null;
 const el={getBoundingClientRect:()=>({left:20,top:30,width:100,height:100}),querySelector:()=>knob,
  classList:{add(){},remove(){}},addEventListener(n,f){handlers[n]=f;},
  setPointerCapture(id){capture=id;},hasPointerCapture(id){return capture===id;},releasePointerCapture(){capture=null;}};
 return {el,knob,fire(n,id,x=70,y=80){handlers[n]({pointerId:id,clientX:x,clientY:y,button:0,preventDefault(){}});}};
}
const a=fixture(),b=fixture();let d1=0,d2=0,enabled=true;
const clear=bindStick(a.el,()=>enabled,n=>d1=n);bindStick(b.el,()=>enabled,n=>d2=n);
a.fire('pointerdown',1);assert.equal(d1,0);
a.fire('pointermove',1,74,82);assert.equal(d1,0);
a.fire('pointermove',1,110,80);assert.equal(d1,1);
a.fire('pointermove',1,5,80);assert.equal(d1,-1);
b.fire('pointerdown',2,115,80);assert.deepEqual([d1,d2],[-1,1]);
a.fire('pointerup',2);assert.equal(d1,-1);
a.fire('pointercancel',1);assert.deepEqual([d1,d2],[0,1]);assert.equal(a.knob.style.transform,'translate(0px,0px)');
b.fire('lostpointercapture',2);assert.equal(d2,0);
a.fire('pointerdown',3,130);clear();a.fire('pointermove',3,20);assert.equal(d1,0);
enabled=false;a.fire('pointerdown',4,115);assert.equal(d1,0);
console.log('PASS independent touch sticks, dead zone, direction, drag, release, cancellation and reset');

const f=(x,y=0)=>({x,y,stock:3,out:0});
function frame(aspect,positions,previous=null){
 const q=battleFrame(aspect,positions,previous);
 const dist=q.halfH/Math.tan(19*Math.PI/180);
 const camera=new PerspectiveCamera(38,aspect,.1,150);
 camera.position.set(q.x,q.y+dist*.16,dist);camera.lookAt(q.x,q.y,0);camera.updateMatrixWorld();
 for(const p of positions)for(const dx of [-1,1])for(const dy of [0,2.25]){
  const point=new Vector3(p.x+dx,p.y+dy,0).project(camera);
  assert(Math.abs(point.x)<1&&Math.abs(point.y)<1,`Fighter clipped: ${aspect},${JSON.stringify(positions)},${point.x},${point.y}`);
 }
 return q;
}
for(const a of [.54,.75,1.33,1.77,2.2]){
 const old=a<.94?Math.max(12.5,17.8/a):Math.max(9.4,16.4/a);
 assert(frame(a,[f(-5),f(5)]).halfH<old*.86);
 const mid=frame(a,[f(-.5),f(.5)]);
 const moved=frame(a,[f(13.2,4),f(17.2,14)],mid);
 assert(moved.halfH>=mid.halfH);
 frame(a,[f(-17.69,-8.6),f(17.69,16.9)],mid);
 frame(a,[f(16,0),f(11,1)]);
 frame(a,[f(-16,0),f(-11,1)]);
}
console.log('PASS closer opening camera and both fighters framed across iPad, phone and wide aspect ratios');
