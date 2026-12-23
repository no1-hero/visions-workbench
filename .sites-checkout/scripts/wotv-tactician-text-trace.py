"""Trace the read-only Tactician manifest to its stored English combat TextAssets."""
from pathlib import Path, PurePosixPath
import base64
import hashlib
import io
import json
import re
import runpy
import zipfile

TABLES=('SkillName','SkillExpr','UnitName','UnitExpr','JobName','JobExpr','BuffName','BuffExpr','ArtifactName','ArtifactExpr','ArtifactFlvr')
FILE_TO_TABLE={t.lower()+'.txt':t for t in TABLES}
ASSET_PREFIX='assets/resourcesdlc/localize/ja/text/masterparam/'
MANIFEST_DIR='offline/translated/dlc/android/localize_ja'
CACHE_DIR='data/online/dlc/android/localize_ja'

def trace_launcher_text(root, revision):
    # Optional analysis dependencies; the workbench never loads UnityPy in production.
    import UnityPy
    def read(path):
        file=path.resolve()
        if root not in file.parents or not file.is_file():raise ValueError('Invalid Tactician localization source')
        return file.read_bytes()
    def sha(raw):
        return hashlib.sha256(raw).hexdigest()
    if not revision:
        raise ValueError('Tactician published version missing; no localization can be matched')
    # The Launcher content revision appends its English build fingerprint to the manifest revision.
    manifest_revision=re.sub(r'_en[0-9a-f]{8}$','',revision)
    matches=[]
    for f in sorted((root/MANIFEST_DIR).glob('*')):
        if not f.is_file() or not f.name.isdigit():continue
        raw=read(f)
        if not raw.startswith(b'UnityFS\0'):continue
        env=UnityPy.load(raw)
        for name,ptr in env.container.items():
            if not name.endswith('/'+f.name+'.txt') or ptr.type.name!='TextAsset':continue
            doc=json.loads(ptr.read().m_Script)
            if doc.get('name')=='localize_ja' and doc.get('ver')==manifest_revision:matches.append((f,sha(raw),doc))
    if len(matches)!=1:
        raise ValueError('Expected one Tactician locale manifest for the installed published version')
    path, manifest_sha, doc=matches[0]
    listed={v['ab_name']:v for t in doc['type_infos'] for v in t['ab_infos']
            if re.fullmatch(r're/[0-9]+', v.get('ab_name',''))}
    # Treat the bundled decryption helper as read-only: do not persist keys or other payloads.
    helper=root/'offline/tools/wotv_crypto.py'
    helper_raw=read(helper)
    crypto=runpy.run_path(str(helper))
    if read(helper)!=helper_raw:raise ValueError('Tactician decode helper changed during trace')
    found=[]
    cached=(root/CACHE_DIR/'re')
    for f in sorted(cached.glob('*'),key=lambda p:(p.stat().st_size,p.name)):
        name='re/'+f.name
        if not f.is_file() or name not in listed:continue
        raw=read(f)
        if len(raw)!=listed[name].get('size'):continue
        if not raw.startswith(b'UnityFS\0'):continue
        env=UnityPy.load(raw)
        picks={FILE_TO_TABLE[PurePosixPath(p).name]:(p,ptr) for p,ptr in env.container.items()
               if p.startswith(ASSET_PREFIX) and PurePosixPath(p).name in FILE_TO_TABLE and ptr.type.name=='TextAsset'}
        if set(picks)!=set(TABLES):continue
        tables={}; sources={}
        for table,(p,ptr) in picks.items():
            asset=ptr.read()
            if asset.m_Name!=table:raise ValueError('TextAsset name mismatch: '+table)
            script=asset.m_Script.encode('ascii')
            zipped=crypto['decrypt'](base64.b64decode(script,validate=True),key_salt=asset.m_Name)
            with zipfile.ZipFile(io.BytesIO(zipped)) as z:
                if z.namelist()!=['zip.txt'] or z.getinfo('zip.txt').file_size>64*1024*1024:
                    raise ValueError('Unexpected Launcher text container: '+table)
                plain=z.read('zip.txt')
            values={}
            for record in json.loads(plain)['infos']:
                key=record.get('key');value=record.get('value')
                if not isinstance(key,str) or not isinstance(value,str):continue
                if key in values and values[key]!=value:raise ValueError('Conflicting text values: '+table+':'+key)
                values[key]=value
            tables[table]=values
            sources[table]={'asset_path':p,'script_sha256':sha(script),'plaintext_json_sha256':sha(plain)}
        if not all(tables['SkillName'].get(k)=='Omnistrike' for k in ('SK_FF7_TIFA_M_2','SK_FF7_TIFA_M_2_B')):
            continue
        found.append((f,sha(raw),tables,sources))
    if len(found)!=1:raise ValueError('Expected one complete matching English combat text bundle in the active Tactician cache')
    path2,bundle_sha,tables,sources=found[0]
    if sha(read(path))!=manifest_sha or sha(read(path2))!=bundle_sha:
        raise ValueError('Tactician localization changed during trace')
    rel=lambda p:p.relative_to(root).as_posix()
    return {'manifest_path':rel(path),'manifest_sha256':manifest_sha,'bundle_path':rel(path2),
            'bundle_sha256':bundle_sha,'decoder_path':rel(helper),'decoder_sha256':sha(helper_raw),
            'source_text_assets':sources,'tables':tables}

