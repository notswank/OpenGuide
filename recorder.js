(() => {
  'use strict';
  if(globalThis.__openGuideV040)return;
  globalThis.__openGuideV040=true;
  let active=false,session=null,includeText=false,generation=0, lastPointer=0;
  const dirty=new Set(); let lastChange=new WeakMap();
  function setState(v){
    const nextSession=v?.session||null, nextActive=!!v?.active;
    if(session!==nextSession||active!==nextActive){dirty.clear();lastChange=new WeakMap()}
    active=nextActive;session=nextSession;includeText=!!v?.includeText;
  }
  const sync=()=>{
    const g=++generation;
    chrome.runtime.sendMessage({type:'isRecordingHere'}).then(v=>{
      if(g===generation)setState(v)
    }).catch(()=>{if(g===generation)setState(null)});
  };
  sync();
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area!=='local'||!changes.recording)return;
    const n=changes.recording.newValue,o=changes.recording.oldValue;
    // Screenshot count updates should not briefly disarm the recorder.
    if(n?.guideId===o?.guideId&&n?.paused===o?.paused&&n?.includeText===o?.includeText)return;
    // Stop locally without waiting on the worker; arming is acknowledged explicitly.
    if(!n||n.paused){++generation;setState(null)}else sync();
  });
  chrome.runtime.onMessage.addListener((m,_sender,respond)=>{
    if(m?.type==='configureRecording'){++generation;setState(m);respond({ok:true});return false}
    if(m?.type==='flushFields'){
      const actions=active&&session===m.session?flushPending():[];
      respond({ok:true,actions});return false;
    }
    return false;
  });
  const clean=(s,max=100)=>String(s||'').replace(/\s+/g,' ').trim().slice(0,max);
  const q=s=>'"'+clean(s)+'"';
  const fieldSelector='input,textarea,select,[contenteditable="true"],[role="textbox"],[role="combobox"]';
  const clickable='button,a,label,input,textarea,select,[role="button"],[role="link"],[role="menuitem"],[role="option"],[role="tab"],[role="checkbox"],[role="radio"],[role="switch"],[aria-label],[title],[data-testid]';
  function target(ev){return ev.composedPath().find(n=>n instanceof Element)||null}
  function labelText(node){
    if(!node)return '';
    try{const copy=node.cloneNode(true);copy.querySelectorAll('input,textarea,select,[contenteditable="true"],[aria-hidden="true"]').forEach(c=>c.remove());return copy.textContent||''}catch{return node.textContent||''}
  }
  function labelled(el){
    try{const ids=el.getAttribute('aria-labelledby');if(ids){const root=el.getRootNode();const s=ids.split(/\s+/).map(id=>labelText(root.getElementById?.(id))).join(' ');if(clean(s))return s}}catch{}
    return '';
  }
  function label(el,field=false){
    if(!el)return '';
    const x=el.getAttribute('aria-label')||labelled(el)||el.getAttribute('title')||el.getAttribute('placeholder')||labelText(el.labels?.[0])||el.getAttribute('alt');
    if(clean(x))return clean(x);
    if(field)return clean(el.getAttribute('name'))||'field';
    // Capture visible action text, not an entire container or a form's value.
    const txt=clean(el.innerText||el.textContent);
    return txt&&txt.length<100?txt:clean(el.getAttribute('data-testid'))||'';
  }
  function sensitive(el){
    const meta=[el.type,el.name,el.id,el.autocomplete,el.getAttribute('aria-label'),el.getAttribute('placeholder'),label(el,true)].join(' ');
    return /password|passwd|\bpin\b|secret|token|(?:credit|debit).?card|card.?number|security.?code|cc-|cvv|cvc|social.?security|\bssn\b|routing|bank.?account|account.?number|one-time-code|otp|auth.?code/i.test(meta);
  }
  function marker(ev){
    let x=ev.clientX,y=ev.clientY,w=window;
    try{
      while(w!==w.top){const f=w.frameElement;if(!f)return null;const r=f.getBoundingClientRect();x=r.left+f.clientLeft+x;y=r.top+f.clientTop+y;w=w.parent}
      return {x:100*x/w.innerWidth,y:100*y/w.innerHeight,viewportWidth:w.innerWidth,viewportHeight:w.innerHeight};
    }catch{return null} // Cross-origin frame: screenshot still captured, marker omitted.
  }
  function send(text,mark){
    if(!active||!session)return;
    chrome.runtime.sendMessage({type:'action',session,text,marker:mark}).then(r=>{if(!r?.ok){console.warn('OpenGuide:',r?.error);sync()}}).catch(()=>{sync()});
  }
  function clickInstruction(ev){
    const raw=target(ev);if(!raw)return;
    const el=raw.closest(clickable)||raw;
    const field=el.matches(fieldSelector), name=label(el,field), type=el.getAttribute('type')||'', role=el.getAttribute('role')||'';
    if(type==='password')return 'Click the password field.';
    if(field&&sensitive(el))return 'Click the sensitive field.';
    if(type==='checkbox'||role==='checkbox'||role==='switch')return name?'Toggle '+q(name)+'.':'Toggle the checkbox.';
    if(type==='radio'||role==='radio')return name?'Select '+q(name)+'.':'Select an option.';
    if(el.tagName==='SELECT'||role==='combobox')return 'Open '+q(name||'the dropdown')+'.';
    if(field)return 'Click '+q(name||'the field')+'.';
    return name?'Click '+q(name)+'.':'Click the highlighted area.';
  }
  // Capture on pointer-down, before a button changes the page or starts navigation.
  window.addEventListener('pointerdown',ev=>{
    if(!active||!ev.isTrusted||ev.button!==0||ev.isPrimary===false)return;
    const el=target(ev)?.closest(fieldSelector);
    // A save/next click can trigger blur after pointerdown. Commit the edited field first.
    for(const pending of flushPending(el))send(pending.text,pending.marker);
    lastPointer=Date.now();send(clickInstruction(ev),marker(ev));
  },true);
  // Keyboard-activated buttons can generate a click without a pointer event.
  window.addEventListener('click',ev=>{
    if(!active||!ev.isTrusted||ev.detail!==0||(ev.pointerType&&Date.now()-lastPointer<400))return;
    for(const pending of flushPending(target(ev)?.closest(fieldSelector)))send(pending.text,pending.marker);
    send(clickInstruction(ev),null);
  },true);
  function fieldAction(el){
    if(!active||!el||!el.matches(fieldSelector)||sensitive(el))return;
    if(['checkbox','radio','button','submit','reset','file','hidden','password'].includes(el.type))return;
    const wasDirty=dirty.delete(el);
    const now=Date.now();if(!wasDirty&&now-(lastChange.get(el)||0)<250)return;lastChange.set(el,now);
    const name=label(el,true)||'field', selection=el.tagName==='SELECT'||el.getAttribute('role')==='combobox';
    let value='';
    if(includeText){
      if(el.tagName==='SELECT')value=clean(el.selectedOptions?.[0]?.textContent,300);
      else if(el.isContentEditable)value=clean(el.innerText,300);
      else if(typeof el.value==='string')value=clean(el.value,300);
    }
    const text=selection?(value?'Select "'+value+'" in '+q(name)+'.':'Choose an option in '+q(name)+'.'):(value?'Enter "'+value+'" in '+q(name)+'.':'Enter text in '+q(name)+'.');
    return {text,marker:null};
  }
  function recordField(el){const action=fieldAction(el);if(action)send(action.text,action.marker)}
  function flushPending(except){const actions=[];for(const el of [...dirty]){if(el===except)continue;const action=fieldAction(el);if(action)actions.push(action);else dirty.delete(el)}return actions}
  window.addEventListener('input',ev=>{if(active&&ev.isTrusted){const el=target(ev)?.closest(fieldSelector);if(el&&!sensitive(el))dirty.add(el)}},true);
  window.addEventListener('change',ev=>{if(ev.isTrusted)recordField(target(ev)?.closest(fieldSelector))},true);
  window.addEventListener('focusout',ev=>{const el=target(ev)?.closest(fieldSelector);if(ev.isTrusted&&el&&dirty.has(el))recordField(el)},true);
  // Reinjection is safe. Static content scripts also cover newly created frames.
})();
