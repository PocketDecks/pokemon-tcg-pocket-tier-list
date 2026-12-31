import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import useIsPremium from "../use-is-premium";
import { EntitlementProvider } from "../../contexts/EntitlementContext";
import { useAuth } from "../../contexts/AuthContext";
import { testAuthValue } from "../../test-utils/auth";

const loaded = vi.hoisted(() => ({ firestore: false }));

vi.mock("firebase/firestore/lite", () => {
  loaded.firestore = true;
  return {
    doc: vi.fn(),
    getDoc: vi.fn().mockResolvedValue({ exists: () => false }),
    getFirestore: vi.fn(),
  };
});

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../../config/firebase", () => ({
  __esModule: true,
  default: { name: "app" },
}));

const Probe = () => {
  const isPremium = useIsPremium();
  return <p>{isPremium === null ? "pending" : String(isPremium)}</p>;
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("Firestore code loading", () => {
  it("does not load Firestore for a signed-out visitor", async () => {
    vi.mocked(useAuth).mockReturnValue(testAuthValue({ user: null, loading: false }));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EntitlementProvider>
          <Probe />
        </EntitlementProvider>
      </QueryClientProvider>
    );
    await screen.findByText("false");
    expect(loaded.firestore).toBe(false);
  });

  it("loads Firestore only once a user is signed in", async () => {
    vi.mocked(useAuth).mockReturnValue(testAuthValue({ user: { uid: "u1" }, loading: false }));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EntitlementProvider>
          <Probe />
        </EntitlementProvider>
      </QueryClientProvider>
    );
    await screen.findByText("false");
    expect(loaded.firestore).toBe(true);
  });
});
