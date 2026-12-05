// ---- Input: what the detector and the photo manifest give us ------------------------------

/** Pixel box: [x1, y1, x2, y2]. */
export type BBox = readonly [number, number, number, number];

export interface RawDetection {
  class: string; // model's own class name, e.g. "couch", "dining table"
  confidence: number; // 0..1
  bbox: BBox;
}

export interface RawPhoto {
  photoId: string;
  width: number;
  height: number;
  detections: RawDetection[];
}

export interface DetectionFixture {
  model: string;
  photos: RawPhoto[];
}

export type RoomType = "living" | "bedroom" | "kitchen" | "dining" | "bathroom" | "other";

export interface Room {
  roomId: string;
  name: string;
  type: RoomType;
}

export interface PhotoManifest {
  propertyId: string;
  rooms: Room[];
  photos: { photoId: string; roomId: string }[];
}

// ---- Our vocabulary ------------------------------------------------------------------------

/** Things a mover loads into the truck. */
export type InventoryItem =
  | "sofa" | "armchair" | "bed" | "chair" | "table" | "tv"
  | "refrigerator" | "bench" | "bicycle" | "wardrobe" | "cabinet";

/** What we do with one model class. Every class the model can emit must land in one of these. */
export type ClassDecision =
  | { kind: "move"; item: InventoryItem }
  | { kind: "stays"; why: string } // fixed to the house: detected, shown, never charged
  | { kind: "ignore"; why: "small_item" | "not_furniture" };

export interface VolumeEntry {
  m3: number;
  dims: string;
  source?: string;
  note?: string;
}

/** Partial on purpose: an item without an entry must surface as "unknown", never as 0. */
export type VolumeTable = Partial<Record<InventoryItem, VolumeEntry>>;

// ---- Output: the quotable inventory --------------------------------------------------------

export interface InventoryLine {
  item: InventoryItem;
  quantity: number;
  unitM3: number | null; // null = no volume estimate
  lineM3: number | null;
  seenIn: string[]; // photo ids
  bestConfidence: number;
  review: string[]; // reasons a person should look at this line; empty = confident
}

export interface RoomInventory {
  roomId: string;
  name: string;
  photoCount: number;
  lines: InventoryLine[];
  staysWithHouse: { modelClass: string; why: string; photoId: string }[];
}

export interface Quote {
  propertyId: string;
  confidenceThreshold: number;
  rooms: RoomInventory[];
  totalKnownM3: number; // sum of lines that have a volume
  linesWithoutVolume: number; // >0 means the total is a lower bound
  dropped: {
    belowThreshold: number;
    ignored: Record<string, number>; // model class -> count
    unmappedClasses: Record<string, number>; // classes we have no rule for (should be empty)
  };
}

/** One detection after filtering + mapping, before dedup. */
export interface Candidate {
  photoId: string;
  item: InventoryItem;
  confidence: number;
  bbox: BBox;
}
