# CityPulse image triage

The hybrid combines EfficientNetV2-S image classification with five-class
YOLOv8s detection. The two trained checkpoints are bundled in `ml/weights/`.

From the repository root, install the dependencies and run inference:

```sh
python -m pip install -r ml/requirements.txt
python -m ml.vision.hybrid path/to/photo.jpg
```

See [website integration](INTEGRATION.md) for the upload flow and API contract.

## Retraining

Place the source datasets under `data/raw/`. The classifier uses five extracted
folders named in `vision/dataset.py`. Detection also needs
[the annotated pothole archive](https://www.kaggle.com/datasets/andrewmvd/pothole-detection)
saved as `data/raw/pothole-boxes.zip`.

Use a CUDA-enabled PyTorch environment and run from the repository root:

```sh
python -m ml.vision.train
python -m ml.vision.detection_dataset
yolo detect train model=yolov8s.pt data=data/raw/yolo/citypulse.yaml epochs=15 imgsz=512 batch=12 workers=2 device=0 seed=42 project=data/raw/yolo-runs name=citypulse plots=False
```

New checkpoints can be passed to the inference CLI with `--classifier` and
`--detector`. The internal comparison yielded 145 correct hybrid suggestions
and 95 reviews on 240 photos, with zero incorrect suggestions. The comparison
covered four categories. Streetlight and independent uploads need evaluation.
