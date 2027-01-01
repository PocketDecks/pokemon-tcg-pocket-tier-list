/** The probe and gate behaviour the notice had before the copy change. The
 * rendered-copy, CTA, locale, RNG and leader coverage lives in
 * AdBlockerNotice.copy.test.tsx, which mocks the probe instead of racing it. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { default as AdBlockerNoticeComponent } from "../AdBlockerNotice";
import type { default as UseAdsStateHook } from "../../ads/useAdsState";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
  }),
  Trans: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
}));

vi.mock("../../ads/useAdsState", () => ({
  default: vi.fn(),
}));

let AdBlockerNotice: typeof AdBlockerNoticeComponent;
let useAdsStateMock: typeof UseAdsStateHook;
let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

const settle = () =>
  act(() => new Promise<void>((resolve) => { setTimeout(resolve, 0); }));

const hangUntilAborted = (_url: string | URL | Request, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () =>
      reject(new DOMException("The operation was aborted.", "AbortError"))
    );
  });

const withRealAds = (useReal: boolean) =>
  vi.mocked(useAdsStateMock).mockReturnValue({
    resolved: true,
    showAds: useReal,
    useReal,
    reserved: useReal,
  });

const mount = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  return render(
    <MemoryRouter initialEntries={["/en"]}>
      <QueryClientProvider client={queryClient}>
        <AdBlockerNotice />
      </QueryClientProvider>
    </MemoryRouter>
  );
};

beforeEach(async () => {
  vi.resetModules();
  ({ default: AdBlockerNotice } = await import("../AdBlockerNotice"));
  ({ default: useAdsStateMock } = await import("../../ads/useAdsState"));
  fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("AdBlockerNotice", () => {
  it("neither probes nor shows the notice without marketing consent", async () => {
    withRealAds(false);
    mount();
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.querySelector('script[src*="adsbygoogle.js"]')).toBeNull();
    expect(screen.queryByText(/^adblocker\.message[0-3]/)).toBeNull();
  });

  it("shows the notice when the probe is rejected", async () => {
    withRealAds(true);
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    mount();

    // the drawn message is one of four, so the assertion names the set and
    // checks the element that renders it is visible, not the hook it sits in
    expect(await screen.findByText(/^adblocker\.message[0-3]/)).toBeVisible();
  });

  it("hides the notice when the probe resolves", async () => {
    withRealAds(true);
    mount();
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/^adblocker\.message[0-3]/)).toBeNull();
  });

  it("hides the notice when the probe times out", async () => {
    vi.useFakeTimers();
    withRealAds(true);
    fetchMock.mockImplementation(hangUntilAborted);
    mount();
    const signal = fetchMock.mock.calls[0][1]?.signal;
    expect(signal).toBeDefined();

    await act(() => vi.advanceTimersByTimeAsync(2499));
    expect(signal?.aborted).toBe(false);

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(signal?.aborted).toBe(true);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/^adblocker\.message[0-3]/)).toBeNull();
  });
});
