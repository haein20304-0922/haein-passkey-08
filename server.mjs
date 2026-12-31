import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse} from '@simplewebauthn/server';

const port=Number(process.env.PORT||8188);
const origin='http://localhost:'+port;
const rpID='localhost';
const db=new DatabaseSync(process.env.TEST_DB==='memory'?':memory:':'vault.sqlite');
db.exec(`CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, alias TEXT UNIQUE, note TEXT);
CREATE TABLE IF NOT EXISTS keys(id TEXT PRIMARY KEY, owner TEXT REFERENCES accounts(id), pub BLOB, counter INTEGER, created INTEGER);`);
const account=db.prepare('SELECT * FROM accounts WHERE alias=?');
const keys=db.prepare('SELECT * FROM keys WHERE owner=? ORDER BY created');
const sessions=new Map();
const token=()=>randomBytes(32).toString('base64url');
const pages=new Map([['/','index.html'],['/vault.js','vault.js'],['/vault.css','vault.css'],['/passkeys.js','node_modules/@simplewebauthn/browser/dist/bundle/index.umd.min.js']]);
db.exec('CREATE TABLE IF NOT EXISTS cards(owner TEXT REFERENCES accounts(id),title TEXT,detail TEXT,PRIMARY KEY(owner,title))');
db.exec('CREATE TABLE IF NOT EXISTS labels(id TEXT PRIMARY KEY REFERENCES keys(id) ON DELETE CASCADE,name TEXT)');
function data(user){
  const cards=db.prepare('SELECT title,detail FROM cards WHERE owner=? ORDER BY title').all(user.id);
  return {alias:user.alias,note:user.note,cards,keys:keys.all(user.id).map(({id,created})=>({id,created,name:(db.prepare('SELECT name FROM labels WHERE id=?').get(id)?.name||'기본 패스키')+' · '+id.slice(-6)}))};
}
setInterval(()=>{for(const [id,s] of sessions)if(s.until<Date.now())sessions.delete(id)},60000).unref();
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('X-Content-Type-Options','nosniff');
  function send(code,obj){res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj))}
  const fail=(code,message)=>send(code,{message});
  try{
    if(req.headers.host!==new URL(origin).host)return fail(403,'localhost 주소로 열어 주세요.');
    const path=req.url;
    if(req.method==='GET'&&pages.has(path)){
      const file=pages.get(path);
      res.setHeader('Content-Type',(file.endsWith('html')?'text/html':file.endsWith('css')?'text/css':'text/javascript')+'; charset=utf-8');
      return res.end(readFileSync(new URL(file,import.meta.url)));
    }
    if(req.method!=='POST'||!path.startsWith('/api/'))return fail(404,'없는 경로입니다.');
    if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return fail(403,'요청 출처를 확인해 주세요.');
    let raw='';
    for await(const part of req){raw+=part;if(raw.length>65536)return fail(413,'요청이 너무 큽니다.')}
    const body=JSON.parse(raw);
    const sid=req.headers.cookie?.match(/(?:^|; *)vault08=([\w-]+)/)?.[1];
    const session=sessions.get(sid);
    const current=session?.until>Date.now()?session:null;
    const me=current?.alias?account.get(current.alias):null;
    function issue(alias){
      sessions.delete(sid);
      const id=token();
      const next={alias,until:Date.now()+1800000};
      sessions.set(id,next);
      res.setHeader('Set-Cookie','vault08='+id+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=1800');
      return next;
    }
    if(path==='/api/logout'){
      sessions.delete(sid);
      res.setHeader('Set-Cookie','vault08=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
      return send(200,{});
    }
    if(path==='/api/session')return send(200,{alias:me?.alias});
    if(path==='/api/options'){
      const mode=body.mode;
      if(!['login','join','add'].includes(mode))return fail(400,'인증 방식을 확인해 주세요.');
      if(mode==='add'&&!me)return fail(401,'다시 로그인해 주세요.');
      if(me&&mode!=='add')return fail(409,'먼저 로그아웃해 주세요.');
      const alias=me?.alias||body.alias;
      if(typeof alias!=='string'||!/^[-가-힣a-zA-Z0-9_]{2,24}$/.test(alias))return fail(400,'별칭은 한글, 영문, 숫자, -, _ 로 2~24자까지 입력해 주세요.');
      const user=account.get(alias);
      if(mode==='join'&&user)return fail(409,'이미 등록된 별칭입니다. 로그인해 주세요.');
      if(mode==='login'&&!user)return fail(404,'등록된 별칭이 없습니다. 처음이라면 패스키를 등록해 주세요.');
      const owner=user?.id||token();
      const ids=keys.all(owner).map(k=>({id:k.id}));
      const options=mode==='login'?await generateAuthenticationOptions({rpID,allowCredentials:ids,userVerification:'required'}):
        await generateRegistrationOptions({rpID,rpName:'나만의 공간',userName:alias,userID:Buffer.from(owner,'base64url'),excludeCredentials:ids,authenticatorSelection:{residentKey:'preferred',userVerification:'required'}});
      const s=current||issue(null);
      s.pending={mode,alias,owner,challenge:options.challenge,expires:Date.now()+120000};
      return send(200,options);
    }
    if(path==='/api/verify'){
      const p=current?.pending;
      if(current)delete current.pending;
      if(!p||p.expires<Date.now())return fail(409,'인증 요청이 만료되었거나 이미 사용되었습니다.');
      const opts={response:body,expectedOrigin:origin,expectedRPID:rpID,expectedChallenge:p.challenge,requireUserVerification:true};
      if(p.mode==='login'){
        const key=keys.all(p.owner).find(k=>k.id===body.id);
        if(!key)return fail(403,'이 계정의 패스키가 아닙니다.');
        const result=await verifyAuthenticationResponse({...opts,credential:{id:key.id,publicKey:key.pub,counter:key.counter}});
        if(!result.verified||!db.prepare('UPDATE keys SET counter=? WHERE id=? AND counter=?').run(result.authenticationInfo.newCounter,key.id,key.counter).changes)return fail(403,'인증 실패');
      }else{
        const result=await verifyRegistrationResponse(opts);
        if(!result.verified)return fail(403,'등록 실패');
        const k=result.registrationInfo.credential;
        if(p.mode==='add'&&me?.id!==p.owner)return fail(403,'계정이 변경되었습니다.');
        db.exec('BEGIN');
        try{
          if(p.mode==='join')db.prepare('INSERT INTO accounts VALUES(?,?,?)').run(p.owner,p.alias,'가상 프로젝트 · 빛의 도서관\n다음 회의에서 책갈피 디자인 두 가지를 비교해 보기.');
          if(!db.prepare('SELECT 1 FROM cards WHERE owner=?').get(p.owner)){
            const add=db.prepare('INSERT INTO cards VALUES(?,?,?)');
            add.run(p.owner,'작업 노트',p.alias+' · 전시 안내 카드 초안 정리');
            add.run(p.owner,'다음 일정',p.alias+' · 금요일에 가상 전시 리허설');
          }
          db.prepare('INSERT INTO keys VALUES(?,?,?,?,?)').run(k.id,p.owner,k.publicKey,k.counter,Date.now());
          db.prepare('INSERT INTO labels VALUES(?,?)').run(k.id,p.mode==='join'?'기본 패스키':'추가 패스키');
          db.exec('COMMIT');
        }catch{db.exec('ROLLBACK');return fail(409,'이미 등록된 별칭 또는 패스키입니다.')}
      }
      issue(p.alias);return send(200,{alias:p.alias});
    }
    if(!me)return fail(401,'로그인이 필요합니다.');
    if(path==='/api/me')return send(200,data(me));
    if(body.alias!==me.alias)return fail(403,'본인의 공간만 열 수 있습니다.');
    if(path==='/api/delete'){
      if(keys.all(me.id).length<2)return fail(409,'마지막 패스키는 삭제할 수 없습니다.');
      if(!db.prepare('DELETE FROM keys WHERE owner=? AND id=?').run(me.id,body.id).changes)return fail(403,'삭제할 수 없습니다.');
    }else if(path==='/api/save'){
      if(typeof body.note!=='string'||body.note.length>1000)return fail(400,'1,000자 이내로 작성해 주세요.');
      db.prepare('UPDATE accounts SET note=? WHERE id=?').run(body.note,me.id);
    }else if(path!=='/api/private')return fail(404,'없는 경로입니다.');
    send(200,data(account.get(me.alias)));
  }catch{fail(400,'인증 응답을 확인할 수 없습니다. 다시 시도해 주세요.')}
}).listen(port,'127.0.0.1',()=>console.log(origin));
