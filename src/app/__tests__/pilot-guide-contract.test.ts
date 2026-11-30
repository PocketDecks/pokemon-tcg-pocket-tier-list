import { describe, expect, it } from "vitest";
import {
  isPublished,
  validGuideRecord,
  validSubstitution,
  type PilotGuideRecord,
  type Substitution,
} from "../pilot-guide-contract";

const legalSub: Substitution = {
  addCardId: "b1-151",
  addCount: 1,
  removeCardId: "b3-147",
  removeCount: 1,
  resultingTotal: 20,
  maxCopies: 2,
  source: "official deck-building guide",
};

const record = (overrides: Partial<PilotGuideRecord> = {}): PilotGuideRecord => ({
  deckId: "hoopa-ex-b4-103&mega-absol-ex-b1-151",
  locale: "en",
  approved: true,
  reviewer: "project owner",
  gamePlan: [{ text: "Frogadier moves Water Energy from deck to hand", source: "gameplay v5.5.2" }],
  substitutions: [legalSub],
  ...overrides,
});

describe("pilot guide contract", () => {
  it("accepts a 20-card substitution with at most two copies", () => {
    expect(validSubstitution(legalSub)).toBe(true);
  });

  it.each([19, 21])("rejects a substitution whose total is %i", (total) => {
    expect(validSubstitution({ ...legalSub, resultingTotal: total })).toBe(false);
  });

  it("rejects a substitution exceeding two copies", () => {
    expect(validSubstitution({ ...legalSub, maxCopies: 3 })).toBe(false);
  });

  it("rejects a substitution without a source", () => {
    expect(validSubstitution({ ...legalSub, source: "  " })).toBe(false);
  });

  it("rejects game-plan text without a citation", () => {
    expect(validGuideRecord(record({ gamePlan: [{ text: "lead with Greninja", source: "  " }] }))).toBe(false);
  });

  it("rejects an approved record without a named reviewer", () => {
    expect(validGuideRecord(record({ reviewer: "  " }))).toBe(false);
  });

  it("keeps an unsigned draft unpublished", () => {
    expect(isPublished(record({ approved: false }))).toBe(false);
  });

  it("publishes only an approved, valid record", () => {
    expect(isPublished(record())).toBe(true);
  });

  it("never publishes an invalid record even if approved", () => {
    expect(isPublished(record({ substitutions: [{ ...legalSub, maxCopies: 3 }] }))).toBe(false);
  });
});
