// Published pilot guides: the owner-approved Mega Charizard Y ex / Entei
// write-up, served through the pilot-guide store on the deck page. Approval
// identity is the owner handle from the editorial review chat; the snapshot
// window and data version match the reviewed capture.

import type {
  PilotGuideArticle,
  PilotGuideBlock,
  PilotGuideRecord,
  PilotGuideSegment,
} from "../app/pilot-guide-contract";
import guideData from "./mega-charizard-y-guide.json";

const isSegment = (value: unknown): value is PilotGuideSegment =>
  typeof value === "object" &&
  value !== null &&
  "text" in value &&
  typeof value.text === "string" &&
  (!("href" in value) || value.href === undefined || typeof value.href === "string") &&
  (!("external" in value) || value.external === undefined || typeof value.external === "boolean");

const isSegmentList = (value: unknown): value is readonly PilotGuideSegment[] =>
  Array.isArray(value) && value.every(isSegment);

const isBlock = (value: unknown): value is PilotGuideBlock => {
  if (typeof value !== "object" || value === null || !("kind" in value)) return false;
  switch (value.kind) {
    case "h2":
    case "h3":
      return (
        "text" in value &&
        typeof value.text === "string" &&
        (!("segments" in value) || value.segments === undefined || isSegmentList(value.segments))
      );
    case "p":
    case "scenario":
      return "segments" in value && isSegmentList(value.segments);
    case "ul":
      return "items" in value && Array.isArray(value.items) && value.items.every(isSegmentList);
    case "table":
      return (
        "head" in value &&
        Array.isArray(value.head) &&
        value.head.every(isSegmentList) &&
        "rows" in value &&
        Array.isArray(value.rows) &&
        value.rows.every((row) => Array.isArray(row) && row.every(isSegmentList))
      );
    default:
      return false;
  }
};

const isPilotGuideArticle = (value: unknown): value is PilotGuideArticle => {
  if (typeof value !== "object" || value === null) return false;
  if (!("title" in value) || typeof value.title !== "string") return false;
  if ("titleSegments" in value && value.titleSegments !== undefined && !isSegmentList(value.titleSegments)) return false;
  if (
    "citations" in value &&
    value.citations !== undefined &&
    (!Array.isArray(value.citations) || !value.citations.every((citation) => typeof citation === "string"))
  ) return false;
  return "blocks" in value && Array.isArray(value.blocks) && value.blocks.every(isBlock);
};

const article = (() => {
  if (!isPilotGuideArticle(guideData)) throw new Error("Pilot guide article has an invalid shape");
  return guideData;
})();

interface PublishedPilotGuides {
  [key: string]: PilotGuideRecord;
}

export const publishedPilotGuides: PublishedPilotGuides = {
  "mega-charizard-y-ex-b1a-014&charizard-c1-018::en": {
    deckId: "mega-charizard-y-ex-b1a-014&charizard-c1-018",
    locale: "en",
    approved: true,
    reviewer: "drearyDusk",
    reviewedAt: "2026-12-01",
    window: "20d",
    dataVersion: "bed50f687105a416",
    gamePlan: [],
    substitutions: [],
    matchupNotes: [],
    article,
  },
};
