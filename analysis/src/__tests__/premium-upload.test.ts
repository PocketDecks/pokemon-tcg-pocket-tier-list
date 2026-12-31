import { describe, expect, it } from "vitest";

import {
  PREMIUM_ARTEFACT_NAMES,
  premiumVersion,
  sha256Hex,
} from "../utils/premium-artefacts";
import { checkPremiumVersion } from "../utils/premium-verify";
import type { PremiumSnapshot } from "../utils/premium-verify";
import { planPremiumUpload } from "../utils/premium-upload";

const files = (): Record<string, string> =>
  Object.fromEntries(PREMIUM_ARTEFACT_NAMES.map((name) => [name, `{"name":"${name}"}`]));

const versions = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    version: `v${index}`,
    createdAt: 1000 + index,
  }));

describe("planPremiumUpload", () => {
  it("plans one document per artefact and a version document that lists every hash", () => {
    const plan = planPremiumUpload({ files: files(), version: "abc", existing: [] });

    expect(plan.artefactWrites).toHaveLength(12);
    const write = plan.artefactWrites.find((entry) => entry.path === "premiumData/abc/artefacts/best-decks-10d");
    expect(write?.data).toEqual({
      payload: '{"name":"best-decks-10d"}',
      sha256: sha256Hex('{"name":"best-decks-10d"}'),
    });
    expect(plan.versionWrite.path).toBe("premiumData/abc");
    expect(Object.keys(plan.versionWrite.data.artefacts).sort()).toEqual(
      [...PREMIUM_ARTEFACT_NAMES].sort()
    );
    expect(plan.versionWrite.data.artefacts["best-decks-10d"]).toBe(
      sha256Hex('{"name":"best-decks-10d"}')
    );
    expect(plan.deleteVersions).toEqual([]);
  });

  it("throws when any payload exceeds the byte limit", () => {
    const big = { ...files(), "matchup-data-all": "x".repeat(901) };

    expect(() =>
      planPremiumUpload({ files: big, version: "abc", existing: [], maxBytes: 900 })
    ).toThrow(/matchup-data-all.*901.*900/);
  });

  it("counts bytes rather than characters", () => {
    const wide = { ...files(), "matchup-data-all": "é".repeat(500) };

    expect(() =>
      planPremiumUpload({ files: wide, version: "abc", existing: [], maxBytes: 900 })
    ).toThrow(/matchup-data-all/);
  });

  it("keeps five versions in total and deletes the oldest beyond that", () => {
    const plan = planPremiumUpload({ files: files(), version: "new", existing: versions(6) });

    expect(plan.deleteVersions).toEqual(["v0", "v1"]);
  });

  it("deletes nothing while there are five or fewer versions including the new one", () => {
    const plan = planPremiumUpload({ files: files(), version: "new", existing: versions(4) });

    expect(plan.deleteVersions).toEqual([]);
  });

  it("never deletes the new version even when it is the oldest", () => {
    const existing = [...versions(6), { version: "new", createdAt: 1 }];

    const plan = planPremiumUpload({ files: files(), version: "new", existing });

    expect(plan.deleteVersions).not.toContain("new");
    expect(plan.deleteVersions).toEqual(["v0", "v1"]);
  });

  it("honours a custom keep count", () => {
    const plan = planPremiumUpload({ files: files(), version: "new", existing: versions(3), keep: 2 });

    expect(plan.deleteVersions).toEqual(["v0", "v1"]);
  });
});

const completeSnapshot = (): PremiumSnapshot => {
  const payloads = files();
  return {
    version: premiumVersion(files()),
    versionDocument: {
      artefacts: Object.fromEntries(
        Object.entries(payloads).map(([name, payload]) => [name, sha256Hex(payload)])
      ),
    },
    artefacts: Object.fromEntries(
      Object.entries(payloads).map(([name, payload]) => [
        name,
        { payload, sha256: sha256Hex(payload) },
      ])
    ),
  };
};

describe("checkPremiumVersion", () => {
  it("passes on a complete set", () => {
    expect(checkPremiumVersion(completeSnapshot())).toEqual([]);
  });

  it("fails on a missing version document", () => {
    const snapshot = { ...completeSnapshot(), versionDocument: null };
    snapshot.artefacts["meta-share-all"] = null;

    expect(checkPremiumVersion(snapshot)).toContain(`version ${completeSnapshot().version} is missing`);
    expect(checkPremiumVersion(snapshot)).toContain("artefact meta-share-all is missing");
  });

  it("fails on a missing artefact", () => {
    const snapshot = completeSnapshot();
    snapshot.artefacts["meta-share-all"] = null;

    expect(checkPremiumVersion(snapshot)).toEqual(["artefact meta-share-all is missing"]);
  });

  it("fails when the stored payload no longer matches its stored hash", () => {
    const snapshot = completeSnapshot();
    snapshot.artefacts["best-decks-all"] = {
      payload: "tampered",
      sha256: sha256Hex('{"name":"best-decks-all"}'),
    };

    const problems = checkPremiumVersion(snapshot);
    expect(problems).toContain("artefact best-decks-all hash mismatch");
  });

  it("fails when the version document lists a different hash from the artefact", () => {
    const snapshot = completeSnapshot();
    const versionDocument = snapshot.versionDocument;
    if (!versionDocument) throw new Error("missing version document");
    snapshot.versionDocument = {
      artefacts: { ...versionDocument.artefacts, "best-decks-10d": "0".repeat(64) },
    };

    expect(checkPremiumVersion(snapshot)).toEqual(["artefact best-decks-10d hash mismatch"]);
  });
});

describe("checkPremiumVersion version recompute", () => {
  it("fails when the version does not match the payloads", () => {
    const snapshot = completeSnapshot();
    const expected = premiumVersion(files());

    expect(checkPremiumVersion(snapshot)).toEqual([]);
    const renamed = { ...snapshot, version: expected };
    expect(checkPremiumVersion(renamed)).toEqual([]);
    const mislabelled = { ...snapshot, version: "0000000000000000" };
    expect(checkPremiumVersion(mislabelled)).toContain(
      "version 0000000000000000 does not match the artefacts"
    );
  });
});

describe("checkPremiumVersion with a manifest from an older artefact set", () => {
  // The 10d and 20d matchups left the premium set after this version was
  // published; the manifest still lists them and the version hashes them.
  const stored = {
    ...files(),
    "matchup-data-10d": '{"name":"matchup-data-10d"}',
    "matchup-data-20d": '{"name":"matchup-data-20d"}',
  };
  const snapshot = (): PremiumSnapshot => ({
    version: premiumVersion(stored),
    versionDocument: {
      artefacts: Object.fromEntries(Object.entries(stored).map(([name, payload]) => [name, sha256Hex(payload)])),
    },
    artefacts: Object.fromEntries(
      Object.entries(stored).map(([name, payload]) => [name, { payload, sha256: sha256Hex(payload) }])
    ),
  });

  it("passes when the manifest holds every artefact the app reads", () => {
    expect(checkPremiumVersion(snapshot())).toEqual([]);
  });

  it("still fails when an artefact the app reads is absent from the manifest", () => {
    const partial = snapshot();
    const versionDocument = partial.versionDocument;
    if (!versionDocument) throw new Error("missing version document");
    delete versionDocument.artefacts["meta-share-10d"];
    delete partial.artefacts["meta-share-10d"];
    expect(checkPremiumVersion(partial)).toContain("artefact meta-share-10d is missing");
  });
});

describe("planPremiumUpload live-version protection", () => {
  it("never deletes the version main already points at", () => {
    const existing = [
      ...versions(7),
      { version: "live-not-newest", createdAt: 500 },
    ].map((entry) => ({ ...entry }));
    const plan = planPremiumUpload({
      files: files(),
      version: "new",
      existing,
      protectedVersions: ["live-not-newest"],
    });
    expect(plan.deleteVersions).not.toContain("live-not-newest");
  });
});
