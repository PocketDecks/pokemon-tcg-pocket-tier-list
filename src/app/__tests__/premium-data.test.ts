import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const firestore = vi.hoisted(() => ({
  getDoc: vi.fn(),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join("/") })),
  getFirestore: vi.fn(() => ({ kind: "db" })),
}));

const firebase = vi.hoisted(() => ({
  getIdToken: vi.fn(),
  currentUser: { current: null as { getIdToken: (force: boolean) => Promise<string> } | null },
}));

vi.mock("firebase/app", () => ({ initializeApp: vi.fn(() => ({ name: "app" })) }));
vi.mock("firebase/auth", () => ({ getAuth: vi.fn(() => ({})), GoogleAuthProvider: vi.fn() }));
vi.mock("firebase/firestore/lite", () => firestore);
vi.mock("../../config/firebase", () => ({
  __esModule: true,
  default: { name: "app" },
  auth: {
    get currentUser() {
      return firebase.currentUser.current;
    },
  },
}));

import {
  PremiumAccessError,
  loadDataVersion,
  loadPremiumArtefact,
} from "../premium-data";
import { queryClient } from "../query-client";

const sha256 = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

const snapshot = (payload: string, hash: string) => ({
  exists: () => true,
  data: () => ({ payload, sha256: hash }),
});

const permissionDenied = () => Object.assign(new Error("denied"), { code: "permission-denied" });

let fetchSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  queryClient.clear();
  firestore.getDoc.mockReset();
  firebase.getIdToken.mockResolvedValue("token");
  firebase.currentUser.current = { getIdToken: firebase.getIdToken };
  fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
    ok: true,
    json: () => Promise.resolve({ premium: "abcdef0123456789" }),
  } as unknown as Response);
});

afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe("loadDataVersion", () => {
  it("reads the premium version from the public data version file", async () => {
    await expect(loadDataVersion()).resolves.toBe("abcdef0123456789");
    expect(fetchSpy).toHaveBeenCalledWith("/data/data-version.json");
  });

  it("fetches the file once however often it is asked", async () => {
    await Promise.all([loadDataVersion(), loadDataVersion()]);
    await loadDataVersion();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("does not remember a failure", async () => {
    fetchSpy.mockResolvedValueOnce({ ok: false, status: 500, statusText: "Boom" } as Response);

    await expect(loadDataVersion()).rejects.toThrow(/data-version\.json: 500 Boom/);
    await expect(loadDataVersion()).resolves.toBe("abcdef0123456789");
  });

  it("rejects a file without a premium version", async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      json: () => Promise.resolve({ premium: 7 }),
    } as unknown as Response);

    await expect(loadDataVersion()).rejects.toThrow(/premium version/);
  });
});

describe("loadPremiumArtefact", () => {
  it("reads the versioned artefact document and returns the parsed payload", async () => {
    const payload = JSON.stringify([{ name: "deck" }]);
    firestore.getDoc.mockResolvedValue(snapshot(payload, await sha256(payload)));

    await expect(loadPremiumArtefact("best-decks-30d")).resolves.toEqual([{ name: "deck" }]);

    expect(firestore.doc).toHaveBeenCalledWith(
      expect.anything(),
      "premiumData",
      "abcdef0123456789",
      "artefacts",
      "best-decks-30d"
    );
  });

  it.each([true, false])(
    "reads once and throws PremiumAccessError on permission-denied (signed in: %s)",
    async (signedIn) => {
      firebase.currentUser.current = signedIn ? { getIdToken: firebase.getIdToken } : null;
      firestore.getDoc.mockRejectedValue(permissionDenied());

      await expect(loadPremiumArtefact("meta-share-all")).rejects.toBeInstanceOf(PremiumAccessError);

      expect(firestore.getDoc).toHaveBeenCalledTimes(1);
      expect(firebase.getIdToken).not.toHaveBeenCalled();
    }
  );

  it("passes other Firestore failures through unchanged", async () => {
    const failure = Object.assign(new Error("offline"), { code: "unavailable" });
    firestore.getDoc.mockRejectedValue(failure);

    await expect(loadPremiumArtefact("best-decks-all")).rejects.toBe(failure);
    expect(firebase.getIdToken).not.toHaveBeenCalled();
  });

  it("throws when the payload does not match its stored hash", async () => {
    firestore.getDoc.mockResolvedValue(snapshot('{"tampered":true}', await sha256("{}")));

    const failure = await loadPremiumArtefact("best-decks-30d").catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(PremiumAccessError);
    expect((failure as Error).message).toMatch(/best-decks-30d.*hash/);
  });

  it("logs a failed hash check once before throwing", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    firestore.getDoc.mockResolvedValue(snapshot('{"tampered":true}', await sha256("{}")));

    await loadPremiumArtefact("best-decks-30d").catch(() => undefined);

    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(expect.stringMatching(/best-decks-30d.*hash/));
  });

  it("throws when the artefact document does not exist", async () => {
    firestore.getDoc.mockResolvedValue({ exists: () => false });

    await expect(loadPremiumArtefact("best-decks-30d")).rejects.toThrow(/best-decks-30d.*missing/);
  });

  it("refreshes the public version once when a cached version artefact disappears", async () => {
    const oldPayload = '{"version":"old"}';
    const newPayload = '{"version":"new"}';
    fetchSpy
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ premium: "abcdef0123456789" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ premium: "0123456789abcdef" }),
      } as unknown as Response);
    firestore.getDoc
      .mockResolvedValueOnce(snapshot(oldPayload, await sha256(oldPayload)))
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce(snapshot(newPayload, await sha256(newPayload)));

    await expect(loadPremiumArtefact("best-decks-30d")).resolves.toEqual({ version: "old" });
    await expect(loadPremiumArtefact("best-decks-30d")).resolves.toEqual({ version: "new" });

    expect(firestore.doc.mock.calls.map(([, ...path]) => path[1])).toEqual([
      "abcdef0123456789",
      "abcdef0123456789",
      "0123456789abcdef",
    ]);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy).toHaveBeenLastCalledWith("/data/data-version.json", { cache: "no-store" });
  });

  it("coalesces concurrent missing-artefact refreshes into one no-store fetch", async () => {
    fetchSpy
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ premium: "abcdef0123456789" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ premium: "0123456789abcdef" }),
      } as unknown as Response);
    firestore.getDoc.mockResolvedValue({ exists: () => false });

    const settled = await Promise.allSettled([
      loadPremiumArtefact("best-decks-30d"),
      loadPremiumArtefact("best-decks-30d"),
    ]);

    expect(settled.map((result) => result.status)).toEqual(["rejected", "rejected"]);
    for (const result of settled) {
      expect(String((result as PromiseRejectedResult).reason)).toContain(
        "Premium artefact best-decks-30d is missing for version"
      );
    }
    expect(firestore.getDoc).toHaveBeenCalledTimes(4);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(
      fetchSpy.mock.calls.filter(
        ([, options]: Parameters<typeof fetch>) => options?.cache === "no-store"
      )
    ).toHaveLength(1);
    expect(fetchSpy).toHaveBeenLastCalledWith("/data/data-version.json", { cache: "no-store" });
  });

  it("only retries a missing artefact once", async () => {
    fetchSpy
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ premium: "abcdef0123456789" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ premium: "0123456789abcdef" }),
      } as unknown as Response);
    firestore.getDoc.mockResolvedValue({ exists: () => false });

    await expect(loadPremiumArtefact("best-decks-30d")).rejects.toThrow(/best-decks-30d.*missing/);

    expect(firestore.getDoc).toHaveBeenCalledTimes(2);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it("retries the current version after a delayed load replays an older refresh", async () => {
    const A = "abcdef0123456789";
    const B = "0123456789abcdef";
    const C = "fedcba9876543210";
    const payload = JSON.stringify({ recovered: true });
    const digest = await sha256(payload);
    let releaseFirst!: () => void;
    const firstRead = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    let firstARead = true;
    let noStore = 0;

    firestore.getDoc.mockImplementation((reference: { path: string }) => {
      const version = reference.path.split("/")[1];
      if (version === A && firstARead) {
        firstARead = false;
        return firstRead.then(() => ({ exists: () => false }));
      }
      if (version === C) return Promise.resolve(snapshot(payload, digest));
      return Promise.resolve({ exists: () => false });
    });
    fetchSpy.mockImplementation((_url: string, options?: RequestInit) => {
      const premium = options?.cache === "no-store" ? (++noStore === 1 ? B : C) : A;
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ premium }),
      } as unknown as Response);
    });

    const delayed = loadPremiumArtefact("best-decks-30d");
    await expect(loadPremiumArtefact("best-decks-30d")).rejects.toThrow(`missing for version ${B}`);
    await expect(loadPremiumArtefact("best-decks-30d")).resolves.toEqual({ recovered: true });
    releaseFirst();
    await expect(delayed).resolves.toEqual({ recovered: true });
    expect(noStore).toBe(2);
  });
});
