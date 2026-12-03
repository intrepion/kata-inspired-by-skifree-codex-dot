import test from 'node:test';
import assert from 'node:assert/strict';
import {Run,finishDistance} from '../../../src/game.ts';
import {createRenderer} from '../../../src/renderer.ts';

test('renderer resizes safely and shows chase, refuge and reduced-motion details',()=>{
  let run=null,reduced=false,width=800,height=600,resize;
  const calls=[];
  const ctx=new Proxy({}, {get:(obj,n)=>obj[n]??((...args)=>calls.push([n,...args])),
    set:(obj,n,v)=>{obj[n]=v;calls.push([n,v]);return true;}});
  const canvas={getContext:t=>{assert.equal(t,'2d');return ctx;},getBoundingClientRect:()=>({width,height})};
  Object.assign(globalThis,{devicePixelRatio:3,window:{addEventListener(name,fn){assert.equal(name,'resize');resize=fn;}}});
  const draw=createRenderer(canvas,()=>run,()=>reduced);
  assert.deepEqual([canvas.width,canvas.height],[1600,1200]);
  assert.deepEqual(calls[0],['setTransform',2,0,0,2,0,0]);
  draw();
  assert.ok(calls.some(([method,label])=>method==='fillText'&&label.startsWith('THE REFUGE')));
  width=460;height=700;resize();
  assert.deepEqual([canvas.width,canvas.height],[920,1400]);
  run=new Run('slalom',42);
  run.state.distance=finishDistance('slalom')-80;
  run.state.chase='active';run.state.gap=62;run.state.immunity=1;
  calls.length=0;
  draw();
  const styled=color=>calls.some(([k,v])=>k.endsWith('Style')&&v===color);
  assert.ok(styled('#a7c4b155'));
  assert.ok(styled('#7e9991'));
  assert.ok(styled('#d57c48'));
  assert.ok(calls.some(([k,v])=>k==='globalAlpha'&&v===.6));
  reduced=true;
  calls.length=0;
  draw();
  assert.ok(!styled('#a7c4b155'));
  assert.ok(styled('#7e9991'));
  assert.equal(calls.filter(c=>c[0]==='save').length,calls.filter(c=>c[0]==='restore').length);
});
