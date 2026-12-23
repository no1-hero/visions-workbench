"""Build a local handoff ZIP from one already authored edit-pack JSON. Never applies it."""
import argparse
import io
import json
import re
import runpy
import sys
import zipfile
from pathlib import Path

CHECKER = runpy.run_path(str(Path(__file__).with_name("check-wotv-edit-pack.py")))
MEMBER = "edit-pack.json"


def build(raw, baseline, expected):
    if not re.fullmatch(r"[0-9a-fA-F]{64}", expected) or expected.lower() != baseline.fingerprint:
        raise ValueError("Launcher baseline fingerprint differs from the pinned source")
    if len(raw) > CHECKER["MAX_PACK"]:
        raise ValueError("Edit-pack JSON exceeds the local preflight limit")
    pack = CHECKER["decode"](raw)
    errors = CHECKER["validate"](pack, baseline)
    if errors:
        return None, errors
    if not any(pack.get(k) for k in ("changes", "new_rows", "text")):
        raise ValueError("No proposed changes to package")
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(MEMBER, raw)
    result = output.getvalue()
    with zipfile.ZipFile(io.BytesIO(result), "r") as archive:
        if archive.namelist() != [MEMBER] or archive.read(MEMBER) != raw:
            raise ValueError("ZIP read-back does not match the validated JSON")
    return result, []


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--launcher", required=True, type=Path)
    parser.add_argument("--english", type=Path)
    parser.add_argument("--expect-baseline", required=True)
    parser.add_argument("pack", type=Path)
    parser.add_argument("output", type=Path, help="New .zip path; never overwritten")
    args = parser.parse_args()
    try:
        if args.pack.suffix.lower() != ".json" or args.output.suffix.lower() != ".zip":
            raise ValueError("Expected one input .json and one new output .zip")
        protected = args.launcher.resolve(strict=True)
        destination = args.output.resolve()
        if destination.is_relative_to(protected):
            raise ValueError("Output must be outside Tactician Launcher")
        with args.pack.open("rb") as fh:
            raw = fh.read(CHECKER["MAX_PACK"] + 1)
        baseline = CHECKER["Baseline"](protected, args.english)
        result, errors = build(raw, baseline, args.expect_baseline)
        if errors:
            print(json.dumps({"status": "rejected-local", "errors": errors}))
            return 1
        with destination.open("xb") as fh:
            fh.write(result)
        if destination.read_bytes() != result:
            raise ValueError("Written file differs from the verified archive")
        print(json.dumps({"status": "packaged-local", "member": MEMBER,
                          "baseline": baseline.fingerprint,
                          "sha256": CHECKER["sha"](result),
                          "limitation": "No maintainer validation, submission, or application."}))
        return 0
    except (ValueError, KeyError, TypeError, OSError, RecursionError) as exc:
        print(json.dumps({"status": "blocked-local", "error": str(exc)}))
        return 2


if __name__ == "__main__":
    sys.exit(main())
