export const DT=1/60;
export const BACKSTEP_SECONDS=.25;
export const VIEW={width:36,height:20};
export const ROSTER={
 billy:{name:'Billy',role:'All-rounder',detail:'Quick punches and a rising uppercut.',color:'#56e8ff',mass:1,speed:9.5,moves:['Servo Jab','Bolt Shot','Rocket Uppercut','Ground Slam']},
 bob:{name:'Bob',role:'Heavy hitter',detail:'Roll in fast and hit harder.',color:'#ffbd54',mass:1.2,speed:10,moves:['Wheel Rush','Hub Shot','Spring Lift','Wheel Crush']},
 lily:{name:'Lily',role:'Light & agile',detail:'Fast on her feet with a sharp aerial game.',color:'#f09bf4',mass:.86,speed:11,moves:['Quick Tap','Petal Shot','Sky Step','Petal Drop']},
 eree:{name:'Eree',role:'Long reach',detail:'Sweep the platform with roots and embers.',color:'#9eea65',mass:1.04,speed:8.7,moves:['Branch Sweep','Ember','Canopy Lift','Root Crash']}
};
export const ARENAS={
 factory:{name:'Etty Foundry',plats:[[-11,11,0],[-8,-3,3.6],[3,8,3.6],[-2.4,2.4,6.35]]},
 treetops:{name:'Eree’s Treetops',plats:[[-10,10,0],[-9,-4,3.15],[3.6,8.7,4.25],[-2.8,2.8,6.15]]}
};
const BASE=[{d:7,r:2.05,c:.38,k:5.5},{d:5,r:0,c:.72,k:5.1},{d:10,r:1.95,c:1.05,k:6.9},{d:15,r:2.45,c:.96,k:9}];
export const NO={left:false,right:false,jump:false,guard:false,move:-1};
const clamp=(a,lo,hi)=>Math.min(hi,Math.max(lo,a));
const id=(x,o,d)=>Object.hasOwn(o,x)?x:d;
export function makeMatch({fighters=['billy','eree'],arena='factory',solo=false,difficulty='normal',stocks=3}={}){
 return {arena:id(arena,ARENAS,'factory'),solo,difficulty,stockMax:stocks,t:0,clock:150,p:fighters.map((f,i)=>({fighter:id(f,ROSTER,i?'eree':'billy'),x:i?5:-5,y:0,vx:0,vy:0,face:i?-1:1,backstep:0,jumps:2,land:0,damage:0,stock:stocks,cd:[0,0,0,0],attack:-1,pose:0,used:false,inv:.6,stun:0,shield:1,guard:false,botCD:.3,rec:false,out:0})),shots:[],events:[],eventID:0,result:null};
}
function fx(s,kind,x,y,i,move=-1){s.events.push({id:++s.eventID,kind,x,y,i,move,t:s.t});}
function hit(s,who,other,damage,knock,move,dir){
 if(other.inv>0||other.out>0)return;
 const mult=(1+other.damage/88)/ROSTER[other.fighter].mass;
 if(other.guard){other.shield=Math.max(0,other.shield-.22);other.vx=dir*2;fx(s,'guard',other.x,other.y+1,who,move);if(other.shield<.03)other.stun=.56;return;}
 other.damage+=damage;other.stun=Math.min(.63,.22+other.damage*.0018);
 other.vx=knock*mult*dir; other.vy=move===2?10*mult:move===3?7.9*mult:5.4*mult;
 fx(s,'hit',other.x,other.y+1,who,move);
}
function begin(s,p,i,k){
 if(p.cd[k]>.0001||p.pose>0||p.guard||p.stun>0||p.out>0)return;
 if(k===2&&p.land<0&&p.rec)return;
 p.attack=k;p.pose=[.25,.33,.36,.42][k];p.used=false;p.cd[k]=BASE[k].c;
 if(k===0&&p.land>=0)p.vx+=p.face*(p.fighter==='bob'?5.8:2.5);
 if(k===2){p.rec=true;p.land=-1;p.vy=p.fighter==='lily'?17:15;p.vx=p.face*3;}
 if(k===3&&p.land<0)p.vy=-16;
 fx(s,'swing',p.x,p.y+.85,i,k);
}
function brain(s,p,o){
 const dx=o.x-p.x, dy=o.y-p.y, gap=Math.abs(dx), edge=Math.abs(p.x)>9.15;
 if((edge||p.y<-.55)&&p.land<0){return {...NO,left:p.x>1,right:p.x< -1,jump:p.jumps>0&&p.vy<3,move:p.jumps===0&&p.vy<3?2:-1};}
 const level={easy:.48,normal:.28,hard:.15}[s.difficulty]??.28;
 let m=-1,g=false;
 if(p.botCD<=0){
   const phase=(Math.sin(s.t*17+p.x*3)+1)*.5;
   if(o.pose>0&&gap<3&&phase>.63){g=true;p.botCD=level*.7;}
   else if(gap<2.05&&Math.abs(dy)<2.25)m=phase>.72?3:0;
   else if(gap>3&&gap<13&&Math.abs(dy)<1.8&&phase>.38)m=1;
   else if(gap<2.8&&dy>1.1&&dy<5)m=2;
   if(m>=0)p.botCD=level+phase*.18;
 }
 const target=edge&&Math.abs(o.x)>10?Math.sign(p.x)*8.3:o.x;
 const walk=target-p.x;
 return {...NO,guard:g||p.guard&&p.botCD>0,move:m,right:walk>.95,left:walk<-.95,jump:dy>1.5&&gap<5&&p.vy<1&&p.jumps>0&&p.botCD<=.04};
}
export function step(s,inputs=[],dt=DT){
 if(s.result)return s;
 dt=clamp(dt,0,.04);s.t+=dt;s.clock=Math.max(0,s.clock-dt);
 s.events=s.events.filter(e=>s.t-e.t<.75);
 const stage=ARENAS[s.arena].plats;
 for(let i=0;i<s.p.length;i++){
  const p=s.p[i],o=s.p[1-i];if(!p.stock)continue;
  for(let k=0;k<4;k++)p.cd[k]=Math.max(0,p.cd[k]-dt);
  p.inv=Math.max(0,p.inv-dt);p.stun=Math.max(0,p.stun-dt);p.botCD-=dt;
  if(p.out>0){p.out-=dt;if(p.out<=0){Object.assign(p,{x:i?3.9:-3.9,y:3,vx:0,vy:0,damage:0,jumps:2,land:-1,rec:false,backstep:0,inv:1.55,shield:1,pose:0,attack:-1,stun:0,guard:false});}continue;}
  const a=s.solo&&i===1?brain(s,p,o):(inputs[i]||NO);
  const d=Number(!!a.right)-Number(!!a.left);
  p.guard=!!a.guard&&p.shield>.07&&p.stun<=0&&p.pose<=0;
  p.shield=clamp(p.shield+dt*(p.guard?-.30:.28),0,1);
  if(p.stun<=0){
   // Keep attack aim while backpedaling. Only a continuous grounded
   // reverse walk earns the turn; releasing or attacking resets the timer.
   if(d&&d!==p.face&&!p.pose&&!p.guard&&p.land>=0&&!a.jump&&!(Number.isInteger(a.move)&&a.move>=0&&a.move<4)){
    p.backstep+=dt;
    if(p.backstep+1e-7>=BACKSTEP_SECONDS){p.face=d;p.backstep=0;}
   }else p.backstep=0;
   const target=d*ROSTER[p.fighter].speed*(p.guard?.16:p.pose?.28:1);
   p.vx+=(target-p.vx)*Math.min(1,dt*(p.land>=0?18:7));
   if(a.jump&&p.jumps>0&&!p.guard){p.jumps--;p.vy=p.jumps?11:10;p.land=-1;fx(s,'jump',p.x,p.y,i);}
   if(Number.isInteger(a.move)&&a.move>=0&&a.move<4)begin(s,p,i,a.move);
  } else {p.backstep=0;p.vx*=Math.pow(.89,dt*8);}
  const py=p.y;p.x+=p.vx*dt;
  if(p.land>=0){const [l,r]=stage[p.land];if(p.x<l-.1||p.x>r+.1)p.land=-1;}
  if(p.land<0){p.vy-=27*dt;p.y+=p.vy*dt;
   if(p.vy<=0)for(let j=stage.length-1;j>=0;j--){const [l,r,y]=stage[j];if(p.x>=l&&p.x<=r&&py>=y-.055&&p.y<=y){p.land=j;p.y=y;p.vy=0;p.jumps=2;p.rec=false;break;}}
  }
  if(p.pose>0){
   p.pose-=dt;
   if(!p.used&&p.pose<=([.17,.22,.29,.29][p.attack])){
    const k=p.attack,m=BASE[k],dx=o.x-p.x,dy=o.y-p.y;p.used=true;
    const power=p.fighter==='bob'?2:p.fighter==='lily'?-1:0;
    if(k===1){s.shots.push({id:++s.eventID,x:p.x+p.face*.9,y:p.y+1,v:p.face*16,t:1.14,i,damage:m.d+power});fx(s,'shot',p.x+.9*p.face,p.y+1,i,k);}
    else if(Math.abs(dx)<m.r+(p.fighter==='eree'?.35:0)&&Math.abs(dy)<(k===2?3:1.7)&&(k>=2||dx*p.face>-.35))hit(s,i,o,m.d+power,m.k,k,Math.abs(dx)<.1?p.face:Math.sign(dx));
   }
   if(p.pose<=0){p.pose=0;p.attack=-1;}
  }
  if(p.x<-17.7||p.x>17.7||p.y< -8.7||p.y>17){
   fx(s,'ko',clamp(p.x,-14.2,14.2),clamp(p.y,-4,11),i);p.stock--;p.out=.94;
  }
 }
 s.shots=s.shots.filter(b=>{
  b.x+=b.v*dt;b.t-=dt;const o=s.p[1-b.i];
  if(o.stock&&o.out<=0&&Math.abs(b.x-o.x)<.75&&Math.abs(b.y-o.y-.9)<1.06){
   if(o.inv>0)return b.t>0;
   hit(s,b.i,o,b.damage,BASE[1].k,1,Math.sign(b.v));return false;
  }
  return b.t>0&&Math.abs(b.x)<20;
 });
 const [a,b]=s.p;
 if(!a.stock||!b.stock||s.clock<=0){
  const score=x=>x.stock*1000-x.damage;
  const win=Math.abs(score(a)-score(b))<.1?-1:score(a)>score(b)?0:1;
  s.result={win,reason:s.clock<=0?'Time up':'Ring out'};
 }
 return s;
}
