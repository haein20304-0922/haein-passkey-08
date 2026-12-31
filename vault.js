
    for (const toggle of document.querySelectorAll('button[aria-controls]')) {
      const details = document.getElementById(toggle.getAttribute('aria-controls'));
      const icon = toggle.querySelector('span');
      toggle.addEventListener('click', () => {
        const open = details.hidden;
        details.hidden = !open;
        toggle.setAttribute('aria-expanded', String(open));
        icon.textContent = open ? '−' : '+';
      });
    }
  
const el=id=>document.getElementById(id);
const modal=document.querySelector('dialog');
let alias='';
async function api(path,body={}){
  const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const value=await r.json();
  if(!r.ok){
    if(r.status===401)reset();
    throw Error(value.message);
  }
  return value;
}
function reset(){
  alias='';
  el('entry').hidden=false;
  el('private').hidden=true;
  el('note').value=el('owner').textContent=el('status').textContent='';
  el('cards').replaceChildren();
  el('list').replaceChildren();
}
async function run(action){
  if(modal.dataset.busy)return;
  modal.dataset.busy='1';
  el('status').textContent='확인 중…';
  try{el('status').textContent=(await action())||''}
  catch(e){
    el('status').textContent=/abort/i.test(e.name+' '+e.message)?'패스키 등록 또는 인증을 취소했습니다.':e.name==='NotAllowedError'?'인증이 취소됐거나 기기에서 사용할 수 없습니다. 브라우저에서 다시 시도해 주세요.':e.name==='InvalidStateError'?'이미 등록한 기기입니다. 다른 인증 수단을 선택하세요.':e.message;
  }finally{delete modal.dataset.busy;if(!modal.open)reset()}
}
function show(data,keep=false){
  alias=data.alias;
  el('entry').hidden=true;
  el('private').hidden=false;
  el('owner').textContent=alias+' 님';
  if(!keep)el('note').value=data.note;
  el('cards').replaceChildren();
  for(const item of data.cards||[]){
    const row=document.createElement('p');
    const label=document.createElement('strong');
    label.textContent=item.title;
    row.append(label,item.detail);
    el('cards').append(row);
  }
  el('list').replaceChildren();
  for(const key of data.keys){
    const row=document.createElement('div');
    row.className='line';
    row.textContent=(key.name||'인증 키 '+key.id.slice(-6))+' · '+new Date(key.created).toLocaleString('ko-KR',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
    const del=document.createElement('button');
    del.textContent='삭제';
    del.disabled=data.keys.length===1;
    del.onclick=()=>{if(confirm('패스키 •• '+key.id.slice(-6)+'을 이 계정에서 삭제할까요?'))run(async()=>{
      show(await api('delete',{alias,id:key.id}),true);
      return '패스키를 삭제했습니다.';
    })};
    row.append(del);
    el('list').append(row);
  }
}
async function auth(mode){
  if(!window.SimpleWebAuthnBrowser?.browserSupportsWebAuthn())throw Error('패스키를 지원하는 Chrome 또는 Edge에서 열어 주세요.');
  const optionsJSON=await api('options',{alias:el('alias').value.trim(),mode});
  const result=mode==='login'?await SimpleWebAuthnBrowser.startAuthentication({optionsJSON}):await SimpleWebAuthnBrowser.startRegistration({optionsJSON});
  const user=await api('verify',result);
  show(await api('private',user),mode==='add');
}
el('open').onclick=()=>{
  modal.showModal();
  run(async()=>{const user=await api('session');if(user.alias)show(await api('private',user))});
};
el('close').onclick=()=>modal.close();
modal.onclose=reset;
window.addEventListener('pagehide',reset);
el('entry').onsubmit=e=>{e.preventDefault();run(()=>auth(e.submitter?.id==='join'?'join':'login'))};
el('add').onclick=()=>run(()=>auth('add'));
el('save').onclick=()=>run(async()=>{await api('save',{alias,note:el('note').value});return '저장했습니다.'});
el('logout').onclick=()=>run(async()=>{await api('logout');reset();return '로그아웃했습니다.'});
