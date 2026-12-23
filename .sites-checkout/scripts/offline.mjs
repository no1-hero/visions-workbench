import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {privateLabFetch,readLabRecipes} from './private-balance-lab.mjs';

const args=process.argv.slice(2);
const arg=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]||fallback:fallback;
const host=arg('--host','127.0.0.1');
const port=Number(arg('--port','4173'));
if(!Number.isInteger(port)||port<1||port>65535)throw new RangeError('Invalid preview port.');
const origin = 'http://'+host+':'+port;
import worker from '../dist/server/index.js';
const DB = {
  prepare() { return {bind() {return this;},async first() {return null;}}; },
  async batch(statements) { return statements.map(()=>({results:[]})); }
};

const labFile=arg('--private-lab',null);
if(labFile&&host!=='127.0.0.1')throw Error('Private lab requires IPv4 loopback.');
const fetchBase=request=>worker.fetch(request,{DB});
const fetchPreview=labFile?privateLabFetch(fetchBase,await readLabRecipes(labFile)):fetchBase;

async function localChecklist(html){
  const {updated,items}=JSON.parse(await readFile(new URL('./workshop-checklist.json',import.meta.url),'utf8'));
  const escape=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const [focus,...tasks]=items;
  const rows=tasks.map(({label,state,detail})=>
    '<li><div class="rework-roadmap-info"><strong>'+escape(label)+'</strong> <small class="rework-roadmap-state">'+escape(state)+'</small></div><p>'+escape(detail)+'</p></li>'
  ).join('');
  return html.replace(/<h2 id="today-workshop-title">[\s\S]*?<\/section>/,()=>
    '<div class="tracker-heading"><h2 id="today-workshop-title">'+escape(focus.label)+'</h2><small>Local &middot; '+escape(updated)+'</small></div>'+
    '<p>'+escape(focus.detail)+'</p><div class="tracker-heading"><a href="/rework-tracker?system=map-job-coverage">View coverage by job</a>'+
    '<details><summary>Workshop checklist ('+tasks.length+')</summary><ul class="rework-compact-list">'+rows+'</ul></details></div></section>');
}

createServer(async (incoming,outgoing)=>{
  if (incoming.method !== 'GET') {
    outgoing.writeHead(405,{allow:'GET'}).end('The local preview serves bundled reference data.');
    return;
  }
  try{
    const response=await fetchPreview(new Request(origin+incoming.url));
    if(host==='127.0.0.1' && new URL(incoming.url,origin).pathname==='/rework-tracker' &&
       response.ok && response.headers.get('content-type')?.includes('text/html')){
      const html=await localChecklist(await response.text());
      const headers=new Headers(response.headers);
      for(const key of ['content-length','etag','last-modified'])headers.delete(key);
      headers.set('cache-control','no-store');
      outgoing.writeHead(response.status,Object.fromEntries(headers)).end(html);
      return;
    }
    outgoing.writeHead(response.status,Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  }catch(error){
    console.error(error);
    outgoing.writeHead(500,{'cache-control':'no-store'}).end('Local preview could not resolve this request.');
  }
}).listen(port,host,()=>console.log('Local Workshop preview: '+origin));
