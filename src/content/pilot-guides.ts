// Published pilot guides: the owner-approved Mega Charizard Y ex / Entei
// write-up, served through the pilot-guide store on the deck page. Approval
// identity is the owner handle from the editorial review chat; the snapshot
// window and data version match the reviewed capture.

import type { PilotGuideArticle, PilotGuideRecord } from "../app/pilot-guide-contract";
import guideData from "./mega-charizard-y-guide.json";

const article = guideData as PilotGuideArticle;

interface PublishedPilotGuides {
  [recordKey: string]: PilotGuideRecord;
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
