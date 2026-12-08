"""Combine five-class detection with CityPulse scene classification."""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageOps
from ultralytics import YOLO

from .classifier import PhotoClassifier
from .dataset import LABELS

WEIGHTS = Path(__file__).resolve().parents[1] / "weights"


class HybridClassifier:
    def __init__(self, classifier_checkpoint=WEIGHTS / "efficientnet.pt", detector_checkpoint=WEIGHTS / "yolov8s.pt", device="cpu"):
        self.classifier = PhotoClassifier(classifier_checkpoint, device=device)
        self.detector = YOLO(detector_checkpoint, task="detect")
        if tuple(self.detector.names[index] for index in range(len(self.detector.names))) != LABELS:
            raise ValueError("Detector categories do not match the CityPulse schema.")
        self.device = device

    def predict(self, photo, threshold=0.35):
        image = ImageOps.exif_transpose(photo).convert("RGB")
        category, score = self.classifier.predict(image)
        prediction = self.detector.predict(
            image, imgsz=512, conf=threshold, device=self.device, verbose=False
        )[0]
        detections = [
            {"category": LABELS[int(label)], "score": confidence, "box_xyxy": box}
            for box, confidence, label in zip(
                prediction.boxes.xyxy.cpu().tolist(),
                prediction.boxes.conf.cpu().tolist(),
                prediction.boxes.cls.cpu().tolist(),
                strict=True,
            )
        ]
        detected = {item["category"] for item in detections}
        agree = detected == {category}
        return {
            "status": "suggested" if agree else "needs_review",
            "suggested_category": category if agree else None,
            "classifier": {"category": category, "score": score},
            "detections": detections,
        }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("photo", type=Path)
    parser.add_argument("--classifier", type=Path, default=WEIGHTS / "efficientnet.pt")
    parser.add_argument("--detector", type=Path, default=WEIGHTS / "yolov8s.pt")
    parser.add_argument("--device", default="cpu")
    parser.add_argument("--threshold", type=float, default=0.35)
    args = parser.parse_args()
    if not 0 < args.threshold <= 1:
        parser.error("--threshold must be between 0 (exclusive) and 1.")
    model = HybridClassifier(args.classifier, args.detector, args.device)
    with Image.open(args.photo) as photo:
        print(json.dumps(model.predict(photo, args.threshold), indent=2))


if __name__ == "__main__":
    main()

