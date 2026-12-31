import {chromium} from 'playwright-core';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {once} from 'node:events';
const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,TEST_DB:'memory',PORT:'18188'},stdio:['ignore','pipe','inherit']});
let browser;
try{
 await once(server.stdout,'data');
 browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage();
 page.setDefaultTimeout(5000);
 page.on('pageerror',console.error);
 const dev=await page.context().newCDPSession(page);
 await dev.send('WebAuthn.enable');
 async function device(){
   return dev.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'usb',hasResidentKey:true,hasUserVerification:true,isUserVerified:true,automaticPresenceSimulation:true}});
 }
 const first=await device();
 await page.goto('http://localhost:18188');
 const request=(name,body)=>page.evaluate(async([name,body])=>(await fetch('/api/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).status,[name,body]);
 assert.equal(await request('private',{alias:'testA'}),401);
 const click=id=>page.locator('#'+id).click();
 async function doClick(id,path){
   const response=page.waitForResponse(r=>r.url().endsWith('/api/'+path));
   await click(id);
   const r=await response;
   assert.equal(r.status(),200);
   await page.locator('dialog:not([data-busy])').waitFor();
   return r;
 }
 await doClick('open','session');
 await page.fill('#alias','testA');
 await doClick('join','private');
 await page.fill('#note','A only');
 await doClick('save','save');
 await dev.send('WebAuthn.removeVirtualAuthenticator',first);
 await device();
 await doClick('add','private');
 assert.equal(await page.locator('#list button').count(),2);
 page.on('dialog',d=>d.accept());
 await doClick('list button:first-of-type >> nth=0','delete');
 await doClick('logout','logout');
 const options=[];
 let proof;
 page.on('response',async r=>{
   if(r.url().endsWith('/options'))options.push((await r.json()).challenge);
   if(r.url().endsWith('/verify'))proof=r.request().postDataJSON();
 });
 await doClick('login','private');
 assert.equal(await page.inputValue('#note'),'A only');
 assert.equal(await request('verify',proof),409);
 await doClick('logout','logout');
 await doClick('login','private');
 assert.notEqual(options[0],options[1]);
 await doClick('logout','logout');
 await page.fill('#alias','testB');
 await doClick('join','private');
 assert.notEqual(await page.inputValue('#note'),'A only');
 assert.equal(await request('private',{alias:'testA'}),403);
 await page.setViewportSize({width:375,height:812});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('PASS: anonymous 401, join, save, second key, delete first, logout, remaining key login, replay 409, fresh challenge, cross-account 403, mobile width');
}finally{await browser?.close();server.kill()}
