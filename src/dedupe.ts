import { SAME_OBJECT_CONTAINMENT, SAME_OBJECT_IOU } from "./config.js";
import type { BBox, Candidate, InventoryItem } from "./types.js";

const area = ([x1, y1, x2, y2]: BBox) => Math.max(0, x2 - x1) * Math.max(0, y2 - y1);

function intersection(a: BBox, b: BBox): number {
  return area([Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])]);
}

/** Same object detected twice in one photo: boxes overlap a lot, or one sits inside the other. */
export function isSameObject(a: BBox, b: BBox): boolean {
  const inter = intersection(a, b);
  if (inter === 0) return false;
  const iou = inter / (area(a) + area(b) - inter);
  const containment = inter / Math.min(area(a), area(b));
  return iou >= SAME_OBJECT_IOU || containment >= SAME_OBJECT_CONTAINMENT;
}

/**
 * Rule 1, within ONE photo: merge duplicate boxes of the same item, keeping the most confident.
 * Different items never merge (a chair in front of a sofa is two objects).
 */
export function mergeWithinPhoto(candidates: Candidate[]): Candidate[] {
  const kept: Candidate[] = [];
  for (const c of [...candidates].sort((a, b) => b.confidence - a.confidence)) {
    const duplicate = kept.some((k) => k.item === c.item && isSameObject(k.bbox, c.bbox));
    if (!duplicate) kept.push(c);
  }
  return kept;
}

export interface ItemCount {
  item: InventoryItem;
  quantity: number;
  countsPerPhoto: Record<string, number>; // only photos where the item was seen
  bestConfidence: number;
}

/**
 * Rule 2, across the photos of ONE room: an item's quantity is the MOST seen in any single photo.
 *
 * Photos of one room usually overlap, and without camera positions we cannot match a box in one
 * photo to a box in another. Taking the max assumes every object is fully visible in at least one
 * photo together with all its siblings. It never double counts, but it UNDER-counts when different
 * photos show different instances (2 chairs on the left in photo A, 2 others on the right in B
 * gives 2, truth 4). That failure is tested and documented in NOTES.md.
 */
export function countAcrossPhotos(perPhoto: Candidate[][]): ItemCount[] {
  const counts = new Map<InventoryItem, ItemCount>();
  for (const photo of perPhoto) {
    for (const c of photo) {
      const entry = counts.get(c.item) ?? { item: c.item, quantity: 0, countsPerPhoto: {}, bestConfidence: 0 };
      entry.countsPerPhoto[c.photoId] = (entry.countsPerPhoto[c.photoId] ?? 0) + 1;
      entry.bestConfidence = Math.max(entry.bestConfidence, c.confidence);
      counts.set(c.item, entry);
    }
  }
  for (const entry of counts.values()) {
    entry.quantity = Math.max(...Object.values(entry.countsPerPhoto));
  }
  return [...counts.values()];
}
