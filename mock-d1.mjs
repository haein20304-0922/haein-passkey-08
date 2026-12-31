import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './dist/server/index.js';
export async function mockD1(page){
 const db=new DatabaseSync(':memory:');
 db.exec(readFileSync('schema.sql','utf8'));
 const DB={
  prepare(s){return {bind(...args){
   const q=db.prepare(s);
   return {first:()=>q.get(...args),run:()=>({meta:q.run(...args)})};
  }}},
  batch(stmts){return stmts.map(s=>s.run())}
 };
 await page.route('https://haein-passkey-08.biglime64.chatgpt.site/**',async route=>{
  const r=route.request();
  const res=await worker.fetch(new Request(r.url(),{headers:await r.allHeaders(),method:r.method(),body:r.postDataBuffer()}),{DB});
  if(res.status>=400)console.log(r.url(),res.status,await res.clone().text());
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:await res.text()});
 });
}

