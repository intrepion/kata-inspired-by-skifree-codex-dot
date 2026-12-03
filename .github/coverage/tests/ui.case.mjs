import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('ridge settings, route selection, start, and pause survive the UI flow', async () => {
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
  const handlers={}, frames=[], stored=new Map();
  Object.assign(globalThis,{document:{
    getElementById:id=>ids[id],querySelector:s=>s==='.hud'?hud:null,
    querySelectorAll:s=>s==='[data-mode]'?modes:s==='[data-hold]'?holds:[],
  },window:{addEventListener:(n,fn)=>{handlers[n]=fn;}},HTMLButtonElement:Button,HTMLInputElement:Input,
    devicePixelRatio:1,requestAnimationFrame:fn=>frames.push(fn),
  });
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}});
  await import('../../../src/main.ts');
  const tick=t=>{assert.equal(frames.length,1);frames.shift()(t);};
  const key=(name,key,target=canvas,repeat=false)=>{
    let prevented=false; handlers[name]({key,target,repeat,preventDefault(){prevented=true;}});return prevented;
  };
  tick(100);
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
});
