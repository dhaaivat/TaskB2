import { readFileSync } from "node:fs";
import type { DetectionFixture, PhotoManifest, VolumeTable } from "./types.js";

/**
 * JSON is untyped at runtime, so we check the shape at the boundary and fail loudly with a
 * message that says what is wrong, instead of producing a quietly wrong quote later.
 */
export class InputError extends Error {}

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new InputError(message);
}

export function validate(fixture: DetectionFixture, manifest: PhotoManifest): void {
  const roomIds = new Set(manifest.rooms.map((r) => r.roomId));
  const fixturePhotos = new Set(fixture.photos.map((p) => p.photoId));

  for (const p of manifest.photos) {
    check(roomIds.has(p.roomId), `photo ${p.photoId} is assigned to unknown room "${p.roomId}"`);
    check(fixturePhotos.has(p.photoId), `photo ${p.photoId} is in the manifest but has no detections in the fixture`);
  }
  for (const photo of fixture.photos) {
    for (const d of photo.detections) {
      check(typeof d.class === "string", `${photo.photoId}: detection without a class`);
      check(d.confidence >= 0 && d.confidence <= 1, `${photo.photoId}: confidence ${d.confidence} outside 0..1`);
      check(Array.isArray(d.bbox) && d.bbox.length === 4, `${photo.photoId}: bbox must be [x1, y1, x2, y2]`);
    }
  }
}

export function loadInputs(dir: string) {
  const fixture = readJson(`${dir}/detections.json`) as DetectionFixture;
  const manifest = readJson(`${dir}/photos.json`) as PhotoManifest;
  const volumes = (readJson(`${dir}/volumes.json`) as { items: VolumeTable }).items;
  validate(fixture, manifest);
  return { fixture, manifest, volumes };
}
