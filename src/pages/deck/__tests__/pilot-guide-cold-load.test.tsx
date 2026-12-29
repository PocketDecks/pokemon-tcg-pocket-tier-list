/**
 * The unlisted-deck guard exists to avoid the article import, so the check has
 * to observe the import itself. The sibling file imports the content module at
 * module scope, which makes "nothing rendered" true whether or not the guard
 * exists; here the module is mocked with a counting factory and never imported
 * by the test, so the count is the evidence.
 */

import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const content = vi.hoisted(() => ({ imports: 0 }));

vi.mock("../../../content/pilot-guides", () => {
  content.imports += 1;
  return { publishedPilotGuides: {} };
});

import { publishedGuideEntries } from "../../../content/pilot-guide-manifest";
import { usePublishedGuideRecord } from "../../../app/pilot-guide-store";

const UNLISTED = "hoopa-ex-b4-103&mega-absol-ex-b1-151";

const Probe = ({ deckId, locale }: { deckId: string; locale: string }) => {
  const record = usePublishedGuideRecord(deckId, locale);
  return <span data-testid="probe">{record ? "loaded" : "none"}</span>;
};

const settle = async (): Promise<void> => {
  // effects, the dynamic import's microtasks and one macrotask: a guard that
  // runs after the import still has time to show itself here
  await act(async () => {
    await new Promise((resolve) => { setTimeout(resolve, 50); });
  });
};

afterEach(() => {
  cleanup();
});

describe("the unlisted key never imports the article module", () => {
  it("keeps the content chunk cold for a deck the manifest does not list", async () => {
    expect(publishedGuideEntries.some((entry) => entry.deckId === UNLISTED)).toBe(false);
    render(<Probe deckId={UNLISTED} locale="en" />);
    await settle();
    expect(document.querySelector('[data-testid="probe"]')?.textContent).toBe("none");
    expect(content.imports).toBe(0);
  });

  it("imports it once for a listed deck", async () => {
    const listed = publishedGuideEntries.find((entry) => entry.approved);
    expect(listed).toBeTruthy();
    if (!listed) throw new Error("missing approved guide");
    render(<Probe deckId={listed.deckId} locale={listed.locale} />);
    await settle();
    expect(content.imports).toBe(1);
  });
});
