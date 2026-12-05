# Task B2 NOTES

## What I did
- **Fixture:** 8 phone photos of my home covering 3 rooms. The living room and 2 Bedroom are shot from
  3 angles each. I ran them through YOLOv8-L (COCO) locally and saved the raw output down to
  confidence 0.05.
- **Volume table:** in `fixtures/volumes.json`, with the dimensions and source behind every figure
  (IKEA product pages, Samsung and Liebherr specs, a removal-company reference).
- **Logic:** `src/quote.ts`. It filters by confidence, maps classes (move / stays with the house /
  ignore), merges duplicate boxes, counts across photos, adds volumes, and flags lines for review.
- **I hesitated** over remapping "bed in a living room" to "sofa". I flag it instead; more under question 4.

## Left out
Per-class thresholds, size estimation from boxes, an allowance for boxes of small items, and object
matching across photos.

## Broken, simply
- **COCO has no wardrobe or cabinet class.** Six large items are missed, about 5 m³. The 5.87 m³
  total is an **under-estimate**.
- **The study is charged 2 chairs but has 1.** The office chair's armrest is detected as a separate,
  non-overlapping "chair".
- I used a local model instead of a hosted inference API.

---

### 1. What deduplication rule did I use, and where does it fail?
- **Within a photo:** two boxes of the same item are one object if they overlap (IoU ≥ 0.5) or one
  sits ≥ 80% inside the other.
- **Across a room's photos:** quantity = **the most seen in any single photo.** Bedroom 2's bed
  appears in 3 photos and is counted once.

**It breaks when different photos show different objects.** For example, 4 dining chairs photographed
from two sides:

```json
{ "photoId": "A", "detections": [{ "class": "chair", "confidence": 0.9, "bbox": [0, 0, 100, 100] },
                                 { "class": "chair", "confidence": 0.9, "bbox": [200, 0, 300, 100] }] }
{ "photoId": "B", "detections": [{ "class": "chair", "confidence": 0.9, "bbox": [0, 0, 100, 100] },
                                 { "class": "chair", "confidence": 0.9, "bbox": [200, 0, 300, 100] }] }
```

The result is **2 chairs; the truth is 4.** It's a test in `test/dedupe.test.ts`. The worst version: 4
chairs in 4 corners, one photo per corner, gives **1**. Because every photo says "1", nothing gets
flagged, so the error is silent.

**How I'd improve it (not built):**
- **Range flag (cheap):** report max-in-one-photo to sum-across-photos ("chair: 1–4") and ask the
  customer to confirm when the two differ.
- **Appearance matching:** embed each box crop (DINOv2/CLIP; better than ResNet-50, which is trained
  to tell categories apart, not individual objects) and merge crops by cosine similarity. This fixes
  *different-looking* objects. It does **not** fix identical chairs from one set, which look the same,
  and it can double-count one object seen from opposite sides.
- **Position (the real fix):** a video walkthrough or the phone's AR depth gives each object a place
  in the room, which tells identical items apart.

### 2. Threshold 0.5. What happens at 0.9, and at 0.3?
| Threshold | Total | Why |
|---|---|---|
| **0.5** | **5.87 m³** | Every real item scores at least 0.56; false ones score 0.46 or lower (except the armrest) |
| 0.9 | 2.07 m³ (−65%) | Both sofas and the whole study vanish, so we **under-quote** |
| 0.3 | 9.12 m³ (+55%) | Adds a phantom table, the steel cupboard as a "fridge", and a **second bed** (a drying rack 78% inside the bed's box, just under the 80% merge rule), so we **over-quote** |

### 3. What would I want a human to review?
- Every line: low confidence, unusual for the room, or a count that differs between photos.
- Rooms with photos but nothing large detected.
- "Stays with the house" calls: an oven is assumed built in.
- **Items the model can't see:** wardrobes and cabinets should be a question to the customer.

### 4. What's the most awkward case in my fixture?
The **L-shaped sofa is detected as `bed` (0.65)**, while `couch` scores only 0.09. I didn't remap
bed → sofa for living rooms, because that would hide real sofa beds. I kept it (the volumes are
similar) and flagged it as *unusual for a living room* so a person checks it. It appears in 2 photos
and is counted once.
