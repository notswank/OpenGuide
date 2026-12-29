'use strict';
if(typeof importScripts==='function')importScripts('crop.js');
const key=id=>'guide:'+id, uid=()=>crypto.randomUUID();
const get=async k=>(await chrome.storage.local.get(k))[k];
let queue=Promise.resolve(), lastCapture=0;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function timeout(p,ms,message){
  let timer;return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms)})]).finally(()=>clearTimeout(timer));
}
async function captureCall(m){
  const r=await timeout(chrome.runtime.sendMessage({target:'capture',...m}),m.type==='startStream'?12000:3500,'Screenshot service timed out.');
  if(!r?.ok)throw Error(r?.error||'Screenshot service did not respond.');
  return r;
}
async function ensureOffscreen(){
  if(!await chrome.offscreen.hasDocument())await chrome.offscreen.createDocument({url:'offscreen.html',reasons:['USER_MEDIA'],justification:'Capture still screenshots from the selected tab when the user records a guide.'});
}
async function stopStream(){
  try{if(await chrome.offscreen.hasDocument()){
    try{await captureCall({type:'stopStream'})}catch(e){console.warn('Capture cleanup:',e)}
    await chrome.offscreen.closeDocument();
  }}catch(e){console.warn('Capture document cleanup:',e)}
}
async function startStream(rec){
  await stopStream();
  try{
    await ensureOffscreen();
    const streamId=await chrome.tabCapture.getMediaStreamId({targetTabId:rec.tabId});
    await captureCall({type:'startStream',streamId,session:rec.guideId});
    rec.mode='stream';rec.captureWarning='';
  }catch(e){
    await stopStream();rec.mode='snapshot';
    rec.captureWarning='Live tab capture unavailable. Using limited screenshot capture: '+String(e.message||e);
  }
}
async function inject(tabId){
  let frames;
  try{frames=await chrome.scripting.executeScript({target:{tabId,allFrames:true},files:['recorder.js']})}
  catch(e){
    // An inaccessible embedded frame must not prevent recording the main page.
    frames=await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},files:['recorder.js']});
  }
  if(!frames?.length)throw Error('OpenGuide could not connect to this page. Reload the page and try again.');
  return frames.map(f=>f.frameId);
}
// Directly arm the injected frames before the popup reports recording readiness.
// A storage change is still used to resync newly loaded documents and frames.
async function configure(rec,active){
  const frameIds=rec.frameIds||[0];
  const results=await Promise.allSettled(frameIds.map(frameId=>timeout(chrome.tabs.sendMessage(rec.tabId,{type:'configureRecording',active,session:rec.guideId,includeText:rec.includeText},{frameId}),3000,'Recorder frame did not respond.')));
  if(active&&!results.some((r,i)=>frameIds[i]===0&&r.status==='fulfilled'&&r.value?.ok)){
    throw Error('OpenGuide could not arm the page recorder. Reload the page and try again.');
  }
}
async function flushFields(rec){
  // Collect the final edited field even if the toolbar popup stole focus before blur.
  // Returning descriptors (instead of new action messages) avoids a queue deadlock.
  let frames=rec.frameIds||[0];
  try{frames=await inject(rec.tabId)}catch{}
  const results=await Promise.allSettled(frames.map(frameId=>timeout(chrome.tabs.sendMessage(rec.tabId,{type:'flushFields',session:rec.guideId},{frameId}),3000,'Recorder frame did not respond.')));
  for(const r of results){if(r.status==='fulfilled'&&Array.isArray(r.value?.actions))for(const m of r.value.actions)await append(rec,m);}
}

async function snapshot(rec){
  if(rec.mode==='stream'){
    try{const r=await captureCall({type:'frame',session:rec.guideId});return {image:r.image,crop:r.crop,kind:'stream',warning:''}}
    catch(e){rec.mode='snapshot';rec.captureWarning='Live screenshot stream stopped: '+String(e.message||e);await stopStream()}
  }
  const before=await chrome.tabs.query({active:true,windowId:rec.windowId});
  if(before[0]?.id!==rec.tabId)return {image:'',warning:'Recorded tab was not active.'};
  try{
    // Chromium's fallback screenshot API permits at most two calls per second.
    const wait=550-(Date.now()-lastCapture);if(wait>0)await sleep(wait);
    const active=await chrome.tabs.query({active:true,windowId:rec.windowId});
    if(active[0]?.id!==rec.tabId)return {image:'',warning:'Recorded tab was not active.'};
    lastCapture=Date.now();
    let image=await chrome.tabs.captureVisibleTab(rec.windowId,{format:'jpeg',quality:85}),crop=null;
    try{if(globalThis.OpenGuideCrop&&typeof OffscreenCanvas!=='undefined'){const trimmed=await OpenGuideCrop.cropDataUrl(image);if(trimmed){image=trimmed.image;crop=trimmed.crop}}}catch(e){console.warn('Black-border crop skipped:',e)}
    const after=await chrome.tabs.query({active:true,windowId:rec.windowId});
    return after[0]?.id===rec.tabId?{image,crop,kind:'fallback',warning:rec.captureWarning||''}:{image:'',warning:'Recorded tab changed during capture.'};
  }catch(e){return {image:'',warning:'Screenshot failed: '+String(e.message||e)}}
}
function safeMarker(m){return m&&Number.isFinite(m.x)&&Number.isFinite(m.y)?{x:Math.min(100,Math.max(0,m.x)),y:Math.min(100,Math.max(0,m.y))}:null}
async function append(rec,m,sender,earlyFrame){
  const g=await get(key(rec.guideId));if(!g)throw Error('Guide not found.');
  const frame=earlyFrame?await earlyFrame:null;
  const {image,crop,kind,warning}=frame?.image?{image:frame.image,crop:frame.crop,kind:'stream',warning:''}:await snapshot(rec);
  const adjusted=crop&&globalThis.OpenGuideCrop?OpenGuideCrop.markerForCapture(m.marker,crop,kind):m.marker;
  g.steps.push({id:uid(),text:String(m.text||'Describe this step').slice(0,800),image,marker:image?safeMarker(adjusted):null,note:''});
  g.updated=Date.now();rec.lastError=warning;rec.lastStepAt=Date.now();
  await chrome.storage.local.set({[key(g.id)]:g,recording:rec});
  await chrome.action.setBadgeText({text:String(g.steps.length).slice(-4)});
  if(!image)await chrome.action.setBadgeBackgroundColor({color:'#c57715'});
  else await chrome.action.setBadgeBackgroundColor({color:'#b9403c'});
  return {imageCaptured:!!image,count:g.steps.length,warning};
}
async function state(){
  const rec=await get('recording');
  if(!rec)return {recording:null};
  const g=await get(key(rec.guideId));
  return {recording:rec,count:g?.steps.length||0,screenshots:g?.steps.filter(s=>s.image).length||0};
}
function isLocalControl(sender){return !sender.tab||String(sender.url||'').startsWith(chrome.runtime.getURL(''))}
async function handle(m,sender,earlyFrame){
  const rec=await get('recording');
  if(m.type==='isRecordingHere')return {active:!!rec&&!rec.paused&&rec.tabId===sender.tab?.id,includeText:!!rec?.includeText,session:rec?.guideId};
  if(m.type==='action'){
    if(rec&&!rec.paused&&sender.tab?.id===rec.tabId&&m.session===rec.guideId)return append(rec,m,sender,earlyFrame);
    return {ignored:true};
  }
  if(m.type==='streamEnded'){
    if(rec&&m.session===rec.guideId){rec.mode='snapshot';rec.captureWarning='The live screenshot stream ended. Using limited fallback capture.';await chrome.storage.local.set({recording:rec})}
    return {};
  }
  if(!isLocalControl(sender))throw Error('Only the extension controls can change recording settings.');
  if(m.type==='status')return state();
  if(m.type==='start'){
    if(rec)throw Error('Stop the current recording first.');
    const tab=await chrome.tabs.get(m.tabId);
    if(!/^https?:/.test(tab.url||''))throw Error('Open a normal website first, not an extensions page.');
    const id=uid(),g={id,title:String(m.title||'').trim()||'Untitled guide',description:'',steps:[],updated:Date.now()};
    const newRec={guideId:id,tabId:tab.id,windowId:tab.windowId,paused:true,includeText:!!m.includeText,mode:'snapshot',lastError:'',captureWarning:'',frameCount:0};
    await chrome.storage.local.set({[key(id)]:g,recording:newRec});
    try{
      newRec.frameIds=await inject(tab.id);newRec.frameCount=newRec.frameIds.length;
      await startStream(newRec);
      newRec.paused=false;
      await chrome.storage.local.set({recording:newRec});
      await configure(newRec,true);
      await chrome.action.setBadgeText({text:'REC'});await chrome.action.setBadgeBackgroundColor({color:'#b9403c'});
      return {id,recording:newRec};
    }catch(e){await stopStream();await chrome.storage.local.remove([key(id),'recording']);throw e}
  }
  if(m.type==='open'){
    await chrome.tabs.create({url:chrome.runtime.getURL('editor.html')+(m.id?'#'+encodeURIComponent(m.id):'')});
    return {};
  }
  if(m.type==='stop'){
    if(rec&&!rec.paused)await flushFields(rec).catch(e=>console.warn('Final field capture:',e));
    if(rec)await configure(rec,false).catch(()=>{});
    await chrome.storage.local.remove('recording');await stopStream();await chrome.action.setBadgeText({text:''});return {id:rec?.guideId};
  }
  if(!rec)return {};
  if(m.type==='pause'){
    if(!rec.paused){await flushFields(rec).catch(e=>console.warn('Final field capture:',e));await configure(rec,false).catch(()=>{});rec.paused=true;await chrome.storage.local.set({recording:rec});await stopStream();await chrome.action.setBadgeText({text:'II'})}
    else{
      const active=(await chrome.tabs.query({active:true,windowId:rec.windowId}))[0];
      if(active?.id!==rec.tabId)throw Error('Return to the recorded tab before resuming.');
      rec.frameIds=await inject(rec.tabId);rec.frameCount=rec.frameIds.length;await startStream(rec);rec.paused=false;rec.lastError='';
      await chrome.storage.local.set({recording:rec});
      try{await configure(rec,true)}catch(e){rec.paused=true;await stopStream();await chrome.storage.local.set({recording:rec});throw e}
      await chrome.action.setBadgeText({text:'REC'});
    }
    return {paused:rec.paused};
  }
  if(m.type==='manual'&&!rec.paused)return append(rec,{text:'Describe this screenshot'},sender);
  return {};
}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
  if(!m||m.target==='capture')return false;
  // State probes must not wait behind screenshot captures; this also avoids initialization races.
  if(m.type==='isRecordingHere'){handle(m,sender).then(v=>respond({ok:true,...v}),e=>respond({ok:false,error:e.message}));return true}
  // Ask for a stream frame as soon as an action arrives; serialize persistence,
  // not every screenshot request. This reduces stale frames on rapid clicks.
  // The queue still verifies that the session and sender are active before saving.
  const earlyFrame=m.type==='action'?(async()=>{
    const rec=await get('recording');
    if(!rec||rec.paused||rec.mode!=='stream'||rec.tabId!==sender.tab?.id||rec.guideId!==m.session)return null;
    try{return await captureCall({type:'frame',session:rec.guideId})}catch{return null}
  })().catch(()=>null):null;
  queue=queue.then(()=>handle(m,sender,earlyFrame)).then(v=>respond({ok:true,...v}),e=>respond({ok:false,error:String(e.message||e)}));
  return true;
});
chrome.tabs.onUpdated.addListener((tabId,change)=>{
  if(change.status!=='complete')return;
  queue=queue.then(async()=>{
    const r=await get('recording');if(r?.tabId!==tabId||r.paused)return;
    try{r.frameIds=await inject(tabId);r.frameCount=r.frameIds.length;await chrome.storage.local.set({recording:r});await configure(r,true)}
    catch(e){r.lastError='Cannot connect to this page: '+e.message;await chrome.storage.local.set({recording:r})}
  }).catch(console.warn);
});
chrome.tabs.onRemoved.addListener(tabId=>{
  queue=queue.then(async()=>{const r=await get('recording');if(r?.tabId===tabId){await chrome.storage.local.remove('recording');await stopStream();await chrome.action.setBadgeText({text:''})}}).catch(console.warn);
});
async function resetSession(){await chrome.storage.local.remove('recording');await stopStream();await chrome.action.setBadgeText({text:''})}
chrome.runtime.onInstalled.addListener(()=>{queue=queue.then(resetSession).catch(console.warn)});
chrome.runtime.onStartup.addListener(()=>{queue=queue.then(resetSession).catch(console.warn)});
