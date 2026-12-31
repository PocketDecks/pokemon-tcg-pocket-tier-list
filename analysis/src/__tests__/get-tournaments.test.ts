import { getTournaments } from "../utils/get-tournaments";
import fs from "node:fs";
import { vi } from "vitest";

vi.mock("fs");

const respond = (body: unknown) =>
  vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: "OK",
    headers: new Headers(),
    json: () => Promise.resolve(body),
  });

describe("getTournaments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("LIMITLESS_API_KEY", "test-key");
    vi.mocked(fs.existsSync).mockReturnValue(true);
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify([]));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("should filter tournaments based on minimum players", async () => {
    global.fetch = respond([
      { id: "1", players: 25, date: "2026-10-01T00:00:00.000Z" },
      { id: "2", players: 75, date: "2026-10-01T00:00:00.000Z" },
      { id: "3", players: 200, date: "2026-10-01T00:00:00.000Z" },
    ]);

    const result = await getTournaments();
    expect(result).toHaveLength(2);
    expect(result).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "2", players: 75 }),
        expect.objectContaining({ id: "3", players: 200 }),
      ])
    );
  });

  it("keeps a tournament with exactly the minimum players and drops one without a count", async () => {
    global.fetch = respond([
      { id: "at", players: 32, date: "2026-10-01T00:00:00.000Z" },
      { id: "under", players: 31, date: "2026-10-01T00:00:00.000Z" },
      { id: "unknown", date: "2026-10-01T00:00:00.000Z" },
    ]);

    const result = await getTournaments();
    expect(result.map((tournament) => tournament.id)).toEqual(["at"]);
  });

  it("should filter out processed tournaments", async () => {
    vi.mocked(fs.readFileSync).mockReturnValue(JSON.stringify([{ id: "1" }]));
    global.fetch = respond([
      { id: "1", players: 150, date: "2026-10-01T00:00:00.000Z" },
      { id: "2", players: 150, date: "2026-10-01T00:00:00.000Z" },
    ]);

    const result = await getTournaments();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("2");
  });

  it("returns each tournament id once when the listing repeats one", async () => {
    // The listing is paged, so the same id can arrive twice. A repeat would be
    // downloaded twice and then trip the duplicate guard in planDeckWrites.
    global.fetch = respond([
      { id: "1", players: 150, date: "2026-10-01T00:00:00.000Z" },
      { id: "2", players: 150, date: "2026-10-01T00:00:00.000Z" },
      { id: "1", players: 150, date: "2026-10-01T00:00:00.000Z" },
      { id: "2", players: 150, date: "2026-10-01T00:00:00.000Z" },
    ]);

    expect((await getTournaments()).map((tournament) => tournament.id)).toEqual(["1", "2"]);
  });

  it("keeps the first row when a repeated id carries different counts", async () => {
    global.fetch = respond([
      { id: "1", players: 150, date: "2026-10-01T00:00:00.000Z" },
      { id: "1", players: 20, date: "2026-10-01T00:00:00.000Z" },
    ]);

    const result = await getTournaments();
    expect(result).toHaveLength(1);
    expect(result[0].players).toBe(150);
  });

  it("keeps only the standard-format rows in a mixed listing", async () => {
    global.fetch = respond([
      { id: "null", players: 150, format: null, date: "2026-10-01T00:00:00.000Z" },
      { id: "standard", players: 150, format: "STANDARD", date: "2026-10-01T00:00:00.000Z" },
      { id: "custom", players: 150, format: "CUSTOM", date: "2026-10-01T00:00:00.000Z" },
      { id: "noex", players: 150, format: "NOEX", date: "2026-10-01T00:00:00.000Z" },
    ]);

    expect((await getTournaments()).map((tournament) => tournament.id)).toEqual([
      "null",
      "standard",
    ]);
  });

  describe("since", () => {
    const listing = [
      { id: "before", players: 150, date: "2026-10-28T23:59:59.000Z" },
      { id: "start", players: 150, date: "2026-10-29T00:00:00.000Z" },
      { id: "after", players: 150, date: "2026-11-02T12:00:00.000Z" },
      { id: "earlier", players: 150, date: "2026-10-27T00:00:00.000Z" },
    ];

    it("keeps tournaments dated on or after the given instant", async () => {
      global.fetch = respond(listing);
      const result = await getTournaments({ since: new Date("2026-10-29T00:00:00.000Z") });
      expect(result.map((tournament) => tournament.id)).toEqual(["start", "after"]);
    });

    it("returns the whole listing when no date is given", async () => {
      global.fetch = respond(listing);
      expect((await getTournaments()).map((tournament) => tournament.id)).toEqual([
        "before",
        "start",
        "after",
        "earlier",
      ]);
    });
  });

  it("drops listing rows without a string date", async () => {
    global.fetch = respond([
      { id: "missing", players: 150 },
      { id: "number", players: 150, date: 123 },
      { id: "null", players: 150, date: null },
      { id: "valid", players: 150, date: "2026-10-29T00:00:00.000Z" },
    ]);

    expect((await getTournaments()).map((tournament) => tournament.id)).toEqual(["valid"]);
  });

  it("treats a missing processed file as nothing processed", async () => {
    vi.mocked(fs.existsSync).mockReturnValue(false);
    global.fetch = respond([{ id: "1", players: 150, date: "2026-10-01T00:00:00.000Z" }]);

    expect((await getTournaments()).map((tournament) => tournament.id)).toEqual(["1"]);
  });

  it("treats a processed file that vanishes between the check and the read as nothing processed", async () => {
    vi.mocked(fs.readFileSync).mockImplementation(() => {
      throw Object.assign(new Error("ENOENT: no such file or directory"), { code: "ENOENT" });
    });
    global.fetch = respond([
      { id: "1", players: 150, date: "2026-10-01T00:00:00.000Z" },
      { id: "2", players: 150, date: "2026-10-01T00:00:00.000Z" },
    ]);

    expect((await getTournaments()).map((tournament) => tournament.id)).toEqual(["1", "2"]);
    expect(fs.readFileSync).toHaveBeenCalledTimes(2);
  });

  it("re-reads a processed file that is briefly absent during a rename", async () => {
    let reads = 0;
    vi.mocked(fs.readFileSync).mockImplementation(() => {
      if (reads++ > 0) return JSON.stringify([{ id: "1" }]);
      throw Object.assign(new Error("ENOENT: no such file or directory"), { code: "ENOENT" });
    });
    global.fetch = respond([
      { id: "1", players: 150, date: "2026-10-01T00:00:00.000Z" },
      { id: "2", players: 150, date: "2026-10-01T00:00:00.000Z" },
    ]);

    expect((await getTournaments()).map((tournament) => tournament.id)).toEqual(["2"]);
    expect(fs.readFileSync).toHaveBeenCalledTimes(2);
  });

  it("still fails on a read error other than a missing file", async () => {
    vi.mocked(fs.readFileSync).mockImplementation(() => {
      throw Object.assign(new Error("EACCES: permission denied"), { code: "EACCES" });
    });
    global.fetch = respond([{ id: "1", players: 150, date: "2026-10-01T00:00:00.000Z" }]);

    await expect(getTournaments()).rejects.toThrow("EACCES");
  });
});
