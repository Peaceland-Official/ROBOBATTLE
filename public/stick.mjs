// The touch stick feeds the same left/right controls as the keyboard.
// Its dead zone prevents small thumb movements from starting a walk.
export function bindStick(el,enabled,change){
 const knob=el.querySelector('.stick-knob');
 let pointer=null;
 function update(e){
  const r=el.getBoundingClientRect(),radius=Math.max(1,Math.min(r.width,r.height)*.28);
  let x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
  const scale=Math.min(1,radius/(Math.hypot(x,y)||1));x*=scale;y*=scale;
  knob.style.transform='translate('+x+'px,'+y+'px)';
  const threshold=radius*.25;change(x>threshold?1:x< -threshold?-1:0);
 }
 function reset(){
  const held=pointer;pointer=null;change(0);knob.style.transform='translate(0px,0px)';el.classList.remove('stick-active');
  if(held!==null&&el.hasPointerCapture?.(held))try{el.releasePointerCapture(held);}catch{}
 }
 el.addEventListener('pointerdown',e=>{
  if(pointer!==null||e.button!==0||!enabled())return;
  e.preventDefault();
  try{el.setPointerCapture(e.pointerId);}catch{return;}
  pointer=e.pointerId;el.classList.add('stick-active');update(e);
 });
 el.addEventListener('pointermove',e=>{if(pointer===e.pointerId){e.preventDefault();if(enabled())update(e);else reset();}});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,e=>{if(pointer===e.pointerId)reset();});
 return reset;
}
