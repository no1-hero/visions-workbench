import io,json,os,runpy,subprocess,sys,zipfile,hashlib,urllib.request
from pathlib import Path
root=os.environ['WOTV_CHECKER_LAUNCHER']
u='http://127.0.0.1:4200/_offline/wotv-record-workbench/data'
data=json.load(urllib.request.urlopen(u))
meta=dict(revision=data['revision'],hashes={k:v['sha256'] for k,v in data['files'].items()})
fixture=runpy.run_path('scripts/test-wotv-edit-pack.py')['Checker']
fixture.setUpClass()
base=fixture.b
pack=fixture().tifa()
assert base.fingerprint=='addc87a955db6faff0a2df8a7487b61527a27ed65d4f25237e0eb92f2e1109ff'
def child(value, metadata=meta):
    return subprocess.run([sys.executable,'-I','-B','scripts/workbench-review-zip-stdin.py',root], input=json.dumps(metadata).encode()+b'\n'+value, capture_output=True,timeout=60)
def body(**changes):
    return json.dumps(dict(dict(revision=meta['revision'],pack=pack),**changes)).encode()
before=hashlib.sha256((Path(root)/'offline/extracted/masterparam/Skill.json').read_bytes()).hexdigest()
r=child(body())
assert r.returncode==0,(r.stdout,r.stderr)
with zipfile.ZipFile(io.BytesIO(r.stdout)) as z:
    assert z.namelist()==['edit-pack.json']
    assert json.loads(z.read('edit-pack.json'))==pack
assert hashlib.sha256((Path(root)/'offline/extracted/masterparam/Skill.json').read_bytes()).hexdigest()==before
assert child(body(revision='0'*64)).returncode==11
assert child(b'{"revision":"a","revision":"b","pack":{}}').returncode==10
assert child(body(pack=dict(pack,text=[dict(key='SkillName:x',before='x',after='y')]))).returncode==12
assert child(body(),dict(meta,hashes=dict(meta['hashes'],**{'offline/extracted/masterparam/Unit.json':'0'*64}))).returncode==13
blocked=child(body(pack=dict(pack,changes=[dict(table='Unit',iname='UN_FF7_P_TIFA',field='/status/0/hp',before=0,after=50)])))
assert blocked.returncode==12 and json.loads(blocked.stdout)['errors'],blocked.stdout
print(json.dumps(dict(revision=meta['revision'],baseline=base.fingerprint,zipBytes=len(r.stdout),verified=['real board/ability TEST clone fixture','one edit-pack.json','source unchanged','stale revision','duplicate keys','text held','forged manifest rejected','original record rejected'])))

