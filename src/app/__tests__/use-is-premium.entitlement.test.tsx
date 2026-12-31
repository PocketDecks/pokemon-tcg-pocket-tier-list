import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import useIsPremium from "../use-is-premium";
import { EntitlementProvider } from "../../contexts/EntitlementContext";
import { useAuth } from "../../contexts/AuthContext";
import { testAuthValue } from "../../test-utils/auth";
import { queryClientOptions } from "../../App";

const firestore = vi.hoisted(() => ({
  getDoc: vi.fn(),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join("/") })),
  getFirestore: vi.fn(() => ({ kind: "db" })),
}));

vi.mock("firebase/firestore/lite", () => firestore);

vi.mock("../../contexts/AuthContext", () => ({
  useAuth: vi.fn(),
}));

vi.mock("../../config/firebase", () => ({
  default: { name: "app" },
}));

const mockAuth = vi.mocked(useAuth);

const DAY = 24 * 60 * 60 * 1000;

interface EntitlementSnapshotData {
  premium?: unknown;
  expiresAt?: unknown;
  source?: unknown;
  updatedAt?: unknown;
}

const entitlement = (data: EntitlementSnapshotData | null) => ({
  exists: () => data !== null,
  data: () => data,
});

const timestamp = (millis: number) => ({ toMillis: () => millis });

const Probe = () => {
  const isPremium = useIsPremium();
  return <p>{isPremium === null ? "pending" : String(isPremium)}</p>;
};

let queryClient: QueryClient;

beforeEach(() => {
  queryClient = new QueryClient({
    ...queryClientOptions,
    defaultOptions: {
      queries: { ...queryClientOptions.defaultOptions.queries, retry: false },
    },
  });
  mockAuth.mockReturnValue(testAuthValue({ user: { uid: "u1" }, loading: false }));
  firestore.getDoc.mockResolvedValue(entitlement(null));
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  queryClient.clear();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

const renderProbe = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <EntitlementProvider>
        <Probe />
      </EntitlementProvider>
    </QueryClientProvider>
  );

describe("entitlement document", () => {
  it("reads the signed-in user's own entitlement document", async () => {
    renderProbe();
    await screen.findByText("false");
    expect(firestore.doc).toHaveBeenCalledWith(expect.anything(), "entitlements", "u1");
  });

  it("grants premium from the entitlement document", async () => {
    firestore.getDoc.mockResolvedValue(
      entitlement({ premium: true, source: "manual", updatedAt: timestamp(1) })
    );
    renderProbe();
    await screen.findByText("true");
  });

  it("grants premium while the expiry is in the future", async () => {
    firestore.getDoc.mockResolvedValue(
      entitlement({ premium: true, source: "manual", expiresAt: timestamp(Date.now() + DAY) })
    );
    renderProbe();
    await screen.findByText("true");
  });

  it("does not grant premium once the expiry has passed", async () => {
    firestore.getDoc.mockResolvedValue(
      entitlement({ premium: true, source: "manual", expiresAt: timestamp(Date.now() - DAY) })
    );
    renderProbe();
    await screen.findByText("false");
    expect(firestore.getDoc).toHaveBeenCalled();
  });

  it("does not grant premium when the flag is false", async () => {
    firestore.getDoc.mockResolvedValue(entitlement({ premium: false, source: "refund" }));
    renderProbe();
    await screen.findByText("false");
    expect(firestore.getDoc).toHaveBeenCalled();
  });

  it("does not grant premium when the flag is not the boolean true", async () => {
    firestore.getDoc.mockResolvedValue(entitlement({ premium: "yes", source: "manual" }));
    renderProbe();
    await screen.findByText("false");
    expect(firestore.getDoc).toHaveBeenCalled();
  });

  it("stays unknown until the entitlement lookup settles", async () => {
    firestore.getDoc.mockReturnValue(new Promise(() => {}));
    renderProbe();
    await vi.waitFor(() => expect(firestore.getDoc).toHaveBeenCalled());
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    expect(screen.getByText("pending")).toBeInTheDocument();
  });

  it("fails closed when the entitlement read fails", async () => {
    firestore.getDoc.mockRejectedValue(new Error("offline"));
    renderProbe();
    await screen.findByText("false");
    expect(firestore.getDoc).toHaveBeenCalled();
  });
});

describe("deduplication", () => {
  it("issues one entitlement read for two consumers", async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <EntitlementProvider>
          <Probe />
          <Probe />
        </EntitlementProvider>
      </QueryClientProvider>
    );
    await screen.findAllByText("false");
    expect(firestore.getDoc).toHaveBeenCalledTimes(1);
  });
});

describe("signed-out and loading states", () => {
  it("returns false for a signed-out user without reading Firestore", async () => {
    mockAuth.mockReturnValue(testAuthValue({ user: null, loading: false }));
    renderProbe();
    await screen.findByText("false");
    expect(firestore.getDoc).not.toHaveBeenCalled();
  });

  it("returns null while auth is loading without reading Firestore", () => {
    mockAuth.mockReturnValue(testAuthValue({ user: null, loading: true }));
    renderProbe();
    expect(screen.getByText("pending")).toBeInTheDocument();
    expect(firestore.getDoc).not.toHaveBeenCalled();
  });
});
