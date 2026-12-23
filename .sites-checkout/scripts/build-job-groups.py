"""Project game-defined VC job groups and explicit Job.origin lineage for browsing."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('archive', type=Path)
args = parser.parse_args()

with ZipFile(args.archive) as archive:
    groups = json.loads(archive.read('tables/VisionCardJobConditionGroup.json'))
    names = json.loads(archive.read('text/VisionCardJobCondGroup.json'))
    jobs = {j['iname']: j for j in json.loads(archive.read('tables/Job.json'))}

labels = {}
direct = {}
for group in groups:
    if group['iname'] == 'VC_JCGRP_ALL':
        continue
    key = group['icon']
    name = names[group['iname']]
    labels[key] = name
    for job in group.get('jobs', []):
        direct.setdefault(job, []).append(key)

def resolve(job_id):
    seen = set()
    for _ in range(len(jobs)):
        if job_id in direct:
            return direct[job_id]
        if not job_id or job_id in seen:
            return []
        seen.add(job_id)
        job_id = jobs.get(job_id, {}).get('origin')
    return []

covered = {job_id: keys for job_id in sorted(jobs) if (keys := resolve(job_id))}
source = {'sha256': hashlib.sha256(args.archive.read_bytes()).hexdigest(),
          'labels': labels, 'byJob': covered}
Path('worker/job-groups.json').write_text(json.dumps(source, ensure_ascii=False, separators=(',', ':'))+'\n')
print(len(labels), 'source groups;', len(covered), 'main/sub job records mapped')
