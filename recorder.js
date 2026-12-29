(() => {
  if(window.__openGuideInstalled) return;
  window.__openGuideInstalled = true;
  let active=false;
  let generation=0;
  const sync=()=>{const g=++generation;chrome.runtime.sendMessage({type:'isRecordingHere'}).then(v=>{if(g===generation)active=!!v?.active}).catch(()=>{active=false})};
  sync();
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local' && changes.recording){active=false;sync()}});
  // Record action labels only; never listen for input, change or keyboard events.
  document.addEventListener('click', event => {
    if(!active || !event.isTrusted || event.button!==0) return;
    const el=event.target instanceof Element ? event.target.closest('button, a, input, select, textarea, label, [role="button"], [role="menuitem"], [role="tab"], [aria-label]') || event.target : null;
    if(!el) return;
    const tag=el.tagName.toLowerCase();
    let label='';
    if(['input','textarea','select'].includes(tag)) {
      label=el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.labels?.[0]?.textContent || 'field';
      if(el.type==='password') label='password field';
    } else {
      label=el.getAttribute('aria-label') || el.getAttribute('title') || (['button','a','label'].includes(tag)||el.hasAttribute('role')?el.textContent:'') || '';
    }
    label=label.replace(/\s+/g,' ').trim().slice(0,100);
    const text=label?'Click "'+label+'".':'Click the highlighted area.';
    chrome.runtime.sendMessage({type:'click',text,marker:{x:100*event.clientX/innerWidth,y:100*event.clientY/innerHeight}}).catch(()=>{});
  },true);
})();
