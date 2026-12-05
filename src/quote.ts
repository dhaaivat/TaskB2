import { CLASS_MAP, CONFIDENCE_THRESHOLD, NEAR_THRESHOLD_MARGIN, UNUSUAL_IN_ROOM } from "./config.js";
import { countAcrossPhotos, mergeWithinPhoto, type ItemCount } from "./dedupe.js";
import type {
  Candidate, DetectionFixture, InventoryLine, PhotoManifest, Quote, Room, RoomInventory, VolumeTable,
} from "./types.js";

export interface QuoteOptions {
  confidenceThreshold?: number;
}

/** Volumes are summed in whole litres so 0.1 + 0.2 is exactly 0.3, then shown as m³. */
const toLitres = (m3: number) => Math.round(m3 * 1000);
const toM3 = (litres: number) => litres / 1000;

/**
 * The whole pipeline, in order:
 *   1. drop detections below the confidence threshold
 *   2. map model classes to our inventory (move / stays with house / ignore)
 *   3. merge duplicate boxes within each photo
 *   4. count each item across a room's photos (max per photo)
 *   5. look up volumes; a missing volume is null, never 0
 *   6. flag lines a person should check
 */
export function buildQuote(
  fixture: DetectionFixture,
  manifest: PhotoManifest,
  volumes: VolumeTable,
  options: QuoteOptions = {},
): Quote {
  const threshold = options.confidenceThreshold ?? CONFIDENCE_THRESHOLD;
  const dropped: Quote["dropped"] = { belowThreshold: 0, ignored: {}, unmappedClasses: {} };
  const bump = (bucket: Record<string, number>, key: string) => (bucket[key] = (bucket[key] ?? 0) + 1);

  const rooms = manifest.rooms.map((room): RoomInventory => {
    const photoIds = manifest.photos.filter((p) => p.roomId === room.roomId).map((p) => p.photoId);
    const photos = fixture.photos.filter((p) => photoIds.includes(p.photoId));
    const staysWithHouse: RoomInventory["staysWithHouse"] = [];

    const perPhoto = photos.map((photo) => {
      const candidates: Candidate[] = [];
      for (const d of photo.detections) {
        if (d.confidence < threshold) { dropped.belowThreshold++; continue; }   // 1
        const decision = CLASS_MAP[d.class];                                       // 2
        if (!decision) { bump(dropped.unmappedClasses, d.class); continue; }
        if (decision.kind === "ignore") { bump(dropped.ignored, d.class); continue; }
        if (decision.kind === "stays") {
          staysWithHouse.push({ modelClass: d.class, why: decision.why, photoId: photo.photoId });
          continue;
        }
        candidates.push({ photoId: photo.photoId, item: decision.item, confidence: d.confidence, bbox: d.bbox });
      }
      return mergeWithinPhoto(candidates);                                          // 3
    });

    const lines = countAcrossPhotos(perPhoto)                                       // 4
      .map((count) => toLine(count, room, volumes, threshold))                      // 5, 6
      .sort((a, b) => (b.lineM3 ?? 0) - (a.lineM3 ?? 0));

    return { roomId: room.roomId, name: room.name, photoCount: photos.length, lines, staysWithHouse };
  });

  const allLines = rooms.flatMap((r) => r.lines);
  const knownLitres = allLines.reduce((sum, l) => sum + (l.lineM3 === null ? 0 : toLitres(l.lineM3)), 0);

  return {
    propertyId: manifest.propertyId,
    confidenceThreshold: threshold,
    rooms,
    totalKnownM3: toM3(knownLitres),
    linesWithoutVolume: allLines.filter((l) => l.lineM3 === null).length,
    dropped,
  };
}

function toLine(count: ItemCount, room: Room, volumes: VolumeTable, threshold: number): InventoryLine {
  const unitM3 = volumes[count.item]?.m3 ?? null;
  const review: string[] = [];

  if (unitM3 === null) review.push("no volume estimate for this item");
  if (count.bestConfidence < threshold + NEAR_THRESHOLD_MARGIN) {
    review.push(`low confidence (${count.bestConfidence.toFixed(2)})`);
  }
  if (UNUSUAL_IN_ROOM[count.item]?.includes(room.type)) review.push(`unusual for a room of type "${room.type}"`);
  const seen = Object.values(count.countsPerPhoto);
  if (new Set(seen).size > 1) {
    review.push(`count differs between photos (${Math.min(...seen)}-${Math.max(...seen)}); max used`);
  }

  return {
    item: count.item,
    quantity: count.quantity,
    unitM3,
    lineM3: unitM3 === null ? null : toM3(toLitres(unitM3) * count.quantity),
    seenIn: Object.keys(count.countsPerPhoto),
    bestConfidence: count.bestConfidence,
    review,
  };
}
