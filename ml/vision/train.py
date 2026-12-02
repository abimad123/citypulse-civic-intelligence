"""Fine-tune an ImageNet-pretrained EfficientNetV2-S on CityPulse photos."""

import argparse
from collections import Counter
from io import BytesIO
import json
from pathlib import Path
from zipfile import ZipFile

from PIL import Image, ImageOps
import torch
from torch import nn
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms as T
from torchvision.models import EfficientNet_V2_S_Weights, efficientnet_v2_s

from .dataset import LABELS, build_manifest


class ComplaintPhotos(Dataset):
    def __init__(self, root, rows, transform):
        self.root = root
        self.rows = rows
        self.transform = transform
        self.archives = {}

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, index):
        _, archive, member, label = self.rows[index]
        if archive not in self.archives:
            self.archives[archive] = ZipFile(self.root / archive)
        with Image.open(BytesIO(self.archives[archive].read(member))) as photo:
            image = ImageOps.exif_transpose(photo).convert("RGB")
        return self.transform(image), label


def validate(model, loader, device):
    model.eval()
    confusion = torch.zeros((len(LABELS), len(LABELS)), dtype=torch.int64)
    with torch.inference_mode():
        for photos, labels in loader:
            predicted = model(photos.to(device)).argmax(dim=1).cpu()
            indices = len(LABELS) * labels + predicted
            confusion += indices.bincount(minlength=len(LABELS) ** 2).reshape_as(confusion)
    support = confusion.sum(dim=1)
    f1 = 2 * confusion.diag() / (support + confusion.sum(dim=0)).clamp_min(1)
    return {
        "accuracy": float(confusion.diag().sum() / support.sum()),
        "macro_f1": float(f1[support > 0].mean()),
        "per_class_f1": {label: float(f1[i]) for i, label in enumerate(LABELS) if support[i]},
        "support": dict(zip(LABELS, support.tolist())),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data/raw"))
    parser.add_argument("--epochs", type=int, default=5)
    parser.add_argument("--batch-size", type=int, default=12)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--output", type=Path, default=Path("data/raw/citypulse-vision.pt"))
    args = parser.parse_args()
    if args.epochs < 1 or args.batch_size < 1 or args.workers < 0:
        parser.error("Use positive epochs and batch size and nonnegative workers.")
    if not torch.cuda.is_available():
        parser.error("CUDA is unavailable. Use a CUDA-enabled PyTorch installation.")
    device = torch.device("cuda")
    torch.manual_seed(42)
    rows = build_manifest(args.data)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.with_suffix(".json").write_text(json.dumps(rows), encoding="utf-8")
    print(Counter((split, LABELS[label]) for split, _, _, label in rows), flush=True)
    weights = EfficientNet_V2_S_Weights.DEFAULT
    preprocess = weights.transforms(crop_size=256, resize_size=256)
    training_transform = T.Compose([
        T.RandomResizedCrop(256, scale=(0.85, 1.0)),
        T.RandomHorizontalFlip(),
        T.ColorJitter(brightness=0.1, contrast=0.1),
        T.ToTensor(),
        T.Normalize(preprocess.mean, preprocess.std),
    ])
    loaders = {
        split: DataLoader(
            ComplaintPhotos(args.data, [row for row in rows if row[0] == split], transform),
            batch_size=args.batch_size, shuffle=split == "train", pin_memory=True,
            num_workers=args.workers, persistent_workers=args.workers > 0,
        )
        for split, transform in (("train", training_transform), ("validation", preprocess))
    }
    model = efficientnet_v2_s(weights=weights)
    model.classifier[-1] = nn.Linear(model.classifier[-1].in_features, len(LABELS))
    model.to(device)
    optimizer = torch.optim.AdamW([
        {"params": model.features.parameters(), "lr": 0.0001},
        {"params": model.classifier.parameters(), "lr": 0.0005},
    ])
    counts = torch.tensor([sum(row[3] == i and row[0] == "train" for row in rows) for i in range(len(LABELS))])
    if not counts.min():
        raise ValueError("Every class must have training images.")
    criterion = nn.CrossEntropyLoss(weight=counts.float().rsqrt().to(device))
    scaler = torch.amp.GradScaler("cuda")
    best = -1.0
    for epoch in range(args.epochs):
        model.train()
        running_loss = 0.0
        for step, (photos, labels) in enumerate(loaders["train"], start=1):
            optimizer.zero_grad(set_to_none=True)
            photos, labels = photos.to(device, non_blocking=True), labels.to(device, non_blocking=True)
            with torch.autocast("cuda"):
                loss = criterion(model(photos), labels)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            running_loss += loss.detach()
            if step % 40 == 0:
                print(f"Epoch {epoch + 1}: {step}/{len(loaders['train'])} batches", flush=True)
        metrics = validate(model, loaders["validation"], device)
        print(f"Epoch {epoch + 1}: loss {float(running_loss) / len(loaders['train']):.4f} {metrics}", flush=True)
        if metrics["macro_f1"] > best:
            best = metrics["macro_f1"]
            torch.save({
                "model_state": model.state_dict(), "labels": LABELS, "image_size": 256,
                "epoch": epoch + 1, "validation": metrics,
            }, args.output)
            print(f"Saved checkpoint to {args.output}", flush=True)


if __name__ == "__main__":
    main()

