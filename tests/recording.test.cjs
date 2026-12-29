const vm = require('node:vm'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
async function backgroundTest(){
  let db={},listener,badge='',offscreen=false,stream=false,frame=0,injectCount=0,armed=[],pending=[],failArm=false;
  const event=()=>({addListener(){}});
  const chrome={
    storage:{local:{get:async k=>({[k]:structuredClone(db[k])}),set:async o=>Object.assign(db,structuredClone(o)),remove:async k=>[].concat(k).forEach(x=>delete db[x])}},
    scripting:{executeScript:async()=>{injectCount++;return [{frameId:0},{frameId:5}]}},
    action:{setBadgeText:async o=>badge=o.text,setBadgeBackgroundColor:async()=>{}},
    tabs:{sendMessage:async(id,m,{frameId})=>{if(m.type==='configureRecording'){armed.push([id,frameId,m.active]);return {ok:!failArm}}if(m.type==='flushFields'){const actions=frameId===0?pending.splice(0):[];return {ok:true,actions}}throw Error('Unexpected frame message')},get:async id=>({id,windowId:1,url:'https://example.com'}),query:async()=>[{id:7}],captureVisibleTab:async()=>'data:image/jpeg;base64,ZmFsbGJhY2s=',create:async()=>{},onUpdated:event(),onRemoved:event()},
    offscreen:{hasDocument:async()=>offscreen,createDocument:async()=>{offscreen=true},closeDocument:async()=>{offscreen=false}},
    tabCapture:{getMediaStreamId:async()=> 'stream-id'},
    runtime:{getURL:s=>'chrome-extension://test/'+s,onMessage:{addListener:f=>listener=f},onInstalled:event(),onStartup:event(),sendMessage:async m=>{
      if(m.type==='startStream'){stream=true;return {ok:true}}
      if(m.type==='stopStream'){stream=false;return {ok:true}}
      if(m.type==='frame')return stream?{ok:true,image:'data:image/jpeg;base64,'+Buffer.from('frame'+(++frame)).toString('base64')}:{ok:false,error:'No stream'}
      throw Error('Unexpected message');
    }}
  };
  vm.runInNewContext(read('background.js'),{chrome,crypto,Date,Promise,Error,String,Math,console,setTimeout,clearTimeout});
  const send=(m,tab)=>new Promise(r=>listener(m,tab?{tab:{id:tab},url:'https://example.com'}:{url:'chrome-extension://test/popup.html'},r));
  const start=await send({type:'start',title:'Test',tabId:7,includeText:true});
  assert.equal(start.ok,true);assert.equal(start.recording.mode,'stream');assert.equal(start.recording.frameCount,2);assert.equal(injectCount,1);assert.equal(badge,'REC');assert.deepEqual(armed,[[7,0,true],[7,5,true]]);
  const id=start.id,k='guide:'+id;
  assert.equal((await send({type:'isRecordingHere'},7)).active,true);
  assert.equal((await send({type:'isRecordingHere'},8)).active,false);
  await send({type:'action',session:id,text:'Other tab'},8);
  assert.equal(db[k].steps.length,0);
  await Promise.all(Array.from({length:5},(_,i)=>send({type:'action',session:id,text:'Click '+i,marker:{x:20,y:30}},7)));
  assert.equal(db[k].steps.length,5);assert.equal(db[k].steps.filter(s=>s.image).length,5);assert.equal(new Set(db[k].steps.map(s=>s.image)).size,5);
  assert.equal((await send({type:'status'})).screenshots,5);
  pending.push({text:'Enter final value',marker:null});await send({type:'pause'});assert.equal(stream,false);assert.equal(badge,'II');assert.equal(db[k].steps.length,6);assert.equal(db[k].steps.at(-1).text,'Enter final value');
  await send({type:'action',session:id,text:'Paused'},7);assert.equal(db[k].steps.length,6);
  await send({type:'pause'});assert.equal(stream,true);
  await send({type:'manual'});assert.equal(db[k].steps.length,7);
  stream=false;await send({type:'action',session:id,text:'Fallback'},7);
  assert.equal(db[k].steps.length,8);assert.ok(db[k].steps[7].image);assert.equal(db.recording.mode,'snapshot');assert.match(db.recording.lastError,/stream stopped/i);
  pending.push({text:'Final text on stop'});await send({type:'stop'});assert.equal(db[k].steps.length,9);assert.equal(db[k].steps.at(-1).text,'Final text on stop');assert.equal(stream,false);assert.equal(db.recording,undefined);assert.equal(badge,'');
  failArm=true;const failed=await send({type:'start',tabId:7});assert.equal(failed.ok,false);assert.match(failed.error,/could not arm/);assert.equal(db.recording,undefined);assert.equal(stream,false);
  console.log('PASS background: five immediate screenshots, tab isolation, embedded injection, live counters, pause/resume, manual screenshot, fallback, stop');
}
async function recorderTest(){
  const handlers={}, sent=[];let update,receive;
  class Element {
    constructor(tag, props={}){this.tagName=tag;Object.assign(this,props)}
    getAttribute(k){return this.attrs?.[k]||null}
    getRootNode(){return {}}
    closest(){return this}
    matches(s){return ['INPUT','TEXTAREA','SELECT'].includes(this.tagName)||this.isContentEditable}
  }
  const win={innerWidth:1000,innerHeight:500,addEventListener:(name,f)=>handlers[name]=f};win.top=win;
  const chrome={runtime:{onMessage:{addListener:f=>receive=f},sendMessage:async m=>{
    if(m.type==='isRecordingHere')return {ok:true,active:true,session:'session',includeText:true};
    sent.push(m);return {ok:true};
  }},storage:{onChanged:{addListener:f=>update=f}}};
  const context={chrome,Element,window:win,Date,Promise,WeakMap,WeakSet,console};
  vm.runInNewContext(read('recorder.js'),context);await Promise.resolve();await Promise.resolve();
  const event=(el)=>({isTrusted:true,isPrimary:true,button:0,clientX:250,clientY:100,composedPath:()=>[el]});
  handlers.pointerdown(event(new Element('BUTTON',{innerText:'Save'})));
  assert.equal(sent.length,1);assert.equal(sent[0].text,'Click "Save".');assert.equal(sent[0].marker.x,25);
  const input=new Element('INPUT',{type:'text',value:'Example',attrs:{'aria-label':'Grant name'}});
  handlers.input(event(input));handlers.change(event(input));handlers.focusout(event(input));
  assert.equal(sent.length,2);assert.equal(sent[1].text,'Enter "Example" in "Grant name".');
  const password=new Element('INPUT',{type:'password',value:'do-not-record',attrs:{'aria-label':'Password'}});
  handlers.input(event(password));handlers.change(event(password));
  assert.equal(sent.length,2);
  update({recording:{oldValue:{guideId:'session',paused:false,includeText:true},newValue:{guideId:'session',paused:false,includeText:true,lastStepAt:100}}},'local');
  handlers.pointerdown(event(new Element('BUTTON',{innerText:'Next'})));assert.equal(sent.length,3);
  const control=m=>{let out;receive(m,{},r=>out=r);return out};
  control({type:'configureRecording',active:true,session:'session',includeText:true});
  input.value='Updated value';handlers.input(event(input));handlers.pointerdown(event(new Element('BUTTON',{innerText:'Submit'})));
  assert.equal(sent.at(-2).text,'Enter "Updated value" in "Grant name".');assert.equal(sent.at(-1).text,'Click "Submit".');
  handlers.change(event(input));assert.equal(sent.length,5);
  input.value='No blur';handlers.input(event(input));
  const final=control({type:'flushFields',session:'session'});assert.equal(final.actions.length,1);assert.equal(final.actions[0].text,'Enter "No blur" in "Grant name".');
  assert.equal(control({type:'flushFields',session:'session'}).actions.length,0);
  control({type:'configureRecording',active:false,session:'session',includeText:true});handlers.pointerdown(event(input));assert.equal(sent.length,5);
  control({type:'configureRecording',active:true,session:'session2',includeText:false});input.value='private ordinary value';handlers.input(event(input));handlers.change(event(input));assert.equal(sent.at(-1).text,'Enter text in "Grant name".');
  console.log('PASS recorder: mouse-down, visible text labels, form changes, password exclusion, duplicate suppression, continuous events');
}
(async()=>{await backgroundTest();await recorderTest()})().catch(e=>{console.error(e);process.exitCode=1});
