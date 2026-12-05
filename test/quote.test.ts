import { describe, expect, it } from "vitest";
import { InputError, validate } from "../src/load.js";
import { buildQuote } from "../src/quote.js";
import { det, scene, VOLUMES } from "./helpers.js";

const quoteOf = (s: ReturnType<typeof scene>, threshold = 0.5, volumes = VOLUMES) =>
  buildQuote(s.fixture, s.manifest, volumes, { confidenceThreshold: threshold });

describe("confidence filter", () => {
  it("drops detections below the threshold and keeps one exactly at it", () => {
    const q = quoteOf(scene({ r: { photos: { p: [det("couch", 0.49), det("tv", 0.5, [500, 0, 600, 100])] } } }));
    expect(q.rooms[0]?.lines.map((l) => l.item)).toEqual(["tv"]);
    expect(q.dropped.belowThreshold).toBe(1);
  });
  it("flags lines that only just passed", () => {
    const q = quoteOf(scene({ r: { photos: { p: [det("couch", 0.55)] } } }));
    expect(q.rooms[0]?.lines[0]?.review.join()).toMatch(/low confidence/);
  });
  it("a room where everything is below the threshold is empty, total 0", () => {
    const q = quoteOf(scene({ r: { photos: { p: [det("couch", 0.2), det("chair", 0.1)] } } }));
    expect(q.rooms[0]?.lines).toEqual([]);
    expect(q.totalKnownM3).toBe(0);
  });
});

describe("class mapping", () => {
  it("maps model classes to our items (couch -> sofa, dining table -> table)", () => {
    const q = quoteOf(scene({ r: { photos: { p: [det("couch", 0.9), det("dining table", 0.9, [500, 0, 600, 100])] } } }));
    expect(q.rooms[0]?.lines.map((l) => l.item).sort()).toEqual(["sofa", "table"]);
  });
  it("small items and non-furniture are dropped and counted, not charged", () => {
    const q = quoteOf(scene({ r: { photos: { p: [det("laptop", 0.95), det("person", 0.99), det("banana", 0.9)] } } }));
    expect(q.rooms[0]?.lines).toEqual([]);
    expect(q.dropped.ignored).toEqual({ laptop: 1, person: 1, banana: 1 });
  });
  it("fixtures that stay with the house are listed but add no volume", () => {
    const q = quoteOf(scene({ bath: { type: "bathroom", photos: { p: [det("toilet", 0.9), det("sink", 0.9)] } } }));
    expect(q.rooms[0]?.staysWithHouse.map((s) => s.modelClass)).toEqual(["toilet", "sink"]);
    expect(q.totalKnownM3).toBe(0);
  });
  it("an unknown class from a new model version is reported, not crashed on or counted", () => {
    const q = quoteOf(scene({ r: { photos: { p: [det("hoverboard", 0.9)] } } }));
    expect(q.dropped.unmappedClasses).toEqual({ hoverboard: 1 });
    expect(q.rooms[0]?.lines).toEqual([]);
  });
});

describe("volumes and totals", () => {
  it("multiplies quantity by unit volume and sums rooms", () => {
    const s = scene({
      living: { photos: { a: [det("couch", 0.9), det("chair", 0.9, [500, 0, 600, 100]), det("chair", 0.9, [700, 0, 800, 100])] } },
      bedroom: { type: "bedroom", photos: { b: [det("bed", 0.9)] } },
    });
    expect(quoteOf(s).totalKnownM3).toBe(1.5 + 0.5 + 1.5);
  });
  it("a missing volume entry is null and flagged, never 0, and the total says it is partial", () => {
    const { sofa: _dropped, ...withoutSofa } = VOLUMES;
    const q = quoteOf(scene({ r: { photos: { p: [det("couch", 0.9), det("tv", 0.9, [500, 0, 600, 100])] } } }), 0.5, withoutSofa);
    const sofa = q.rooms[0]?.lines.find((l) => l.item === "sofa");
    expect(sofa?.lineM3).toBeNull();
    expect(sofa?.review).toContain("no volume estimate for this item");
    expect(q.totalKnownM3).toBe(0.1);
    expect(q.linesWithoutVolume).toBe(1);
    expect(Number.isNaN(q.totalKnownM3)).toBe(false);
  });
  it("totals have no floating-point noise (0.1 + 0.2 = 0.3)", () => {
    const s = scene({ r: { photos: { p: [det("tv", 0.9), det("dining table", 0.9, [500, 0, 600, 100])] } } });
    expect(0.1 + 0.2).not.toBe(0.3); // the trap
    expect(quoteOf(s).totalKnownM3).toBe(0.3); // VOLUMES has tv 0.1, table 0.2
  });
});

describe("deduplication end to end", () => {
  it("the same sofa photographed from three angles is counted once", () => {
    const q = quoteOf(scene({ r: { photos: { a: [det("couch", 0.9)], b: [det("couch", 0.8)], c: [det("couch", 0.7)] } } }));
    expect(q.rooms[0]?.lines[0]).toMatchObject({ item: "sofa", quantity: 1, seenIn: ["a", "b", "c"] });
  });
  it("one sofa detected twice in the same photo (nested boxes) is counted once", () => {
    const q = quoteOf(scene({ r: { photos: { a: [det("couch", 0.9, [0, 0, 400, 200]), det("couch", 0.6, [0, 0, 150, 190])] } } }));
    expect(q.rooms[0]?.lines[0]?.quantity).toBe(1);
  });
  it("never deduplicates across rooms: a chair in each room is two chairs", () => {
    const q = quoteOf(scene({ a: { photos: { p1: [det("chair", 0.9)] } }, b: { photos: { p2: [det("chair", 0.9)] } } }));
    expect(q.rooms.map((r) => r.lines[0]?.quantity)).toEqual([1, 1]);
    expect(q.totalKnownM3).toBe(0.5);
  });
  it("flags a count that differs between photos of the same room", () => {
    const q = quoteOf(scene({ r: { photos: { a: [det("chair", 0.9)], b: [det("chair", 0.9), det("chair", 0.9, [500, 0, 600, 100])] } } }));
    expect(q.rooms[0]?.lines[0]?.quantity).toBe(2);
    expect(q.rooms[0]?.lines[0]?.review.join()).toMatch(/count differs between photos \(1-2\)/);
  });
});

describe("room sanity check", () => {
  it("a bed in a living room is kept but flagged (in our fixture it is really an L-sofa)", () => {
    const q = quoteOf(scene({ r: { type: "living", photos: { p: [det("bed", 0.9)] } } }));
    expect(q.rooms[0]?.lines[0]?.review.join()).toMatch(/unusual/);
  });
});

describe("input validation", () => {
  it("rejects a manifest photo with no detections in the fixture", () => {
    const s = scene({ r: { photos: { p: [] } } });
    s.manifest.photos.push({ photoId: "ghost", roomId: "r" });
    expect(() => validate(s.fixture, s.manifest)).toThrow(InputError);
  });
  it("rejects a confidence outside 0..1", () => {
    const s = scene({ r: { photos: { p: [det("couch", 1.7)] } } });
    expect(() => validate(s.fixture, s.manifest)).toThrow(/outside 0..1/);
  });
});
