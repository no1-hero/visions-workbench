function workbenchFormationScope(shadow, content, initialURL, {transport, navigate, store, terminal}){
  const lifetime=new AbortController(), signal=lifetime.signal, timers=new Set();
  const doc=content.ownerDocument, browser=doc.defaultView;
  const listener=(target)=> (type,cb,options={})=>target.addEventListener(type,cb,{...(typeof options==='boolean'?{capture:options}:options),signal});
  const scopedDocument={
    querySelector:selector=>content.matches(selector)?content:content.querySelector(selector),
    querySelectorAll:selector=>content.querySelectorAll(selector),
    getElementById:id=>content.id===id?content:content.querySelector('#'+CSS.escape(id)),
    createElement:doc.createElement.bind(doc),createElementNS:doc.createElementNS.bind(doc),
    createTextNode:doc.createTextNode.bind(doc),createDocumentFragment:doc.createDocumentFragment.bind(doc),
    createComment:doc.createComment.bind(doc),importNode:doc.importNode.bind(doc),
    addEventListener:listener(shadow),dispatchEvent:event=>shadow.dispatchEvent(event),
    body:content,documentElement:content,head:shadow,
    get activeElement(){return shadow.activeElement;},
    get visibilityState(){return doc.visibilityState;}
  };
  let current=new URL(initialURL),state=null;
  const visit=value=>{
    const next=new URL(value,current);
    if(next.origin!==current.origin)return;
    if(['/party-formation','/unit-builder'].includes(next.pathname)){navigate(next);return;}
    if(next.pathname==='/damage-calculator'){terminal();return;}
  };
  const loc={
    get href(){return current.href;},get pathname(){return current.pathname;},get search(){return current.search;},
    get hash(){return current.hash;},get origin(){return current.origin;},
    replace:visit,assign:visit,reload:()=>visit(current),toString:()=>current.href
  };
  const replace=(data,_,value)=>{state=data;if(value!=null){current=new URL(value,current);store(current);}};
  const scopedHistory={get state(){return state;},replaceState:replace,pushState:replace};
  const scopedWindow={location:loc,localStorage:store.local,addEventListener:listener(browser),matchMedia:browser.matchMedia.bind(browser),confirm:browser.confirm.bind(browser),
    get innerWidth(){return browser.innerWidth;},get innerHeight(){return browser.innerHeight;}};
  const local=store.local,tab=store.session;
  const timed=(callback,ms,...args)=>{
    const id=browser.setTimeout(()=>{timers.delete(id);if(!signal.aborted)callback(...args);},ms);
    timers.add(id);return id;
  };
  return {document:scopedDocument,window:scopedWindow,location:loc,history:scopedHistory,localStorage:local,sessionStorage:tab,
    globalThis:{document:scopedDocument,localStorage:local,CSS:browser.CSS},fetch:(input,options={})=>transport(input,{...options,signal:options.signal?AbortSignal.any([signal,options.signal]):signal}),
    setTimeout:timed,clearTimeout:id=>{timers.delete(id);browser.clearTimeout(id);},dispose:()=>{
      lifetime.abort();for(const id of timers)browser.clearTimeout(id);timers.clear();
      for(const dialog of content.querySelectorAll('dialog[open]'))dialog.close();
    }};
}
function mountWorkbenchFormation(shadow,content,url,options){
  const scope=workbenchFormationScope(shadow,content,url,options);
  try{
    runWorkbenchFormationControllers(scope);
    if(options.calculator)runWorkbenchCalculatorControllers(scope);
  }
  catch(err){scope.dispose();throw err;}
  return scope.dispose;
}

