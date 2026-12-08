# Integrate photo triage into CityPulse

## Backend

In a Python backend or internal Python service, instantiate the hybrid once
when the process starts. Use CPU by default or pass `device="cuda:0"` on a
CUDA host. Server-side inference keeps the trained checkpoints out of the browser.

```python
from PIL import Image
from ml.vision.hybrid import HybridClassifier

model = HybridClassifier()

def route_photo(upload_stream):
    with Image.open(upload_stream) as photo:
        return model.predict(photo)
```

Expose the function through `POST /api/v1/complaints/route-image` with a
multipart field named `photo`. Validate the file size and image format at
upload, then return the inference result as JSON. A Node backend can forward
the uploaded image to the internal Python service.

The response includes `status`, nullable `suggested_category`, `classifier`
with its category and score, and `detections` with category, score, and
`box_xyxy` for each detection. The box coordinates are pixels in the
EXIF-oriented image. Render them relative to the displayed image dimensions.
Model scores are uncalibrated.

## Frontend

Connect the citizen portal's photo triage step in `frontend/src/pages/CitizenPortal.tsx`
to the route. When status is `suggested`, preselect the mapped category and let
the citizen confirm or edit it. For `needs_review`, display any detected
regions and let the citizen choose a category. Save the confirmed category
through the complaint submission flow.

| Model label | Frontend category |
| --- | --- |
| Pothole | Pothole |
| Garbage | Garbage Accumulation |
| Streetlight | Damaged Streetlight |
| Water leakage | Water Leakage |
| Drainage | Drainage Problem |
