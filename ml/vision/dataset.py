"""Select image-level complaint labels from the extracted CityPulse datasets."""

import argparse
import csv
import hashlib
import io
import json
import os
import re
from collections import Counter, defaultdict
from pathlib import Path, PurePosixPath
from random import Random

LABELS = ("Pothole", "Garbage", "Streetlight", "Water leakage", "Drainage")


def dataset_root(path):
    path = Path(path).resolve()
    if os.name == "nt":
        # The pipe-leak export includes filenames beyond the legacy Windows path limit.
        absolute = str(path)
        if absolute.startswith("\\\\?\\"):
            return path
        if absolute.startswith("\\\\"):
            return Path("\\\\?\\UNC\\" + absolute[2:])
        return Path("\\\\?\\" + absolute)
    return path


def partition(groups):
    keys = sorted(groups)
    Random(42).shuffle(keys)
    boundary = max(1, round(len(keys) * 0.1))
    for index, key in enumerate(keys):
        split = "test" if index < boundary else "validation" if index < 2 * boundary else "train"
        yield from ((split, member) for member in groups[key])


def potholes(folder):
    splits = {"train": "train", "val": "validation"}
    members = {"test": [], "validation": [], "train": []}
    for member in (path.relative_to(folder).as_posix() for path in folder.rglob('*') if path.is_file()):
        parts = member.split("/")
        if parts[0] != "Dataset" or not member.lower().endswith(".jpg"):
            continue
        if len(parts) == 4 and parts[1] in splits and parts[2] == "Pothole":
            members[splits[parts[1]]].append(member)
        elif len(parts) == 3 and parts[1] == "test" and re.fullmatch(r"pothole\d+\.jpg", parts[2], re.IGNORECASE):
            members["test"].append(member)
    # Reserve holdout images first when the folder repeats them in other splits.
    seen = set()
    for split, images in members.items():
        for member in sorted(images):
            digest = hashlib.sha256((folder / member).read_bytes()).digest()
            if digest not in seen:
                seen.add(digest)
                yield split, member


def garbage(folder):
    groups = defaultdict(list)
    annotation = next(name for name in (path.relative_to(folder).as_posix() for path in folder.rglob('*') if path.is_file()) if name.endswith("/garbage-queried-images.csv"))
    members = {
        PurePosixPath(name).name: name
        for name in (path.relative_to(folder).as_posix() for path in folder.rglob('*') if path.is_file())
        if "/garbage-queried-images/" in name and not name.endswith("/")
    }
    for row in csv.DictReader(io.StringIO((folder / annotation).read_text(encoding="utf-8-sig"))):
        if row["label"] == "1" and row["image"] in members:
            groups[row["image"]].append(members[row["image"]])
    return partition(groups)


def coco(folder, target):
    groups = defaultdict(list)
    positive = set()
    for split in ("train", "valid", "test"):
        data = json.loads((folder / split / "_annotations.coco.json").read_text(encoding="utf-8"))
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
    root = dataset_root(root)
    sources = (
        ("kaggle-potholes", potholes),
        ("SpotGarbage-GINI", garbage),
        ("fault-street-lights", lambda folder: coco(folder, "Lights-off")),
        ("pipe-leak", lambda folder: coco(folder, "leak")),
        ("drain-good", lambda folder: coco(folder, "blocked")),
    )
    by_digest = defaultdict(list)
    for label, (filename, select) in enumerate(sources):
        folder = root / filename
        if not folder.is_dir():
            raise FileNotFoundError(f"Missing dataset folder: {folder}")
        for split, member in sorted(set(select(folder))):
            digest = hashlib.sha256((folder / member).read_bytes()).digest()
            by_digest[digest].append((split, filename, member, label))
    # Exclude duplicates that would cross split boundaries or have conflicting labels.
    return [rows[0] for rows in by_digest.values() if len({(row[0], row[3]) for row in rows}) == 1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data/raw"))
    parser.add_argument("--output", type=Path, default=Path("data/raw/citypulse-vision-kaggle.json"))
    args = parser.parse_args()
    rows = build_manifest(args.data)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(rows, indent=2), encoding="utf-8")
    for (split, label), count in sorted(Counter((row[0], LABELS[row[3]]) for row in rows).items()):
        print(f"{split:10} {label:15} {count}")
    print(f"Saved {len(rows)} images to {args.output}")


if __name__ == "__main__":
    main()
