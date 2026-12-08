"""Convert CityPulse box annotations to a five-class YOLO dataset."""

import argparse
from collections import Counter, defaultdict
import csv
import hashlib
from io import BytesIO
import json
from pathlib import Path
import xml.etree.ElementTree as ET
from zipfile import ZipFile

from PIL import Image

from .dataset import LABELS, build_manifest, dataset_root, partition

COCO_CLASSES = {"fault-street-lights": "Lights-off", "pipe-leak": "leak", "drain-good": "blocked"}


def coco_boxes(folder, target):
    boxes = defaultdict(list)
    for split in ("train", "valid", "test"):
        data = json.loads((folder / split / "_annotations.coco.json").read_text(encoding="utf-8"))
        category = next(row["id"] for row in data["categories"] if row["name"] == target)
        names = {row["id"]: row["file_name"] for row in data["images"]}
        for row in data["annotations"]:
            if row["category_id"] == category and not row.get("iscrowd"):
                x, y, width, height = row["bbox"]
                boxes[f"{split}/{names[row['image_id']]}"].append((x, y, x + width, y + height))
    return boxes


def garbage_boxes(folder):
    boxes = defaultdict(list)
    csv_path = next(folder.rglob("garbage-queried-images.csv"))
    with csv_path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            keys = ("startX", "startY", "endX", "endY")
            if row["label"] == "1" and all(row[key] for key in keys):
                boxes[row["image"]].append(tuple(float(row[key]) for key in keys))
    return boxes


def pothole_examples(root):
    with ZipFile(root / "pothole-boxes.zip") as archive:
        samples = {}
        for name in sorted(archive.namelist()):
            if not name.endswith(".xml"):
                continue
            annotation = ET.fromstring(archive.read(name))
            image = annotation.findtext("filename")
            boxes = [
                tuple(float(item.findtext(key)) for key in ("xmin", "ymin", "xmax", "ymax"))
                for item in annotation.findall("./object/bndbox")
            ]
            if boxes:
                samples[image] = boxes
        for split, image in partition({image: [image] for image in samples}):
            yield split, 0, f"voc/{image}", archive.read(f"images/{image}"), samples[image]


def examples(root):
    yield from pothole_examples(root)
    boxes_by_source = {source: coco_boxes(root / source, target) for source, target in COCO_CLASSES.items()}
    garbage = garbage_boxes(root / "SpotGarbage-GINI")
    for split, source, member, label in build_manifest(root):
        if label == 0:
            continue
        boxes = garbage.get(Path(member).name) if label == 1 else boxes_by_source[source].get(member)
        if boxes:
            yield split, label, f"{source}/{member}", (root / source / member).read_bytes(), boxes
    for path in sorted((root / "kaggle-potholes" / "Dataset/train/Normal").glob("*.jpg")):
        yield "train", None, f"kaggle-normal/{path.name}", path.read_bytes(), []


def normalized_boxes(label, boxes, size):
    width, height = size
    lines = set()
    for left, top, right, bottom in boxes:
        left, right = max(0, left), min(width, right)
        top, bottom = max(0, top), min(height, bottom)
        if right > left and bottom > top:
            fields = ((left + right) / (2 * width), (top + bottom) / (2 * height),
                      (right - left) / width, (bottom - top) / height)
            lines.add(f"{label} " + " ".join(f"{value:.8f}" for value in fields))
    return sorted(lines)


def prepare(root, output):
    root = dataset_root(root)
    output.mkdir(parents=True, exist_ok=False)
    selected = defaultdict(list)
    for split, label, name, data, boxes in examples(root):
        digest = hashlib.sha256(data).hexdigest()
        selected[digest].append((split, label, name, boxes))
    counts = Counter()
    # Re-read when writing so the source images do not accumulate in memory.
    written = set()
    for split, label, name, data, boxes in examples(root):
        digest = hashlib.sha256(data).hexdigest()
        if digest in written or len({row[:2] for row in selected[digest]}) != 1:
            continue
        with Image.open(BytesIO(data)) as photo:
            photo.verify()
            labels = normalized_boxes(label, boxes, photo.size)
        if label is not None and not labels:
            continue
        image_dir = output / "images" / split
        label_dir = output / "labels" / split
        image_dir.mkdir(parents=True, exist_ok=True)
        label_dir.mkdir(parents=True, exist_ok=True)
        (image_dir / (digest + Path(name).suffix.lower())).write_bytes(data)
        (label_dir / f"{digest}.txt").write_text("\n".join(labels) + "\n" if labels else "", encoding="utf-8")
        written.add(digest)
        counts[split, "Background" if label is None else LABELS[label]] += 1
    if any(not counts["train", label] for label in LABELS):
        raise ValueError("Missing training boxes for at least one class.")
    # JSON is valid YAML and keeps this converter independent of Ultralytics.
    config = {"train": "images/train", "val": "images/validation",
              "test": "images/test", "names": list(LABELS)}
    (output / "citypulse.yaml").write_text(json.dumps(config, indent=2), encoding="utf-8")
    for (split, label), count in sorted(counts.items()):
        print(f"{split:12} {label:15} {count}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data/raw"))
    parser.add_argument("--output", type=Path, default=Path("data/raw/yolo"))
    args = parser.parse_args()
    prepare(args.data, args.output)


if __name__ == "__main__":
    main()
