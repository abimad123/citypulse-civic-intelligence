"""Load a CityPulse vision checkpoint and classify a complaint photo."""

import argparse
from pathlib import Path

from PIL import Image, ImageOps
import torch
from torchvision.models import EfficientNet_V2_S_Weights, efficientnet_v2_s


DEFAULT_CHECKPOINT = Path(__file__).resolve().parents[1] / 'weights' / 'citypulse-vision.pt'


class PhotoClassifier:
    def __init__(self, checkpoint=DEFAULT_CHECKPOINT, device="cpu"):
        self.device = torch.device(device)
        saved = torch.load(checkpoint, map_location="cpu", weights_only=True)
        self.labels = tuple(saved["labels"])
        size = saved["image_size"]
        self.preprocess = EfficientNet_V2_S_Weights.DEFAULT.transforms(crop_size=size, resize_size=size)
        self.model = efficientnet_v2_s(weights=None, num_classes=len(self.labels))
        self.model.load_state_dict(saved["model_state"])
        self.model.to(self.device).eval()

    @torch.inference_mode()
    def predict(self, photo):
        image = ImageOps.exif_transpose(photo).convert("RGB")
        batch = self.preprocess(image).unsqueeze(0).to(self.device)
        scores = self.model(batch).softmax(dim=1)[0]
        index = int(scores.argmax())
        return self.labels[index], float(scores[index])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("photo", type=Path)
    parser.add_argument("--checkpoint", type=Path, default=DEFAULT_CHECKPOINT)
    args = parser.parse_args()
    classifier = PhotoClassifier(args.checkpoint)
    with Image.open(args.photo) as photo:
        label, score = classifier.predict(photo)
    print(f"{label} | model score: {score:.1%}")


if __name__ == "__main__":
    main()

