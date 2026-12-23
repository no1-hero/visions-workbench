const workshopSuggestionKinds={balance:'Balance idea',bug:'Bug report',feature:'Feature request'};
const workshopSuggestionPath='/suggestions';
const workshopSuggestionInbox='/suggestions/inbox';
const workshopSuggestionId=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const workshopSuggestionLetter='<svg aria-hidden="true" focusable="false" viewBox="0 0 32 28" fill="none"><path d="M4 9h24v15H4z" fill="#f4d9a9" stroke="#a87952" stroke-width="1.4" stroke-linejoin="round"/><path d="m4 10 12 9 12-9M4 24l8-8m16 8-8-8" stroke="#a87952" stroke-width="1.25" stroke-linejoin="round"/><path d="M16 20c-5-2.8-5.6-6.7-2.8-6.7 1.1 0 2 .6 2.8 1.7.8-1.1 1.7-1.7 2.8-1.7 2.8 0 2.2 3.9-2.8 6.7Z" fill="#ad5263" stroke="#733442" stroke-width=".7"/><path d="M25 1v6m-3-3h6M6 2v4M4 4h4" stroke="#e8be74" stroke-width="1.4" stroke-linecap="round"/></svg>';

function workshopMailbox(active){
  const mailbox=open=>'<svg class="mailbox-'+(open?'open':'closed')+'" aria-hidden="true" focusable="false" viewBox="0 0 32 32"><path d="M14 20h4v9h-4z" fill="#8b5b41" stroke="#deb57a"/><path d="M4 21V12a6 6 0 0 1 6-6h12a6 6 0 0 1 6 6v9Z" fill="#73384b" stroke="#e9bf79" stroke-width="1.4"/><path d="M20 9V4h6v3h-6" fill="#ec8681" stroke="#f4c984" stroke-width="1.2"/>'+(open?'<path d="M6 20v-7c0-4 2-6 5-6s5 2 5 6v7" fill="#321f2c" stroke="#dfae6c"/><path d="m8 13 8-2 2 8-8 2z" fill="#f7e2ac" stroke="#cf9d5b"/><path d="m8 13 5 3 3-5" fill="none" stroke="#af754b"/><path d="m5 20-3 5h13l3-5z" fill="#ad6172" stroke="#f2ce8b"/><path d="M28 2v5m-2.5-2.5h5" fill="none" stroke="#f8d58d" stroke-linecap="round"/>':'<path d="M5 21v-8c0-4 2-6 6-6s6 2 6 6v8z" fill="#a86368" stroke="#dfae6c"/><path d="M9 14h4" stroke="#f9d794" stroke-width="1.4" stroke-linecap="round"/>')+'</svg>';
  return '<a class="workshop-suggestion-link" data-workshop-mailbox title="Suggestions" aria-label="Suggestions" href="'+workshopSuggestionPath+'"'+(active===workshopSuggestionPath?' aria-current="page"':'')+'>'+mailbox(true)+mailbox(false)+'</a>';
}
function workshopMailboxHint(active){
  return active===workshopSuggestionPath?'':'<div class="workshop-mailbox-hint" data-workshop-mailbox-hint hidden><p><strong>Workshop mailbox</strong><span>Ideas or bugs? Drop us a note.</span></p><button type="button" data-workshop-mailbox-dismiss aria-label="Dismiss mailbox hint" title="Dismiss mailbox hint">×</button></div>';
}
function workshopSuggestionUser(request){
  const id=request.headers.get('oai-authenticated-user-id')?.trim();
  return id&&id.length<=256?id:'';
}
function workshopSuggestionDocument(title,body,status=200){
  const page=layout(title,'<div class="canvas client-frame workshop-suggestions"><header class="client-titlebar"><h1>'+
    e(title)+'</h1></header><div class="workshop-suggestion-body">'+body+'</div></div>',workshopSuggestionPath,status,true);
  const headers=new Headers(page.headers);
  headers.set('x-robots-tag','noindex, nofollow');
  headers.set('referrer-policy','no-referrer');
  return new Response(page.body,{status,headers});
}
function workshopSuggestionsPage(user,owner,{error='',values={},receipt=false,status=200}={}){
  const inbox=owner?'<a class="wiki-link" href="'+workshopSuggestionInbox+'">Open private inbox</a>':'';
  if(receipt)return workshopSuggestionDocument('Suggestions','<section class="workshop-suggestion-card workshop-suggestion-receipt">'+
    workshopSuggestionLetter+'<h2>Letter delivered.</h2><p>Your note is in the private Workshop inbox. Thanks for helping make it better.</p>'+
    '<div class="workshop-suggestion-actions"><a class="button client-enamel" href="/suggestions">Write another note</a>'+inbox+'</div></section>');
  const notice=error?'<p class="workshop-suggestion-error" role="alert">'+e(error)+'</p>':'';
  const top='<div class="workshop-suggestion-intro">'+workshopSuggestionLetter+'<div><h2>Drop a note in the Workshop mailbox</h2>'+
    '<p>Found a bug, spotted a balance issue, or thought of a better way to do something? Send it here. Notes go to the Workshop owner, not onto the wiki.</p></div></div>';
  if(!user)return workshopSuggestionDocument('Suggestions',top+'<section class="workshop-suggestion-card">'+notice+
    '<p>Sign in with ChatGPT to send a note.</p><div class="workshop-suggestion-actions"><a class="button client-enamel" target="_top" href="/signin-with-chatgpt?return_to=%2Fsuggestions">Sign in</a>'+inbox+'</div></section>',status);
  const option=Object.entries(workshopSuggestionKinds).map(([key,label])=>'<option value="'+e(key)+'"'+
    (key===values.kind?' selected':'')+'>'+e(label)+'</option>').join('');
  return workshopSuggestionDocument('Suggestions',top+'<form class="workshop-suggestion-card workshop-suggestion-form" method="post" action="/suggestions">'+notice+
    '<label for="suggestion-kind">Type</label><select id="suggestion-kind" name="kind" required><option value="">Choose a type</option>'+option+'</select>'+
    '<label for="suggestion-title">Title</label><input id="suggestion-title" name="title" required maxlength="100" value="'+e(values.title||'')+'" placeholder="Example: Starshell shows the wrong range">'+
    '<label for="suggestion-details">What should we know?</label><textarea id="suggestion-details" name="details" rows="5" maxlength="1500" required aria-describedby="suggestion-tip" placeholder="For a bug, tell us what you expected and what happened instead.">'+e(values.details||'')+'</textarea>'+
    '<p id="suggestion-tip" class="workshop-suggestion-help">Include the unit, move, or page when it helps. Leave out personal information.</p>'+
    '<label for="suggestion-reference">Replay or reference link <small>(optional)</small></label><input id="suggestion-reference" name="reference" type="url" maxlength="500" value="'+e(values.reference||'')+'" placeholder="https://…">'+
    '<div class="workshop-suggestion-actions"><button class="button client-enamel" type="submit">Send suggestion</button>'+inbox+'</div></form>',status);
}
function workshopValidSuggestionLink(value){
  try{
    const url=new URL(value);
    return url.protocol==='https:'&&!url.username&&!url.password?url.href:'';
  }catch{return '';}
}
async function handleWorkshopSuggestions(request,url,env,owner){
  const user=workshopSuggestionUser(request);
  const method=request.method;
  if(url.pathname===workshopSuggestionInbox){
    if(!user||!owner)return new Response('Owner access required',{status:403,headers:{'cache-control':'no-store','x-robots-tag':'noindex, nofollow'}});
    if(method!=='GET')return new Response('Method not allowed',{status:405,headers:{allow:'GET','cache-control':'no-store'}});
    const requested=url.searchParams.get('page')??'1';
    const page=/^[1-9][0-9]{0,3}$/.test(requested)?Number(requested):1;
    const size=25;
    const {results}=await env.DB.prepare('SELECT id, kind, title, details, reference_url, created_at FROM workshop_suggestions ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?').bind(size+1,(page-1)*size).all();
    const cards=results.slice(0,size).map(row=>{
      const date=new Date(row.created_at).toISOString();
      const link=workshopValidSuggestionLink(row.reference_url);
      return '<li class="workshop-suggestion-card"><div class="workshop-suggestion-meta"><span>'+
        e(workshopSuggestionKinds[row.kind]||'Suggestion')+'</span><time datetime="'+e(date)+'">'+e(date.slice(0,10))+'</time></div>'+
        '<h2>'+e(row.title)+'</h2><p class="workshop-suggestion-details">'+e(row.details)+'</p>'+
        (link?'<p><a class="wiki-link" href="'+e(link)+'" rel="nofollow noopener noreferrer">Open reference</a> <span class="workshop-suggestion-reference-host">'+e(new URL(link).hostname)+'</span></p>':'')+'</li>';
    }).join('');
    const pager=(page>1?'<a class="wiki-link" href="/suggestions/inbox?page='+(page-1)+'">Newer notes</a>':'')+
      (results.length>size?'<a class="wiki-link" href="/suggestions/inbox?page='+(page+1)+'">Older notes</a>':'');
    return workshopSuggestionDocument('Suggestions inbox','<p><a class="wiki-link" href="/suggestions">Back to Suggestions</a></p>'+
      (cards?'<ol class="workshop-suggestion-queue">'+cards+'</ol>':'<p>No suggestions on this page.</p>')+
      (pager?'<nav class="workshop-suggestion-actions" aria-label="Inbox pages">'+pager+'</nav>':''));
  }
  if(method==='GET'){
    const id=url.searchParams.get('sent');
    const receipt=Boolean(user&&id&&workshopSuggestionId.test(id)&&await env.DB.prepare(
      'SELECT 1 FROM workshop_suggestions WHERE id = ? AND submitter_id = ?').bind(id,user).first());
    return workshopSuggestionsPage(user,owner,{receipt});
  }
  if(method!=='POST')return new Response('Method not allowed',{status:405,headers:{allow:'GET, POST','cache-control':'no-store'}});
  if(request.headers.get('origin')!==url.origin)return new Response('Invalid origin',{status:403,headers:{'cache-control':'no-store'}});
  if(!user)return workshopSuggestionsPage(user,owner,{status:401,error:'Sign in before sending a note.'});
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('content-type')||''))
    return workshopSuggestionsPage(user,owner,{status:415,error:'Use the Suggestions form to send a note.'});
  let form;
  try{form=await (await boundedWorkshopRequest(request,27000)).formData();}
  catch(error){
    return workshopSuggestionsPage(user,owner,{status:error?.status===413?413:400,error:'The note could not be read. Keep it within the field limits and try again.'});
  }
  const field=(name,max)=>{const all=form.getAll(name);return all.length===1&&typeof all[0]==='string'?all[0].trim().slice(0,max+1):'';};
  const kind=field('kind',12),title=field('title',100),details=field('details',1500),reference=field('reference',500);
  const values={kind,title:title.slice(0,100),details:details.slice(0,1500),reference:reference.slice(0,500)};
  const link=reference?workshopValidSuggestionLink(reference):null;
  if(!Object.hasOwn(workshopSuggestionKinds,kind)||!title||title.length>100||!details||details.length>1500||
    reference.length>500||(reference&&(!link||link.length>1500)))
    return workshopSuggestionsPage(user,owner,{status:400,values,error:'Choose a type, enter a title and note within the limits, and use an HTTPS link if adding one.'});
  const id=crypto.randomUUID(),now=Date.now();
  // Check the hourly quota and insert in the same write, so concurrent requests cannot bypass it.
  const result=await env.DB.prepare(`INSERT INTO workshop_suggestions (id,submitter_id,kind,title,details,reference_url,created_at)
    SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM workshop_suggestions WHERE submitter_id = ? AND created_at >= ?) < 5`)
    .bind(id,user,kind,title,details,link,now,user,now-3600000).run();
  if(!result.meta.changes)return workshopSuggestionsPage(user,owner,{status:429,values,error:'You’ve sent five notes in the last hour. Please try again later.'});
  return new Response(null,{status:303,headers:{location:workshopSuggestionPath+'?sent='+id,'cache-control':'no-store','referrer-policy':'no-referrer'}});
}
