import {readFileSync as read,writeFileSync as write} from 'node:fs';
import {chromium} from 'playwright-core';
const r=JSON.parse(read('evidence/results.json'));
const a=r.log[1].request.slice(-6),b=r.log[2].request.slice(-6);
const time=new Date(r.date).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
const join=r.challenges.map(c=>c.alias+' '+c.mode+'  '+c.digest).join('\n');
const summary=[
['① 무엇으로 붙였나','Node.js와 SQLite에 SimpleWebAuthn 서버·브라우저 라이브러리를 연결했다. 비밀번호 없이 패스키로 인증한다. 이번 시험의 키는 Chrome 가상 USB 보안 키 두 개에 저장했다. 계정, 프로젝트, 일정, 메모는 모두 가상 자료다.'],
['② 왜 그걸 골랐나','브라우저 인증기와 서버의 역할을 분리하고, 서버가 공개키로 서명과 요청 출처를 검증하는 과정을 직접 확인하기 위해 선택했다. 인증 후에는 30분짜리 서버 세션과 HttpOnly 쿠키로 사용자를 구분한다.'],
['③ 어디를 어떻게 고쳤나','1번 소개 페이지를 복사하고 index.html에 나만의 공간을 추가했다. 공개 HTML에 비공개 자료를 넣지 않았다. 등록과 로그인은 vault.js 72~77행의 auth에서 시작한다. server.mjs 62~79행이 매번 새 챌린지를 발급해 세션에 120초간 보관하고 80~109행에서 사용 즉시 소모한다. 등록은 공개키를 저장하고, 로그인은 저장한 키로 서명을 검증한다. 로그아웃은 vault.js 89행과 server.mjs 56~60행에서 세션을 지운다. 비공개 조회와 소유자 확인은 server.mjs 110~120행에서 처리한다.'],
['④ 안 열리는 것을 확인한 기록',`모든 요청은 POST다. 세션 값은 [가림] 처리했다.\n본인 /api/private {alias:orbitA} → 200. 로그인 전과 로그아웃 뒤 이전 쿠키로 같은 요청 → 각각 401.\norbitA와 orbitB는 본인 조회 200. 상대 별칭으로 /api/private 요청 → 양방향 403. 각 계정 자료 3건 → 3건으로 내용까지 동일했다. /api/me에 다른 별칭을 보내면 세션 주인의 자료만 200으로 반환했다.\n/api/verify 정상 서명 → 200, 가상 인증기의 잘못된 서명 → 403, 성공한 본문 재전송 → 409.\norbitA 키 2개 중 기본 키 …${a} 삭제 후 남은 키 …${b}로 재로그인 → 200, 삭제된 키로 새 요청에 서명 → 403.\n등록 취소 시 안내를 확인했고 새 계정과 새 키 모두 0건이었다. 등록과 로그인 챌린지의 SHA-256 앞 16자리는 다음과 같다.\n${join}\n등록 본문 필드: ${r.fields.top.join(', ')}. response 내부: ${r.fields.response.join(', ')}. 개인키는 인증기에 남는다. keys.pub에 저장된 첫 공개키(COSE, 16진수)는 ${r.stored[0].publicCOSE}이다. 비밀번호는 저장하지 않는다.`],
['⑤ AI와 나','AI에게 맡긴 일은 인증 코드 작성, 가상 인증기 검증과 증빙 정리다. 기존 1번 제출본을 유지하고 별도 과제로 만들기로 직접 결정했다. 두 번째 패스키는 휴대폰으로 등록하자는 제안 대신 같은 조건을 반복 확인할 수 있는 가상 인증기를 선택했다.'],
['⑥ 아직 못 막은 것','마지막 패스키의 삭제는 막지만 모든 인증 수단을 잃으면 다시 로그인하거나 자료를 복구할 수 없다. 계정 복구 절차와 요청 횟수 제한은 아직 구현하지 않았다. 이번 시험은 로컬 환경에서 진행했으며 실제 휴대폰과 외장 보안 키 간 호환성은 확인하지 않았다.']
];
const guide=['어디로 가나요? 공개 자기소개 첫 화면의 나만의 공간으로 간다.','무엇을 하나요? 나만의 공간 선택 → 가상 별칭 입력 → 패스키 등록 또는 로그인.','통과하면? 인증 전에는 소개만 보이고 인증 후에는 내 일정, 작업 노트, 메모가 보인다.','실패하면? 인증 취소 또는 실패 안내가 뜨고 비공개 내용은 보이지 않는다.'];
const ai=['AI에게 맡긴 일 — 인증 기능 구현과 가상 인증기 검증, 결과 기록.','직접 판단한 일 — 기존 1번 과제를 보존하고 8번을 별도 제작.','따르지 않은 제안 — 휴대폰 추가 등록 대신 가상 인증기로 두 키를 반복 검증.'];
write('evidence/ALEPH.txt','\uFEFF'+summary.map(s=>s.join('\n')).join('\n\n')+'\n\n짧은 확인 방법\n'+guide.join('\n')+'\n\nAI와 내 판단\n'+ai.join('\n'));
let html=`<!doctype html><meta charset=utf-8><title>T08 패스키 인증 검증</title>
<style>
@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;color:#152c46;font:14px/1.62 "Malgun Gothic",sans-serif;background:#edf2f6;word-break:keep-all}
article{position:relative;width:210mm;height:296.8mm;padding:13mm 14mm 16mm;background:white;margin:auto;break-after:page}
header,footer{display:flex;justify-content:space-between;color:#28665f;font-size:12px;font-weight:bold;letter-spacing:.04em}
header{border-bottom:2px solid #163450;padding-bottom:10px}footer{position:absolute;bottom:10mm;left:14mm;right:14mm;border-top:1px solid #ccdade;padding-top:8px}
h1{font-size:28px;margin:17px 0 3px;letter-spacing:-1px}h2{font-size:17px;color:#12655e;margin:18px 0 5px}p{margin:5px 0 10px}aside{background:#eef5f6;padding:12px 16px;border-left:3px solid #17786d;margin:14px 0}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{border-bottom:1px solid #d5dfe6;padding:8px;text-align:left;vertical-align:top}th{background:#193750;color:white}
code{display:block;overflow-wrap:anywhere;font:13px/1.6 Consolas,monospace;word-break:break-all}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:15px}figure{margin:0}img{width:100%;display:block;border:1px solid #cfdbe6;border-radius:9px}figcaption{font-size:12px;font-weight:bold;margin-bottom:7px}small{color:#506a7f;font-size:12px}

article:nth-of-type(2) td,article:nth-of-type(2) th{padding:4px 6px;line-height:1.38;font-size:12.5px}
article:nth-of-type(2) td:first-child{min-width:100px}
article:nth-of-type(2) td:nth-child(2){min-width:226px}
article:nth-of-type(2) aside,article:nth-of-type(4) aside{padding:8px 12px;margin:10px 0}
article:nth-of-type(4) img{width:91%}
article:nth-of-type(4) h2{margin-top:11px}
</style>`;
const page=(title,content,n)=>{html+='<article><header><span>ALEPH　 /　 T08　 WEB AUTHENTICATION</span><span>로컬 검증　·　'+time+'</span></header><h1>'+title+'</h1>'+content+'<footer><span>자기소개 페이지　 /　 패스키 인증 검증</span><span>0'+n+'　 /　 04</span></footer></article>'};
const section=i=>'<h2>'+summary[i][0]+'</h2><p>'+summary[i][1]+'</p>';
const table=(heads,rows)=>'<table><tr>'+heads.map(x=>'<th>'+x+'</th>').join('')+'</tr>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</table>';
const pics=(...ids)=>'<div class="grid">'+ids.map(i=>'<figure><figcaption>'+r.shots[i].title+'</figcaption><img src="data:image/png;base64,'+read('evidence/'+r.shots[i].name+'.png').toString('base64')+'"></figure>').join('')+'</div>';
page('패스키 인증 구현 설명서',`<aside><b>검증 통과　</b> 패스키 2개 등록 → 기본 키 삭제 → 남은 키로 로그인 성공<br>삭제된 키, 재사용한 인증 응답, 다른 계정의 자료 요청은 모두 거절됐다.</aside>`+section(0)+section(1)+section(2)+
'<h2>④ 안 열리는 것을 확인한 기록</h2><p>정상 요청과 거절 요청을 2쪽에 비교했다. 3쪽에는 키 목록과 재로그인 화면을, 4쪽에는 등록 본문과 서버 저장값을 담았다.</p>'+section(4)+section(5)+
'<small>Chrome '+r.chrome+'　·　Node.js '+r.node+'　·　localhost:18188　·　임시 SQLite DB</small>',1);
page('인증과 자료 접근 결과',`<p>요청과 응답은 핵심 항목만 표시했다. 쿠키와 서명 원문은 제외했다.</p>`+
table(['시험','정상 요청','거절 요청'],[
['세션<br>/api/private','orbitA 본인 조회 → 200','로그인 전 → 401<br>로그아웃 후 이전 쿠키 [가림] → 401'],
['소유자<br>/api/private','A → A, B → B 각각 200','A → B, B → A 각각 403'],
['서명<br>/api/verify','등록된 키의 정상 서명 → 200','가상 인증기가 보낸 오류 서명 → 403'],
['일회용 인증<br>/api/verify','새 챌린지로 로그인 → 200','성공한 응답 그대로 재전송 → 409'],
['삭제 후 로그인<br>/api/verify','남은 키 …'+b+' → 200','삭제한 키 …'+a+'의 새 서명 → 403']])+
'<h2>계정별 요청과 응답</h2>'+table(['로그인 계정','POST 요청과 본문 요약','HTTP 응답과 확인 결과'],[15,16,17,11,12,13].map(i=>{const x=r.log[i];return [x.test.slice(0,6),x.request.slice(5),x.status+' · '+x.response]}))+
`<aside>두 계정 모두 상대방의 조회 요청 전후로 자료 3건의 내용이 같았다. /api/me는 입력한 별칭을 무시하고 세션으로 소유자를 정한다. /api/private는 다른 별칭을 지정하면 거절한다.</aside>
<h2>발급 요청마다 달라진 챌린지</h2><p>원문 대신 SHA-256 앞 16자리를 기록했다. 아래 여섯 값은 모두 달랐다.</p>`+
table(['등록 요청','로그인 요청'],[0,1,2].map((_,i)=>[r.challenges.filter(x=>!x.mode.startsWith('로그인'))[i],r.challenges.filter(x=>x.mode.startsWith('로그인'))[i]].map(x=>x.alias+' '+x.mode+'　'+x.digest))),2);
page('두 키 등록부터 재로그인까지',`<p>가상 인증기 두 개를 번갈아 사용했다. 첫 번째 인증기는 삭제 후에도 시험 환경에 남겨 두고, 새 인증 요청에 응답시켜 서버가 거절하는지 확인했다.</p>`+pics(2,4)+
`<h2>서버에 등록된 키의 변화</h2>`+table(['단계','orbitA 계정의 등록 상태','확인 결과'],[['최초 가입','기본 키 …'+a,'1개'],['추가 등록','기본 키 …'+a+' / 추가 키 …'+b,'2개'],['기본 키 삭제','추가 키 …'+b,'1개 · 마지막 키 삭제 비활성화'],['로그아웃 후 로그인','추가 키 …'+b,'저장한 메모 확인']])+
'<small>첨부 PNG 7장과 results.json에 단계별 화면과 요약 기록을 보관했다.</small>',3);
page('등록 데이터와 취소 확인',`<h2>등록 요청 본문　·　POST /api/verify</h2>
<p>아래는 실제 등록 요청에서 추출한 필드명이다. 개인키는 인증기에 남으며 서버에는 공개키와 인증에 필요한 정보가 전달된다.</p><code>${r.fields.top.join(', ')}<br>response → ${r.fields.response.join(', ')}</code>
<h2>SQLite의 keys.pub에 저장된 공개키</h2><p>두 값은 가상 인증기의 공개키다. 비밀번호와 개인키는 저장하지 않는다.</p>`+
r.stored.map((k,i)=>'<b>'+(i?'추가':'기본')+' 키 · COSE '+k.bytes+'바이트</b><code>'+k.publicCOSE+'</code>').join('')+
pics(0,6)+'<p>cancelDemo로 등록을 시작하고 인증을 취소했다. 새 계정은 생성되지 않았고, 전체 키는 취소 전후 2개로 동일했다.</p><h2>짧은 확인 방법</h2>'+guide.join('<br>')+
'<aside>재현 방법　 소스 폴더에서 npm ci 후 node evidence.mjs를 실행한다. Chrome이 필요하며 매번 별도 임시 DB를 사용한다. 등록한 원본 계정에는 영향을 주지 않는다.</aside>',4);
const browser=await chromium.launch({channel:'chrome'});
try{
 const p=await browser.newPage();
 await p.setContent(html);
 await p.emulateMedia({media:'print'});
 const gaps=await p.evaluate(()=>[...document.querySelectorAll('article')].map(a=>a.lastChild.getBoundingClientRect().top-a.lastChild.previousElementSibling.getBoundingClientRect().bottom));
 console.log(gaps);
 await p.pdf({path:'evidence/T08.pdf',preferCSSPageSize:true,printBackground:true});
}finally{await browser.close()}
