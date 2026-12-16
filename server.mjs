import http from 'node:http';
import os from 'node:os';
import {createReadStream} from 'node:fs';
import {stat,realpath} from 'node:fs/promises';
import {randomBytes,randomInt} from 'node:crypto';
import {resolve,dirname,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {makeMatch,step} from './public/sim.mjs';

if(Number(process.versions.node.split('.')[0])<20)throw new Error('Use Node.js 20 or newer to host this game.');
const self=fileURLToPath(import.meta.url);
const direct=process.argv[1]&&resolve(process.argv[1])===self;
const root=await realpath(resolve(dirname(self),'public'));
const port=Number(process.env.ARENA_PORT??8787);
if(!Number.isInteger(port)||port<1024||port>65535) throw new Error('ARENA_PORT must be between 1024 and 65535.');
const idle={left:false,right:false,jump:false,guard:false,move:-1};
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpeg':'image/jpeg','.jpg':'image/jpeg','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.bin':'application/octet-stream','.wasm':'application/wasm','.woff2':'font/woff2','.ico':'image/x-icon','.txt':'text/plain; charset=utf-8'};
function octets(s){
 if(typeof s!=='string'||!/^\d{1,3}(\.\d{1,3}){3}$/.test(s))return null;
 const p=s.split('.').map(Number);return p.every(x=>x<=255)?p:null;
}
export function privateIP(s){
 const p=octets(s);return !!p&&(p[0]===10||p[0]===172&&p[1]>=16&&p[1]<=31||p[0]===192&&p[1]===168);
}
function int(s){return octets(s)?.reduce((a,o)=>(a<<8)|o,0);}
export function subnetMatch(local,peer,netmask){
 return privateIP(local)&&privateIP(peer)&&octets(netmask)!==null&&int(netmask)!==0&&(int(local)&int(netmask))===(int(peer)&int(netmask));
}
let interfaces={};
try{if(direct)interfaces=os.networkInterfaces();}catch(e){
 console.warn('Network interfaces are unavailable; listening only on this computer.');
}
const network=Object.entries(interfaces).flatMap(([name,xs])=>(xs||[]).map(x=>({...x,name})))
 .filter(x=>(x.family==='IPv4'||x.family===4)&&!x.internal&&x.netmask&&privateIP(x.address));
const arg=process.argv.find(x=>x.startsWith('--ip='))?.slice(5);
const localOnly=process.argv.includes('--local-only');
if(localOnly&&arg)throw new Error('Choose either --local-only or --ip=ADDRESS.');
if(arg&&!network.some(n=>n.address===arg))throw new Error('The requested IP is not a private interface on this computer.');
function preference(n){
 const name=n.name.toLowerCase();
 if(/wireless|wi.?fi|wlan|^wl|airport/.test(name)) return 2;
 if(/docker|virtual|vpn|tailscale|veth|wsl|hyper-v|vmware|tun[0-9]|loopback/.test(name))return 0;
 return 1;
}
const lan=localOnly?null:arg?network.find(n=>n.address===arg):network.filter(n=>preference(n)>0).sort((a,b)=>preference(b)-preference(a))[0];
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const roomCode=()=>Array.from({length:5},()=>alphabet[randomInt(alphabet.length)]).join('');
const occupant=fighter=>({token:randomBytes(24).toString('hex'),fighter,last:Date.now(),input:{...idle}});
let room=null,activeLan=false;
const limited=new Map();
const now=()=>Date.now();
function reply(res,n,obj){
 res.writeHead(n,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
 res.end(JSON.stringify(obj));
}
function reject(res,n,error){reply(res,n,{error});}
const fighters=new Set(['billy','bob','lily','eree']);
const arenas=new Set(['factory','treetops']);
function auth(body){
 if(!room||typeof body.token!=='string'||! /^[0-9a-f]{48}$/.test(body.token))return -1;
 return room.slots.findIndex(x=>x?.token===body.token);
}
function resetMatch(){
 room.match=makeMatch({fighters:room.slots.map(x=>x.fighter),arena:room.arena,solo:false});
 for(const p of room.slots) p.input={...idle};
}
function expire(){
 if(!room)return;
 const t=now(), [a,b]=room.slots;
 if(t-a.last>(b?90000:300000)){room=null;return;}
 if(b&&t-b.last>90000){room.slots[1]=null;room.match=null;}
}
function permittedAttempt(ip){
 const t=now();
 if(limited.size>=256) for(const [k,v] of limited)if(v.until<t)limited.delete(k);
 if(limited.size>=256&&!limited.has(ip))return false;
 let count=limited.get(ip);
 if(!count||count.until<t){count={until:t+30000,count:0};limited.set(ip,count);}
 return ++count.count<=16;
}
function getAction(input){
 const x=input&&typeof input==='object'?input:{};
 return {left:x.left===true,right:x.right===true,guard:x.guard===true,jump:x.jump===true,
         move:Number.isInteger(x.move)&&x.move>=0&&x.move<=3?x.move:-1};
}
async function requestBody(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return null;
 if(Number(req.headers['content-length']||0)>2048)return null;
 const buf=[];let len=0;
 for await(const c of req){
  len+=c.length;if(len>2048)return null;
  buf.push(c);
 }
 try{
  const v=JSON.parse(Buffer.concat(buf).toString('utf8'));return v&&typeof v==='object'&&!Array.isArray(v)?v:null;
 }catch{return null;}
}
function finishRoom(player){
 if(player===0){room=null;}else{room.slots[1]=null;room.match=null;}
}
async function api(req,res,path,ip,origin,local){
 if(req.method==='GET'&&path==='/api/status'){
  // Status is intended for the local installation only, never a public relay.
  return reply(res,200,{lan:true,peerAccess:activeLan,lanUrl:local&&activeLan?'http://'+lan.address+':'+port:undefined});
 }
 if(req.method!=='POST'||!['/api/host','/api/join','/api/tick','/api/leave','/api/rematch'].includes(path))
  return reject(res,404,'Unknown local game action.');
 const rawOrigin=req.headers.origin;
 if((rawOrigin&&rawOrigin!==origin)||['cross-site','same-site'].includes(req.headers['sec-fetch-site']))
  return reject(res,403,'Open the game at the host address shown by the launcher.');
 const body=await requestBody(req);
 if(!body)return reject(res,400,'Invalid game request.');
 expire();
 if(path==='/api/host'||path==='/api/join'){
  if(!permittedAttempt(ip))return reject(res,429,'Too many tries. Wait 30 seconds and try again.');
  const fighter=body.fighter;
  if(!fighters.has(fighter))return reject(res,400,'Choose a fighter first.');
  if(path==='/api/host'){
   const arena=body.arena??'factory';
   if(!arenas.has(arena))return reject(res,400,'Choose an arena first.');
   if(room)return reject(res,409,'There is already a room on this host.');
   const p=occupant(fighter);
   room={code:roomCode(),arena,slots:[p,null],match:null};
   return reply(res,200,{token:p.token,player:0,code:room.code});
  }
  const code=typeof body.code==='string'?body.code.trim().toUpperCase():'';
  if(!room||code!==room.code)return reject(res,404,'That room code was not found.');
  if(room.slots[1])return reject(res,409,'This room already has two fighters.');
  const p=occupant(fighter);
  room.slots[1]=p;room.slots[0].last=now();
  try{resetMatch();}catch(e){room.slots[1]=null;room.match=null;throw e;}
  return reply(res,200,{token:p.token,player:1,code:room.code});
 }
 const player=auth(body);
 if(player<0)return reject(res,401,'This room closed. Start or join another match.');
 if(path==='/api/leave'){finishRoom(player);return reply(res,200,{ok:true});}
 const p=room.slots[player];p.last=now();
 if(path==='/api/rematch'){
  if(!room.slots[1]||!room.match)return reject(res,409,'Both fighters must be in the room.');
  if(player!==0)return reject(res,403,'The room host starts the rematch.');
  if(room.match.result===null)return reject(res,409,'Finish the current match first.');
  resetMatch();
  return reply(res,200,{state:room.match,player,connected:true});
 }
 const input=getAction(body.input);
 // Held movement is latest-value; short actions survive until a simulation frame consumes them.
 p.input={...input,jump:input.jump||p.input.jump,move:input.move===-1?p.input.move:input.move};
 return reply(res,200,{state:room.match,player,connected:room.slots[1]!==null});
}
async function file(req,res,url){
 if(req.method!=='GET'&&req.method!=='HEAD'){return reject(res,405,'Only game files can be requested here.');}
 let p;try{p=decodeURIComponent(url.pathname);}catch{return reject(res,400,'Invalid path.');}
 if(p==='/') p='/index.html';
 if(p.includes('\\')||p.includes('\0')||p.split('/').some(x=>x.startsWith('.')))
  return reject(res,404,'Game file not found.');
 const type=mime[extname(p)];
 if(!type)return reject(res,404,'Game file not found.');
 try{
  const absolute=await realpath(resolve(root,'.'+p));
  if(!absolute.startsWith(root+sep))return reject(res,404,'Game file not found.');
  const st=await stat(absolute);
  if(!st.isFile())return reject(res,404,'Game file not found.');
  res.writeHead(200,{'Content-Type':type,'Content-Length':st.size,'Cache-Control':'no-cache'});
  if(req.method==='HEAD')res.end();else createReadStream(absolute).on('error',()=>res.destroy()).pipe(res);
 }catch{return reject(res,404,'Game file not found.');}
}
function listen(ip,netmask){
 const local=ip==='127.0.0.1';
 const allowed=new Set([ip+':'+port,...(local?['localhost:'+port]:[])]);
 const server=http.createServer({requestTimeout:10000,headersTimeout:5000},async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Frame-Options','DENY');
  const peer=req.socket.remoteAddress;
  if(local?peer!=='127.0.0.1':!subnetMatch(ip,peer,netmask))return reject(res,403,'Wi-Fi peers must be on the host’s private subnet.');
  // A fixed expected Host also rejects DNS rebinding, aliases and forward-proxy tricks.
  if(!allowed.has(req.headers.host))return reject(res,421,'Use the local game link printed by the launcher.');
  let url;try{
   if(!req.url?.startsWith('/')||req.url.startsWith('//'))throw Error();
   url=new URL(req.url,'http://'+req.headers.host);
  }catch{return reject(res,400,'Invalid game URL.');}
  try{
   if(url.pathname.startsWith('/api/'))await api(req,res,url.pathname,peer,'http://'+req.headers.host,local);
   else await file(req,res,url);
  }catch(e){
   console.error('Request failed:',e.message);
   if(!res.headersSent)reject(res,500,'The local host hit an error. Check the hosting window.');
   else res.destroy();
  }
 });
 server.maxConnections=32;
 return new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,ip,()=>ok(server));});
}
if(direct){
const listeners=[await listen('127.0.0.1')];
if(lan){try{listeners.push(await listen(lan.address,lan.netmask));}catch(e){
 console.warn('Could not open the Wi-Fi address. Other devices cannot join:',e.message);
}}
activeLan=listeners.length>1;
console.log('\n  BILLY THE ROBOT BATTLE ARENA');
console.log('  On this computer: http://127.0.0.1:'+port);
if(activeLan){
 console.log('  On your Wi-Fi:   http://'+lan.address+':'+port+' ('+lan.name+')');
 console.log('  Host a room in the game, then share the Wi-Fi link and room code.');
}else console.log('  No Wi-Fi address is listening; solo still works on this computer.');
console.log('  Keep this window open. Press Ctrl+C to stop.\n');
let stamp=performance.now(),acc=0;
setInterval(()=>{
 const t=performance.now();acc=Math.min(acc+t-stamp,100);stamp=t;
 while(acc>=1000/60){
  acc-=1000/60;
  if(!room?.match||!room.slots[1])continue;
  const inputs=room.slots.map(p=>now()-p.last<450?p.input:idle);
  step(room.match,inputs,1/60);
  for(const x of room.slots){x.input.move=-1;x.input.jump=false;}
 }
},8);
setInterval(expire,2500);
}
