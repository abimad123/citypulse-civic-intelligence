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

### Local backend bridge

The backend can call the bundled photo model through the small standard-library HTTP bridge:

```sh
python -m pip install -r ml/requirements.txt
python -m ml.service
```

It listens on `127.0.0.1:8001` and implements the backend `POST /v1/classify` contract. Set `AI_PROVIDER=http`, `AI_SERVICE_URL=http://127.0.0.1:8001`, and an optional matching `AI_SERVICE_API_KEY` in `backend/.env`. The bridge requires an image, classifies only the first report photo, and always requests human review. It does not infer report text or produce a repair similarity score. Its confidence is the classifier's uncalibrated output, not a calibrated probability.

The score is an uncalibrated model output. The internal test score was 352/353 across four categories. Streetlight still needs independent evaluation.

## Training

`python -m ml.vision.train --data path/to/archives` fine-tunes the model using a CUDA-enabled PyTorch installation and the five source ZIPs listed in `ml/vision/dataset.py`. Inference uses the bundled checkpoint and needs only Pillow, PyTorch, and Torchvision.
