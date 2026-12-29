import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authState = vi.hoisted(() => ({
  callback: null as ((user: { uid: string } | null) => void) | null,
}));

vi.mock("firebase/auth", () => ({
  onAuthStateChanged: vi.fn((_auth: unknown, callback: (user: { uid: string } | null) => void) => {
    authState.callback = callback;
    callback(null);
    return vi.fn();
  }),
  signInWithPopup: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock("../../config/firebase", () => ({ auth: {}, googleProvider: {} }));

import { AuthProvider, useAuth } from "../AuthContext";
import { dataVersionKey, decksKey, entitlementKey, matchupsKey, metaShareKey } from "../../app/query-keys";

let client: QueryClient;
const loads = vi.fn(async (uid: string) => `premium data for ${uid}`);

const Probe = () => {
  const { user } = useAuth();
  const premium = useQuery({
    queryKey: decksKey("all"),
    queryFn: () => {
      if (!user) throw new Error("not signed in");
      return loads(user.uid);
    },
    enabled: !!user,
    retry: false,
  });
  return <output data-testid="premium">{premium.data ?? "empty"}</output>;
};

const tree = () => (
  <QueryClientProvider client={client}>
    <AuthProvider><Probe /></AuthProvider>
  </QueryClientProvider>
);

const keys = () => client.getQueryCache().getAll().map(({ queryKey }) => queryKey);

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  loads.mockClear();
});

afterEach(() => {
  client.clear();
  vi.clearAllMocks();
});

describe("auth cache isolation", () => {
  it("purges premium data synchronously on sign-out and fetches it again on sign-in", async () => {
    client.setQueryData(decksKey("30d"), "public data");
    client.setQueryData(decksKey("all"), "supporter decks all");
    client.setQueryData(matchupsKey("all"), "supporter matchups all");
    client.setQueryData(metaShareKey("30d", "full"), "full meta share");
    client.setQueryData(entitlementKey("user-a"), { premium: true });
    render(tree());

    act(() => authState.callback?.({ uid: "user-a" }));
    await waitFor(() => expect(screen.getByTestId("premium")).toHaveTextContent("premium data for user-a"));
    expect(loads).toHaveBeenCalledTimes(1);

    act(() => authState.callback?.(null));
    await waitFor(() => expect(client.getQueryData(decksKey("all"))).toBeUndefined());
    expect(keys()).toContainEqual(decksKey("30d"));
    expect(client.getQueryData(matchupsKey("all"))).toBeUndefined();
    expect(keys()).not.toContainEqual(matchupsKey("all"));
    expect(keys()).not.toContainEqual(metaShareKey("10d", "full"));
    expect(keys()).not.toContainEqual(entitlementKey("user-a"));

    act(() => authState.callback?.({ uid: "user-b" }));
    await waitFor(() => expect(screen.getByTestId("premium")).toHaveTextContent("premium data for user-b"));
    expect(loads).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(decksKey("30d"))).toBe("public data");
  });

  it("purges cached Supporter matchups on sign-out and keeps the public 30-day matchups", async () => {
    render(tree());

    act(() => authState.callback?.({ uid: "user-a" }));
    await waitFor(() => expect(screen.getByTestId("premium")).toHaveTextContent("premium data for user-a"));

    client.setQueryData(matchupsKey("10d"), "supporter matchups 10d");
    client.setQueryData(matchupsKey("all"), "supporter matchups all");
    client.setQueryData(matchupsKey("30d"), "public matchups 30d");
    client.setQueryData(metaShareKey("10d", "full"), "supporter meta share 10d");
    client.setQueryData(metaShareKey("30d", "public"), "public meta share 30d");
    client.setQueryData(dataVersionKey, "abcdef0123456789");
    expect(keys()).toContainEqual(matchupsKey("10d"));
    expect(keys()).toContainEqual(matchupsKey("all"));

    act(() => authState.callback?.(null));
    await waitFor(() => expect(keys()).not.toContainEqual(matchupsKey("10d")));
    expect(keys()).not.toContainEqual(matchupsKey("all"));
    expect(keys()).not.toContainEqual(metaShareKey("10d", "full"));
    expect(keys()).toContainEqual(matchupsKey("30d"));
    expect(client.getQueryData(matchupsKey("30d"))).toBe("public matchups 30d");
    expect(client.getQueryData(metaShareKey("30d", "public"))).toBe("public meta share 30d");
    expect(client.getQueryData(dataVersionKey)).toBe("abcdef0123456789");
  });

  it("purges a Supporter query added later without any change to the auth code", async () => {
    render(tree());
    act(() => authState.callback?.({ uid: "user-a" }));
    client.setQueryData(["supporter", "some-new-feature", "user-a"], "private");
    client.setQueryData(["some-new-feature", "public"], "public");

    act(() => authState.callback?.({ uid: "user-b" }));

    await waitFor(() => expect(keys()).not.toContainEqual(["supporter", "some-new-feature", "user-a"]));
    expect(keys()).toContainEqual(["some-new-feature", "public"]);
  });

  it("does not restore an old account's in-flight premium result after an account switch", async () => {
    let resolveOld!: (value: string) => void;
    let resolveNew!: (value: string) => void;
    const oldResult = new Promise<string>((resolve) => { resolveOld = resolve; });
    const newResult = new Promise<string>((resolve) => { resolveNew = resolve; });
    loads.mockImplementation((uid) => uid === "user-a" ? oldResult : newResult);
    render(tree());

    act(() => authState.callback?.({ uid: "user-a" }));
    await waitFor(() => expect(loads).toHaveBeenCalledWith("user-a"));
    act(() => authState.callback?.({ uid: "user-b" }));
    await waitFor(() => expect(loads).toHaveBeenCalledWith("user-b"));

    await act(async () => resolveOld("premium data for user-a"));
    expect(screen.getByTestId("premium")).toHaveTextContent("empty");
    await act(async () => resolveNew("premium data for user-b"));
    await waitFor(() => expect(screen.getByTestId("premium")).toHaveTextContent("premium data for user-b"));
  });
});
