import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import * as sim from './public/sim.mjs';
import {bindStick} from './public/stick.mjs';

const bundle=(await readFile(new URL('./public/game.mjs',import.meta.url),'utf8')).replace(/^import .*\n/gm,'');
const markup=await readFile(new URL('./public/index.html',import.meta.url),'utf8');
const ids=new Set([...markup.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));
const wires=[];
const signal={};
async function network(url,init){
 if(!url.includes('/v1/'))throw Error('static site');
 const op=url.split('/').at(-1),body=JSON.parse(init.body);
 const respond=d=>({ok:true,json:async()=>d});
 if(op==='create'){signal.offer=body.offer;return respond({code:'01234',host:'host',expires:Date.now()+120000});}
 if(op==='join'){assert.equal(body.code,'01234');signal.proof='Bolt Gear Leaf Spark';return respond({guest:'guest',proof:signal.proof,expires:Date.now()+120000});}
 if(op==='guest')return respond({offer:signal.approved?signal.offer:null});
 if(op==='host')return respond({proof:signal.proof,approved:signal.approved,answer:signal.answer});
 if(op==='approve'){assert.equal(body.proof,signal.proof);signal.approved=true;}
 if(op==='answer')signal.answer=body.answer;
 return respond({ok:true});
}
class WifiPeer{
 constructor(events){this.events=events;wires.push(this);}
 async offer(){return 'RB5.host';}
 async answer(offer){assert.equal(offer,'RB5.host');return 'RB5.guest';}
 async accept(answer){assert.equal(answer,'RB5.guest');wires[0].other=wires[1];wires[1].other=wires[0];
  wires[0].events.onOpen();wires[1].events.onOpen();}
 send(m){if(this.other)queueMicrotask(()=>this.other.events.onMessage(structuredClone(m)));return true;}
 close(){}
}
class El{
 style={};
 value='';hidden=true;disabled=false;children=[];dataset={};classList={toggle(){},add(){},remove(){}};
 addEventListener(){} setAttribute(){} focus(){}
 append(e){this.children.push(e);} add(e){this.append(e);}
 replaceChildren(){this.children=[];}
 querySelector(){return new El();}
 cloneNode(){return new El();}
}
function ui(){
 const elements=new Map();
 const get=id=>{if(!elements.has(id))elements.set(id,new El());return elements.get(id);};
 for(const suffix of ["","-two"])get("jump"+suffix).before=e=>get("moves"+suffix).append(e);
 const doc={body:new El(),documentElement:new El(),addEventListener(){},createElement:()=>new El(),
  querySelector(selector){const id=selector.slice(1).split(' ')[0];assert(ids.has(id),'Missing HTML element #'+id);return get(id);},
  querySelectorAll(selector){return selector.startsWith('#moves')?get(selector.split(' ')[0].slice(1)).children:[];}
 };
 get('stage').value='factory';
 const ctx={...sim,bindStick,document:doc,WifiPeer,window:{addEventListener(){}},Option:El,console,location:{href:'https://test.invalid/'},
  fetch:network,AbortSignal,preload:async()=>{},arena(){},preview(){},match(s){ctx.matchState=s;},render(){},requestAnimationFrame(){},performance,setTimeout,clearTimeout};
 vm.runInNewContext(bundle,ctx);
 return {get,ctx};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const until=async fn=>{for(let i=0;i<220;i++){if(fn())return;await new Promise(resolve=>setTimeout(resolve,20));}throw Error('Timed out waiting for lobby');};
const a=ui(),b=ui();await flush();
for(const {get} of [a,b]){get('wifi').onclick();get('direct-start').onclick();}
await a.get('direct-host').onclick();b.get('direct-guest').onclick();
b.get('pair-in').value=a.get('pin-number').textContent;
await b.get('pair-form').onsubmit({preventDefault(){}});
await until(()=>!a.get('pin-verify-actions').hidden);
assert(a.get('duel-setup').hidden&&b.get('duel-setup').hidden);
assert.equal(a.get('pin-proof').textContent,b.get('pin-proof').textContent);
await a.get('pin-approve').onclick();
await until(()=>!a.get('duel-setup').hidden&&!b.get('duel-setup').hidden);
assert.match(b.get('pair-help').textContent,/You can now play with your friend!/);
assert(!a.get('duel-setup').hidden&&!b.get('duel-setup').hidden);
const select=(player,field,value)=>player.get(field).onchange({target:{value}});
select(a,'duel-fighter','lily');select(b,'duel-fighter','eree');
select(a,'duel-arena','treetops');await flush();
assert(a.get('duel-ready').disabled&&b.get('duel-ready').disabled);
assert.match(b.get('duel-friend').textContent,/Lily.*Treetops/);
select(b,'duel-arena','treetops');await flush();
assert(!a.get('duel-ready').disabled&&!b.get('duel-ready').disabled);
a.get('duel-ready').onclick();await flush();
assert(!a.ctx.matchState&&!b.ctx.matchState);
assert(a.get('duel-fighter').disabled);
select(b,'duel-arena','factory');await flush();
assert(!a.get('duel-fighter').disabled);
select(b,'duel-arena','treetops');await flush();
a.get('duel-ready').onclick();await flush();
assert(!a.ctx.matchState&&!b.ctx.matchState);
b.get('duel-ready').onclick();await flush();
for(const {ctx,get} of [a,b]){
 assert.equal(ctx.matchState.arena,'treetops');
 assert.equal(ctx.matchState.p.map(p=>p.fighter).join(','),'lily,eree');assert.equal(get('game-ui').hidden,false);
}
console.log('PASS Wi-Fi lobby: choices sync, arena disagreement blocks play and resets readiness, both Ready starts the chosen match.');
