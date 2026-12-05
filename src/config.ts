import type { ClassDecision, InventoryItem, RoomType } from "./types.js";

/**
 * Detections below this are dropped. 0.5 because in our fixture it sits in a natural gap for the
 * classes we charge for: every real piece of furniture scored >= 0.56, and false furniture detections
 * scored <= 0.46 (a steel cupboard called "refrigerator"), except one armrest-as-chair at 0.80 that no
 * threshold removes. See NOTES.md.
 */
export const CONFIDENCE_THRESHOLD = 0.5;

/** Lines whose best detection is within this margin above the threshold are flagged for review. */
export const NEAR_THRESHOLD_MARGIN = 0.15;

/** Two boxes of the same item in ONE photo are the same object if they overlap this much. */
export const SAME_OBJECT_IOU = 0.5;
/** ...or if the smaller box lies at least this much inside the bigger one (nested duplicates). */
export const SAME_OBJECT_CONTAINMENT = 0.8;

const move = (item: InventoryItem): ClassDecision => ({ kind: "move", item });
const stays = (why: string): ClassDecision => ({ kind: "stays", why });
const small: ClassDecision = { kind: "ignore", why: "small_item" };
const notFurniture: ClassDecision = { kind: "ignore", why: "not_furniture" };

/**
 * Every COCO class, decided explicitly. Small items are not ignored because they don't move -
 * they do - but because they go in boxes, which are estimated per room, not per detection.
 */
export const CLASS_MAP: Record<string, ClassDecision> = {
  // furniture and large items we charge for
  couch: move("sofa"),
  chair: move("chair"),
  bed: move("bed"),
  "dining table": move("table"),
  tv: move("tv"),
  refrigerator: move("refrigerator"),
  bench: move("bench"),
  bicycle: move("bicycle"),

  // detected, but part of the house
  toilet: stays("plumbed in"),
  sink: stays("plumbed in"),
  oven: stays("usually built in; a freestanding cooker would need adding by hand"),

  // packed into boxes
  ...Object.fromEntries([
    "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee", "skis", "snowboard", "sports ball",
    "kite", "baseball bat", "baseball glove", "skateboard", "surfboard", "tennis racket",
    "bottle", "wine glass", "cup", "fork", "knife", "spoon", "bowl", "laptop", "mouse", "remote",
    "keyboard", "cell phone", "microwave", "toaster", "book", "clock", "vase", "scissors", "teddy bear",
    "hair drier", "toothbrush", "potted plant",
  ].map((c) => [c, small])),

  // not household contents at all
  ...Object.fromEntries([
    "person", "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra", "giraffe",
    "car", "motorcycle", "airplane", "bus", "train", "truck", "boat", "traffic light", "fire hydrant",
    "stop sign", "parking meter", "banana", "apple", "sandwich", "orange", "broccoli", "carrot",
    "hot dog", "pizza", "donut", "cake",
  ].map((c) => [c, notFurniture])),
};

/** Items that are suspicious in a room of this type: kept, but flagged for a person. */
export const UNUSUAL_IN_ROOM: Partial<Record<InventoryItem, RoomType[]>> = {
  bed: ["living", "kitchen", "dining", "bathroom"],
  refrigerator: ["bedroom", "bathroom"],
  sofa: ["bathroom"],
  tv: ["bathroom"],
};
