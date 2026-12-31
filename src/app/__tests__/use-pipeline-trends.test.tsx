import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import usePipelineTrends from "../use-pipeline-trends";
import { EntitlementContext } from "../../contexts/entitlement-state";
import { AuthContext } from "../../contexts/AuthContext";
import { testUser } from "../../test-utils/auth";

import { MetaWindowProvider } from "../../contexts/MetaWindowContext";
import { useMetaWindow } from "../../app/use-meta-window";

const Probe = () => {
  const { rows, isLoading, failed, locked } = usePipelineTrends();
  return (
    <p>
      {isLoading ? "loading" : locked ? "locked" : failed ? "failed" : `rows:${rows.length}`}
    </p>
  );
};

const SwitchProbe = () => {
  const { setWindow } = useMetaWindow();
  return <button type="button" onClick={() => setWindow("30d")}>switch 30d</button>;
};

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("[]", { status: 200 }))
  );
});

afterEach(() => {
  queryClient.clear();
  vi.unstubAllGlobals();
});

const renderProbe = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ user: testUser({ uid: "free-1" }), loading: false, signInFailed: false, signInWithGoogle: async () => {}, signOut: async () => {} }}>
        <EntitlementContext.Provider value={{ status: "free", expiresAt: null }}>
          <MetaWindowProvider initialWindow="20d">
            <Probe />
            <SwitchProbe />
          </MetaWindowProvider>
        </EntitlementContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );

describe("usePipelineTrends", () => {
  it("returns the rows from a well-formed payload", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([
            { date: "2026-08-25", "hoopa-ex-b4-103": 6.2 },
            { date: "2026-08-26", "hoopa-ex-b4-103": 7.1 },
          ]),
          { status: 200 }
        )
      )
    );

    renderProbe();
    await screen.findByText("rows:2");
  });

  it("reports failed on a 404", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("nope", { status: 404 }))
    );

    renderProbe();
    await screen.findByText("failed");
  });

  it("reports failed on malformed JSON instead of throwing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ notAnArray: true }), { status: 200 })
      )
    );

    renderProbe();
    await screen.findByText("failed");
  });

  it.each([[null], [{}], [{ date: 5 }]])(
    "reports failed on an invalid row (%j)",
    async (badRow) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response(JSON.stringify([badRow]), { status: 200 })
        )
      );

      renderProbe();
      await screen.findByText("failed");
    }
  );

  it("shows no previous rows while the new window loads", async () => {
    let release30: (() => void) | null = null;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (String(url).includes("historical-trends-20d")) {
          return Promise.resolve(
            new Response(JSON.stringify([{ date: "2026-08-26", "hoopa-ex-b4-103": 7.1 }]), { status: 200 })
          );
        }
        return new Promise<Response>((resolve) => {
          release30 = () =>
            resolve(
              new Response(
                JSON.stringify([
                  { date: "2026-08-25", "hoopa-ex-b4-103": 6.2 },
                  { date: "2026-08-26", "hoopa-ex-b4-103": 7.1 },
                ]),
                { status: 200 }
              )
            );
        });
      })
    );

    renderProbe();
    await screen.findByText("rows:1");
    fireEvent.click(screen.getByRole("button", { name: "switch 30d" }));
    expect(screen.queryByText("rows:1")).toBeNull();
    await screen.findByText("loading");
    const release = release30 as (() => void) | null;
    expect(release).not.toBeNull();
    release?.();
    await screen.findByText("rows:2");
  });
});
