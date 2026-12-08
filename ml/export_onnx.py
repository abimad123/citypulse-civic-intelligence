"""Export and verify the bundled CityPulse vision checkpoint as ONNX."""

import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from PIL import Image
from torchvision.models import efficientnet_v2_s

from ml.vision.classifier import DEFAULT_CHECKPOINT


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", type=Path, default=DEFAULT_CHECKPOINT)
    parser.add_argument("--output", type=Path, default=DEFAULT_CHECKPOINT.with_name("model.onnx"))
    args = parser.parse_args()
    saved = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
    labels = tuple(saved["labels"])
    size = int(saved["image_size"])
    model = efficientnet_v2_s(weights=None, num_classes=len(labels))
    model.load_state_dict(saved["model_state"])
    model.eval()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    sample = torch.zeros((1, 3, size, size), dtype=torch.float32)
    torch.onnx.export(
        model,
        sample,
        args.output,
        input_names=["image"],
        output_names=["logits"],
        dynamic_axes={"image": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    args.output.with_name("labels.json").write_text(json.dumps(labels), encoding="utf-8")
    sess = ort.InferenceSession(str(args.output), providers=["CPUExecutionProvider"])
    rng = np.random.default_rng(42)
    test = rng.normal(0, 1, (8, 3, size, size)).astype(np.float32)
    with torch.inference_mode():
        expected = model(torch.from_numpy(test)).argmax(dim=1).numpy()
    actual = sess.run(None, {"image": test})[0].argmax(axis=1)
    if not np.array_equal(expected, actual):
        raise SystemExit("ONNX class predictions differ from PyTorch")
    print(f"Export verified: {len(labels)} classes, {len(actual)} matching predictions, {args.output}")


if __name__ == "__main__":
    main()
