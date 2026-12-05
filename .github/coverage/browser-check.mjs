import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {once} from 'node:events';
import {spawn,execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const [raw,temporary]=process.argv.slice(2);
assert.ok(raw&&temporary);
const dist=path.join(temporary,'instrumented-dist');
const socket=net.createServer();
await new Promise((ok,fail)=>socket.once('error',fail).listen(0,'127.0.0.1',ok));
const {port}=socket.address();
await new Promise(ok=>socket.close(ok));
const origin='http://127.0.0.1:'+port;
const vite='node_modules/vite/bin/vite.js';
execFileSync(process.execPath,[vite,'build','--config','.github/coverage/browser-vite.mjs','--outDir',dist],{stdio:'inherit',timeout:90000});
const server=spawn(process.execPath,[vite,'preview','--host','127.0.0.1','--port',String(port),'--strictPort','--outDir',dist],{stdio:'inherit'});
let browser;
try{
  let ready=false;
  for(let i=0;i<60;i++){
    if(server.exitCode!==null)throw new Error('Rime & Run server exited early.');
    try{ready=(await fetch(origin,{signal:AbortSignal.timeout(500)})).ok;}catch{}
    if(ready)break;
    await delay(200);
  }
  assert.ok(ready,'Loopback must answer.');
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined});
  const errors=[];
  async function newPage(options={}){
    const context=await browser.newContext(options);
    await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.clock.install({time:new Date('2026-12-05T20:00:00Z')});
    return page;
  }
  async function saveCounters(page,name){
    const result=await page.evaluate(()=>globalThis.__coverage__);
    assert.ok(result?.['src/main.ts']&&result?.['src/renderer.ts']&&result?.['src/game.ts']);
    fs.writeFileSync(path.join(raw,'browser-'+name+'.json'),JSON.stringify(result));
  }
  const page=await newPage({viewport:{width:1100,height:760}});
  await page.goto(origin);
  await page.locator('#motion').click();
  assert.equal(await page.locator('#motion').innerText(),'Motion low');
  await saveCounters(page,'settings-before-reload');
  await page.reload();
  assert.equal(await page.locator('#motion').innerText(),'Motion low');
  await page.locator('[data-mode="free"]').click();
  await page.locator('#start').click();
  await page.clock.runFor(200);
  assert.equal(await page.locator('#goal-label').innerText(),'TO REFUGE');
  const distance=async()=>parseInt(await page.locator('#goal').innerText(),10);
  const before=await distance();
  await page.keyboard.down('ArrowUp');
  await page.clock.runFor(450);
  await page.keyboard.up('ArrowUp');
  assert.ok((await distance())<before);
  await page.keyboard.press('Escape');
  const paused=await distance();
  assert.equal(await page.locator('#pause').innerText(),'Resume');
  await page.clock.runFor(300);
  assert.equal(await distance(),paused);
  await page.locator('#pause').focus();
  await page.keyboard.press('Space');
  assert.equal(await page.locator('#pause').innerText(),'Pause');
  const canvas=page.locator('#slope');
  const oldWidth=await canvas.evaluate(el=>el.width);
  await page.setViewportSize({width:790,height:700});
  await page.clock.runFor(180);
  assert.ok(await canvas.evaluate(el=>el.width)<oldWidth);
  assert.ok(await canvas.evaluate(el=>el.getContext('2d').getImageData(10,10,1,1).data[3])>0);
  await saveCounters(page,'controls-and-resize');
  await page.keyboard.down('ArrowUp');
  for(let batch=0;batch<12;batch++){
    if(await page.locator('#result').isVisible())break;
    await page.clock.runFor(5000);
  }
  await page.keyboard.up('ArrowUp');
  assert.ok(await page.locator('#result').isVisible(),'The run must finish without injecting game state.');
  assert.match(await page.locator('#result h2').innerText(),/Safe at the refuge|A snowy close call/);
  await page.locator('#menu').click();
  assert.ok(await page.locator('#panel').isVisible());
  assert.equal(await page.locator('#result').isVisible(),false);
  await saveCounters(page,'finish-and-return');
  await page.context().close();

  const touch=await newPage({hasTouch:true,isMobile:true,viewport:{width:390,height:760},deviceScaleFactor:1});
  await touch.addInitScript(()=>{
    for(const name of ['getItem','setItem'])Object.defineProperty(Storage.prototype,name,{
      value:()=>{throw new DOMException('Denied','SecurityError');},
    });
  });
  await touch.goto(origin);
  await touch.locator('#motion').tap();
  assert.equal(await touch.locator('#motion').innerText(),'Motion low');
  await touch.locator('[data-mode="freestyle"]').tap();
  await touch.locator('#start').tap();
  await touch.clock.runFor(180);
  assert.ok(await touch.locator('#touch').isVisible());
  const box=await touch.locator('#slope').boundingBox();
  const x=box.x+box.width*.4,y=box.y+box.height*.4;
  const cdp=await touch.context().newCDPSession(touch);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+50,y}]});
  await touch.clock.runFor(180);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await touch.locator('#hop').tap();
  await touch.clock.runFor(120);
  assert.ok(Number(await touch.locator('#speed').innerText())>0);
  await touch.locator('#pause').tap();
  assert.equal(await touch.locator('#pause').innerText(),'Resume');
  await saveCounters(touch,'denied-storage-touch');
  assert.deepEqual(errors,[]);
  console.log('Chromium: persisted settings, keyboard pause, resize, and touchscreen play without storage.');
}finally{
  try{if(browser)await browser.close();}
  finally{
    if(server.exitCode===null&&server.signalCode===null){const stopped=once(server,'exit');server.kill();await stopped;}
  }
}
