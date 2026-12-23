import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {privateLabFetch,readLabRecipes} from './private-balance-lab.mjs';

const args=process.argv.slice(2);
const arg=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]||fallback:fallback;
const host=arg('--host','127.0.0.1');
const port=Number(arg('--port','4173'));
if(!Number.isInteger(port)||port<1||port>65535)throw new RangeError('Invalid preview port.');
const origin = 'http://'+host+':'+port;
const bundle = await readFile(new URL('../dist/server/index.js',import.meta.url),'utf8');
const {default:worker} = await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
const DB = {
  prepare() { return {bind() {return this;},async first() {return null;}}; },
  async batch(statements) { return statements.map(()=>({results:[]})); }
};

const labFile=arg('--private-lab',null);
if(labFile&&host!=='127.0.0.1')throw Error('Private lab requires IPv4 loopback.');
const fetchBase=request=>worker.fetch(request,{DB});
const fetchPreview=labFile?privateLabFetch(fetchBase,await readLabRecipes(labFile)):fetchBase;

createServer(async (incoming,outgoing)=>{
  if (incoming.method !== 'GET') {
    outgoing.writeHead(405,{allow:'GET'}).end('The local preview serves bundled reference data.');
    return;
  }
  try{
    const headers=new Headers();
    if(incoming.headers['accept-encoding'])headers.set('accept-encoding',incoming.headers['accept-encoding']);
    const response=await fetchPreview(new Request(origin+incoming.url,{headers}));
    outgoing.writeHead(response.status,Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  }catch(error){
    console.error(error);
    outgoing.writeHead(500,{'cache-control':'no-store'}).end('Local preview could not resolve this request.');
  }
}).listen(port,host,()=>console.log('Local Workshop preview: '+origin));
