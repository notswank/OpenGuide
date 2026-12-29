'use strict';
const $=id=>document.getElementById(id), ext=!!globalThis.chrome?.storage?.local;
const uid=()=>crypto.randomUUID(), prefix='guide:';
let guides=[], current=null, recording=null, timer, preview=false, search='', saveQueue=Promise.resolve();
const collapsedSteps=new Set(),collapsedImages=new Set();
let dragState=null;
const validImage=v=>typeof v==='string' && /^data:image\/(png|jpeg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(v);
const validMarker=v=>v && Number.isFinite(v.x)&&Number.isFinite(v.y) ? {x:Math.max(0,Math.min(100,v.x)),y:Math.max(0,Math.min(100,v.y))}:null;
const blankStep=()=>({id:uid(),text:'',note:'',image:'',marker:null});
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function status(s){$('saveStatus').textContent=s}
const storage={
  async all(){if(ext)return chrome.storage.local.get(null); return Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith(prefix)).map(k=>[k,JSON.parse(localStorage.getItem(k))]))},
  async set(k,v){if(ext)return chrome.storage.local.set({[k]:v});localStorage.setItem(k,JSON.stringify(v))},
  async remove(k){if(ext)return chrome.storage.local.remove(k);localStorage.removeItem(k)}
};
function readonly(){return !!recording && current?.id===recording.guideId}
function persist(g=current){
  if(!g||recording?.guideId===g.id)return Promise.resolve();
  g.updated=Date.now();
  const snapshot=structuredClone(g);status('Saving…');
  saveQueue=saveQueue.catch(()=>{}).then(async()=>{
    if(ext){const r=(await chrome.storage.local.get('recording')).recording;if(r?.guideId===snapshot.id)return}
    await storage.set(prefix+snapshot.id,snapshot)
  }).then(()=>status('Saved locally'),e=>{status('Save failed'); alert('Unable to save: '+e.message+'. Export a backup before leaving.');throw e});
  return saveQueue;
}
function schedule(){clearTimeout(timer);status('Saving…');timer=setTimeout(()=>{persist().catch(()=>{})},180)}
async function flush(){clearTimeout(timer);if(current&&!readonly()) await persist();else await saveQueue.catch(()=>{})}
function renderList(){
  const list=$('guides');list.replaceChildren();
  const rows=[...guides].sort((a,b)=>b.updated-a.updated).filter(g=>g.title.toLowerCase().includes(search.toLowerCase()));
  for(const g of rows){
    const b=document.createElement('button');b.className='guide-item'+(g.id===current?.id?' selected':'');b.innerHTML='<strong>'+esc(g.title||'Untitled guide')+'</strong><small>'+g.steps.length+' step'+(g.steps.length===1?'':'s')+'</small>';
    b.onclick=()=>switchGuide(g.id);list.append(b);
  }
  if(!rows.length){const p=document.createElement('p');p.style.cssText='font-size:13px;color:#64736c;padding:9px';p.textContent=search?'No matching guides':'No guides yet';list.append(p)}
}
async function switchGuide(id){await flush();current=guides.find(g=>g.id===id)||null;preview=false;location.hash=current?encodeURIComponent(current.id):'';render()}
function render(){
  $('editor').hidden=!current;$('empty').hidden=!!current;
  $('crumbTitle').textContent=current?.title||'Guide editor';
  $('notice').hidden=!readonly();$('notice').textContent='This guide is recording. Stop recording in the extension popup before editing.';
  for(const id of ['backup','print','preview','exportHtml'])$(id).disabled=!current;
  document.body.classList.toggle('preview',preview);$('preview').textContent=preview?'Edit guide':'Preview';
  renderList();
  if(!current)return;
  $('title').value=current.title;$('description').value=current.description;
  for(const id of ['title','description','deleteGuide','addStep','bottomAdd'])$(id).disabled=readonly();
  renderSteps();
}
function button(label,title,fn,disabled=false,cls='mini'){
  const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.disabled=disabled;b.onclick=fn;return b;
}
function textArea(cls,value,placeholder,fn){
  const t=document.createElement('textarea');t.className=cls;t.value=value||'';t.placeholder=placeholder;t.setAttribute('aria-label',placeholder);t.rows=1;t.disabled=readonly();t.oninput=()=>{fn(t.value);size(t);schedule()};return t;
}
function size(t){t.style.height='auto';t.style.height=Math.max(t.scrollHeight+2,35)+'px'}
async function change(fn){if(!current||readonly())return;fn();renderSteps();renderList();await persist().catch(()=>{})}
function refreshTools(){
  const steps=current?.steps||[],images=steps.filter(s=>validImage(s.image));
  $('collapseAll').textContent=steps.length&&steps.every(s=>collapsedSteps.has(s.id))?'Expand all':'Collapse all';
  $('hideImages').textContent=images.length&&images.every(s=>collapsedImages.has(s.id))?'Show screenshots':'Hide screenshots';
  $('collapseAll').disabled=!steps.length;$('hideImages').disabled=!images.length;$('trimAll').disabled=!images.length||readonly();
}
function toggle(set,id){set.has(id)?set.delete(id):set.add(id);renderSteps()}
function clearDrag(){dragState=null;document.querySelectorAll('.step.dragging,.step.drop-before,.step.drop-after').forEach(c=>c.classList.remove('dragging','drop-before','drop-after'))}
function moveStep(fromId,toId,after=false){
  if(!current||readonly()||preview||fromId===toId)return;
  const from=current.steps.findIndex(s=>s.id===fromId),to=current.steps.findIndex(s=>s.id===toId);if(from<0||to<0)return;
  const insert=to+(after?1:0)-(from<to+(after?1:0)?1:0);if(insert===from)return;
  change(()=>{const [step]=current.steps.splice(from,1);current.steps.splice(insert,0,step)}).then(()=>document.querySelector('[data-step-id="'+CSS.escape(fromId)+'"] .drag-handle')?.focus());
}
function bindDrag(card,handle,s,i){
  handle.draggable=!readonly()&&!preview;
  handle.addEventListener('dragstart',e=>{
    if(readonly()||preview){e.preventDefault();return}
    dragState={guideId:current.id,stepId:s.id};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',s.id);
    card.classList.add('dragging');
  });
  handle.addEventListener('dragend',clearDrag);
  handle.onkeydown=e=>{if(!['ArrowUp','ArrowDown'].includes(e.key)||readonly()||preview)return;e.preventDefault();const from=current.steps.findIndex(x=>x.id===s.id),to=from+(e.key==='ArrowUp'?-1:1);if(to>=0&&to<current.steps.length)moveStep(s.id,current.steps[to].id,e.key==='ArrowDown')};
  function side(e){const r=card.getBoundingClientRect();return e.clientY>r.top+r.height/2?'after':'before'}
  card.addEventListener('dragover',e=>{if(!dragState||dragState.guideId!==current?.id||readonly()||preview||dragState.stepId===s.id)return;e.preventDefault();e.dataTransfer.dropEffect='move';document.querySelectorAll('.step.drop-before,.step.drop-after').forEach(c=>c.classList.remove('drop-before','drop-after'));card.classList.add('drop-'+side(e))});
  card.addEventListener('dragleave',e=>{if(!card.contains(e.relatedTarget))card.classList.remove('drop-before','drop-after')});
  card.addEventListener('drop',e=>{if(!dragState||dragState.guideId!==current?.id||readonly()||preview)return;e.preventDefault();const from=dragState.stepId,after=side(e)==='after';clearDrag();moveStep(from,s.id,after)});
}
function renderSteps(){
  const root=$('steps');root.replaceChildren();$('stepCount').textContent=current.steps.length+' step'+(current.steps.length===1?'':'s');refreshTools();
  current.steps.forEach((s,i)=>{
    const card=document.createElement('article');card.className='step';card.dataset.stepId=s.id;
    const head=document.createElement('div');head.className='step-head';
    const n=document.createElement('span');n.className='num';n.textContent=i+1;
    const drag=button('⠿','Drag to reorder step '+(i+1)+'; use arrow keys when focused',()=>{},readonly(),'mini drag-handle edit-only');head.append(drag,n);bindDrag(card,drag,s,i);
    const input=textArea('step-text',s.text,'Describe this step…',v=>s.text=v);head.append(input);
    const a=document.createElement('div');a.className='step-actions';
    const isCollapsed=!preview&&collapsedSteps.has(s.id);
    const collapse=button(isCollapsed?'▸':'▾',(isCollapsed?'Expand':'Collapse')+' step '+(i+1),()=>toggle(collapsedSteps,s.id),false,'mini collapse-step');collapse.setAttribute('aria-expanded',String(!isCollapsed));collapse.setAttribute('aria-controls','step-content-'+s.id);
    a.append(collapse,button('⧉','Duplicate step',()=>change(()=>current.steps.splice(i+1,0,{...structuredClone(s),id:uid()})),readonly()),
      button('×','Delete step',()=>{if(confirm('Delete this step?'))change(()=>current.steps.splice(i,1))},readonly()));
    head.append(a);card.append(head);card.classList.toggle('collapsed',isCollapsed);
    const content=document.createElement('div');content.className='step-content';content.id='step-content-'+s.id;content.hidden=isCollapsed;
    const note=textArea('step-note',s.note,'Optional note or warning…',v=>s.note=v);content.append(note);
    const file=document.createElement('input');file.type='file';file.accept='image/png,image/jpeg,image/webp,image/gif';file.hidden=true;file.onchange=()=>loadImage(file.files[0],s);
    if(validImage(s.image)){
      const hiddenImage=!preview&&collapsedImages.has(s.id);
      const imageToggle=button(hiddenImage?'▸ Show screenshot':'▾ Hide screenshot',hiddenImage?'Show screenshot':'Hide screenshot',()=>toggle(collapsedImages,s.id),false,'button screenshot-toggle edit-only');imageToggle.setAttribute('aria-expanded',String(!hiddenImage));imageToggle.setAttribute('aria-controls','screenshot-panel-'+s.id);content.append(imageToggle);
      const panel=document.createElement('div');panel.className='screenshot-panel';panel.id='screenshot-panel-'+s.id;panel.hidden=hiddenImage;
      const shot=document.createElement('div');shot.className='screenshot';
      const img=document.createElement('img');img.src=s.image;img.alt='Screenshot for step '+(i+1);shot.append(img);
      if(validMarker(s.marker)){const m=document.createElement('span');m.className='marker';m.style.left=s.marker.x+'%';m.style.top=s.marker.y+'%';shot.append(m)}
      panel.append(shot);
      const actions=document.createElement('div');actions.className='image-actions';
      actions.append(button('Annotate / redact','Annotate or redact screenshot',()=>annotate(s),readonly(),'button'),
        button('Trim black borders','Trim black borders on screenshot',()=>trimBorders([s]),readonly(),'button'),
        button('Replace','Replace screenshot',()=>file.click(),readonly(),'button'),
        button('Remove','Remove screenshot',()=>change(()=>{s.image='';s.marker=null}),readonly(),'button'));
      panel.append(actions);content.append(panel);
    } else{
      const u=button('+ Upload or paste screenshot','Add screenshot',()=>file.click(),readonly(),'upload-zone');
      u.addEventListener('dragover',e=>{if(!dragState)e.preventDefault()});u.addEventListener('drop',e=>{if(dragState)return;e.preventDefault();if(!readonly())loadImage(e.dataTransfer.files[0],s)});
      u.addEventListener('paste',e=>{const f=[...e.clipboardData.files][0];if(f){e.preventDefault();e.stopPropagation();loadImage(f,s)}});
      content.append(u);
    }
    content.append(file);card.append(content);root.append(card);size(input);if(!isCollapsed)size(note);
  });
}
async function trimBorders(steps){
  if(!current||readonly()||preview)return;const guide=current;let count=0,results=[];
  status('Checking black borders…');
  for(const s of steps){if(!validImage(s.image))continue;const before=s.image;
    try{const im=new Image();im.src=before;await im.decode();if(im.naturalWidth*im.naturalHeight>25000000)continue;
      const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;c.getContext('2d',{willReadFrequently:true}).drawImage(im,0,0);
      const trimmed=OpenGuideCrop.canvasCrop(c,()=>document.createElement('canvas'));if(!trimmed)continue;
      const mime=before.startsWith('data:image/jpeg;')?'image/jpeg':'image/png';results.push({s,before,image:trimmed.canvas.toDataURL(mime,.92),marker:OpenGuideCrop.remapMarker(s.marker,trimmed.rect)});
    }catch(e){console.warn('OpenGuide crop:',e)}
  }
  if(current!==guide||readonly())return;
  if(!results.length){status('No black padding found');return}
  await change(()=>{for(const r of results){if(guide.steps.includes(r.s)&&r.s.image===r.before){r.s.image=r.image;r.s.marker=r.marker;count++}}});
  status(count?'Trimmed '+count+' screenshot'+(count===1?'':'s')+' · saved locally':'No black padding found');
}
$('collapseAll').onclick=()=>{if(!current)return;const expand=current.steps.every(s=>collapsedSteps.has(s.id));for(const s of current.steps)expand?collapsedSteps.delete(s.id):collapsedSteps.add(s.id);renderSteps()};
$('hideImages').onclick=()=>{if(!current)return;const shots=current.steps.filter(s=>validImage(s.image)),show=shots.every(s=>collapsedImages.has(s.id));for(const s of shots)show?collapsedImages.delete(s.id):collapsedImages.add(s.id);renderSteps()};
$('trimAll').onclick=()=>trimBorders(current?.steps||[]);
function fileData(f){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)})}
async function loadImage(f,s){
  if(!f||readonly())return;
  try{const data=await fileData(f);if(!validImage(data))throw Error('Choose a PNG, JPEG, WebP or GIF image.');
    if(!current?.steps.includes(s)||readonly())return;
    await change(()=>{s.image=data;s.marker=null});
  }catch(e){alert(e.message)}
}
async function newGuide(){
  await flush();
  const g={id:uid(), title:'Untitled guide',description:'',steps:[blankStep()],updated:Date.now()};
  guides.push(g);current=g;preview=false;location.hash=encodeURIComponent(g.id);render();await persist().catch(()=>{});$('title').focus();$('title').select();
}
async function init(){
  const all=await storage.all();recording=all.recording||null;guides=Object.entries(all).filter(([k,v])=>k.startsWith(prefix)&&v&&Array.isArray(v.steps)).map(([,v])=>v);
  current=guides.find(g=>g.id===decodeURIComponent(location.hash.slice(1)))||[...guides].sort((a,b)=>b.updated-a.updated)[0]||null;render();
  if(ext)chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local')return;
    const previous=recording;
    if(changes.recording)recording=changes.recording.newValue||null;
    let renderCurrent=previous?.guideId!==recording?.guideId&&[previous?.guideId,recording?.guideId].includes(current?.id);
    for(const [k,v] of Object.entries(changes)){
      if(!k.startsWith(prefix)||!v.newValue)continue;
      const g=v.newValue;const i=guides.findIndex(x=>x.id===g.id);
      if(i<0){guides.push(g);renderList()}
      // Handle the last recorder write even when this batch also removes recording.
      else if(recording?.guideId===g.id||previous?.guideId===g.id){guides[i]=g;if(current?.id===g.id){current=g;renderCurrent=true}else renderList()}
    }
    if(renderCurrent)render();
  });
}
$('title').oninput=()=>{current.title=$('title').value;$('crumbTitle').textContent=current.title||'Untitled guide';renderList();schedule()};
$('description').oninput=()=>{current.description=$('description').value;schedule()};
$('new').onclick=$('emptyNew').onclick=newGuide;
$('search').oninput=()=>{search=$('search').value;renderList()};
$('addStep').onclick=$('bottomAdd').onclick=()=>change(()=>current.steps.push(blankStep())).then(()=>{$('steps').lastElementChild?.querySelector('textarea')?.focus()});
$('deleteGuide').onclick=async()=>{if(readonly()||!confirm('Delete this guide and all of its steps?'))return;await flush();const id=current.id;await storage.remove(prefix+id);guides=guides.filter(g=>g.id!==id);current=guides[0]||null;location.hash=current?encodeURIComponent(current.id):'';render();};
$('preview').onclick=()=>{preview=!preview;render()};
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
function filename(){return (current.title||'guide').replace(/[^a-z0-9 _.-]/gi,'_').slice(0,80)||'guide'}
$('backup').onclick=async()=>{await flush();download(filename()+'.json',JSON.stringify({format:'OpenGuide',version:1,guide:current},null,2),'application/json')};
$('import').onclick=()=>$('importFile').click();
$('importFile').onchange=async()=>{const f=$('importFile').files[0];$('importFile').value='';if(!f)return;
  try{const obj=JSON.parse(await f.text()),g=obj.guide;if(obj.format!=='OpenGuide'||!g||!Array.isArray(g.steps))throw Error('Choose a valid OpenGuide backup JSON file.');
  await flush();current={id:uid(),title:String(g.title||'Imported guide'),description:String(g.description||''),updated:Date.now(),steps:g.steps.map(s=>({id:uid(),text:String(s?.text||''),note:String(s?.note||''),image:validImage(s?.image)?s.image:'',marker:validMarker(s?.marker)}))};guides.push(current);location.hash=encodeURIComponent(current.id);preview=false;render();await persist();
  }catch(e){alert(e.message)}};
function exportDoc(){
  const g=current;
  const steps=g.steps.map((s,i)=>'<section><div class="row"><b class="number">'+(i+1)+'</b><div class="instruction">'+esc(s.text||'')+'</div></div>'+(s.note?'<p class="note">'+esc(s.note)+'</p>':'')+(validImage(s.image)?'<div class="shot"><img src="'+esc(s.image)+'" alt="Screenshot for step '+(i+1)+'">'+(validMarker(s.marker)?'<span class="marker" style="left:'+validMarker(s.marker).x+'%;top:'+validMarker(s.marker).y+'%"></span>':'')+'</div>':'')+'</section>').join('');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>'+esc(g.title)+'</title><style>body{font:16px/1.55 system-ui,sans-serif;color:#162b22;margin:35px auto;padding:0 28px;max-width:900px}h1{font-size:32px;line-height:1.2;margin-bottom:8px}header{border-bottom:1px solid #cadad0;padding-bottom:18px;margin-bottom:25px}p{white-space:pre-wrap}section{margin:22px 0;break-inside:avoid}.row{display:flex;align-items:flex-start;gap:12px}.number{flex:0 0 30px;height:30px;display:grid;place-items:center;background:#eaf3ed;color:#197259;border:1px solid #98b7a6;border-radius:50%}.instruction{font-weight:650;white-space:pre-wrap}.note{margin:7px 0 7px 42px;color:#53635b}.shot{position:relative;display:table;max-width:calc(100% - 42px);margin:10px 0 0 42px;overflow:hidden;border:1px solid #abbeb0}.shot img{display:block;max-width:100%;height:auto;max-height:600px}.marker{position:absolute;width:32px;height:32px;box-sizing:border-box;border:3px solid #ed5e45;border-radius:50%;transform:translate(-50%,-50%)}@media print{body{max-width:none;margin:0;padding:0;font-size:11pt}h1{font-size:22pt}.shot img{max-height:7in;object-fit:contain}.number,.marker{print-color-adjust:exact;-webkit-print-color-adjust:exact}@page{margin:0.6in}}</style></head><body><header><h1>'+esc(g.title)+'</h1>'+(g.description?'<p>'+esc(g.description)+'</p>':'')+'</header>'+steps+'</body></html>';
}
$('exportHtml').onclick=async()=>{await flush();download(filename()+'.html',exportDoc(),'text/html')};
$('print').onclick=async()=>{
  const w=window.open('','_blank');if(!w){alert('Allow popups to print your guide.');return}
  try{await flush();w.document.open();w.document.write(exportDoc());w.document.close();const images=Array.from(w.document.images);await Promise.all(images.map(im=>im.decode().catch(()=>{})));w.focus();w.print()}catch(e){w.close();alert(e.message)}
};
let ann=null, tool='marker', start=null;
const canvas=$('canvas'),ctx=canvas.getContext('2d');
function position(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height}}
function paint(temp){
  if(!ann)return;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(ann.image,0,0);
  ctx.fillStyle='#18201d';for(const r of ann.rects)ctx.fillRect(r.x,r.y,r.w,r.h);
  if(temp){ctx.fillStyle='#18201d99';ctx.fillRect(temp.x,temp.y,temp.w,temp.h)}
  if(ann.marker){const x=ann.marker.x*canvas.width/100,y=ann.marker.y*canvas.height/100;ctx.strokeStyle='#ed5e45';ctx.lineWidth=Math.max(3,canvas.width*.003);ctx.beginPath();ctx.arc(x,y,Math.max(12,canvas.width*.016),0,2*Math.PI);ctx.stroke()}
}
async function annotate(s){
  const im=new Image();im.src=s.image;await im.decode();ann={step:s,image:im,marker:validMarker(s.marker),rects:[]};canvas.width=im.naturalWidth;canvas.height=im.naturalHeight;$('modal').hidden=false;selectTool('marker');paint();
}
function selectTool(t){tool=t;$('markerTool').classList.toggle('active',t==='marker');$('redactTool').classList.toggle('active',t==='redact');$('toolHelp').textContent=t==='marker'?'Click the screenshot to position a marker.':'Drag a rectangle over information you want to conceal.'}
$('markerTool').onclick=()=>selectTool('marker');$('redactTool').onclick=()=>selectTool('redact');
$('removeMarker').onclick=()=>{if(ann){ann.marker=null;paint()}};
$('resetImage').onclick=()=>{if(ann){ann.rects=[];ann.marker=validMarker(ann.step.marker);paint()}};
$('closeModal').onclick=()=>{ann=null;$('modal').hidden=true};
canvas.onpointerdown=e=>{if(!ann)return;canvas.setPointerCapture(e.pointerId);start=position(e)};
canvas.onpointermove=e=>{if(!ann||!start||tool!=='redact')return;const p=position(e);paint({x:start.x,y:start.y,w:p.x-start.x,h:p.y-start.y})};
canvas.onpointerup=e=>{
  if(!ann||!start)return;const p=position(e);
  if(tool==='marker'){ann.marker=validMarker({x:p.x/canvas.width*100,y:p.y/canvas.height*100})}else{ann.rects.push({x:Math.min(start.x,p.x),y:Math.min(start.y,p.y),w:Math.abs(p.x-start.x),h:Math.abs(p.y-start.y)})}
  start=null;paint()
};
canvas.onpointercancel=()=>{start=null;paint()};
$('applyAnnotation').onclick=async()=>{
  if(!ann)return;
  const {step,marker,rects,image}=ann;
  if(rects.length){const c=document.createElement('canvas');c.width=image.naturalWidth;c.height=image.naturalHeight;const x=c.getContext('2d');x.drawImage(image,0,0);x.fillStyle='#18201d';rects.forEach(r=>x.fillRect(r.x,r.y,r.w,r.h));step.image=c.toDataURL('image/png')}
  step.marker=marker;ann=null;$('modal').hidden=true;renderSteps();await persist().catch(()=>{});
};
document.addEventListener('paste',e=>{if(!current||readonly()||preview||!$('modal').hidden)return;const f=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));if(f){const card=e.target.closest?.('.step');const i=card?[...$('steps').children].indexOf(card):current.steps.length-1;const s=current.steps[i];if(s){e.preventDefault();loadImage(f,s)}}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&current&&!readonly())flush().catch(()=>{})});
window.addEventListener('beforeunload',()=>{if(timer&&current&&!readonly())persist().catch(()=>{})});
init().catch(e=>{status('Unable to load');alert(e.message)});
