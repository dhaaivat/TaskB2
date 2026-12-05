/**
 * usage: npm run quote [-- --threshold 0.3] [-- --json]
 * Prints the inventory for the fixture in ./fixtures.
 */
import { fileURLToPath } from "node:url";
import { loadInputs } from "./load.js";
import { buildQuote } from "./quote.js";
import type { Quote } from "./types.js";

const args = process.argv.slice(2);
const thresholdArg = args.indexOf("--threshold");
const confidenceThreshold = thresholdArg >= 0 ? Number(args[thresholdArg + 1]) : undefined;
if (confidenceThreshold !== undefined && !(confidenceThreshold >= 0 && confidenceThreshold <= 1)) {
  console.error("--threshold must be a number between 0 and 1");
  process.exit(1);
}

const { fixture, manifest, volumes } = loadInputs(fileURLToPath(new URL("../fixtures", import.meta.url)));
const quote = buildQuote(fixture, manifest, volumes, { confidenceThreshold });

if (args.includes("--json")) {
  console.log(JSON.stringify(quote, null, 2));
} else {
  print(quote);
}

function print(q: Quote) {
  const m3 = (v: number | null) => (v === null ? "  unknown" : `${v.toFixed(2).padStart(6)} m³`);
  console.log(`Property ${q.propertyId}  (confidence threshold ${q.confidenceThreshold})\n`);

  for (const room of q.rooms) {
    console.log(`${room.name}  (${room.photoCount} photos)`);
    if (room.lines.length === 0) console.log("  nothing detected to move");
    for (const l of room.lines) {
      const flag = l.review.length ? `  ⚠ ${l.review.join("; ")}` : "";
      console.log(`  ${String(l.quantity).padStart(2)} × ${l.item.padEnd(13)} ${m3(l.lineM3)}${flag}`);
    }
    for (const s of room.staysWithHouse) console.log(`     ${s.modelClass}: stays with the house (${s.why})`);
    console.log();
  }

  const lowerBound = q.linesWithoutVolume > 0 ? ` + ${q.linesWithoutVolume} item(s) with unknown volume` : "";
  console.log(`TOTAL  ${q.totalKnownM3.toFixed(2)} m³${lowerBound}`);
  const ignored = Object.values(q.dropped.ignored).reduce((a, b) => a + b, 0);
  console.log(`dropped: ${q.dropped.belowThreshold} below threshold, ${ignored} small items / not furniture`);
  const unmapped = Object.keys(q.dropped.unmappedClasses);
  if (unmapped.length) console.log(`⚠ classes with no mapping rule (not counted): ${unmapped.join(", ")}`);
}
