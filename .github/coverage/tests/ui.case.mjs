import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Run,finishDistance} from '../../../src/game.ts';

test('ridge settings, route selection, start, and pause survive the UI flow', async (t) => {
  const html=readFileSync('index.html','utf8');
  class Node {
    dataset={}; style={}; children={}; handlers={}; captured=new Set();
    hidden=false; textContent=''; value=0;
    classList={toggle:(name,on)=>{this[name]=on;}};
    querySelector(name){return this.children[name]??=new Node();}
    addEventListener(name,fn){this.handlers[name]=fn;}
    focus(){this.focused=true;}
    setPointerCapture(id){this.captured.add(id);}
    hasPointerCapture(id){return this.captured.has(id);}
  }
  class Button extends Node {}
  class Input extends Node {}
  const ids=Object.fromEntries([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,new Node()]));
  const buttons=tag=>[...html.matchAll(new RegExp('data-'+tag+'="([^"]+)"','g'))].map(([,value])=>Object.assign(new Button(),{dataset:{[tag]:value}}));
  const modes=buttons('mode'), holds=buttons('hold'), hud=new Node(), canvas=ids.slope;
  Object.assign(canvas,{clientWidth:800,getBoundingClientRect:()=>({width:800,height:600}),getContext:()=>new Proxy({}, {get:(o,k)=>o[k]??(()=>{})})});
  let resultHtml='';
  Object.defineProperty(ids.result,'innerHTML',{get:()=>resultHtml,set(value){
    resultHtml=value;
    for(const [,id] of value.matchAll(/\bid="([^"]+)"/g))ids[id]=new Button();
  }});
  const handlers={}, frames=[], stored=new Map();
  Object.assign(globalThis,{document:{
    getElementById:id=>ids[id],querySelector:s=>s==='.hud'?hud:null,
    querySelectorAll:s=>s==='[data-mode]'?modes:s==='[data-hold]'?holds:[],
  },window:{addEventListener:(n,fn)=>{handlers[n]=fn;}},HTMLButtonElement:Button,HTMLInputElement:Input,
    devicePixelRatio:1,requestAnimationFrame:fn=>frames.push(fn),
  });
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}});
  let active,lastInput;
  const advance=Run.prototype.advance;
  t.after(()=>{Run.prototype.advance=advance;});
  Run.prototype.advance=function(input,dt){active=this;lastInput={...input};return advance.call(this,input,dt);};
  const note=[];
  globalThis.AudioContext=class {
    currentTime=1;destination={};resume(){}
    createOscillator(){return {frequency:{setValueAtTime(n){note.push(n);},exponentialRampToValueAtTime(){}},connect(){},start(){},stop(){}};}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
  };
  await import('../../../src/main.ts');
  const tick=t=>{assert.equal(frames.length,1);frames.shift()(t);};
  const key=(name,key,target=canvas,repeat=false)=>{
    let prevented=false; handlers[name]({key,target,repeat,preventDefault(){prevented=true;}});return prevented;
  };
  tick(100);ids.pause.onclick();
  canvas.handlers.pointerdown({pointerId:12,clientX:400});
  assert.equal(canvas.hasPointerCapture(12),false);
  ids.motion.onclick();ids.mute.onclick();
  assert.match(ids.motion.textContent,/^Motion (low|full)$/);
  const saved=JSON.parse(stored.get('rime-run-v1'));
  assert.equal(ids.mute.textContent,saved.mute?'Sound off':'Sound on');
  assert.equal(ids.motion.textContent,saved.reduced?'Motion low':'Motion full');
  ids.start.onclick();tick(116);
  assert.equal(ids['goal-label'].textContent,'GATES');
  assert.equal(ids.goal.textContent,'0 / 12');
  modes.find(x=>x.dataset.mode==='free').onclick();
  assert.equal(modes.filter(x=>x.selected).length,1);
  assert.match(ids['mode-info'].textContent,/long route/);
  ids.start.onclick();
  assert.equal(ids.panel.hidden,true);assert.equal(hud.hidden,false);
  assert.equal(canvas.focused,true);
  assert.equal(key('keydown',' ',new Button()),false);
  assert.equal(key('keydown','Enter',new Button()),false);
  assert.equal(key('keydown','ArrowRight',new Input()),false);
  assert.equal(key('keydown','ArrowRight'),true);
  tick(132);key('keyup','ArrowRight');assert.equal(ids['goal-label'].textContent,'TO REFUGE');
  assert.match(ids.goal.textContent,/^\d+ m$/);
  assert.equal(key('keydown','Escape'),true);
  assert.equal(ids.pause.textContent,'Resume');assert.match(ids.callout.textContent,/PAUSED/);
  assert.equal(key('keydown','p',canvas,true),false);assert.equal(ids.pause.textContent,'Resume');
  ids.pause.onclick();assert.equal(ids.pause.textContent,'Pause');
  handlers.blur();assert.equal(ids.pause.textContent,'Resume');
  key('keydown','p');assert.equal(ids.pause.textContent,'Pause');
  tick(1500);assert.equal(ids.pause.textContent,'Resume');
  handlers.blur();assert.equal(ids.pause.textContent,'Resume');
  ids.pause.onclick();
  assert.equal(key('keydown',' '),true);
  key('keydown',' ',canvas,true);key('keyup',' ');
  assert.ok(active.state.air>0);
  ids.hop.onclick();assert.equal(active.state.spins,1);
  tick(1517);assert.ok(note.includes(660));
  active.state.immunity=1;
  active.state.message='Recovery shield';
  tick(1534);assert.ok(note.includes(150));
  key('keydown','ArrowLeft');tick(1551);assert.equal(lastInput.steer,-1);
  key('keyup','ArrowLeft');
  canvas.handlers.pointermove({pointerId:12,clientX:100});
  tick(1568);assert.equal(lastInput.steer,0);
  canvas.handlers.pointerdown({pointerId:13,clientX:560});
  canvas.handlers.pointermove({pointerId:13,clientX:620});
  tick(1585);assert.ok(Math.abs(lastInput.steer-.55)<1e-9);
  canvas.handlers.pointercancel({pointerId:13});
  tick(1602);assert.equal(lastInput.steer,0);
  for(const action of ['brake','tuck']){
    const button=holds.find(b=>b.dataset.hold===action);
    let prevented=false;
    button.onpointerdown({pointerId:19,preventDefault(){prevented=true;}});
    assert.ok(prevented&&button.hasPointerCapture(19));
    tick(1619+(action==='tuck'?34:0));assert.equal(lastInput[action],true);
    button.onpointercancel();tick(1636+(action==='tuck'?34:0));assert.equal(lastInput[action],false);
  }
  active.state.messageTime=0;tick(1680);
  assert.equal(ids.callout.textContent,'');
  ids.mute.onclick();const silenced=note.length;
  Object.assign(active.state,{chase:'sleeping',distance:finishDistance('free')-651,speed:120,immunity:0});
  tick(1697);
  assert.match(ids.chase.querySelector('span').textContent,/chase starts soon/);
  assert.equal(note.length,silenced,'warning does not play a tone while muted');
  ids.mute.onclick();
  // A low-speed final stretch is caught by the real simulation, not a synthetic result.
  Object.assign(active.state,{chase:'active',gap:.1,speed:25,immunity:0});
  tick(1714);assert.match(ids.result.innerHTML,/A snowy close call/);
  assert.match(ids.result.innerHTML,/RUN TIME/);
  ids.pause.onclick();assert.equal(active.state.status,'result');
  ids.menu.onclick();assert.equal(ids.panel.hidden,false);
  modes.find(x=>x.dataset.mode==='slalom').onclick();
  ids.start.onclick();tick(1731);
  Object.assign(active.state,{distance:finishDistance('slalom')-.1,speed:120,chase:'active',gap:200,score:700,gates:8});
  tick(1748);
  assert.match(ids.result.innerHTML,/Safe at the refuge/);
  assert.match(ids.result.innerHTML,/ADJUSTED TIME/);
  assert.match(ids.result.innerHTML,/8\/12 gates/);
  assert.ok(JSON.parse(stored.get('rime-run-v1')).best.slalom>=700);
});
