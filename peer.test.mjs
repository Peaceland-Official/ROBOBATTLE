import assert from 'node:assert/strict';
import {WifiPeer,encodePairing,decodePairing,sanitizeSDP,candidatePairStatus,localCandidateAddress} from './public/peer.mjs';

const p='000a3920-5155-4e80-aa9b-bfbf518ce49a.local';
const q='778bc737-12a0-4bb4-8e48-38cf2fd4426f.local';
const host='a=candidate:1500740453 1 udp 2122194687 '+p+' 54321 typ host generation 0 network-cost 999';
const other='a=candidate:1 1 udp 2122194687 '+q+' 54322 typ host generation 0';
const publicIP='a=candidate:9 1 udp 2122194687 238.10.51.5 48000 typ host generation 0';
const rflx='a=candidate:9 1 udp 2122194687 8.8.8.8 48000 typ srflx raddr 192.168.3.10 rport 48001';
const privateIP='a=candidate:9 1 udp 2122194687 192.168.4.12 48000 typ host generation 0';
const relay='a=candidate:8 1 udp 2122194687 8.8.8.8 48000 typ relay raddr 0.0.0.0 rport 0';
const sdp=(type,candidates)=>{
 return [
  'v=0','o=- 4334799499879988829 2 IN IP4 127.0.0.1','s=-','t=0 0','a=group:BUNDLE 0',
  'a=extmap-allow-mixed','a=msid-semantic: WMS','m=application 9 UDP/DTLS/SCTP webrtc-datachannel',
  'c=IN IP4 0.0.0.0',...candidates,'a=ice-ufrag:+a72','a=ice-pwd:fbBAAAAAbBBB+ccccc/BBBBfjiZ',
  'a=ice-options:trickle','a=fingerprint:sha-256 '+Array(32).fill('3A').join(':'),
  'a=setup:'+(type==='offer'?'actpass':'active'),'a=mid:0','a=sctp-port:5000','a=max-message-size:262144'
 ].join('\r\n')+'\r\n';
};
const rawCode=(type,sdp)=>'BTRA1.'+Buffer.from(JSON.stringify({type,sdp})).toString('base64url');
const code=encodePairing('offer',sdp('offer',[host,other,relay,rflx,privateIP,publicIP]));
const decoded=decodePairing(code,'offer');
assert.match(decoded.sdp,/54321 typ host/);assert.match(decoded.sdp,/54322 typ host/);
assert(!decoded.sdp.includes('192.168.4.12')&&!decoded.sdp.includes('8.8.8.8')&&!decoded.sdp.includes('238.10.51.5'));
assert(decoded.sdp.endsWith('a=end-of-candidates\r\n'));
assert.throws(()=>encodePairing('offer',sdp('offer',[privateIP])),/did not provide a local/);
assert.throws(()=>decodePairing(code,'answer'),/guest’s reply/);
assert.throws(()=>decodePairing('RB5.broken+snippet','offer'),/full ROBOBATTLE/);
assert.throws(()=>decodePairing(rawCode('offer',sdp('offer',[host])),'offer'),/Build 05/);
const old=rawCode('offer',sanitizeSDP(sdp('offer',[host]),{local:true,type:'offer'}));
const single=encodePairing('offer',sdp('offer',[host]));
assert(single.length<old.length/5);
assert.throws(()=>decodePairing(single.slice(0,-5),'offer'),/incomplete/);
console.log('Sample code length:',old.length,'→',single.length);
assert.throws(()=>decodePairing('BTRA1.'+'x'.repeat(16001),'offer'),/Invalid pairing/);
assert.equal(decodePairing(' '+code+'\n','offer').type,'offer');
for(const notLocal of [privateIP,publicIP,relay,rflx,host.replace('udp','tcp'),host.replace(p,'host.local'),host+' raddr 1',host.replace('1 udp','2 udp')]){
 assert.throws(()=>sanitizeSDP(sdp('offer',[host,notLocal]),{type:'offer'}),/host candidates/);
}
assert.throws(()=>sanitizeSDP(sdp('offer',[host]).replace('c=IN IP4 0.0.0.0','c=IN IP4 8.8.8.8'),{type:'offer'}),/nonlocal connection/);
assert.throws(()=>sanitizeSDP(sdp('offer',[host])+'m=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',{type:'offer'}),/game-data/);
assert.match(sanitizeSDP(sdp('offer',[host]).replace('c=IN IP4 0.0.0.0','c=IN IP4 192.168.5.5'),{local:true,type:'offer'}),/c=IN IP4 0.0.0.0/);
for(const allowed of [p,'10.22.1.3','192.168.1.5','172.19.13.14','fe80::9','fd70:1000::388','::ffff:192.168.123.1'])assert(localCandidateAddress(allowed),allowed);
for(const denied of ['1.2.3.4','100.65.43.2','google.com','x.local','2001:4860:4860::8888','dead:beef::1','::ffff:8.8.8.8','172.32.0.1'])assert(!localCandidateAddress(denied),denied);
const stats=(local,remote)=>new Map([
 ['tx',{type:'transport',selectedCandidatePairId:'pair'}],['pair',{type:'candidate-pair',localCandidateId:'local',remoteCandidateId:'remote'}],
 ['local',{type:'local-candidate',candidateType:'host',protocol:'udp',address:local}],['remote',{type:'remote-candidate',candidateType:'host',protocol:'udp',address:remote}]
]);
assert.equal(candidatePairStatus(stats('192.168.4.5','192.168.4.6')),'local');
assert.equal(candidatePairStatus(stats(p,'192.168.4.6')),'local');
assert.equal(candidatePairStatus(stats(undefined,undefined)),'local');
assert.equal(candidatePairStatus(stats('192.168.4.5','8.8.8.8')),'blocked');
let s=stats('192.168.4.5','192.168.4.6');s.get('remote').candidateType='relay';assert.equal(candidatePairStatus(s),'blocked');
assert.equal(candidatePairStatus(new Map()),'unknown');
assert.equal(new WifiPeer().send({input:{}}),false);
console.log('PASS local mDNS/UDP only, malformed pairing and nonlocal SDP rejection, selected ICE checks, and closed send.');

class TestChannel extends EventTarget{
 constructor(){super();this.label='arena';this.readyState='connecting';this.bufferedAmount=0;}
 send(data){queueMicrotask(()=>this.peer?.dispatchEvent(new MessageEvent('message',{data})));}
 open(){this.readyState='open';this.dispatchEvent(new Event('open'));}
 close(){this.readyState='closed';this.dispatchEvent(new Event('close'));}
}
const instances=[];
class TestPC extends EventTarget{
 constructor(config){
  super();this.signalingState='stable';this.connectionState='new';this.iceConnectionState='new';
  this.iceGatheringState='complete';this.route=stats('192.168.2.10','192.168.2.11');instances.push(this);
  assert.deepEqual(config.iceServers,[],'No outside network services in RTC config');
 }
 createDataChannel(label,options){assert.equal(label,'arena');assert(options.ordered);return this.channel=new TestChannel();}
 createOffer(){return {type:'offer',sdp:sdp('offer',[host])};}
 createAnswer(){return {type:'answer',sdp:sdp('answer',[other])};}
 async setLocalDescription(desc){this.localDescription=desc;this.signalingState=desc.type==='offer'?'have-local-offer':'stable';}
 async setRemoteDescription(desc){
  this.remoteDescription=desc;
  if(desc.type==='answer'){
   this.signalingState='stable';
   const remote=instances[1];
   remote.channel=new TestChannel();this.channel.peer=remote.channel;remote.channel.peer=this.channel;
   remote.dispatchEvent(Object.assign(new Event('datachannel'),{channel:remote.channel}));
   for(const pc of [this,remote]){pc.connectionState='connected';pc.iceConnectionState='connected';pc.channel.open();}
  }
 }
 async getStats(){return this.route;}
 close(){this.signalingState='closed';this.connectionState='closed';}
}
const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
globalThis.RTCPeerConnection=TestPC;
const opened=[],received=[],states=[];
const hostPeer=new WifiPeer({onOpen:()=>opened.push('host'),onState:s=>states.push(s)});
const guestPeer=new WifiPeer({onOpen:()=>opened.push('guest'),onMessage:m=>received.push(m)});
const invite=await hostPeer.offer();
const response=await guestPeer.answer(invite);
await hostPeer.accept(response);
await wait(10);
assert.deepEqual(opened.sort(),['guest','host']);
assert.equal(hostPeer.send({input:{right:true}}),true);
await wait(10);
assert.deepEqual(received,[{input:{right:true}}]);
const hostPC=instances[0];hostPC.connectionState='disconnected';
hostPC.dispatchEvent(new Event('connectionstatechange'));
assert.equal(hostPeer.send({input:{right:true}}),false);
hostPC.route=stats('192.168.2.10','8.8.8.8');
hostPC.connectionState='connected';hostPC.dispatchEvent(new Event('connectionstatechange'));
await wait(10);assert.equal(states.at(-1),'failed');
assert.equal(hostPeer.send({input:{right:true}}),false);
guestPeer.close();
console.log('PASS mocked two-peer offer, reply, game data, and disconnect/reconnect route check.');
