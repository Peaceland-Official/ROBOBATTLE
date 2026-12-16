const ORIGIN='https://peaceland-official.github.io';
const words=['Bolt','Gear','Spark','Leaf','Comet','Circuit','Spring','Pixel','Dash','Claw','Bloom','Glint','Jet','Core','Flare','Wave'];
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const unavailable=()=>fail('That code is unavailable. Ask your friend to create a new one.',404);
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const hex=a=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
const hash=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
const token=()=>hex(random(24));
const pin=()=>{const a=new Uint32Array(1);do{crypto.getRandomValues(a);}while(a[0]>=4294900000);return String(a[0]%100000).padStart(5,'0');};
const proof=()=>Array.from(random(4),n=>words[n&15]).join(' ');
const isCode=s=>typeof s==='string'&&/^\d{5}$/.test(s);
const isToken=s=>typeof s==='string'&&/^[a-f0-9]{48}$/.test(s);
function data(s,allowed){
 if(typeof s!=='string'||!/^RB5\.[A-Za-z0-9_-]{60,2000}$/.test(s))throw fail('Invalid Wi-Fi pairing data.');
 try{const first=atob(s.slice(4,8).replace(/-/g,'+').replace(/_/g,'/')).charCodeAt(0);if(!allowed.includes(first))throw Error();}
 catch{throw fail('Invalid Wi-Fi pairing data.');}
 return s;
}
async function read(req){
 if(!req.headers.get('content-type')?.startsWith('application/json'))throw fail('JSON required.',415);
 const stream=req.body?.getReader();if(!stream)throw fail('Missing request.');
 const chunks=[];let size=0;
 for(;;){const {value,done}=await stream.read();if(done)break;if((size+=value.byteLength)>3000){await stream.cancel();throw fail('Request too large.',413);}chunks.push(value);}
 try{const v=JSON.parse(await new Response(new Blob(chunks)).text());if(v&&typeof v==='object'&&!Array.isArray(v))return v;}catch{}
 throw fail('Invalid request.');
}
function networkKey(value){
 const ip=(value||'').toLowerCase().trim();
 if(/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)&&ip.split('.').every(n=>Number(n)<=255))return ip;
 if(/^[a-f0-9:]+$/.test(ip)&&ip.includes(':')){
  const pieces=ip.split('::');if(pieces.length>2)return null;
  const left=pieces[0]?pieces[0].split(':'):[],right=pieces.length>1&&pieces[1]?pieces[1].split(':'):[];
  if(left.concat(right).some(x=>!/^([a-f0-9]{1,4})$/.test(x)))return null;
  const missing=8-left.length-right.length;
  if(pieces.length===2?missing<1:missing!==0)return null;
  return left.concat(Array(missing).fill('0'),right).slice(0,4).map(x=>x.padStart(4,'0')).join(':');
 }
 return null;
}
const sql=(env,query,...params)=>env.DB.prepare(query).bind(...params);
async function handle(req,env,path,ctx){
 const body=await read(req),now=Date.now(),minute=Math.floor(now/60000);
 const net=networkKey(req.headers.get('CF-Connecting-IP'));
 if(!net)throw fail('Couldn’t verify your network. Try again from Safari on Wi-Fi.',503);
 const secret=await sql(env,'SELECT salt FROM pairing_secret WHERE id=1').first('salt');
 // Never store raw participant IP addresses or expose peer metadata in API errors.
 const network=await hash(secret+':network:'+net);
 const rateTag=await hash(secret+':rate:'+net+':'+path);
 if(path==='create'||path==='join'){
  const rate=await sql(env,`INSERT INTO pairing_rate VALUES(?,?,1)
   ON CONFLICT(bucket,minute) DO UPDATE SET count=count+1 RETURNING count`,rateTag,minute).first('count');
  if(rate>(path==='create'?5:10))throw fail('Too many tries. Wait a minute and try again.',429);
 }
 ctx.waitUntil(env.DB.batch([sql(env,'DELETE FROM pairing_invites WHERE expires<=?',now),sql(env,'DELETE FROM pairing_rate WHERE minute<?',minute-2)]).catch(()=>{}));
 if(path==='create'){
  const offer=data(body.offer,[0]), host=token(), auth=await hash(host), expires=now+120000;
  for(let i=0;i<8;i++){
   const code=pin(),row=await sql(env,`INSERT INTO pairing_invites(code,network,host,offer,expires)
    VALUES(?,?,?,?,?) ON CONFLICT(code) DO NOTHING RETURNING code`,code,network,auth,offer,expires).first();
   if(row)return {code,host,expires};
  }
  throw fail('Couldn’t make a code right now. Try again.',503);
 }
 if(!isCode(body.code))throw fail('Enter a five-digit code.');
 const base=[body.code,network,now];
 if(path==='join'){
  const guest=token(),p=proof();
  const row=await sql(env,`UPDATE pairing_invites SET guest=?,proof=?
   WHERE code=? AND network=? AND expires>? AND guest IS NULL AND approved=0 RETURNING expires`,await hash(guest),p,...base).first();
  if(!row)throw unavailable();
  return {guest,proof:p,expires:row.expires};
 }
 const hostAction=['host','approve','reject','close'].includes(path);
 const secretToken=hostAction?body.host:body.guest;
 if(!isToken(secretToken))throw unavailable();
 const auth=await hash(secretToken);
 const where='code=? AND network=? AND expires>? AND '+(hostAction?'host=?':'guest=?');
 const args=[...base,auth];
 if(path==='host'){
  const row=await sql(env,'SELECT proof,approved,answer FROM pairing_invites WHERE '+where,...args).first();
  if(!row)throw unavailable();
  return {proof:row.proof,approved:!!row.approved,answer:row.answer};
 }
 if(path==='approve'||path==='reject'){
  if(typeof body.proof!=='string'||body.proof.length>28)throw unavailable();
  const change=path==='approve'?'approved=1':'guest=NULL,proof=NULL';
  const row=await sql(env,'UPDATE pairing_invites SET '+change+' WHERE '+where+' AND approved=0 AND proof=? AND guest IS NOT NULL RETURNING code',...args,body.proof).first();
  if(!row)throw unavailable();
  return {ok:true};
 }
 if(path==='close'){
  await sql(env,'DELETE FROM pairing_invites WHERE '+where,...args).run();return {ok:true};
 }
 if(path==='guest'){
  const row=await sql(env,'SELECT approved,offer FROM pairing_invites WHERE '+where,...args).first();
  if(!row)throw unavailable();
  return {offer:row.approved?row.offer:null};
 }
 if(path==='answer'){
  const answer=data(body.answer,[1,2]);
  const row=await sql(env,'UPDATE pairing_invites SET answer=? WHERE '+where+' AND approved=1 AND (answer IS NULL OR answer=?) RETURNING code',answer,...args,answer).first();
  if(!row)throw unavailable();
  return {ok:true};
 }
 throw fail('Not found.',404);
}
export default {async fetch(req,env,ctx){
 const path=new URL(req.url).pathname;
 const headers={'cache-control':'no-store','content-type':'application/json','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','vary':'Origin'};
 const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
 if(path==='/health'&&req.method==='GET')return reply(200,{ok:!!(await env.DB.prepare('SELECT 1 FROM pairing_secret WHERE id=1').first())});
 if(req.headers.get('origin')!==ORIGIN)return reply(403,{error:'Open pairing from ROBOBATTLE.'});
 Object.assign(headers,{'access-control-allow-origin':ORIGIN,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'Content-Type'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||!/^\/v1\/(create|join|host|approve|reject|close|guest|answer)$/.test(path))return reply(404,{error:'Not found.'});
 try{return reply(200,await handle(req,env,path.slice(4),ctx));}
 catch(e){return reply(e.status||503,{error:e.status?e.message:'Pairing is temporarily unavailable.'});}
}};
