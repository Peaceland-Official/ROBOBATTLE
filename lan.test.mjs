import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import http from 'node:http';
import {setTimeout as wait} from 'node:timers/promises';
import {privateIP,subnetMatch} from './server.mjs';

assert(privateIP('10.24.6.9'));
assert(privateIP('172.16.0.77'));
assert(privateIP('192.168.3.61'));
for(const ip of ['172.15.0.1','172.32.0.1','8.8.8.8','127.0.0.1','169.254.3.2','::1','garbage'])assert(!privateIP(ip),ip);
assert(subnetMatch('192.168.4.9','192.168.4.254','255.255.255.0'));
assert(!subnetMatch('192.168.4.9','192.168.5.20','255.255.255.0'));
assert(!subnetMatch('192.168.4.9','8.8.8.8','0.0.0.0'));

const p=29837;
const server=spawn(process.execPath,['server.mjs'],{
 cwd:new URL('.',import.meta.url),env:{...process.env,ARENA_PORT:String(p)},stdio:['ignore','pipe','pipe']});
let log='';
server.stdout.on('data',x=>{log+=x;});
server.stderr.on('data',x=>{log+=x;});
function viaHost(hostHeader){
 return new Promise((resolve,reject)=>{
  http.get({hostname:'127.0.0.1',port:p,path:'/api/status',headers:{Host:hostHeader}},r=>{
   r.resume();resolve(r.statusCode);
  }).on('error',reject);
 });
}
try{
 for(let i=0;i<50&&!log.includes('Press Ctrl+C');i++){
  if(server.exitCode!==null)throw Error(log);
  await wait(100);
 }
 assert.match(log,/On this computer:/,log);
 const local='http://127.0.0.1:'+p;
 const status=await (await fetch(local+'/api/status')).json();
 assert.equal(status.lan,true);assert.equal(typeof status.peerAccess,'boolean');
 const guestBase=status.peerAccess?status.lanUrl:local;
 assert.equal(await viaHost('outside.example:'+p),421);
 assert.equal((await fetch(local+'/')).status,200);
 async function call(base,endpoint,data,expected=200,origin=base){
  const r=await fetch(base+'/api/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json','Origin':origin},body:JSON.stringify(data)});
  const result=await r.json();
  assert.equal(r.status,expected,JSON.stringify(result));return result;
 }
 await call(local,'host',{fighter:'billy',arena:'factory'},403,'http://outside.example');
 await call(local,'host',{fighter:'invalid',arena:'factory'},400);
 const a=await call(local,'host',{fighter:'billy',arena:'factory'});
 assert.match(a.code,/^[A-Z2-9]{5}$/);assert.equal(a.player,0);assert.equal(a.token.length,48);
 assert.equal((await call(local,'tick',{token:a.token,input:{}})).state,null);
 await call(guestBase,'join',{fighter:'eree',code:'X0000'},404);
 const b=await call(guestBase,'join',{fighter:'eree',code:a.code});
 assert.equal(b.player,1);assert.notEqual(a.token,b.token);
 await call(guestBase,'join',{fighter:'bob',code:a.code},409);
 await call(local,'tick',{token:'0'.repeat(48),input:{}},401);
 const snapshot=await call(guestBase,'tick',{token:b.token,input:{}});
 assert.equal(snapshot.connected,true);assert.equal(snapshot.state.result,null);
 await call(local,'tick',{token:a.token,input:{right:true,jump:true,move:1}});
 await wait(150);
 const postA=await call(local,'tick',{token:a.token,input:{}});
 const postB=await call(guestBase,'tick',{token:b.token,input:{}});
 assert.equal(postA.player,0);assert.equal(postB.player,1);
 assert.notDeepEqual(postB.state,snapshot.state);
 assert(postB.state.p[0].x>snapshot.state.p[0].x,'Player 1 right input moved in authoritative state');
 assert(postB.state.p[0].y>snapshot.state.p[0].y,'Player 1 jump reached the guest server snapshot');
 assert(postB.state.events.some(e=>e.kind==='swing'&&e.i===0&&e.move===1),'Attack event reached guest snapshot');
 assert.equal(postA.state.result,postB.state.result);
 await call(guestBase,'rematch',{token:b.token},403);
 await call(guestBase,'leave',{token:b.token});
 assert.equal((await call(local,'tick',{token:a.token,input:{}})).state,null);
 await call(local,'leave',{token:a.token});
 await call(local,'tick',{token:a.token,input:{}},401);
 console.log('PASS two-client HTTP match, replicated state, invalid join, room capacity, token check, origin/host checks and disconnects.');
 console.log(status.peerAccess?'Second client used private subnet address '+status.lanUrl:'Both clients used loopback; no private interface was available.');
}catch(e){console.log(log);throw e;}
finally{server.kill();}
