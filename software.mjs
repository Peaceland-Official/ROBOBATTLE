// Canvas 2D rasterizer for browsers without WebGL. It projects the same 3D
// geometry and colors and shares the same controls, camera and match logic.
import * as T from './vendor/three.module.min.js';
export class SoftwareRenderer{
 constructor(canvas){
  let ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx){const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement;ctx=canvas.getContext('2d',{alpha:false});}
  if(!ctx)throw new Error('Canvas is unavailable');
  this.canvas=canvas;this.ctx=ctx;this.layer=document.createElement('canvas');this.layerCtx=this.layer.getContext('2d');this.tex=new WeakMap();this.pv=new T.Matrix4();this.mx=new T.Matrix4();this.vert=new T.Vector3();this.frame=0;this.last=0;
 }
 setSize(w,h){const d=Math.min(1,950/Math.max(w,h));this.w=this.canvas.width=Math.max(1,Math.round(w*d));this.h=this.canvas.height=Math.max(1,Math.round(h*d));this.layer.width=this.w;this.layer.height=this.h;this.actorPixels=this.layerCtx.createImageData(this.w,this.h);this.actorDepth=new Float32Array(this.w*this.h);}
 sample(map,uv,a,b,c){
  if(!map||!uv)return null;
  let t=this.tex.get(map);
  if(t===undefined){
   t=null;
   try{const img=map.image;const cvs=document.createElement('canvas');cvs.width=cvs.height=96;
    const ctx=cvs.getContext('2d',{willReadFrequently:true});ctx.drawImage(img,0,0,96,96);t=ctx.getImageData(0,0,96,96).data;
   }catch{}
   this.tex.set(map,t);
  }
  if(!t)return null;
  let x=(uv.getX(a)+uv.getX(b)+uv.getX(c))/3,y=(uv.getY(a)+uv.getY(b)+uv.getY(c))/3;
  x=Math.max(0,Math.min(95,Math.floor(x*96)));y=Math.max(0,Math.min(95,Math.floor((map.flipY?1-y:y)*96)));
  const j=(y*96+x)*4;return [t[j],t[j+1],t[j+2],t[j+3]/255];
 }
 render(scene,cam){
  const now=performance.now();if(now-this.last<40&&this.frame++)return;this.last=now;this.frame++;
  if(!this.w)return;
  scene.updateMatrixWorld(true);cam.updateMatrixWorld(true);
  const w=this.w,h=this.h, ctx=this.ctx, hw=w*.5,hh=h*.5;
  this.pv.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
  ctx.globalAlpha=1;const g=ctx.createLinearGradient(0,0,0,h);
  g.addColorStop(0,'#263b56');g.addColorStop(1,'#101c2a');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  this.actorDepth.fill(Infinity);this.actorPixels.data.fill(0);let hasSolid=false;
  const out=[], sprites=[], rgb=new T.Color(), white=[255,255,255], matcolor=new WeakMap();
  const V=this.vert;
  scene.traverseVisible(o=>{
   if(o.isSprite&&o.material?.map?.image){V.setFromMatrixPosition(o.matrixWorld).project(cam);const k=h*.025; if(V.z<1)sprites.push([o.material.map.image,(V.x+1)*hw,(1-V.y)*hh,k]);return;}
   if(!o.isMesh||!o.geometry?.attributes.position)return;
   const geo=o.geometry,p=geo.attributes.position,uv=geo.attributes.uv,co=geo.attributes.color,m=o.material;
   if(Array.isArray(m)||!m||!m.visible)return;
   const indices=geo.index,n=indices?.count??p.count;
   this.mx.multiplyMatrices(this.pv,o.matrixWorld);const E=this.mx.elements;
   const pts=new Float32Array(p.count*3);
   if(o.isSkinnedMesh)o.skeleton.update();
   for(let i=0,j=0;i<p.count;i++,j+=3){
    if(o.isSkinnedMesh)o.getVertexPosition(i,V);else V.fromBufferAttribute(p,i);
    const {x,y,z}=V,d=E[3]*x+E[7]*y+E[11]*z+E[15];
    if(d<.001){pts[j+2]=2;continue;}
    pts[j]=(1+(E[0]*x+E[4]*y+E[8]*z+E[12])/d)*hw;
    pts[j+1]=(1-(E[1]*x+E[5]*y+E[9]*z+E[13])/d)*hh;
    pts[j+2]=d;
   }
   let mc=matcolor.get(m);
   if(!mc){if(m.color){rgb.copy(m.color).convertLinearToSRGB();mc=[rgb.r*255,rgb.g*255,rgb.b*255];}else mc=white;matcolor.set(m,mc);}
   const opacity=m.opacity??1;
   let surface=null;
   if(o.userData.smoothCanvas&&!m.map&&!co&&!m.isMeshBasicMaterial){
    // Continuous lighting and per-pixel depth for interlocking model parts.
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,sum=0,count=0;
    for(let i=0;i<pts.length;i+=3){
     if(pts[i+2]<.01||!Number.isFinite(pts[i]))continue;
     x0=Math.min(x0,pts[i]);x1=Math.max(x1,pts[i]);y0=Math.min(y0,pts[i+1]);y1=Math.max(y1,pts[i+1]);sum+=pts[i+2];count++;
    }
    if(count&&(x1-x0>1||y1-y0>1)){
     const fog=Math.min(.65,Math.max(0,(sum/count-33)/72));
     surface={x0,y0,sx:1/Math.max(1,x1-x0),sy:1/Math.max(1,y1-y0),fog,mc};
     hasSolid=true;
    }
   }
   for(let j=0;j<n;j+=3){
    const a=indices?indices.getX(j):j,b=indices?indices.getX(j+1):j+1,c=indices?indices.getX(j+2):j+2;
    const ia=a*3,ib=b*3,ic=c*3, x=pts[ia],y=pts[ia+1],X=pts[ib],Y=pts[ib+1],xx=pts[ic],yy=pts[ic+1];
    if(Math.max(x,X,xx)<0||Math.min(x,X,xx)>w||Math.max(y,Y,yy)<0||Math.min(y,Y,yy)>h)continue;
    const area=(X-x)*(yy-y)-(Y-y)*(xx-x);
    if(area>-.16&&m.side!==T.DoubleSide||Math.abs(area)<.10)continue;
    const depth=(pts[ia+2]+pts[ib+2]+pts[ic+2])/3;
    if(surface){
     const l=Math.max(0,Math.floor(Math.min(x,X,xx))),r=Math.min(w-1,Math.ceil(Math.max(x,X,xx)));
     const top=Math.max(0,Math.floor(Math.min(y,Y,yy))),bottom=Math.min(h-1,Math.ceil(Math.max(y,Y,yy)));
     const z0=pts[ia+2],z1=pts[ib+2],z2=pts[ic+2],pixels=this.actorPixels.data;
     const fog=surface.fog,base=surface.mc,alpha=Math.round(255*opacity);
     for(let py=top;py<=bottom;py++)for(let px=l;px<=r;px++){
      const u=((px+.5-x)*(yy-y)-(py+.5-y)*(xx-x))/area;
      const v=((X-x)*(py+.5-y)-(Y-y)*(px+.5-x))/area;
      if(u<0||v<0||u+v>1)continue;
      const d=1/((1-u-v)/z0+u/z1+v/z2),j=py*w+px;
      if(d>=this.actorDepth[j])continue;
      this.actorDepth[j]=d;const i=j*4;
      const k=Math.max(.72,Math.min(1.14,1.12-.17*(px-surface.x0)*surface.sx-.18*(py-surface.y0)*surface.sy))*(1-fog);
      pixels[i]=base[0]*k+37*fog;pixels[i+1]=base[1]*k+55*fog;pixels[i+2]=base[2]*k+72*fog;pixels[i+3]=alpha;
     }
     continue;
    }
    const texture=this.sample(m.map,uv,a,b,c), faces=texture||mc;
    const ny=(pts[ib+2]-pts[ia+2])*(xx-x)-(X-x)*(pts[ic+2]-pts[ia+2]);
    const lx=Math.max(-.21,Math.min(.18,ny/(Math.abs(area)+.01)*15));
    const shade=m.isMeshBasicMaterial?1:.85+lx;
    const fog=Math.min(.65,Math.max(0,(depth-33)/72));
    const color=faces.slice(0,3).map((v,k)=>{
     const vertex=co?Math.pow(Math.max(0,(k===0?co.getX(a):k===1?co.getY(a):co.getZ(a))),1/2.2):1;
     return Math.max(0,Math.min(255,Math.round(v*shade*vertex*(1-fog)+[37,55,72][k]*fog)));
    });
    out.push([depth,x,y,X,Y,xx,yy,`rgb(${color.join(',')})`,opacity*(texture?.[3]??1)]);
   }
  });
  out.sort((a,b)=>b[0]-a[0]);
  for(const [,x,y,X,Y,xx,yy,c,opacity] of out){
   ctx.globalAlpha=opacity;ctx.fillStyle=c;ctx.strokeStyle=c;ctx.lineWidth=.48;
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.lineTo(xx,yy);ctx.closePath();ctx.fill();if(opacity>.93)ctx.stroke();
  }
  ctx.globalAlpha=1;if(hasSolid){this.layerCtx.putImageData(this.actorPixels,0,0);ctx.drawImage(this.layer,0,0);}
  for(const [img,x,y,k] of sprites)ctx.drawImage(img,x-k,y-k*.48,k*2,k*1.13);
 }
}
