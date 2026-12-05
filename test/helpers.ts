import type { BBox, DetectionFixture, PhotoManifest, RawDetection, RoomType, VolumeTable } from "../src/types.js";

/** Tiny builders so each test states only what matters to it. */
export const det = (cls: string, confidence: number, bbox: BBox = [0, 0, 100, 100]): RawDetection => ({
  class: cls, confidence, bbox,
});

/** rooms: { roomId: { type, photos: { photoId: detections[] } } } */
export function scene(rooms: Record<string, { type?: RoomType; photos: Record<string, RawDetection[]> }>) {
  const fixture: DetectionFixture = { model: "test", photos: [] };
  const manifest: PhotoManifest = { propertyId: "test", rooms: [], photos: [] };
  for (const [roomId, room] of Object.entries(rooms)) {
    manifest.rooms.push({ roomId, name: roomId, type: room.type ?? "living" });
    for (const [photoId, detections] of Object.entries(room.photos)) {
      manifest.photos.push({ photoId, roomId });
      fixture.photos.push({ photoId, width: 1000, height: 1000, detections });
    }
  }
  return { fixture, manifest };
}

export const VOLUMES: VolumeTable = {
  sofa: { m3: 1.5, dims: "" },
  chair: { m3: 0.25, dims: "" },
  bed: { m3: 1.5, dims: "" },
  tv: { m3: 0.1, dims: "" },
  table: { m3: 0.2, dims: "" },
  refrigerator: { m3: 0.7, dims: "" },
};
