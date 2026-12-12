#!/usr/bin/env python3
"""Adds a run of the render tests to the results folder the render tests page reads.

The folder is the rendertest-results branch of this repository, laid out as
  index.json        the runs, newest first, with how many captures each backend matched
  runs/<id>.json    each test with its captures: the image a Vita gives and what each backend drew
  images/<hash>.png every image once, named by its SHA-256, so an image that doesn't change from one
                    run to the next costs nothing

Usage: collect.py --results <folder> --autotests <VitaAutotests checkout> --id <run id> --date <date>
                  --build <Vita3K build number> --commit <Vita3K commit> --autotests-ref <commit>
                  <backend>=<folder run.sh wrote> ...
"""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil

# A line of run_tests.py: PASS tests/render/render_blend, or FAIL ... (why)
RESULT_LINE = re.compile(r"^(PASS|FAIL|SKIP|KNOWN|FIXED)\s+(\S+?)(?: \((.*)\))?$")
# <test>.<capture>.png, or <test>.<capture>.diff.png for the pixels that differ
CAPTURE_FILE = re.compile(r"^([^.]+)\.(.+?)(\.diff)?\.png$")


def store_image(path: Path, images: Path) -> str:
    """Copies an image into the store unless it is there, and returns its hash."""
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    target = images / f"{digest}.png"
    if not target.exists():
        shutil.copyfile(path, target)
    return digest


def read_results(path: Path) -> dict[str, dict[str, str]]:
    """Returns the status of every test run_tests.py reported, with why it differs."""
    results = {}
    for line in path.read_text(errors="replace").splitlines():
        match = RESULT_LINE.match(line)
        if match:
            status, relative, reason = match.groups()
            results[relative.rsplit("/", 1)[-1]] = {"status": status, "reason": reason or ""}
    return results


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--results", type=Path, required=True)
    parser.add_argument("--autotests", type=Path, required=True)
    parser.add_argument("--id", required=True)
    parser.add_argument("--date", required=True)
    parser.add_argument("--build", required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--autotests-ref", required=True)
    parser.add_argument("backends", nargs="+", metavar="backend=folder")
    args = parser.parse_args()

    images = args.results / "images"
    images.mkdir(parents=True, exist_ok=True)
    (args.results / "runs").mkdir(exist_ok=True)

    # What a Vita gives, for every capture of every test
    tests: dict[str, dict] = {}
    for reference in sorted((args.autotests / "tests" / "render").glob("*.png")):
        match = CAPTURE_FILE.match(reference.name)
        if not match or match.group(3):
            continue
        test, capture = match.group(1), match.group(2)
        tests.setdefault(test, {"name": test, "status": {}, "captures": {}})
        tests[test]["captures"][capture] = {"reference": store_image(reference, images), "results": {}}

    backends = []
    summary = {}
    for spec in args.backends:
        backend, _, folder_name = spec.partition("=")
        folder = Path(folder_name)
        backends.append(backend)
        for test, result in read_results(folder / "results.txt").items():
            tests.setdefault(test, {"name": test, "status": {}, "captures": {}})["status"][backend] = result

        for path in sorted(folder.glob("*.png")):
            match = CAPTURE_FILE.match(path.name)
            if not match:
                continue
            test, capture, diff = match.groups()
            entry = tests.setdefault(test, {"name": test, "status": {}, "captures": {}})
            result = entry["captures"].setdefault(capture, {"reference": None, "results": {}})["results"].setdefault(backend, {})
            result["diff" if diff else "image"] = store_image(path, images)

        matched = total = 0
        for test in tests.values():
            for capture in test["captures"].values():
                total += 1
                result = capture["results"].get(backend, {})
                result["match"] = "image" in result and "diff" not in result
                capture["results"][backend] = result
                matched += result["match"]
        summary[backend] = {"matched": matched, "total": total}

    run = {
        "id": args.id,
        "date": args.date,
        "build": args.build,
        "commit": args.commit,
        "autotests": args.autotests_ref,
        "backends": backends,
        "tests": [{**test, "captures": [{"name": name, **capture} for name, capture in sorted(test["captures"].items())]}
                  for _, test in sorted(tests.items())],
    }
    (args.results / "runs" / f"{args.id}.json").write_text(json.dumps(run, separators=(",", ":")))

    index_path = args.results / "index.json"
    index = json.loads(index_path.read_text()) if index_path.exists() else {"runs": []}
    index["runs"] = [entry for entry in index["runs"] if entry["id"] != args.id]
    index["runs"].insert(0, {key: run[key] for key in ("id", "date", "build", "commit", "autotests")} | {"summary": summary})
    index["runs"].sort(key=lambda entry: entry["date"], reverse=True)
    index_path.write_text(json.dumps(index, indent=1))


if __name__ == "__main__":
    main()
