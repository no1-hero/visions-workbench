"""Project Unit/Job rows for the historical maximum job baseline."""
import argparse, hashlib, json
from pathlib import Path
from zipfile import ZipFile

METHOD = "https://github.com/krazplay/wotv/blob/main/kraz-wotv-v3.js#L104-L149"
FALLBACK = "https://github.com/krazplay/wotv/blob/main/kraz-wotv.js#L1266-L1299"
STATS = ("hp", "mp", "ap", "atk", "mag", "dex", "spd", "luk")

def project(archive):
    with ZipFile(archive) as source:
        read = lambda table: json.loads(source.read("tables/" + table + ".json").decode("utf-8-sig"))
        units, jobs = read("Unit"), {row["iname"]: row for row in read("Job")}

    def effective(job_id, min_ranks):
        visited = set()
        while job_id in jobs and job_id not in visited:
            visited.add(job_id)
            record = jobs[job_id]
            ranks = record.get("ranks") or []
            if len(ranks) >= min_ranks:
                return job_id, ranks[-1], len(ranks)
            job_id = record.get("origin")
        return None, {}, 0

    records = {}
    for unit in units:
        identity = unit["iname"]
        job_ids = unit.get("jobsets") or []
        statuses = unit.get("status") or []
        if "_P_" not in identity or unit.get("type") != 0 or not job_ids or not statuses:
            continue
        ex = next((row.get("m") for row in unit.get("ccsets", []) if row.get("m")), None)
        route = []
        for slot, original in enumerate(job_ids):
            chosen = ex if slot == 0 and ex else original
            role = "main" if slot == 0 else "sub"
            rank_id, ranking, count = effective(chosen, 10 if role == "main" and ex else 15)
            rate = 100 if role == "main" else jobs.get(original, {}).get("sub_rate")
            if type(rate) is not int or not 0 <= rate <= 100:
                rate = None
            route.append({"originalJob": original, "job": chosen, "rankJob": rank_id, "role": role, "rankRows": count, "weight": rate,
                          "values": {key: ranking[key] for key in STATS if type(ranking.get(key)) is int}})
        last = statuses[-1]
        records[identity] = {"tiers": len(statuses), "ex": ex, "base": {key: last[key] for key in STATS if key in last}, "jobs": route}
    return {"source": {"archiveSha256": hashlib.sha256(archive.read_bytes()).hexdigest(), "unitTable": "Unit.json", "jobTable": "Job.json",
                       "method": METHOD, "originFallback": FALLBACK}, "records": records}

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--output", type=Path, default=Path("worker/permanent-job-data.json"))
    args = parser.parse_args()
    args.output.write_text(json.dumps(project(args.archive), ensure_ascii=False, separators=(",", ":"), sort_keys=True) + "\n", encoding="utf-8")
