import { describe, expect, it } from "vitest";
import { countAcrossPhotos, isSameObject, mergeWithinPhoto } from "../src/dedupe.js";
import type { BBox, Candidate, InventoryItem } from "../src/types.js";

const cand = (photoId: string, item: InventoryItem, bbox: BBox, confidence = 0.8): Candidate => ({
  photoId, item, bbox, confidence,
});

describe("isSameObject", () => {
  it("heavily overlapping boxes are one object", () => {
    expect(isSameObject([0, 0, 100, 100], [10, 10, 110, 110])).toBe(true); // IoU ~0.68
  });
  it("a box nested inside a bigger one is one object (part of an L-sofa, say)", () => {
    expect(isSameObject([0, 0, 400, 200], [0, 0, 120, 190])).toBe(true); // IoU low, containment 1.0
  });
  it("side-by-side boxes that just touch are two objects", () => {
    expect(isSameObject([0, 0, 100, 100], [100, 0, 200, 100])).toBe(false);
  });
  it("slight overlap is still two objects", () => {
    expect(isSameObject([0, 0, 100, 100], [80, 0, 180, 100])).toBe(false); // IoU 0.11
  });
});

describe("mergeWithinPhoto", () => {
  it("keeps the most confident of two duplicate boxes", () => {
    const merged = mergeWithinPhoto([
      cand("p", "sofa", [0, 0, 100, 100], 0.6),
      cand("p", "sofa", [5, 5, 100, 100], 0.9),
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.confidence).toBe(0.9);
  });
  it("never merges different items, even when they overlap (chair in front of a sofa)", () => {
    const merged = mergeWithinPhoto([cand("p", "sofa", [0, 0, 100, 100]), cand("p", "chair", [0, 0, 100, 100])]);
    expect(merged).toHaveLength(2);
  });
  it("keeps separate chairs around a table", () => {
    const chairs = [0, 150, 300, 450].map((x) => cand("p", "chair", [x, 0, x + 100, 100]));
    expect(mergeWithinPhoto(chairs)).toHaveLength(4);
  });
});

describe("countAcrossPhotos (max per photo)", () => {
  it("the same sofa in three photos counts once", () => {
    const [sofa] = countAcrossPhotos([
      [cand("a", "sofa", [0, 0, 1, 1])],
      [cand("b", "sofa", [0, 0, 1, 1])],
      [cand("c", "sofa", [0, 0, 1, 1])],
    ]);
    expect(sofa?.quantity).toBe(1);
    expect(Object.keys(sofa?.countsPerPhoto ?? {})).toEqual(["a", "b", "c"]);
  });
  it("6 chairs in a wide shot and 2 in a close-up gives 6", () => {
    const wide = Array.from({ length: 6 }, (_, i) => cand("wide", "chair", [i * 200, 0, i * 200 + 100, 100]));
    const close = [cand("close", "chair", [0, 0, 100, 100]), cand("close", "chair", [300, 0, 400, 100])];
    expect(countAcrossPhotos([wide, close])[0]?.quantity).toBe(6);
  });
  it("KNOWN FAILURE: different chairs in different photos are under-counted", () => {
    // Truth: 2 chairs on the left (photo A) + 2 other chairs on the right (photo B) = 4.
    const left = [cand("A", "chair", [0, 0, 100, 100]), cand("A", "chair", [200, 0, 300, 100])];
    const right = [cand("B", "chair", [0, 0, 100, 100]), cand("B", "chair", [200, 0, 300, 100])];
    expect(countAcrossPhotos([left, right])[0]?.quantity).toBe(2); // documented in NOTES.md
  });
  it("an empty room produces no items", () => {
    expect(countAcrossPhotos([[], []])).toEqual([]);
  });
});
