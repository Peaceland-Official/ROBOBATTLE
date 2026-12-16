import {DT, ROSTER, ARENAS, NO, makeMatch, step} from './sim.mjs';
import {WifiPeer} from './peer.mjs';
import {preload, arena, preview, match, render} from './render.mjs?v=04';
const $=s=>document.querySelector(s), btn=s=>$(s), set=(s,value)=>$(s).textContent=value, display=(s,b)=>$(s).hidden=!b;
let fighter='billy', state=null, mode='menu', lan=null, access=null, connecting=false, paused=false, shownResult=false, msgTO, cpuSelect=$('#cpu'), lastFrame=0, acc=0,lastUI=0, lastEvent=0, lastLAN=0, netInFlight=false, netErrors=0, ready=false;
let move=-1,jump=false,move2=-1,jump2=false,shared=false,peer=null,peerRole='',peerOpen=false,remoteInput={...NO},remoteAt=0,pairBusy=false;
const touch2=new Map();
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
function clearInput(){keyboard.clear();touch.clear();touch2.clear();move=move2=-1;jump=jump2=false;document.querySelectorAll('.pressed').forEach(x=>x.classList.remove('pressed'));}
function getInput(){
 const active=n=>[...touch.values()].includes(n);
 return {left:active('left')||keyboard.has('ArrowLeft')||keyboard.has('KeyA'),right:active('right')||keyboard.has('ArrowRight')||keyboard.has('KeyD'),guard:active('guard')||keyboard.has('ShiftLeft')||keyboard.has('ShiftRight'),jump,move};
}
function getInput2(){
 const active=n=>[...touch2.values()].includes(n);
 return {left:active('left')||keyboard.has('Numpad4'),right:active('right')||keyboard.has('Numpad6'),guard:active('guard')||keyboard.has('Numpad0'),jump:jump2,move:move2};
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
 pressButton(b,()=>pushAction(i));$('#moves').append(b);
 const c=b.cloneNode(true);pressButton(c,()=>pushP2(i));$('#moves-two').append(c);
}
for(let i=0;i<2;i++)$('#p'+i).innerHTML='<b></b><strong></strong><small></small>';
const secondButtons=[...document.querySelectorAll('#moves-two button')];
const firstButtons=[...document.querySelectorAll('#moves button')];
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
 display('#lobby',false);display('#lan-actions',false);display('#lan-info',false);
}
function computerSetup(){
 if(!access)return;
 display('#play-options',false);display('#lan-info',true);display('#lan-actions',true);
 set('#lan-info','Both devices should open the computer’s local address and use the same Wi‑Fi.');
}
function directSetup(){
 display('#play-options',false);display('#direct-panel',true);display('#direct-actions',true);
 display('#pair-form',false);display('#pair-out-label',false);display('#pair-copy',false);set('#lan-error','');
 set('#pair-help','Choose a fighter on each iPad using the main menu, then open Two Players on both. Keep Safari open on both devices and use the same Wi‑Fi.');
}
let pairStep='';
function newPeer(role){
 peer?.close();peerRole=role;peerOpen=false;remoteInput={...NO};remoteAt=0;pairStep='';
 const p=new WifiPeer({
  onOpen:()=>{
   if(peer!==p)return;peerOpen=true;remoteAt=performance.now();
   if(role==='guest'){p.send({type:'hello',fighter});set('#pair-help','Connected. Waiting for the host’s match…');}
  },
  onMessage:m=>{
   if(peer!==p||!m||typeof m!=='object')return;remoteAt=performance.now();
   if(role==='host'){
    if(m.type==='hello'&&!state&&Object.hasOwn(ROSTER,m.fighter)){
     start(makeMatch({fighters:[fighter,m.fighter],arena:$('#stage').value}));
     p.send({type:'state',state});
    }else if(m.type==='input'&&m.input&&typeof m.input==='object'){
     const x=m.input;
     remoteInput={left:x.left===true,right:x.right===true,guard:x.guard===true,jump:remoteInput.jump||x.jump===true,move:Number.isInteger(x.move)&&x.move>=0&&x.move<4?x.move:remoteInput.move};
    }
   }else if(m.type==='state'&&validState(m.state)){
    if(!state||(shownResult&&!m.state.result))start(m.state);else state=m.state;
   }
  },
  onState:(status,error)=>{
   if(peer!==p)return;
   if(status==='failed'||status==='closed'){
    const wasBattle=mode==='battle';peer=null;peerRole='';peerOpen=false;pairBusy=false;
    p.close();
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
function pairInput(caption,action){
 $('#pair-in').value='';set('#pair-in-caption',caption);set('#pair-submit',action);display('#pair-form',true);
}
function pairOutput(code,caption){
 $('#pair-out').value=code;set('#pair-out-caption',caption);display('#pair-out-label',true);display('#pair-copy',true);
}
function pairFailure(e){
 const old=peer;peer=null;peerRole='';peerOpen=false;old?.close();directSetup();
 set('#lan-error',e?.message||'Could not start pairing.');
}
async function beginOffer(){
 if(pairBusy)return;pairBusy=true;display('#direct-actions',false);set('#lan-error','');
 set('#pair-help','Looking for a local connection. Keep this Safari tab open…');let p;
 try{
  p=newPeer('host');const code=await p.offer();if(peer!==p)return;
  pairOutput(code,'Your invite code');pairStep='accept';pairInput('Friend’s reply code','Connect');
  set('#pair-help','Copy your invite to your friend. They paste it under Use a code and send you a reply. Paste the reply below.');
 }catch(e){if(!p||peer===p)pairFailure(e);}
 finally{pairBusy=false;}
}
function beginGuest(){
 display('#direct-actions',false);set('#lan-error','');pairStep='answer';pairInput('Paste your friend’s invite code','Make reply code');
}
async function submitPair(e){
 e.preventDefault();if(pairBusy)return;pairBusy=true;const code=$('#pair-in').value.trim();set('#lan-error','');let p=peer;
 try{
  if(pairStep==='answer'){
   p=newPeer('guest');const answer=await p.answer(code);if(peer!==p)return;
   pairOutput(answer,'Your reply code');display('#pair-form',false);
   set('#pair-help','Send your reply to the host. Leave this Safari tab open while they connect.');
  }else if(pairStep==='accept'&&p){
   await p.accept(code);if(peer!==p||mode==='battle')return;
   display('#pair-form',false);set('#pair-help','Connecting directly over Wi‑Fi…');
  }
 }catch(err){if(!p||peer===p)pairFailure(err);}
 finally{pairBusy=false;}
}
async function copyPair(){
 const field=$('#pair-out');
 try{await navigator.clipboard.writeText(field.value);notice('Code copied. Paste it into a message to your friend.');}
 catch{field.focus();field.select();notice('Use Copy on the selected code.');}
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
 const wasPeer=peer;peer=null;peerRole='';peerOpen=false;pairStep='';pairBusy=false;wasPeer?.close();shared=false;const old=lan;lan=null;if(old)call('leave',{token:old.token}).catch(()=>{});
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
$('#direct-host').onclick=beginOffer;$('#direct-guest').onclick=beginGuest;$('#pair-form').onsubmit=submitPair;$('#pair-copy').onclick=copyPair;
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
   else if(peerRole==='guest'&&!state)peer.send({type:'hello',fighter});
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
