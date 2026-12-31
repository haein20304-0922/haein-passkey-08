import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
const host='haein-passkey-08.biglime64.chatgpt.site';
const encode=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const digest=async s=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const reply=(status,data,cookie)=>Response.json(data,{status,headers:cookie?{...headers,'Set-Cookie':cookie}:headers});
const fail=(status,message)=>reply(status,{message});
const cookie=(token,age)=>'__Host-t08='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+age;
const keys=u=>u?JSON.parse(u.keys_json):[];
function view(u){
 return {alias:u.alias,note:u.note,cards:[{title:'다음 일정',detail:u.alias+' · 금요일에 가상 전시 리허설'},{title:'작업 노트',detail:u.alias+' · 전시 안내 카드 초안 정리'}],keys:keys(u).map(({id,created,name})=>({id,created,name}))};
}
async function route(req,env){
 const url=new URL(req.url),path=url.pathname;
 if(req.method==='GET'&&Object.hasOwn(ASSETS,path)){
   const type=path==='/'?'text/html':path.endsWith('.css')?'text/css':'text/javascript';
   return new Response(ASSETS[path],{headers:{...headers,'Content-Type':type+'; charset=utf-8'}});
 }
 if(req.method!=='POST'||!path.startsWith('/api/'))return fail(404,'없는 경로입니다.');
 if(url.origin!=='https://'+host||req.headers.get('origin')!==url.origin||req.headers.get('content-type')!=='application/json')return fail(403,'요청 출처가 다릅니다.');
 if(Number(req.headers.get('content-length'))>65536)return fail(413,'요청이 너무 큽니다.');
 const body=await req.json(), now=Date.now();
 const sql=(s,...args)=>env.DB.prepare(s).bind(...args);
 const user=alias=>sql('SELECT * FROM users WHERE alias=?',alias).first();
 const token=req.headers.get('cookie')?.match(/(?:^|; *)__Host-t08=([\w-]{43})(?:;|$)/)?.[1];
 const sid=await digest(token||random());
 const session=token?await sql('SELECT alias,expires FROM sessions WHERE digest=? AND expires>?',sid,now).first():null;
 const me=session?.alias?await user(session.alias):null;
 if(path==='/api/logout'){
   await sql('DELETE FROM sessions WHERE digest=?',sid).run();
   return reply(200,{},cookie('',0));
 }
 if(path==='/api/session')return reply(200,{alias:me?.alias});
 if(path==='/api/options'){
   const mode=body.mode;
   if(!['join','login','add'].includes(mode))return fail(400,'인증 방식을 확인해 주세요.');
   if(mode==='add'&&!me)return fail(401,'다시 로그인해 주세요.');
   if(me&&mode!=='add')return fail(409,'먼저 로그아웃해 주세요.');
   const alias=me?.alias||body.alias;
   if(typeof alias!=='string'||!/^[-가-힣a-zA-Z0-9_]{2,24}$/.test(alias))return fail(400,'별칭을 2~24자로 입력해 주세요.');
   const u=me||await user(alias);
   if(mode==='join'&&u)return fail(409,'이미 등록된 별칭입니다.');
   if(mode==='login'&&!u)return fail(404,'등록된 별칭이 없습니다.');
   const owner=u?.uid||random();
   const ids=keys(u).map(({id})=>({id}));
   const options=mode==='login'?await generateAuthenticationOptions({rpID:host,userVerification:'required',allowCredentials:ids}):
    await generateRegistrationOptions({rpID:host,rpName:'나만의 공간',userID:decode(owner),userName:alias,excludeCredentials:ids,authenticatorSelection:{userVerification:'required',residentKey:'preferred'}});
   const pending=JSON.stringify({alias,owner,mode,challenge:options.challenge,expires:now+120000});
   const next=session?token:random();
   await env.DB.batch([sql('DELETE FROM sessions WHERE expires<=?',now),session?
    sql('UPDATE sessions SET pending=? WHERE digest=?',pending,sid):
    sql('INSERT INTO sessions(digest,expires,pending) VALUES(?,?,?)',await digest(next),now+120000,pending)]);
   return reply(200,options,session?null:cookie(next,120));
 }
 if(path==='/api/verify'){
   const s=await sql('SELECT pending FROM sessions WHERE digest=? AND expires>?',sid,now).first();
   if(!s?.pending)return fail(409,'인증 요청이 만료되었거나 이미 사용되었습니다.');
   const consumed=await sql('UPDATE sessions SET pending=NULL WHERE digest=? AND pending=?',sid,s.pending).run();
   const p=JSON.parse(s.pending);
   if(!consumed.meta.changes||p.expires<now)return fail(409,'인증 요청이 만료되었거나 이미 사용되었습니다.');
   const u=await user(p.alias);
   if(p.mode==='join'?!!u:u?.uid!==p.owner)return fail(409,'계정 상태가 변경되었습니다.');
   if(p.mode==='add'&&me?.uid!==p.owner)return fail(403,'본인만 추가할 수 있습니다.');
   const opts={response:body,expectedOrigin:url.origin,expectedRPID:host,expectedChallenge:p.challenge,requireUserVerification:true};
   const list=keys(u);
   if(p.mode==='login'){
     const k=list.find(x=>x.id===body.id);
     if(!k)return fail(403,'이 계정의 패스키가 아닙니다.');
     const result=await verifyAuthenticationResponse({...opts,credential:{id:k.id,publicKey:decode(k.pub),counter:k.counter}});
     if(!result.verified)return fail(403,'인증 실패');
     k.counter=result.authenticationInfo.newCounter;
   }else{
     const result=await verifyRegistrationResponse(opts);
     if(!result.verified)return fail(403,'등록 실패');
     const k=result.registrationInfo.credential;
     if(list.some(x=>x.id===k.id)||list.length>=10)return fail(409,'중복 등록 또는 등록 한도를 확인해 주세요.');
     list.push({id:k.id,pub:encode(k.publicKey),counter:k.counter,created:now,name:(u?'추가':'기본')+' 패스키 · '+k.id.slice(-6)});
   }
   const changed=u?await sql('UPDATE users SET keys_json=?,rev=rev+1 WHERE alias=? AND rev=?',JSON.stringify(list),p.alias,u.rev).run():
    await sql('INSERT OR IGNORE INTO users(alias,uid,note,keys_json) VALUES(?,?,?,?)',p.alias,p.owner,'가상 프로젝트 · 빛의 도서관\n다음 회의에서 책갈피 디자인 두 가지를 비교해 보기.',JSON.stringify(list)).run();
   if(!changed.meta.changes)return fail(409,'상태가 변경되었습니다. 다시 시도해 주세요.');
   const next=random();
   await env.DB.batch([sql('DELETE FROM sessions WHERE digest=?',sid),sql('INSERT INTO sessions(digest,alias,expires) VALUES(?,?,?)',await digest(next),p.alias,now+1800000)]);
   return reply(200,{alias:p.alias},cookie(next,1800));
 }
 if(!me)return fail(401,'로그인이 필요합니다.');
 if(path==='/api/me')return reply(200,view(me));
 if(body.alias!==me.alias)return fail(403,'본인의 공간만 열 수 있습니다.');
 if(path==='/api/delete'){
   const list=keys(me);
   if(list.length<2)return fail(409,'마지막 패스키는 삭제할 수 없습니다.');
   const remaining=list.filter(k=>k.id!==body.id);
   if(list.length===remaining.length)return fail(403,'삭제할 수 없습니다.');
   const update=await sql('UPDATE users SET keys_json=?,rev=rev+1 WHERE alias=? AND rev=?',JSON.stringify(remaining),me.alias,me.rev).run();
   if(!update.meta.changes)return fail(409,'다시 로그인해 주세요.');
 }else if(path==='/api/save'){
   if(typeof body.note!=='string'||body.note.length>1000)return fail(400,'1,000자 이내로 작성해 주세요.');
   await sql('UPDATE users SET note=? WHERE alias=?',body.note,me.alias).run();
 }else if(path!=='/api/private')return fail(404,'없는 경로입니다.');
 return reply(200,view(await user(me.alias)));
}
export default {async fetch(req,env){try{return await route(req,env)}catch{return fail(400,'요청을 처리할 수 없습니다. 다시 시도해 주세요.')}}};
