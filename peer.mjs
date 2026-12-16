// Manual, serverless local-network pairing. Offers contain only WebRTC data
// channels and link-local mDNS host candidate names. There is no STUN or TURN.
const PREFIX='BTRA1.';
const MDNS=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.local\.?$/i;
const MAX_CODE=16000;
const MAX_MESSAGE=32768;
const pause=ms=>new Promise(ok=>setTimeout(ok,ms));

function isCandidate(line){
 const m=/^a=candidate:([a-z0-9+\/]{1,32})\s+1\s+udp\s+(\d{1,10})\s+(\S+)\s+(\d{1,5})\s+typ\s+host((?: [a-z-]+ \d+){0,6})$/i.exec(line);
 if(!m||!MDNS.test(m[3])||Number(m[2])>4294967295||Number(m[4])<1||Number(m[4])>65535)return false;
 const ext=m[5].trim().split(/ +/);
 if(ext[0]&&ext.some((x,i)=>i%2===0&&!['generation','network-id','network-cost'].includes(x.toLowerCase())))return false;
 return true;
}
// Local descriptions can contain unrelated ICE candidates; discard those before
// sharing. An incoming description with any unsupported candidate is refused.
export function sanitizeSDP(sdp,{local=false,type}={}){
 if(typeof sdp!=='string'||sdp.length>11000||!['offer','answer'].includes(type))throw Error('Invalid pairing description.');
 const lines=sdp.split(/\r?\n/).filter(Boolean);
 let media=0,candidates=0,sawVersion=0,seenConnection=0,ufrag=0,pwd=0,fp=0,setup=0,sctp=0;
 const output=[];
 for(const line of lines){
  if(/[^\x20-\x7e]/.test(line)||line.length>450)throw Error('Invalid pairing description.');
  if(line.startsWith('a=candidate:')){
   if(media!==1||!isCandidate(line)){
    if(local)continue;
    throw Error('Only same-network mDNS host candidates are allowed.');
   }
   if(++candidates>32)throw Error('Too many network candidates.');
   output.push(line);continue;
  }
  if(line.startsWith('a=ice-options:')||line==='a=end-of-candidates')continue;
  if(/^v=0$/.test(line)){if(++sawVersion>1)throw Error('Invalid pairing version.');}
  else if(line.startsWith('o=')){
   if(!/^o=[\w-]{1,24} \d{1,24} \d{1,12} IN IP[46] \S+$/.test(line))throw Error('Invalid pairing origin.');
   if(local){output.push(line.replace(/ IN IP[46] \S+$/,' IN IP4 127.0.0.1'));continue;}
   if(!/ IN IP[46] (?:127\.0\.0\.1|0\.0\.0\.0|::1|::)$/.test(line))throw Error('Pairing code contains a nonlocal origin.');
  }
  else if(/^s=-$|^t=0 0$/.test(line)){}
  else if(/^a=group:BUNDLE [a-zA-Z0-9_-]{1,32}$|^a=mid:[a-zA-Z0-9_-]{1,32}$|^a=extmap-allow-mixed$|^a=msid-semantic: ?WMS(?: [a-zA-Z0-9_-]{1,64})?$/.test(line)){}
  else if(line.startsWith('m=')){
   if(++media!==1||!/^m=application \d{1,5} UDP\/DTLS\/SCTP webrtc-datachannel$/.test(line))
    throw Error('This code must contain just one game-data channel.');
  }
  else if(line.startsWith('c=')){
   if(++seenConnection>1||!/^c=IN IP[46] \S+$/.test(line))throw Error('Invalid connection address.');
   if(local){output.push('c=IN IP4 0.0.0.0');continue;}
   if(!/^c=IN IP4 (?:0\.0\.0\.0|127\.0\.0\.1)$|^c=IN IP6 (?:::|::1)$/.test(line))
    throw Error('Pairing code contains a nonlocal connection address.');
  }
  else if(/^a=ice-ufrag:[a-zA-Z0-9+\/]{4,256}$/.test(line)){ufrag++;}
  else if(/^a=ice-pwd:[a-zA-Z0-9+\/]{22,256}$/.test(line)){pwd++;}
  else if(/^a=fingerprint:sha-256 (?:[a-f0-9]{2}:){31}[a-f0-9]{2}$/i.test(line)){fp++;}
  else if(/^a=setup:(?:actpass|active|passive)$/.test(line)){
   if((type==='offer')!==(line==='a=setup:actpass'))throw Error('Wrong pairing setup.');
   setup++;
  }
  else if(/^a=sctp-port:\d{1,5}$/.test(line)){sctp++;}
  else if(/^a=max-message-size:\d{1,10}$/.test(line)){}
  else throw Error('Pairing description contains unsupported settings.');
  output.push(line);
 }
 if(!candidates)throw Error('This browser did not provide a local Wi-Fi candidate. Keep both devices on the same Wi-Fi and try Safari without a VPN.');
 if(sawVersion!==1||media!==1||seenConnection!==1||ufrag!==1||pwd!==1||fp!==1||setup!==1||sctp!==1)
  throw Error('Pairing description is incomplete.');
 return output.join('\r\n')+'\r\na=end-of-candidates\r\n';
}
function bytesToBase64(bytes){
 let s='';for(const x of bytes)s+=String.fromCharCode(x);
 return btoa(s).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
}
function base64ToText(b64){
 const bytes=Uint8Array.from(atob(b64.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
export function encodePairing(type,sdp){
 const body=JSON.stringify({type,sdp:sanitizeSDP(sdp,{local:true,type})});
 const code=PREFIX+bytesToBase64(new TextEncoder().encode(body));
 if(code.length>MAX_CODE)throw Error('Pairing code is too large.');
 return code;
}
export function decodePairing(code,expected){
 if(typeof code!=='string'||code.length>MAX_CODE+4)throw Error('Invalid pairing code.');
 const s=code.trim();
 if(!s.startsWith(PREFIX)||!/^[a-z0-9_-]+$/i.test(s.slice(PREFIX.length)))throw Error('Paste the full Arena pairing code.');
 let v;try{v=JSON.parse(base64ToText(s.slice(PREFIX.length)));}catch{throw Error('Paste the full Arena pairing code.');}
 if(!v||!['offer','answer'].includes(expected)||v.type!==expected)throw Error(expected==='offer'?'Paste the host’s invite code.':'Paste the guest’s reply code.');
 return {type:expected,sdp:sanitizeSDP(v.sdp,{type:expected})};
}
function privateV4(address){
 const octets=address.split('.');
 if(octets.length!==4||octets.some(n=>!/^(?:0|[1-9]\d{0,2})$/.test(n)||Number(n)>255))return false;
 const [a,b]=octets.map(Number);
 return a===10||a===127||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&b===168);
}
export function localCandidateAddress(address){
 if(typeof address!=='string')return false;
 const ip=address.toLowerCase().split('%')[0];
 if(MDNS.test(ip)||privateV4(ip))return true;
 if(ip.startsWith('::ffff:'))return privateV4(ip.slice(7));
 return ip==='::1'||/^(?:fe[89ab][0-9a-f]|f[cd][0-9a-f]{2}):[0-9a-f:]+$/.test(ip);
}
export function candidatePairStatus(stats){
 const entries=[...stats.values()];
 const tries=entries.filter(x=>x.type==='transport'&&x.selectedCandidatePairId).map(x=>stats.get(x.selectedCandidatePairId));
 const pair=tries.find(x=>x?.type==='candidate-pair')||entries.find(x=>x.type==='candidate-pair'&&(x.selected===true||x.nominated===true&&x.state==='succeeded'));
 if(!pair)return 'unknown';
 const peers=[stats.get(pair.localCandidateId),stats.get(pair.remoteCandidateId)]; 
 for(const p of peers){
  if(!p)continue;
  if(p.candidateType&&p.candidateType!=='host')return 'blocked';
  if(p.protocol&&p.protocol.toLowerCase()!=='udp')return 'blocked';
  if([p.address,p.ip].some(a=>a&&a!=='0.0.0.0'&&a!=='::'&&!localCandidateAddress(a)))return 'blocked';
 }
 return peers.every(p=>p?.candidateType==='host'&&p.protocol?.toLowerCase()==='udp')?'local':'unknown';
}

export class WifiPeer{
 constructor({onOpen=()=>{},onMessage=()=>{},onState=()=>{}}={}){
  this.onOpen=onOpen;this.onMessage=onMessage;this.onState=onState;this.pc=null;this.dc=null;this.ready=false;this.epoch=0;this.auditTimer=null;this.everOpen=false;this.checking=false;
 }
 _notify(s,e){this.onState(s,e);}
 _dispose(){
  this.epoch++;this.ready=false;this.everOpen=false;this.checking=false;
  clearInterval(this.auditTimer);this.auditTimer=null;
  const pc=this.pc,dc=this.dc;this.pc=null;this.dc=null;
  if(dc&&dc.readyState!=='closed')dc.close();
  if(pc&&pc.signalingState!=='closed')pc.close();
 }
 close(){this._dispose();this._notify('closed');}
 _fail(e){
  this._dispose();this._notify('failed',e);
 }
 _start(){
  if(this.pc)throw Error('Close the current Wi-Fi pairing before starting another.');
  if(typeof RTCPeerConnection!=='function'||globalThis.isSecureContext===false)
   throw Error('This browser needs to open Arena at its HTTPS address for iPad pairing.');
  const pc=this.pc=new RTCPeerConnection({iceServers:[],iceTransportPolicy:'all',bundlePolicy:'max-bundle'});
  const monitor=()=>{
   if(this.pc!==pc)return;
   if(pc.connectionState==='failed'||pc.iceConnectionState==='failed'){
    this._fail(Error('The local connection failed. Check both iPads are on the same Wi-Fi and try again.'));
   }else if((pc.connectionState==='disconnected'||pc.iceConnectionState==='disconnected')&&this.ready){
    this.ready=false;this._notify('connecting');
   }else if(pc.connectionState==='connected'&&this.dc?.readyState==='open'&&!this.ready){
    void this._verifyRoute(pc,this.dc,true);
   }
  };
  pc.addEventListener('connectionstatechange',monitor);
  pc.addEventListener('iceconnectionstatechange',monitor);
  return pc;
 }
 _channel(dc,pc){
  if(this.dc||dc.label!=='arena'){dc.close();return;}
  this.dc=dc;
  dc.addEventListener('open',()=>{void this._verifyRoute(pc,dc,true);});
  dc.addEventListener('message',e=>{
   if(!this.ready||dc!==this.dc||typeof e.data!=='string'||e.data.length>MAX_MESSAGE)return;
   let obj;try{obj=JSON.parse(e.data);}catch{return;}
   if(obj&&typeof obj==='object'&&!Array.isArray(obj))this.onMessage(obj);
  });
  dc.addEventListener('close',()=>{
   if(this.dc===dc){this._dispose();this._notify('closed');}
  });
  dc.addEventListener('error',()=>{
   if(this.dc===dc)this._fail(Error('The local match disconnected.'));
  });
 }
 async _verifyRoute(pc,dc,enable=false){
  if(this.pc!==pc||this.dc!==dc||this.checking)return;
  this.checking=true;
  const epoch=this.epoch;
  // WebKit can redact addresses. mDNS-only SDP remains the primary guard;
  // where the browser exposes its route, deny public or relayed selections.
  let status='unknown';
  for(let i=0,n=enable?6:1;i<n&&status==='unknown';i++){
   if(this.epoch!==epoch||this.dc!==dc)return;
   if(typeof pc.getStats!=='function')break;
   try{status=candidatePairStatus(await pc.getStats());}catch{break;}
   if(status==='unknown'&&i+1<n)await pause(75);
  }
  if(this.epoch!==epoch||this.dc!==dc)return;
  this.checking=false;
  if(status==='blocked'){this._fail(Error('The browser selected a nonlocal route. The match was blocked.'));return;}
  if(enable&&pc.connectionState!=='disconnected'&&pc.iceConnectionState!=='disconnected'&&dc.readyState==='open'){
   const notify=!this.ready;
   this.ready=true;
   if(!this.auditTimer)this.auditTimer=setInterval(()=>void this._verifyRoute(pc,dc),1250);
   if(notify)this._notify('open');
   if(!this.everOpen){this.everOpen=true;this.onOpen();}
  }
 }
 async _gather(pc,type){
  if(pc.iceGatheringState!=='complete')await new Promise((ok,fail)=>{
   const timer=setTimeout(()=>{cleanup();fail(Error('The browser could not gather local Wi-Fi candidates.'));},8000);
   const check=()=>{if(pc.iceGatheringState==='complete'){cleanup();ok();}};
   const cleanup=()=>{clearTimeout(timer);pc.removeEventListener('icegatheringstatechange',check);};
   pc.addEventListener('icegatheringstatechange',check);check();
  });
  if(pc!==this.pc)throw Error('Pairing was closed.');
  return encodePairing(type,pc.localDescription?.sdp);
 }
 async offer(){
  try{
   const pc=this._start();this._notify('gathering');this._channel(pc.createDataChannel('arena',{ordered:true}),pc);
   await pc.setLocalDescription(await pc.createOffer());
   const code=await this._gather(pc,'offer');if(!this.ready)this._notify('waiting');return code;
  }catch(e){if(this.pc)this._fail(e);throw e;}
 }
 async answer(code){
  const remote=decodePairing(code,'offer');
  try{
   const pc=this._start();this._notify('gathering');
   pc.addEventListener('datachannel',e=>{if(this.pc===pc)this._channel(e.channel,pc);else e.channel.close();});
   await pc.setRemoteDescription(remote);await pc.setLocalDescription(await pc.createAnswer());
   const reply=await this._gather(pc,'answer');if(!this.ready)this._notify('waiting');return reply;
  }catch(e){if(this.pc)this._fail(e);throw e;}
 }
 async accept(code){
  const remote=decodePairing(code,'answer');
  if(this.pc?.signalingState!=='have-local-offer')throw Error('Create a host invite before pasting a reply.');
  this._notify('connecting');
  try{await this.pc.setRemoteDescription(remote);}catch(e){this._fail(e);throw e;}
 }
 send(obj){
  if(!this.ready||this.dc?.readyState!=='open'||this.dc.bufferedAmount>MAX_MESSAGE*2||!obj||typeof obj!=='object'||Array.isArray(obj))return false;
  try{
   const data=JSON.stringify(obj);if(data.length>MAX_MESSAGE)return false;
   this.dc.send(data);return true;
  }catch{return false;}
 }
}
