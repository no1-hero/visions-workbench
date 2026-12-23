"""Synthetic read-only checks of native TMR scope, not server acceptance."""
import copy
import io
import json
import runpy
import sys
import zipfile
from pathlib import Path

here=Path(__file__).parent
checker=runpy.run_path(str(here/'check-wotv-edit-pack.py'))
native=runpy.run_path(str(here/'workbench-review-zip-stdin.py'))
M=checker['MASTER']
source_unit='UN_FF7_P_AERT'
source_art='AF_CLT_FF7_AERT_1'
source_skill='SK_CLT_FF7_AERT_1'
unit=source_unit+'_TEST'
art=source_art+'_TEST'
skill=source_skill+'_TEST'
lanes={f'skl{i}':[source_skill] for i in range(1,6)}

class Baseline:
    graph=staticmethod(checker['Baseline'].graph)
    owners=staticmethod(checker['Baseline'].owners)
    shape=staticmethod(checker['Baseline'].shape)
    def __init__(self):
        self.rows={
          ('Unit',source_unit):dict(iname=source_unit,elem=[6],trust=source_art),
          ('Unit','UN_SHARED'):dict(iname='UN_SHARED',elem=[6],trust=source_art),
          ('Unit','UN_WRONG'):dict(iname='UN_WRONG',elem=[6],trust='AF_UNRELATED'),
          ('UnitAbilityBoard',source_unit):dict(iname=source_unit,panels=[]),
          ('UnitAbilityBoard','UN_WRONG'):dict(iname='UN_WRONG',panels=[]),
          ('Artifact',source_art):dict(iname=source_art,trust=1,equip='AEC_CLOTH',status=[{'hp':378}],**lanes),
          ('Artifact','AF_UNRELATED'):dict(iname='AF_UNRELATED',trust=1),
          ('Skill',source_skill):dict(iname=source_skill,type=1,slot=1,cost_mp=24),
          ('Skill','SK_UNRELATED'):dict(iname='SK_UNRELATED',type=1,slot=1,cost_mp=24),
        }
        self.scope={}
        self.bounds={checker['signatures']('Skill',('cost_mp',)):(1,100)}
        self.base_graph=self.graph(self.rows)
        self.base_owners=self.owners(self.base_graph)
        self.files={M+t+'.json':'a'*64 for t in ('Artifact','Skill','Unit','UnitAbilityBoard','UnitMaterialItem')}
        self.files.update({'offline/content/names.json':'b'*64,'offline/content/published_version':'c'*64})
        self.fingerprint='d'*64
    def external_users(self,key): return []
    def latest(self): pass
    def read(self,path):
        table=Path(path).stem
        return json.dumps({'envelope':'preserve','items':[row for (t,_),row in self.rows.items() if t==table]}).encode()

fixture=dict(title='Native TMR check',author='test',notes='Local only',changes=[],text=[],new_rows=[
 dict(table='Unit',copy_of=source_unit,iname=unit,trust=art),
 dict(table='UnitAbilityBoard',copy_of=source_unit,iname=unit),
 dict(table='Artifact',copy_of=source_art,iname=art,**{lane:[skill] for lane in lanes}),
 dict(table='Skill',copy_of=source_skill,iname=skill,cost_mp=25)])
base=Baseline()
def errors(pack,mode=True): return checker['validate'](pack,base,allow_native_tmr=mode)
assert not errors(fixture), errors(fixture)
assert errors(fixture,False)
def reject(mutator,reason=None):
    p=copy.deepcopy(fixture); mutator(p)
    found=errors(p)
    assert found and (reason is None or reason in [e['code'] for e in found]), found
reject(lambda p:p['changes'].append(dict(table='Artifact',iname=source_art,field='equip',before='AEC_CLOTH',after='AEC_OTHER')), 'change')
reject(lambda p:p['new_rows'][2].update(equip='AEC_OTHER'), 'native_tmr_fields')
reject(lambda p:p['new_rows'][2].update(status=[{'hp':379}]), 'native_tmr_fields')
reject(lambda p:p['new_rows'][2].update(trust=0), 'native_tmr_fields')
reject(lambda p:p['new_rows'][2].pop('skl1'), 'native_tmr_fields')
reject(lambda p:p['new_rows'][2].update(skl3=[skill,source_skill]), 'new_row')
reject(lambda p:p['new_rows'][3].update(copy_of='SK_UNRELATED'), 'native_tmr_skill')
reject(lambda p:p['new_rows'].pop(1), 'native_tmr_owner')
reject(lambda p:p['new_rows'].append(dict(table='Unit',copy_of='UN_SHARED',iname='UN_SHARED_TEST',trust=art)), 'test_ownership')
def wrong_owner(p):
    p['new_rows'][0].update(copy_of='UN_WRONG',iname='UN_WRONG_TEST')
    p['new_rows'][1].update(copy_of='UN_WRONG',iname='UN_WRONG_TEST')
reject(wrong_owner,'native_tmr_owner')

def adapter(mode):
    entry=native['command']
    env=entry.__globals__
    revision=checker['sha'](json.dumps(base.files,sort_keys=True).encode())
    env['PINS'][revision]=base.fingerprint
    # Use a local isolated command envelope without invoking Launcher or writing files.
    env['CHECKER']['Baseline']=lambda *_:base
    meta=dict(revision=revision,hashes=base.files)
    envelope=dict(revision=revision,pack=fixture,**mode)
    incoming=io.BytesIO((json.dumps(meta)+'\n'+json.dumps(envelope)).encode())
    outgoing=io.BytesIO()
    i,o,args=sys.stdin,sys.stdout,sys.argv
    try:
        sys.stdin=io.TextIOWrapper(incoming,encoding='utf-8')
        sys.stdout=io.TextIOWrapper(outgoing,encoding='utf-8')
        sys.argv=['adapter','synthetic-only']
        rc=entry();sys.stdout.flush();return rc,outgoing.getvalue()
    finally:
        sys.stdin,sys.stdout,sys.argv=i,o,args

assert adapter({'nativeOnly':True})==(0,b'{"nativeOnly":true}')
assert adapter({'nativeOnly':False})[0]==10
assert adapter({'nativeOnly':True,'nativeTable':'Artifact'})[0]==10
assert adapter({})[0]==12
rc,body=adapter({'nativeTable':'Artifact'})
assert rc==0 and not zipfile.is_zipfile(io.BytesIO(body))
expected=list(base.rows[('Artifact',k)] for k in (source_art,'AF_UNRELATED'))
native_art=json.loads(body)
assert native_art['envelope']=='preserve' and native_art['items'][:-1]==expected
assert native_art['items'][-1]=={**expected[0],**{lane:[skill] for lane in lanes},'iname':art}
rc,body=adapter({'nativeTable':'Unit'})
assert rc==0 and json.loads(body)['items'][-1]['trust']==art
print('Native five-rank TMR validation, native Artifact/Unit serialization, invalid envelopes, and strict Orphen ZIP gate passed.')
