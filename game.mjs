import {DT, ROSTER, ARENAS, NO, makeMatch, step} from './sim.mjs?v=09';
import {bindStick} from './stick.mjs?v=08';
import {WifiPeer} from './peer.mjs?v=05';
import {preload, arena, preview, match, render} from './render.mjs?v=09';
const $=s=>document.querySelector(s), btn=s=>$(s), set=(s,value)=>$(s).textContent=value, display=(s,b)=>$(s).hidden=!b;
let fighter='billy', state=null, mode='menu', lan=null, access=null, connecting=false, paused=false, shownResult=false, msgTO, cpuSelect=$('#cpu'), lastFrame=0, acc=0,lastUI=0, lastEvent=0, lastLAN=0, netInFlight=false, netErrors=0, ready=false;
let move=-1,jump=false,move2=-1,jump2=false,shared=false,peer=null,peerRole='',peerOpen=false,remoteInput={...NO},remoteAt=0,pairBusy=false;
const touch2=new Map();
let stick1=0,stick2=0;
const resetStick1=bindStick($('#stick-one'),()=>mode==='battle'&&!paused&&!state?.result,n=>stick1=n);
const resetStick2=bindStick($('#stick-two'),()=>mode==='battle'&&shared&&!paused&&!state?.result,n=>stick2=n);
const p2keys=['Numpad4','Numpad6','Numpad8','Numpad2'];
const keyboard=new Set(), touch=new Map();
const symbols=['✦','◈','↑','▼'], keys=['J','K','L','I'], moveKeys=['KeyJ','KeyK','KeyL','KeyI'];
const names=Object.keys(ROSTER);
let audio=null;
function awaken(){
 if(!audio){const AC=window.AudioContext||window.webkitAudioContext;if(AC)try{audio=new AC();}catch{}}
 if(audio?.state==='suspended')audio.resume().catch(()=>{});
}
function sound(e){
 if(!audio||audio.state!=='running')return;
 const f={hit:[170,80,.095,'triangle'],guard:[430,260,.10,'sine'],ko:[480,90,.34,'triangle'],swing:[355,188,.06,'triangle'],jump:[285,475,.07,'sine'],shot:[705,240,.09,'sine']}[e.kind];if(!f)return;
 const at=audio.currentTime,o=audio.createOscillator(),g=audio.createGain();o.type=f[3];o.frequency.setValueAtTime(f[0],at);o.frequency.exponentialRampToValueAtTime(f[1],at+f[2]);g.gain.setValueAtTime(.045,at);g.gain.exponentialRampToValueAtTime(.001,at+f[2]);o.connect(g);g.connect(audio.destination);o.start();o.stop(at+f[2]);
}
for(const id of names){
 const r=ROSTER[id],b=document.createElement('button');b.textContent=r.name;b.dataset.fighter=id;b.onclick=()=>{setFighter(id);};$('#roster').append(b);
 cpuSelect.add(new Option(r.name,id));
}
cpuSelect.value='eree';
function setFighter(id){
 fighter=id;const r=ROSTER[id];set('#detail',r.role+' · '+r.detail);set('#hero',r.name.toUpperCase());set('#hero-role',r.role.toUpperCase());
 document.querySelectorAll('[data-fighter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.fighter===id)));
 if(ready)preview(id);
}
setFighter(fighter);
function notice(t){display('#toast',true);set('#toast',t);clearTimeout(msgTO);msgTO=setTimeout(()=>display('#toast',false),3100);}
function clearInput(){resetStick1();resetStick2();keyboard.clear();touch.clear();touch2.clear();move=move2=-1;jump=jump2=false;document.querySelectorAll('.pressed').forEach(x=>x.classList.remove('pressed'));}
function getInput(){
 const active=n=>[...touch.values()].includes(n);
 return {left:stick1<0||keyboard.has('ArrowLeft')||keyboard.has('KeyA'),right:stick1>0||keyboard.has('ArrowRight')||keyboard.has('KeyD'),guard:active('guard')||keyboard.has('ShiftLeft')||keyboard.has('ShiftRight'),jump,move};
}
function getInput2(){
 const active=n=>[...touch2.values()].includes(n);
 return {left:stick2<0||keyboard.has('Numpad4'),right:stick2>0||keyboard.has('Numpad6'),guard:active('guard')||keyboard.has('Numpad0'),jump:jump2,move:move2};
}
function pushP2(a){if(mode!=='battle'||!shared||paused||!state||state.result)return;awaken();if(a==='jump')jump2=true;else move2=a;}
function pushAction(a){if(mode!=='battle'||paused||!state||state.result)return;awaken();if(a==='jump')jump=true;else move=a;}
window.addEventListener('keydown',e=>{
 if(mode!=='battle'||e.target instanceof HTMLInputElement)return;
 if(['ArrowLeft','ArrowRight','ArrowUp','KeyA','KeyD','KeyW','Space','ShiftLeft','ShiftRight','Escape',...moveKeys,...p2keys,'Numpad7','Numpad9','Numpad0','Numpad1','Numpad3','Numpad5'].includes(e.code))e.preventDefault();
 if(!e.repeat){
  if(['Space','ArrowUp','KeyW'].includes(e.code))pushAction('jump');
  if(moveKeys.includes(e.code))pushAction(moveKeys.indexOf(e.code));
  if(shared&&e.code==='Numpad8')pushP2('jump');
  const p2atk=['Numpad1','Numpad3','Numpad7','Numpad9'].indexOf(e.code);if(shared&&p2atk>=0)pushP2(p2atk);
  if(e.code==='Escape'){pauseAction();return;}
 }
 keyboard.add(e.code);
});
window.addEventListener('keyup',e=>keyboard.delete(e.code));window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)clearInput();});
document.querySelectorAll('[data-hold]').forEach(b=>{
 b.onpointerdown=e=>{if(mode!=='battle'||paused)return;e.preventDefault();awaken();try{b.setPointerCapture(e.pointerId);}catch{}touch.set(e.pointerId,b.dataset.hold);b.classList.add('pressed');};
 const end=e=>{touch.delete(e.pointerId);if(![...touch.values()].includes(b.dataset.hold))b.classList.remove('pressed');};
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=end;
});
document.querySelectorAll('[data-p2hold]').forEach(b=>{
 b.onpointerdown=e=>{if(mode!=='battle'||paused)return;e.preventDefault();awaken();try{b.setPointerCapture(e.pointerId);}catch{}touch2.set(e.pointerId,b.dataset.p2hold);b.classList.add('pressed');};
 const end=e=>{touch2.delete(e.pointerId);if(![...touch2.values()].includes(b.dataset.p2hold))b.classList.remove('pressed');};
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=end;
});
function pressButton(b,handler){
 b.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();handler();b.classList.add('pressed');setTimeout(()=>b.classList.remove('pressed'),125);};
 b.onclick=e=>{if(e.detail===0)handler();};
}
function preventGameTapZoom(e){
 if(e.cancelable&&e.target instanceof Element&&e.target.closest('button'))e.preventDefault();
}
$('#game-ui').addEventListener('touchend',preventGameTapZoom,{passive:false});
$('#game-ui').addEventListener('dblclick',preventGameTapZoom);
pressButton($('#jump'),()=>pushAction('jump'));
pressButton($('#jump-two'),()=>pushP2('jump'));
for(let i=0;i<4;i++){
 const b=document.createElement('button');b.className='move';b.innerHTML='<span class="sig" aria-hidden="true">'+symbols[i]+'</span><span class="act"></span><span class="key">'+keys[i]+'</span>';
 pressButton(b,()=>pushAction(i));$('#jump').before(b);
 const c=b.cloneNode(true);pressButton(c,()=>pushP2(i));$('#jump-two').before(c);
}
for(let i=0;i<2;i++)$('#p'+i).innerHTML='<b></b><strong></strong><small></small>';
const secondButtons=[...document.querySelectorAll('#moves-two .move')];
const firstButtons=[...document.querySelectorAll('#moves .move')];
function localPlayer(){return peerRole==='guest'?1:(lan?.player??0);}
function connectedGame(){return !!(lan||peer);}
function canRematch(){return lan?.player!==1&&peerRole!=='guest';}
function showMoves(){
 if(!state)return;const my=state.p[localPlayer()];if(!my)return;
 const show=(list,buttons,label,labels)=>{
  for(let i=0;i<4;i++){const b=buttons[i];b.querySelector('.act').textContent=list[i];b.setAttribute('aria-label',label+list[i]+' ('+labels[i]+')');}
 };
 show(ROSTER[my.fighter].moves,firstButtons,shared?'P1 ':'',keys);
 if(shared)show(ROSTER[state.p[1].fighter].moves,secondButtons,'P2 ',['Num 1','Num 3','Num 7','Num 9']);
}
function ui(){
 if(!state)return;
 const v=Math.ceil(state.clock);set('#time',Math.floor(v/60)+':'+String(v%60).padStart(2,'0'));
 for(const [i,p] of state.p.entries()){
  const b=$('#p'+i);b.querySelector('b').textContent=ROSTER[p.fighter].name+(shared?' · P'+(i+1):i===localPlayer()?' · YOU':state.solo?' · CPU':'');
  b.querySelector('strong').textContent=p.damage+'%';
  b.querySelector('small').textContent='◆'.repeat(p.stock)+'◇'.repeat(Math.max(0,state.stockMax-p.stock));
 }
 const my=state.p[localPlayer()];
 for(let i=0;i<4;i++){const b=firstButtons[i],d=my.cd[i];b.classList.toggle('cool',d>.07);b.querySelector('.key').textContent=d>.07?d.toFixed(1)+'s':keys[i];}
 if(shared)for(let i=0;i<4;i++){const b=secondButtons[i],d=state.p[1].cd[i];b.classList.toggle('cool',d>.07);b.querySelector('.key').textContent=d>.07?d.toFixed(1)+'s':['1','3','7','9'][i];}
 for(const e of state.events)if(e.id>lastEvent&&state.t-e.t<.25)sound(e);
 lastEvent=Math.max(lastEvent,state.eventID);
 if(state.result&&!shownResult){shownResult=true;reportResult();}
}
function start(s){
 state=s;mode='battle';paused=false;shownResult=false;lastEvent=0;acc=0;clearInput();
 document.body.classList.add('match');document.body.classList.toggle('shared',shared);display('#move-pad-two',shared);display('#moves-two',shared);display('#wifi-panel',false);display('#result',false);display('#game-ui',true);
 set('#modeLabel',connectedGame()?'LOCAL WI‑FI':shared?'SAME IPAD':'SOLO VS CPU');
 btn('#again').textContent='Rematch';btn('#home').textContent='Main menu';btn('#again').hidden=false;btn('#again').disabled=false;btn('#home').textContent='Main menu';
 match(s);showMoves();ui();
}
function localDuel(){
 if(!ready)return notice('Loading the 3D fighters…');awaken();shared=true;lan=null;
 start(makeMatch({fighters:[fighter,cpuSelect.value],arena:$('#stage').value}));
}
function solo(){
 if(!ready)return notice('Loading the 3D fighters…');awaken();lan=null;shared=false;
 start(makeMatch({fighters:[fighter,cpuSelect.value],arena:$('#stage').value,solo:true,difficulty:$('#level').value}));
}
function reportResult(){
 clearInput();display('#result',true);set('#result-kicker','MATCH COMPLETE');set('#result-title',state.result.win<0?'It’s a draw':ROSTER[state.p[state.result.win].fighter].name+' wins!');
 set('#result-desc',state.result.reason+(!shared&&state.result.win===localPlayer()?' · You win!':''));
 const again=$('#again');again.hidden=false;again.disabled=!canRematch();again.textContent=!canRematch()?'Waiting for host':'Rematch';
}
function pauseAction(){
 if(mode!=='battle'||!state||state.result)return;
 if(connectedGame()){
  if(!paused){paused=true;clearInput();display('#result',true);set('#result-kicker','LOCAL WI‑FI');set('#result-title','Leave this match?');set('#result-desc','The match keeps running until you leave.');btn('#again').hidden=false;btn('#again').disabled=false;btn('#again').textContent='Keep playing';btn('#home').textContent='Leave match';}
  else{paused=false;display('#result',false);}
 }else{
  paused=!paused;clearInput();display('#result',paused);if(paused){set('#result-kicker',shared?'SAME IPAD':'SOLO');set('#result-title','Paused');set('#result-desc','Take a breather. Your match will wait.');btn('#again').hidden=false;btn('#again').disabled=false;btn('#again').textContent='Resume';btn('#home').textContent='Main menu';}
 }
}
async function call(action,body){
 const r=await fetch(new URL('./api/'+action,location.href),body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 const d=await r.json().catch(()=>null);if(!r.ok||!d)throw new Error(d?.error||'Local host is not reachable.');return d;
}
async function probe(){try{const d=await call('status');if(d.lan)access=d;}catch{}}
function wifi(){
 if(!ready)return notice('Loading the 3D fighters…');mode='lobby';display('#wifi-panel',true);set('#lan-error','');
 display('#play-options',true);display('#direct-panel',false);display('#computer-setup',!!access);
 display('#lobby',false);display('#lan-actions',false);display('#lan-info',false);display('#duel-setup',false);
}
function computerSetup(){
 if(!access)return;
 display('#play-options',false);display('#lan-info',true);display('#lan-actions',true);
 set('#lan-info','Both devices should open the computer’s local address and use the same Wi‑Fi.');
}
function directSetup(){
 display('#play-options',false);display('#direct-panel',true);display('#direct-actions',true);
 display('#pair-form',false);display('#pin-out',false);display('#pin-proof-box',false);display('#pin-verify-actions',false);set('#lan-error','');
 display('#duel-setup',false);set('#pair-help','Keep Safari open on both iPads and use the same Wi‑Fi. Pick your fighters and agree on an arena after connecting.');
}
let duel=null;
function showDuel(){
 if(duel)return;
 duel={local:{fighter,arena:$('#stage').value,ready:false},remote:null,lastSent:0};
 for(const [selector,options] of [['#duel-fighter',ROSTER],['#duel-arena',ARENAS]]){
  const field=$(selector);field.replaceChildren();
  for(const [id,info] of Object.entries(options)){
   const option=document.createElement('option');option.value=id;option.textContent=info.name;field.append(option);
  }
 }
 display('#pair-form',false);display('#pin-out',false);display('#pin-proof-box',false);display('#pin-verify-actions',false);
 set('#pair-help','You can now play with your friend! Choose an arena together and choose a separate (or the same) character! Don’t fight over choosing!');
 display('#duel-setup',true);renderDuel();syncDuel();
}
function sameArena(){return !!duel?.remote&&duel.local.arena===duel.remote.arena;}
function renderDuel(){
 if(!duel)return;
 const {local,remote}=duel;
 const onSame=sameArena();
 const fighterField=$('#duel-fighter'),arenaField=$('#duel-arena'),readyButton=$('#duel-ready');
 fighterField.value=local.fighter;arenaField.value=local.arena;
 fighterField.disabled=arenaField.disabled=local.ready;
 readyButton.disabled=!peerOpen||(!local.ready&&!onSame);
 set('#duel-ready',local.ready?'Not ready':'Ready');
 set('#duel-friend',remote?'Friend: '+ROSTER[remote.fighter].name+' · '+ARENAS[remote.arena].name+(remote.ready?' · Ready':''):'Waiting for your friend’s choices…');
 set('#duel-status',!remote?'':!onSame?'Pick the same arena to ready up.':local.ready?'Waiting for your friend to ready up.':'Arena agreed. Both players must press Ready.');
}
function syncDuel(){
 if(!duel||!peerOpen)return;
 peer.send({type:'duel',...duel.local});duel.lastSent=performance.now();
}
function maybeStartDuel(p){
 if(peer!==p||peerRole!=='host'||mode!=='lobby'||state||!sameArena()||!duel.local.ready||!duel.remote.ready)return;
 syncDuel();
 start(makeMatch({fighters:[duel.local.fighter,duel.remote.fighter],arena:duel.local.arena}));
 p.send({type:'state',state});
}
function setDuelChoice(key,value,options){
 if(!duel||duel.local.ready||!Object.hasOwn(options,value))return;
 duel.local[key]=value;renderDuel();syncDuel();
}
$('#duel-fighter').onchange=e=>setDuelChoice('fighter',e.target.value,ROSTER);
$('#duel-arena').onchange=e=>setDuelChoice('arena',e.target.value,ARENAS);
$('#duel-ready').onclick=()=>{
 if(!duel||!peerOpen||(!duel.local.ready&&!sameArena()))return;
 awaken();duel.local.ready=!duel.local.ready;renderDuel();syncDuel();maybeStartDuel(peer);
};
function newPeer(role){
 peer?.close();duel=null;peerRole=role;peerOpen=false;remoteInput={...NO};remoteAt=0;
 const p=new WifiPeer({
  onOpen:()=>{
   if(peer!==p)return;peerOpen=true;remoteAt=performance.now();
   stopPairing();showDuel();
  },
  onMessage:m=>{
   if(peer!==p||!m||typeof m!=='object')return;remoteAt=performance.now();
   if(m.type==='duel'&&!state&&peerOpen&&mode==='lobby'&&
      Object.hasOwn(ROSTER,m.fighter)&&Object.hasOwn(ARENAS,m.arena)&&typeof m.ready==='boolean'){
    showDuel();duel.remote={fighter:m.fighter,arena:m.arena,ready:m.ready};
    if(!sameArena()&&duel.local.ready){duel.local.ready=false;syncDuel();}
    renderDuel();maybeStartDuel(p);return;
   }
   if(role==='host'){
    if(m.type==='input'&&state&&m.input&&typeof m.input==='object'){
     const x=m.input;
     remoteInput={left:x.left===true,right:x.right===true,guard:x.guard===true,jump:remoteInput.jump||x.jump===true,move:Number.isInteger(x.move)&&x.move>=0&&x.move<4?x.move:remoteInput.move};
    }
   }else if(m.type==='state'&&validState(m.state)){
    if(!state){if(duel?.local.ready&&duel.remote?.ready&&sameArena()&&m.state.arena===duel.local.arena&&m.state.p[1].fighter===duel.local.fighter&&m.state.p[0].fighter===duel.remote.fighter)start(m.state);}
    else if(shownResult&&!m.state.result)start(m.state);else state=m.state;
   }
  },
  onState:(status,error)=>{
   if(peer!==p)return;
   if(status==='failed'||status==='closed'){
    const wasBattle=mode==='battle';peer=null;peerRole='';peerOpen=false;duel=null;pairBusy=false;
    stopPairing();p.close();
    if(wasBattle){leave();notice('The direct Wi‑Fi connection closed.');}
    else{directSetup();set('#lan-error',error?.message||(typeof error==='string'?error:'')||'Pairing didn’t finish. Check the Wi‑Fi on both iPads and start again.');}
   }
  }
 });
 peer=p;return p;
}
function validState(s){
 return !!(s&&Object.hasOwn(ARENAS,s.arena)&&Array.isArray(s.p)&&s.p.length===2
   &&s.p.every(x=>x&&Object.hasOwn(ROSTER,x.fighter)&&Number.isFinite(x.x)&&Math.abs(x.x)<30&&Number.isFinite(x.y)&&Math.abs(x.y)<30&&Number.isInteger(x.stock)&&x.stock>=0&&x.stock<=3&&Array.isArray(x.cd)&&x.cd.length===4)
   &&Number.isFinite(s.clock)&&s.stockMax===3&&Array.isArray(s.events)&&Array.isArray(s.shots)
   &&(s.result===null||s.result&&[-1,0,1].includes(s.result.win)));
}
const PAIR_API='https://robobattle-pairing.memona-ali26.chatgpt.site/v1/';
let pinSession=null;
async function pairCall(path,body,keepalive=false){
 const res=await fetch(PAIR_API+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'omit',keepalive,signal:keepalive?undefined:AbortSignal.timeout(10000)});
 const data=await res.json().catch(()=>null);
 if(!res.ok||!data)throw Error(data?.error||'The code service could not connect. Try again.');
 return data;
}
function stopPairing(){
 const s=pinSession;pinSession=null;
 if(s?.timer)clearTimeout(s.timer);
 if(s?.code&&s.host)void pairCall('close',{code:s.code,host:s.host},true).catch(()=>{});
}
function pairFailure(e){
 stopPairing();
 const old=peer;peer=null;peerRole='';peerOpen=false;old?.close();directSetup();
 set('#lan-error',e?.message||'Could not connect.');
}
function renderProof(phrase,host){
 display('#pin-proof-box',!!phrase);display('#pin-verify-actions',!!phrase&&host);
 set('#pin-proof',phrase||'');
 set('#pin-proof-help',host?'Only allow the join if your friend sees these same words.':'Read these words to your friend so they can approve you.');
}
function waitForWifi(s){
 if(pinSession===s)s.timer=setTimeout(()=>{if(pinSession===s)pairFailure(Error('Couldn’t reach your friend directly. Check you’re both on the same Wi‑Fi, then try a new code.'));},14000);
}
function pollPin(s){
 if(pinSession!==s)return;
 s.timer=setTimeout(async()=>{
  if(pinSession!==s)return;
  if(Date.now()>s.expires){pairFailure(Error('The code expired. Start again for a new one.'));return;}
  try{
   if(s.role==='host'){
    const d=await pairCall('host',{host:s.host,code:s.code});if(pinSession!==s)return;
    s.proof=d.proof;
    renderProof(d.approved?null:d.proof,true);
    if(d.approved)set('#pair-help','Connecting directly over Wi‑Fi…');
    if(d.answer){waitForWifi(s);await s.peer.accept(d.answer);return;}
   }else{
    const d=await pairCall('guest',{code:s.code,guest:s.guest});if(pinSession!==s)return;
    if(d.offer){
     renderProof(null,false);set('#pair-help','Connecting directly over Wi‑Fi…');
     const p=s.peer=newPeer('guest');const answer=await p.answer(d.offer);if(pinSession!==s)return;
     await pairCall('answer',{code:s.code,guest:s.guest,answer});waitForWifi(s);
     return;
    }
   }
   s.retries=0;
   pollPin(s);
  }catch(e){
   if(pinSession!==s)return;
   if(e.name==='TimeoutError'&&++s.retries<3){pollPin(s);return;}
   pairFailure(e);
  }
 },900);
}
async function beginOffer(){
 if(pairBusy||pinSession)return;
 pairBusy=true;const s={role:'host',retries:0};pinSession=s;
 display('#direct-actions',false);set('#lan-error','');
 set('#pair-help','Looking for a local Wi‑Fi connection…');
 try{
  const p=s.peer=newPeer('host'),offer=await p.offer();if(pinSession!==s)return;
  const d=await pairCall('create',{offer});
  if(pinSession!==s){void pairCall('close',{code:d.code,host:d.host},true).catch(()=>{});return;}
  Object.assign(s,d);display('#pin-out',true);set('#pin-number',d.code);
  set('#pair-help','Your friend taps Enter Code. This code expires in two minutes.');pollPin(s);
 }catch(e){if(pinSession===s)pairFailure(e);}
 finally{pairBusy=false;}
}
function beginGuest(){
 display('#direct-actions',false);set('#lan-error','');$('#pair-in').value='';display('#pair-form',true);$('#pair-in').focus();
 set('#pair-help','Enter the five digits your friend gave you.');
}
async function submitPair(e){
 e.preventDefault();if(pairBusy||pinSession)return;
 const code=$('#pair-in').value.trim();
 if(!/^\d{5}$/.test(code)){set('#lan-error','Enter exactly five digits.');return;}
 pairBusy=true;const s={code,role:'guest',retries:0};pinSession=s;set('#lan-error','');
 try{
  const d=await pairCall('join',{code});if(pinSession!==s)return;
  Object.assign(s,d);display('#pair-form',false);renderProof(d.proof,false);
  set('#pair-help','Waiting for your friend to approve.');pollPin(s);
 }catch(e){if(pinSession===s){stopPairing();set('#lan-error',e?.message||'Could not join.');}}
 finally{pairBusy=false;}
}
async function decidePin(path){
 const s=pinSession;if(s?.role!=='host'||!s.proof||s.deciding)return;
 s.deciding=true;
 try{await pairCall(path,{code:s.code,host:s.host,proof:s.proof});if(pinSession!==s)return;s.proof=null;renderProof(null,true);}
 catch(e){if(pinSession===s)set('#lan-error',e.message);}
 finally{s.deciding=false;}
}
async function enterLan(role,code){
 if(connecting||lan)return;connecting=true;set('#lan-error','');awaken();
 try{
  const room=await call(role,{fighter,arena:$('#stage').value,code});lan=room;netErrors=0;
  display('#lan-actions',false);display('#lobby',true);set('#room-code',room.code);
  set('#lobby-url',access?.lanUrl||location.origin);
 }catch(e){set('#lan-error',e.message);}
 finally{connecting=false;}
}
function leave(){
 const wasPeer=peer;peer=null;peerRole='';peerOpen=false;duel=null;pairBusy=false;stopPairing();wasPeer?.close();shared=false;const old=lan;lan=null;if(old)call('leave',{token:old.token}).catch(()=>{});
 mode='menu';state=null;paused=false;shownResult=false;clearInput();document.body.classList.remove('match','shared');
 display('#game-ui',false);display('#result',false);display('#wifi-panel',false);arena($('#stage').value);preview(fighter);
}
async function tick(){
 if(!lan||netInFlight)return;
 const current=lan;netInFlight=true;const input=getInput();move=-1;jump=false;
 try{
  const d=await call('tick',{token:current.token,input});
  if(lan!==current)return;netErrors=0;
  if(d.state){if(!state||(shownResult&&!d.state.result))start(d.state);else state=d.state;}
  if(mode==='battle'&&d.connected===false){leave();notice('Your opponent left the local match.');}
 }catch(e){
  if(lan===current&&++netErrors>10){leave();notice(e.message||'Lost connection to the local host.');}
 }finally{netInFlight=false;}
}
$('#solo').onclick=solo;$('#wifi').onclick=wifi;$('#host').onclick=()=>enterLan('host');
$('#same-device').onclick=localDuel;$('#direct-start').onclick=directSetup;$('#computer-setup').onclick=computerSetup;
$('#direct-host').onclick=beginOffer;$('#direct-guest').onclick=beginGuest;$('#pair-form').onsubmit=submitPair;$('#pin-approve').onclick=()=>decidePin('approve');$('#pin-reject').onclick=()=>decidePin('reject');
$('#join-form').onsubmit=e=>{e.preventDefault();enterLan('join',$('#join-code').value.trim().toUpperCase());};
$('#lan-close').onclick=leave;$('#home').onclick=leave;pressButton($('#pause'),pauseAction);
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText($('#lobby-url').textContent);notice('Local link copied.');}catch{notice('Type the local address shown into your friend’s browser.');}};
$('#again').onclick=async()=>{
 if(paused&&!state.result){pauseAction();return;}
 if(shared){localDuel();return;}
 if(peer&&peerRole==='host'){start(makeMatch({fighters:state.p.map(x=>x.fighter),arena:state.arena}));peer.send({type:'state',state});return;}
 if(!lan){solo();return;}
 if(lan.player===0){try{await call('rematch',{token:lan.token});}catch(e){notice(e.message);}}
};
$('#stage').onchange=()=>arena($('#stage').value);
window.addEventListener('pagehide',()=>{if(lan)fetch('./api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:lan.token}),keepalive:true}).catch(()=>{});});
function loop(t){
 const dt=Math.min(.06,(t-(lastFrame||t))/1000);lastFrame=t;
 if(connectedGame()&&t-lastLAN>34){
  lastLAN=t;
  if(lan)tick();
  else if(peerOpen&&peer){
   if(peerRole==='host'&&state)peer.send({type:'state',state});
   else if(!state){if(duel&&t-duel.lastSent>500)syncDuel();}
   else if(peerRole==='guest'){peer.send({type:'input',input:getInput()});jump=false;move=-1;}
  }
 }
 const p2pHost=peerRole==='host'&&peerOpen;
 if(state&&(state.solo||shared||p2pHost)&&(!paused||p2pHost)&&!state.result){
  acc+=dt;while(acc>=DT){
   const remote=t-remoteAt<600?remoteInput:NO;
   step(state,[getInput(),shared?getInput2():p2pHost?remote:NO],DT);
   jump=jump2=false;move=move2=-1;remoteInput.jump=false;remoteInput.move=-1;acc-=DT;
  }
 }
 if(state&&t-lastUI>62){lastUI=t;ui();}
 render(t/1000,state,(lan||peerRole==='guest')?.38:1);requestAnimationFrame(loop);
}
Promise.all([preload(),probe()]).then(()=>{
 ready=true;document.documentElement.dataset.ready='true';arena($('#stage').value);preview(fighter);requestAnimationFrame(loop);
}).catch(e=>{console.error(e);display('#graphic-error',true);set('#graphic-error h2','The 3D fighters didn’t load');set('#graphic-error p','Open ROBOBATTLE from its browser link or start it with the local launcher.');});
