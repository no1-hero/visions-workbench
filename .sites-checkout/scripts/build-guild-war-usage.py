"""Normalize published WotV Stats aggregate files. Never ingest player histories."""
import collections
import datetime as dt
import gzip
import json
import pathlib
import re
import sys

source = pathlib.Path(sys.argv[1])
load = lambda f: json.loads((source / f).read_text())
dates = set(load("dates.json"))
unit_map = {str(number): name for name, number in load("unitmap.json")["unitNameMap"].items()
            if re.fullmatch(r"UN_[A-Z0-9_]+", name)}
buckets = {}
daily = {}
coverage = {}
for pattern, max_rank in [("top10-*.json", 10), ("top50-*.json", 50), ("aggregate-*.json", 500)]:
    seen = set()
    for file in sorted(source.glob(pattern)):
        for rec in json.loads(file.read_text()):
            day = dt.date(*rec["date"]).isoformat()
            side = rec["partyType"]
            assert day in dates and side in ("A","D")
            assert rec["minGuildRank"] == 1 and rec["maxGuildRank"] == max_rank
            assert (day, side) not in seen
            seen.add((day, side))
            key = f"{max_rank}/{side}/{day[:7]}"
            b = buckets.setdefault(key, dict(days=0, teams=0, absent=0, unrevealed=0, eligible=0, counts=collections.Counter(), activeDays=collections.Counter()))
            b["days"] += 1
            teams, absent, unrevealed = (rec[k] for k in ("numTeams", "numAbsent", "numUnrevealed"))
            assert all(isinstance(n,int) and n>=0 for n in (teams,absent,unrevealed)) and teams>=absent+unrevealed
            for dest, n in (("teams",teams),("absent",absent),("unrevealed",unrevealed),("eligible",teams-absent-unrevealed)):
                b[dest] += n
            day_counts = {}
            for unit, n in rec["individualUnitCount"].items():
                if unit not in unit_map: continue
                kept = n - rec["individualUnitAbsentCount"].get(unit,0)
                assert isinstance(kept,int) and kept>=0
                if kept:
                    b["counts"][unit_map[unit]] += kept
                    b["activeDays"][unit_map[unit]] += 1
                    day_counts[unit_map[unit]] = kept
            daily.setdefault(max_rank, {}).setdefault(day, {})[side] = [teams, absent, unrevealed, day_counts]
    assert seen == {(d,s) for d in dates for s in ("A","D")}, (max_rank, len(seen))
    coverage[str(max_rank)] = len(seen)
core_rows=[]
if (source / "cores.json").exists():
    for rec in load("cores.json"):
        assert rec['date'] in dates and rec['side'] in ('A','D')
        assert sum(rec['thirds'].values())==rec['pairStarters']<=rec['anchorStarters']
        names={unit_map[number]:n for number,n in rec['thirds'].items() if number in unit_map}
        core_rows.append(dict(date=rec['date'],side=rec['side'],anchor=rec['anchorStarters'],pair=rec['pairStarters'],thirds=names))
# Preserve the previously normalized, identity-free core if refreshing the public
# daily aggregate without access to a new starter formation sample.
out = pathlib.Path("worker/api-data")
existing_core = out / "guild-war-usage-50.json.gz"
if not (source / "cores.json").exists() and existing_core.exists():
    core_rows = json.loads(gzip.decompress(existing_core.read_bytes()))["core"]["rows"]
maps_path = source / "maps.json"
map_rows = []
if maps_path.exists():
    for rec in json.loads(maps_path.read_text(encoding="utf-8-sig"))["items"][0]["schedules"]:
        start, end = (dt.date.fromisoformat(rec[key][:10].replace("/", "-")).isoformat()
                      for key in ("start_at", "end_at"))
        icon = rec["map_iname"].lower()
        if end >= min(dates) and start <= max(dates):
            assert start <= end and re.fullmatch(r"guildmapicon_(?:gl_)?[0-9]{4}", icon), rec
            map_rows.append([start, end, icon])
else:
    old_meta = out / "guild-war-usage.json.gz"
    if old_meta.exists():
        map_rows = json.loads(gzip.decompress(old_meta.read_bytes())).get("mapRotations", [])
dataset=dict(battleDates=sorted(dates),mapRotations=sorted(map_rows),source="https://www.wotv-stats.com/",format="Global Guild War",first=min(dates),last=max(dates),
             datedBattles=len(dates),coverage=coverage,unitIds=sorted({id for b in buckets.values() for id in b["counts"]}),months=sorted({key.rsplit("/",1)[1] for key in buckets}))
def write(name, payload):
    path = out / f"{name}.json.gz"
    path.write_bytes(gzip.compress(json.dumps(payload,separators=(",",":"),sort_keys=True).encode(),mtime=0))
    return path.stat().st_size
size=write("guild-war-usage",dataset)
# Version one: dates in the shared index order, Attack then Defense. Each lane
# stores team counts, then delta-coded unit indexes and absolute appearances.
# Binary keeps all cohorts under the Workshop's uncompressed Worker limit.
ids = dataset["unitIds"]
unit_offsets = {name: index for index, name in enumerate(ids)}
for rank, days in daily.items():
    packed = bytearray([1])
    def put(n):
        assert 0 <= n < 2**31
        while n > 127:
            packed.append((n & 127) | 128)
            n >>= 7
        packed.append(n)
    for day in dataset["battleDates"]:
        for side in ("A", "D"):
            teams, absent, unrevealed, counts = days[day][side]
            for value in (teams, absent, unrevealed, len(counts)):
                put(value)
            previous = 0
            for index, count in sorted((unit_offsets[id], n) for id, n in counts.items()):
                put(index - previous)
                put(count)
                previous = index
    path = out / f"guild-war-days-{rank}.bin.gz"
    path.write_bytes(gzip.compress(packed,mtime=0))
    size += path.stat().st_size
for rank in coverage:
    size+=write(f"guild-war-usage-{rank}",dict(
        buckets={k:v for k,v in buckets.items() if k.startswith(rank+"/")},
        core=dict(units=["UN_LW_P_GLMS_01","UN_LW_P_SRKN"],rank=50,rows=core_rows if rank=="50" else [])))
print(f"{len(dates)} dates, {sum(coverage.values())} cohort-side-day summaries, {len(core_rows)} core-side samples, {size:,} bytes")
