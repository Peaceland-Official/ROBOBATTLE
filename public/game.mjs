import {DT, ROSTER, ARENAS, NO, makeMatch, step} from './sim.mjs';
import {preload, arena, preview, match, render} from './render.mjs';
const $=s=>document.querySelector(s), btn=s=>$(s), set=(s,value)=>$(s).textContent=value, display=(s,b)=>$(s).hidden=!b;
let fighter='billy', state=null, mode='menu', lan=null, access=null, connecting=false, paused=false, shownResult=false, msgTO, cpuSelect=$('#cpu'), lastFrame=0, acc=0,lastUI=0, lastEvent=0, lastLAN=0, netInFlight=false, netErrors=0, ready=false;
let move=-1,jump=false;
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
function clearInput(){keyboard.clear();touch.clear();move=-1;jump=false;document.querySelectorAll('.pressed').forEach(x=>x.classList.remove('pressed'));}
function getInput(){
 const active=n=>[...touch.values()].includes(n);
 return {left:active('left')||keyboard.has('ArrowLeft')||keyboard.has('KeyA'),right:active('right')||keyboard.has('ArrowRight')||keyboard.has('KeyD'),guard:active('guard')||keyboard.has('ShiftLeft')||keyboard.has('ShiftRight'),jump,move};
}
function pushAction(a){if(mode!=='battle'||paused||!state||state.result)return;awaken();if(a==='jump')jump=true;else move=a;}
window.addEventListener('keydown',e=>{
 if(mode!=='battle'||e.target instanceof HTMLInputElement)return;
 if(['ArrowLeft','ArrowRight','ArrowUp','KeyA','KeyD','KeyW','Space','ShiftLeft','ShiftRight','Escape',...moveKeys].includes(e.code))e.preventDefault();
 if(!e.repeat){
  if(['Space','ArrowUp','KeyW'].includes(e.code))pushAction('jump');
  if(moveKeys.includes(e.code))pushAction(moveKeys.indexOf(e.code));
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
function pressButton(b,handler){
 b.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();handler();b.classList.add('pressed');setTimeout(()=>b.classList.remove('pressed'),125);};
 b.onclick=e=>{if(e.detail===0)handler();};
}
pressButton($('#jump'),()=>pushAction('jump'));
for(let i=0;i<4;i++){
 const b=document.createElement('button');b.className='move';b.innerHTML='<span class="sig" aria-hidden="true">'+symbols[i]+'</span><span class="act"></span><span class="key">'+keys[i]+'</span>';
 pressButton(b,()=>pushAction(i));$('#moves').append(b);
}
for(let i=0;i<2;i++)$('#p'+i).innerHTML='<b></b><strong></strong><small></small>';
const moveButtons=[...document.querySelectorAll('.move')];
function localPlayer(){return lan?.player??0;}
function showMoves(){
 if(!state)return;const my=state.p[localPlayer()];if(!my)return;
 const list=ROSTER[my.fighter].moves;
 for(let i=0;i<4;i++){const b=moveButtons[i];b.querySelector('.act').textContent=list[i];b.setAttribute('aria-label',list[i]+' ('+keys[i]+')');}
}
function ui(){
 if(!state)return;
 const v=Math.ceil(state.clock);set('#time',Math.floor(v/60)+':'+String(v%60).padStart(2,'0'));
 for(const [i,p] of state.p.entries()){
  const b=$('#p'+i);b.querySelector('b').textContent=ROSTER[p.fighter].name+(i===localPlayer()?' · YOU':state.solo?' · CPU':'');
  b.querySelector('strong').textContent=p.damage+'%';
  b.querySelector('small').textContent='◆'.repeat(p.stock)+'◇'.repeat(Math.max(0,state.stockMax-p.stock));
 }
 const my=state.p[localPlayer()];
 for(let i=0;i<4;i++){const b=moveButtons[i],d=my.cd[i];b.classList.toggle('cool',d>.07);b.querySelector('.key').textContent=d>.07?d.toFixed(1)+'s':keys[i];}
 for(const e of state.events)if(e.id>lastEvent&&state.t-e.t<.25)sound(e);
 lastEvent=Math.max(lastEvent,state.eventID);
 if(state.result&&!shownResult){shownResult=true;reportResult();}
}
function start(s){
 state=s;mode='battle';paused=false;shownResult=false;lastEvent=0;acc=0;clearInput();
 document.body.classList.add('match');display('#wifi-panel',false);display('#result',false);display('#game-ui',true);
 set('#modeLabel',lan?'LOCAL WI‑FI':'SOLO VS CPU');
 btn('#again').textContent='Rematch';btn('#home').textContent='Main menu';btn('#again').hidden=false;btn('#again').disabled=false;btn('#home').textContent='Main menu';
 match(s);showMoves();ui();
}
function solo(){
 if(!ready)return notice('Loading the 3D fighters…');awaken();lan=null;
 start(makeMatch({fighters:[fighter,cpuSelect.value],arena:$('#stage').value,solo:true,difficulty:$('#level').value}));
}
function reportResult(){
 clearInput();display('#result',true);set('#result-kicker','MATCH COMPLETE');set('#result-title',state.result.win<0?'It’s a draw':ROSTER[state.p[state.result.win].fighter].name+' wins!');
 set('#result-desc',state.result.reason+(state.result.win===localPlayer()?' · You win!':''));
 const again=$('#again');again.hidden=false;again.disabled=lan?.player===1;again.textContent=lan?.player===1?'Waiting for host':'Rematch';
}
function pauseAction(){
 if(mode!=='battle'||!state||state.result)return;
 if(lan){
  if(!paused){paused=true;clearInput();display('#result',true);set('#result-kicker','LOCAL WI‑FI');set('#result-title','Leave this match?');set('#result-desc','The match keeps running until you leave.');btn('#again').hidden=false;btn('#again').disabled=false;btn('#again').textContent='Keep playing';btn('#home').textContent='Leave match';}
  else{paused=false;display('#result',false);}
 }else{
  paused=!paused;clearInput();display('#result',paused);if(paused){set('#result-kicker','SOLO');set('#result-title','Paused');set('#result-desc','Take a breather. Your match will wait.');btn('#again').hidden=false;btn('#again').disabled=false;btn('#again').textContent='Resume';btn('#home').textContent='Main menu';}
 }
}
async function call(action,body){
 const r=await fetch(new URL('./api/'+action,location.href),body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 const d=await r.json().catch(()=>null);if(!r.ok||!d)throw new Error(d?.error||'Local host is not reachable.');return d;
}
async function probe(){try{const d=await call('status');if(d.lan)access=d;}catch{}}
function wifi(){
 if(!ready)return notice('Loading the 3D fighters…');mode='lobby';display('#wifi-panel',true);set('#lan-error','');display('#lobby',false);display('#lan-actions',!!access);
 set('#lan-info',access?.lanUrl?'Both devices must open the host’s local address and be on the same Wi‑Fi.':access?'You can use Room Code here. For another device, open the Wi‑Fi address displayed by the host launcher.':'For two devices, run the ROBOBATTLE launcher on a computer on your Wi‑Fi. Then open its local address in Safari or Chrome on both devices. This web copy does not accept multiplayer connections.');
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
 const old=lan;lan=null;if(old)call('leave',{token:old.token}).catch(()=>{});
 mode='menu';state=null;paused=false;shownResult=false;clearInput();document.body.classList.remove('match');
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
$('#join-form').onsubmit=e=>{e.preventDefault();enterLan('join',$('#join-code').value.trim().toUpperCase());};
$('#lan-close').onclick=leave;$('#home').onclick=leave;$('#pause').onclick=pauseAction;
$('#copy').onclick=async()=>{try{await navigator.clipboard.writeText($('#lobby-url').textContent);notice('Local link copied.');}catch{notice('Type the local address shown into your friend’s browser.');}};
$('#again').onclick=async()=>{
 if(paused&&!state.result){pauseAction();return;}
 if(!lan){solo();return;}
 if(lan.player===0){try{await call('rematch',{token:lan.token});}catch(e){notice(e.message);}}
};
$('#stage').onchange=()=>arena($('#stage').value);
window.addEventListener('pagehide',()=>{if(lan)fetch('./api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:lan.token}),keepalive:true}).catch(()=>{});});
function loop(t){
 const dt=Math.min(.06,(t-(lastFrame||t))/1000);lastFrame=t;
 if(lan&&t-lastLAN>34){lastLAN=t;tick();}
 if(state?.solo&&!paused&&!state.result){acc+=dt;while(acc>=DT){step(state,[getInput()],DT);jump=false;move=-1;acc-=DT;}}
 if(state&&t-lastUI>62){lastUI=t;ui();}
 render(t/1000,state,lan?.38:1);requestAnimationFrame(loop);
}
Promise.all([preload(),probe()]).then(()=>{
 ready=true;document.documentElement.dataset.ready='true';arena($('#stage').value);preview(fighter);requestAnimationFrame(loop);
}).catch(e=>{console.error(e);display('#graphic-error',true);set('#graphic-error h2','The 3D fighters didn’t load');set('#graphic-error p','Open ROBOBATTLE from its browser link or start it with the local launcher.');});
