import assert from 'node:assert/strict';
import {DT,NO,ARENAS,ROSTER,makeMatch,step} from './public/sim.mjs';
const run=(s,n,a={},b={})=>{for(let i=0;i<n;i++)step(s,[{...NO,...a},{...NO,...b}],DT);return s;};
for(const arena of Object.keys(ARENAS))for(const fighter of Object.keys(ROSTER)){
 const s=makeMatch({fighters:[fighter,'eree'],arena});
 run(s,45);run(s,20,{right:true});assert(s.p[0].x> -4);
 const y=s.p[0].y;run(s,1,{jump:true});run(s,6);assert(s.p[0].y>y);
 run(s,1,{jump:true});assert(s.p[0].jumps===0);
}
{
 const s=makeMatch();run(s,40);s.p[0].x=-1;s.p[1].x=.65;
 run(s,1,{move:0});run(s,13);assert(s.p[1].damage>=7);assert(s.events.some(e=>e.kind==='hit'));
 s.p[0].x=-5;s.p[1].x=4;s.p[0].y=s.p[1].y=0;s.p[0].land=s.p[1].land=0;
 s.p[1].stun=0;s.p[0].pose=0;run(s,1,{move:1});run(s,14);assert(s.shots.length>0);
 s.p[0].y=-9;run(s,1);assert.equal(s.p[0].stock,2);run(s,90);assert(s.p[0].inv>0);assert.equal(s.p[0].damage,0);
 s.p[0].stock=1;s.p[0].y=-9;s.p[0].land=-1;run(s,1);assert.equal(s.result.win,1);
}
{
 const s=makeMatch({solo:true,difficulty:'hard'});run(s,270);
 assert(s.eventID>0);assert(s.p[0].damage>0 || s.p[0].stock<3);
}
console.log('PASS four fighters, two arenas, double jump, melee, projectiles, stocks, respawn, winner and active CPU.');
{
 const s=makeMatch();const [a,b]=s.p;
 run(s,14,{left:true},{right:true});
 assert.equal(a.face,1);assert.equal(b.face,-1);
 assert(a.x< -4.5 && b.x>4.5,'both move backward without turning');
 run(s,1,{left:true},{right:true});
 assert.equal(a.face,-1);assert.equal(b.face,1);
}
{
 const s=makeMatch();const a=s.p[0];
 run(s,9,{left:true});run(s,1);run(s,10,{left:true});
 assert.equal(a.face,1,'releasing direction resets the turn timer');
 run(s,1,{left:true,move:1});
 run(s,18);
 assert(s.shots.some(p=>p.i===0&&p.v>0),'shot still goes in facing direction during the backstep');
 assert.equal(a.face,1);
}
console.log('PASS backward walk keeps facing for 14 frames, turns on frame 15, resets on release, and preserves attack aim.');
