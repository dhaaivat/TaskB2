"""Make the fixture: run an open-source detector over the room photos and save its RAW output.

Model: YOLOv8-L pretrained on COCO (ultralytics). Chosen because it is open, runs locally and its
80 COCO classes overlap only partly with a moving inventory - which is the realistic situation.

We keep everything down to confidence 0.05 on purpose: the TypeScript logic, not this script,
decides what to trust. Nothing is filtered, merged or renamed here.

usage: python scripts/run_detector.py <photos_dir> fixtures/photos.json fixtures/detections.json
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageOps
from ultralytics import YOLO

MODEL = "yolov8l.pt"
MIN_CONFIDENCE = 0.05

photos_dir, manifest_path, out_path = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
manifest = json.load(open(manifest_path))
model = YOLO(MODEL)

photos = []
for photo in manifest["photos"]:
    image = ImageOps.exif_transpose(Image.open(photos_dir / photo["file"])).convert("RGB")  # phone rotation
    result = model.predict(image, conf=MIN_CONFIDENCE, verbose=False)[0]
    photos.append({
        "photoId": photo["photoId"],
        "width": image.width,
        "height": image.height,
        "detections": [
            {"class": result.names[int(c)], "confidence": round(float(p), 4), "bbox": [round(v) for v in box]}
            for c, p, box in zip(result.boxes.cls.tolist(), result.boxes.conf.tolist(), result.boxes.xyxy.tolist())
        ],
    })
    print(photo["photoId"], len(photos[-1]["detections"]), "detections")

json.dump({
    "model": f"ultralytics {MODEL} (COCO-pretrained)",
    "minConfidence": MIN_CONFIDENCE,
    "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    "bboxFormat": "x1,y1,x2,y2 in pixels",
    "photos": photos,
}, open(out_path, "w"), indent=1)
