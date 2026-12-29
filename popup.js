const $=id=>document.getElementById(id);
let busy=false;
async function call(m){const r=await chrome.runtime.sendMessage(m);if(!r?.ok)throw Error(r?.error||'Unable to complete action.');return r}
async function run(fn){if(busy)return;busy=true;$('error').textContent='';const buttons=[...document.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
  try{await fn()}catch(e){$('error').textContent=e.message}
  finally{busy=false;buttons.forEach(b=>b.disabled=false);await refresh().catch(()=>{})}}
async function refresh(){
  const {recording,count,screenshots}=await call({type:'status'});
  $('idle').hidden=!!recording;$('active').hidden=!recording;
  if(recording){
    $('status').textContent=recording.paused?'Ⅱ Recording paused':'● Recording in selected tab';
    $('count').textContent=(count||0)+' steps · '+(screenshots||0)+' screenshots';
    $('mode').textContent=recording.paused?'Capture stopped':recording.mode==='stream'?'Live screenshot capture ready':'Limited screenshot mode';
    const missing=(count||0)-(screenshots||0);
    const note=recording.lastError||recording.captureWarning||(missing>0?missing+' step(s) are missing screenshots. You can replace images in the editor.':'')||(!count?'Click an element in the recorded page to create the first step.':'');
    $('warning').textContent=note;$('warning').hidden=!note;
    $('pause').textContent=recording.paused?'Resume':'Pause';$('manual').disabled=recording.paused;
  }
}
$('start').onclick=()=>run(async()=>{
  $('start').textContent='Starting…';try{
    const [tab]=await chrome.tabs.query({currentWindow:true,active:true});
    await call({type:'start',tabId:tab.id,title:$('title').value,includeText:$('includeText').checked});
    // Keep the popup open so the user can confirm that capture initialized successfully.
    await refresh();
  }finally{$('start').textContent='● Start recording'}
});
$('manual').onclick=()=>run(async()=>{await call({type:'manual'});await refresh()});
$('pause').onclick=()=>run(async()=>{await call({type:'pause'});await refresh()});
$('stop').onclick=()=>run(async()=>{const {id}=await call({type:'stop'});await call({type:'open',id});window.close()});
$('open').onclick=()=>run(async()=>{await call({type:'open'});window.close()});
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.recording&&!busy)refresh().catch(()=>{})});
refresh().catch(e=>$('error').textContent=e.message);
