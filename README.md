# B2 — From detections to a quote

Turns raw furniture detections from room photos into an itemised moving inventory with a total in m³.
Decisions, limits and answers to the brief's questions are in [NOTES.md](NOTES.md).

```bash
npm install
npm run quote                      # inventory at the default threshold (0.5)
npm run quote -- --threshold 0.3   # see how the quote moves
npm run quote -- --json            # machine-readable
npm test                           # unit tests
npm run typecheck
```

| Path | What |
|---|---|
| `fixtures/detections.json` | Raw YOLOv8-L (COCO) output for 8 photos of 3 rooms, unfiltered down to 0.05 |
| `fixtures/photos.json` | Which photo belongs to which room |
| `fixtures/volumes.json` | m³ per inventory item, with the dimensions each figure comes from |
| `scripts/run_detector.py` | Regenerates the fixture from the photos (`pip install ultralytics pillow`) |
| `src/config.ts` | Threshold, class mapping (every COCO class decided explicitly), room sanity rules |
| `src/quote.ts` | The pipeline |
| `src/dedupe.ts` | Merging duplicate boxes within a photo, counting across a room's photos |
| `src/load.ts` | Input validation at the JSON boundary |
| `test/` | Unit tests, including cases the fixture doesn't contain |

The room photos themselves are not committed; only the model's output is.
