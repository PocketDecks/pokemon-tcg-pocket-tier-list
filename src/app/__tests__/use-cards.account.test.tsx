import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import useCards from "../use-cards";
import { MissingContext } from "../../components/MissingContext";
import { AuthContext } from "../../contexts/AuthContext";
import { EntitlementContext } from "../../contexts/entitlement-state";
import { MetaWindowProvider } from "../../contexts/MetaWindowContext";
import { cardScoresKey } from "../query-keys";
import { testUser } from "../../test-utils/auth";

const rows = [
  { name: "1 b4a 001", score: 9, popularity: 0.1 },
  { name: "1 b4a 002", score: 4, popularity: 0.8 },
];

const wrapperFor = (status: "loading" | "free" | "supporter", uid: string | null) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  queryClient.setQueryData(cardScoresKey("all"), rows);
  return function AccountWrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider
          value={{
            user: uid === null ? null : testUser({ uid }),
            loading: false,
            signInFailed: false,
            signInWithGoogle: async () => {},
            signOut: async () => {},
          }}
        >
          <EntitlementContext.Provider value={{ status, expiresAt: null }}>
            <MetaWindowProvider initialWindow="all">
              <MissingContext.Provider
                value={{ missing: [], missingCounts: {}, addMissing: () => {}, canUndo: false, undoMissing: () => {}, lastRemovedId: null }}
              >
                {children}
              </MissingContext.Provider>
            </MetaWindowProvider>
          </EntitlementContext.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>
    );
  };
};

describe("useCards account transitions", () => {
  it("shows no rows while the next account loads", () => {
    const loading = renderHook(() => useCards(30), { wrapper: wrapperFor("loading", "second") });
    expect(loading.result.current.cards).toBeNull();

    const free = renderHook(() => useCards(30), { wrapper: wrapperFor("free", "second") });
    expect(free.result.current.cards).toBeNull();
  });

  it("shows the rows for an authorised Supporter", () => {
    const supporter = renderHook(() => useCards(30), { wrapper: wrapperFor("supporter", "first") });
    expect(supporter.result.current.cards?.length).toBeGreaterThan(0);
  });
});
