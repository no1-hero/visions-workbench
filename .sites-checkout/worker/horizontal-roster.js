(() => {
  const board=document.querySelector('[data-horizontal-board]');
  if(!board)return;
  const root=board.closest('.roster-browser');
  const results=board.querySelector('[data-roster-results]');
  const arrows=[...root.querySelectorAll('[data-roster-page]')];
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
  const bounds=()=>{arrows[0].disabled=board.scrollLeft<=1;arrows[1].disabled=board.scrollLeft+board.clientWidth>=board.scrollWidth-1;};
  const page=dir=>board.scrollBy({left:dir*Math.max(1,board.clientWidth*.86),behavior:reduce.matches?'auto':'smooth'});
  arrows.forEach(button=>button.addEventListener('click',()=>page(Number(button.dataset.rosterPage))));
  board.addEventListener('scroll',bounds,{passive:true});
  // Translate vertical wheel input over portraits only. Elsewhere scrolling stays native.
  board.addEventListener('wheel',event=>{
    if(event.defaultPrevented||document.querySelector('dialog[open]')||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||Math.abs(event.deltaX)>Math.abs(event.deltaY)||!event.deltaY||board.scrollWidth<=board.clientWidth)return;
    const before=board.scrollLeft;
    board.scrollLeft+=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?board.clientWidth:1);
    if(board.scrollLeft!==before)event.preventDefault();
  },{passive:false});
  board.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(!['ArrowLeft','ArrowRight','PageUp','PageDown','Home','End'].includes(event.key))return;
    if(event.target!==board && !['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();
    if(event.key==='Home'||event.key==='End')board.scrollTo({left:event.key==='Home'?0:board.scrollWidth,behavior:reduce.matches?'auto':'smooth'});
    else page(['ArrowLeft','PageUp'].includes(event.key)?-1:1);
  });
  const key='visions-workshop:horizontal-scroll:v2';
  const rosterURL=()=>{
    const q=new URLSearchParams(location.search);
    q.sort();
    return location.pathname+'?'+q.toString();
  };
  const readPositions=()=>{
    const value=JSON.parse(sessionStorage.getItem(key)||'[]');
    return Array.isArray(value)?value.filter(entry=>Array.isArray(entry)&&typeof entry[0]==='string'&&Number.isFinite(entry[1])):[];
  };
  const store=()=>{try{
    const url=rosterURL();
    const next=[[url,board.scrollLeft],...readPositions().filter(([entry])=>entry!==url)].slice(0,24);
    sessionStorage.setItem(key,JSON.stringify(next));
  }catch{}};
  const restore=()=>{try{
    const state=readPositions().find(([url])=>url===rosterURL());
    if(state)board.scrollLeft=state[1];
  }catch{}bounds();};
  results.addEventListener('click',event=>{if(event.target.closest('.roster-tile'))store();});
  window.addEventListener('pagehide',store);
  window.addEventListener('pageshow',restore);
  const resultObserver=new MutationObserver(()=>{board.scrollLeft=0;bounds();});
  resultObserver.observe(results,{childList:true});
  new ResizeObserver(bounds).observe(board);
  restore();

})();
