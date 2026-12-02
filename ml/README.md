# CityPulse image classification

EfficientNetV2-S suggests one of five categories for a complaint photo. The trained checkpoint is bundled at `ml/weights/citypulse-vision.pt`.

## Inference

From the repository root:

```sh
python -m pip install -r ml/requirements.txt
python -m ml.vision.classifier path/to/photo.jpg
```

For backend integration, create a single `PhotoClassifier` instance and reuse it across requests:

```python
from PIL import Image
from ml.vision.classifier import PhotoClassifier

classifier = PhotoClassifier()
with Image.open(uploaded_file) as photo:
    label, score = classifier.predict(photo)
```

The score is an uncalibrated model output. The internal test score was 352/353 across four categories. Streetlight still needs independent evaluation.

## Training

`python -m ml.vision.train --data path/to/archives` fine-tunes the model using a CUDA-enabled PyTorch installation and the five source ZIPs listed in `ml/vision/dataset.py`. Inference uses the bundled checkpoint and needs only Pillow, PyTorch, and Torchvision.
