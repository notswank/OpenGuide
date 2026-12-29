const key = id => 'guide:' + id;
const uid = () => crypto.randomUUID();
let queue = Promise.resolve(), lastCapture = 0;
const get = async k => (await chrome.storage.local.get(k))[k];
async function inject(tabId) {
  await chrome.scripting.executeScript({target:{tabId},files:['recorder.js']});
}
async function snapshot(tabId, windowId) {
  const before = await chrome.tabs.query({active:true,windowId});
  if (before[0]?.id !== tabId || Date.now()-lastCapture < 550) return '';
  lastCapture = Date.now();
  try {
    const image = await chrome.tabs.captureVisibleTab(windowId,{format:'jpeg',quality:78});
    const after = await chrome.tabs.query({active:true,windowId});
    return after[0]?.id===tabId ? image : '';
  } catch { return ''; }
}
async function append(rec, data) {
  const g = await get(key(rec.guideId));
  if (!g) throw Error('Guide not found.');
  const image = await snapshot(rec.tabId,rec.windowId);
  g.steps.push({
    id:uid(), text:data.text || 'Describe this step', image,
    marker:image && data.marker ? data.marker : null, note:''
  });
  g.updated = Date.now();
  await chrome.storage.local.set({[key(g.id)]:g});
}
async function handle(m,sender) {
  const rec = await get('recording');
  if(m.type==='isRecordingHere') return {active:!!rec && !rec.paused && rec.tabId===sender.tab?.id};
  if (m.type==='status') return {recording:rec || null};
  if (m.type==='start') {
    if(rec) throw Error('Stop the current recording first.');
    const tab=await chrome.tabs.get(m.tabId);
    if(!/^https?:/.test(tab.url || '')) throw Error('Open a normal web page first.');
    await inject(tab.id);
    const id=uid(), g={id,title:m.title?.trim() || 'Untitled guide',description:'',steps:[],updated:Date.now()};
    await chrome.storage.local.set({[key(id)]:g,recording:{guideId:id,tabId:tab.id,windowId:tab.windowId,paused:false}});
    await chrome.action.setBadgeText({text:'REC'});
    await chrome.action.setBadgeBackgroundColor({color:'#b9403c'});
    return {id};
  }
  if(m.type==='open') {
    await chrome.tabs.create({url:chrome.runtime.getURL('editor.html')+(m.id?'#'+encodeURIComponent(m.id):'')});
    return {};
  }
  if(m.type==='stop') {
    await chrome.storage.local.remove('recording');
    await chrome.action.setBadgeText({text:''});
    return {id:rec?.guideId};
  }
  if(!rec) return {};
  if(m.type==='pause') {
    if(rec.paused) await inject(rec.tabId);
    rec.paused=!rec.paused;
    await chrome.storage.local.set({recording:rec});
    await chrome.action.setBadgeText({text:rec.paused?'II':'REC'});
    return {paused:rec.paused};
  }
  if(rec.paused) return {};
  if(m.type==='click' && sender.tab?.id===rec.tabId) {
    await append(rec,{text:m.text,marker:m.marker});
    return {};
  }
  if(m.type==='manual') {
    await append(rec,{text:'Describe this screenshot'});
    return {};
  }
  return {};
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  queue=queue.then(()=>handle(m,sender)).then(result=>respond({ok:true,...result}),e=>respond({ok:false,error:String(e.message || e)}));
  return true;
});
chrome.tabs.onUpdated.addListener((id,change)=>{
  if(change.status!=='complete')return;
  queue=queue.then(async()=>{
    const rec=await get('recording');
    if(rec?.tabId===id) {
      try { await inject(id); }
      catch { await chrome.storage.local.set({recording:{...rec,paused:true}}); await chrome.action.setBadgeText({text:'II'}); }
    }
  }).catch(()=>{});
});
chrome.tabs.onRemoved.addListener(id=>{
  queue=queue.then(async()=>{
    const rec=await get('recording');
    if(rec?.tabId===id){await chrome.storage.local.remove('recording');await chrome.action.setBadgeText({text:''});}
  }).catch(()=>{});
});
