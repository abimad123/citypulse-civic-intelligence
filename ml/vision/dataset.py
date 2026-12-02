"""Select image-level complaint labels from the original CityPulse archives."""

import argparse
import csv
import hashlib
import io
import json
import re
from collections import Counter, defaultdict
from pathlib import Path, PurePosixPath
from random import Random
from zipfile import ZipFile

LABELS = ("Pothole", "Garbage", "Streetlight", "Water leakage", "Drainage")


def partition(groups):
    keys = sorted(groups)
    Random(42).shuffle(keys)
    boundary = max(1, round(len(keys) * 0.1))
    for index, key in enumerate(keys):
        split = "test" if index < boundary else "validation" if index < 2 * boundary else "train"
        yield from ((split, member) for member in groups[key])


def potholes(archive):
    splits = {"training": "train", "validation": "validation", "testing": "test"}
    for member in archive.namelist():
        parts = member.split("/")
        if len(parts) == 4 and parts[2] == "rgb" and member.lower().endswith(".png"):
            yield splits[parts[1]], member


def garbage(archive):
    groups = defaultdict(list)
    annotation = next(name for name in archive.namelist() if name.endswith("/garbage-queried-images.csv"))
    members = {
        PurePosixPath(name).name: name
        for name in archive.namelist()
        if "/garbage-queried-images/" in name and not name.endswith("/")
    }
    for row in csv.DictReader(io.StringIO(archive.read(annotation).decode("utf-8-sig"))):
        if row["label"] == "1" and row["image"] in members:
            groups[row["image"]].append(members[row["image"]])
    return partition(groups)


def coco(archive, target):
    groups = defaultdict(list)
    positive = set()
    for split in ("train", "valid", "test"):
        data = json.loads(archive.read(f"{split}/_annotations.coco.json"))
        category = next(item["id"] for item in data["categories"] if item["name"] == target)
        ids = {item["image_id"] for item in data["annotations"] if item["category_id"] == category}
        for image in data["images"]:
            if image["id"] not in ids:
                continue
            filename = image["file_name"]
            original = filename.split(".rf.")[0]
            group = re.sub(r"(?i)(?:_frame_?\d+|_mp4-\d+).*", "", original)
            member = f"{split}/{filename}"
            if original not in positive:
                positive.add(original)
                groups[group].append(member)
    if target == "Lights-off":
        # The supplied split repeats a single source video.
        return (("train", member) for members in groups.values() for member in members[::4])
    return partition(groups)


def build_manifest(root):
    sources = (
        ("Pothole-600.zip", potholes),
        ("SpotGarbage-GINI.zip", garbage),
        ("fault-street-lights.zip", lambda archive: coco(archive, "Lights-off")),
        ("pipe-leak.zip", lambda archive: coco(archive, "leak")),
        ("drain-good.zip", lambda archive: coco(archive, "blocked")),
    )
    by_digest = defaultdict(list)
    for label, (filename, select) in enumerate(sources):
        with ZipFile(root / filename) as archive:
            for split, member in sorted(set(select(archive))):
                digest = hashlib.sha256(archive.read(member)).digest()
                by_digest[digest].append((split, filename, member, label))
    # Exclude duplicates that would cross split boundaries or have conflicting labels.
    return [rows[0] for rows in by_digest.values() if len({(row[0], row[3]) for row in rows}) == 1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data/raw"))
    parser.add_argument("--output", type=Path, default=Path("data/raw/citypulse-vision.json"))
    args = parser.parse_args()
    rows = build_manifest(args.data)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(rows, indent=2), encoding="utf-8")
    for (split, label), count in sorted(Counter((row[0], LABELS[row[3]]) for row in rows).items()):
        print(f"{split:10} {label:15} {count}")
    print(f"Saved {len(rows)} images to {args.output}")


if __name__ == "__main__":
    main()
