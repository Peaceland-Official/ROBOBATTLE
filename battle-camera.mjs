const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
export function battleFrame(aspect,players,previous=null,dt=1/60){
 const visible=players.filter(p=>p.stock>0&&p.out<=0);
 const xs=visible.map(p=>p.x),ys=visible.map(p=>p.y);
 if(!xs.length){xs.push(0);ys.push(0);}
 // Leave room for limbs and a short knockback streak beyond each fighter.
 const left=Math.min(...xs)-2.6,right=Math.max(...xs)+2.6;
 const bottom=Math.min(-2.9,...ys.map(y=>y-1.3)),top=Math.max(7.5,...ys.map(y=>y+3.5));
 const tx=clamp((left+right)/2,-13,13),ty=(bottom+top)/2;
 const blend=1-Math.exp(-9*clamp(dt,0,.08));
 const x=previous?previous.x+(tx-previous.x)*blend:tx;
 const y=previous?previous.y+(ty-previous.y)*blend:ty;
 const required=Math.max(7.0,10.1/aspect,Math.max(x-left,right-x)*1.08/aspect,Math.max(y-bottom,top-y)*1.12);
 const halfH=previous?Math.max(required,previous.halfH+(required-previous.halfH)*blend):required;
 return {x,y,halfH};
}
