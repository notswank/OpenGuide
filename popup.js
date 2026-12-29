const $=id=>document.getElementById(id);
async function call(m){const r=await chrome.runtime.sendMessage(m);if(!r?.ok)throw Error(r?.error||'Unable to complete action.');return r}
async function run(fn){$('error').textContent='';try{await fn()}catch(e){$('error').textContent=e.message}}
async function refresh(){
  const {recording}=await call({type:'status'});
  $('idle').hidden=!!recording;$('active').hidden=!recording;
  if(recording){
    const k='guide:'+recording.guideId;
    const g=(await chrome.storage.local.get(k))[k];
    $('status').textContent=recording.paused?'Ⅱ Recording paused':'● Recording in selected tab';
    $('count').textContent=(g?.steps.length||0)+' steps captured';
    $('pause').textContent=recording.paused?'Resume':'Pause';
    $('manual').disabled=recording.paused;
  }
}
$('start').onclick=()=>run(async()=>{const [tab]=await chrome.tabs.query({currentWindow:true,active:true});await call({type:'start',tabId:tab.id,title:$('title').value});window.close()});
$('manual').onclick=()=>run(async()=>{await call({type:'manual'});await refresh()});
$('pause').onclick=()=>run(async()=>{await call({type:'pause'});await refresh()});
$('stop').onclick=()=>run(async()=>{const {id}=await call({type:'stop'});await call({type:'open',id});window.close()});
$('open').onclick=()=>run(async()=>{await call({type:'open'});window.close()});
run(refresh);
