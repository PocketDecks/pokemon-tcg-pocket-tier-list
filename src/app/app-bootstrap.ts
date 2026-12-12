import { DEFAULT_WINDOW } from "../types/meta-windows";
import { parseMetaWindow } from "./meta-window";

let contentReadyHandler: (() => void) | null = null;
const visibilityListeners = new Set<() => void>();

export const isAppVisible = (): boolean =>
  document.documentElement.dataset.appVisible === "true";

export const subscribeAppVisible = (listener: () => void): (() => void) => {
  visibilityListeners.add(listener);
  return (): void => {
    visibilityListeners.delete(listener);
  };
};

export const setAppVisible = (): void => {
  if (isAppVisible()) return;
  document.documentElement.dataset.appVisible = "true";
  visibilityListeners.forEach((listener) => listener());
};

export const setContentReadyHandler = (handler: (() => void) | null): void => {
  contentReadyHandler = handler;
};

export const notifyContentReady = (): void => {
  contentReadyHandler?.();
};

const COMPARE_PAIR_SELECTOR = "[data-compare-pair]";

// The served /compare HTML holds the query-free pair. A URL that names its own
// pair or window asks for a different comparison, so those blocks' numbers
// belong to someone else and must not reach the first paint.
export const asksForAnotherComparison = (search: string): boolean => {
  const params = new URLSearchParams(search);
  const picked = (key: string): boolean => (params.get(key) ?? "").trim() !== "";
  if (picked("a") || picked("b")) return true;
  const requested = parseMetaWindow(params.get("window"));
  return requested !== null && requested !== DEFAULT_WINDOW;
};

// Drops the pair-specific blocks and leaves the page head and prose in place,
// so the served page reads as a comparison still to come.
export const dropStaleComparison = (rootElement: HTMLElement, search: string): boolean => {
  if (!asksForAnotherComparison(search)) return false;
  const blocks = Array.from(rootElement.querySelectorAll(COMPARE_PAIR_SELECTOR));
  if (blocks.length === 0) return false;
  for (const block of blocks) block.remove();
  return true;
};

export interface AppMount {
  mount: HTMLElement;
  prerendered: boolean;
  swap: () => void;
  startCap: (delay: number) => () => void;
}

export const prepareAppMount = (
  rootElement: HTMLElement,
  search: string = window.location.search
): AppMount => {
  if (!rootElement.hasChildNodes()) {
    setAppVisible();
    return {
      mount: rootElement,
      prerendered: false,
      swap: () => {},
      startCap: () => () => {},
    };
  }

  dropStaleComparison(rootElement, search);

  const appRoot = document.createElement("div");
  appRoot.id = "app-root";
  appRoot.style.position = "absolute";
  appRoot.style.inset = "0 0 auto 0";
  appRoot.style.visibility = "hidden";
  rootElement.parentElement?.insertBefore(appRoot, rootElement.nextSibling);

  let swapped = false;
  const swap = () => {
    if (swapped) return;
    swapped = true;
    const scrollY = window.scrollY;
    rootElement.replaceChildren();
    appRoot.removeAttribute("style");
    setAppVisible();
    if (scrollY > 0) window.scrollTo(0, scrollY);
  };

  return {
    mount: appRoot,
    prerendered: true,
    swap,
    startCap: (delay) => {
      const timeout = window.setTimeout(swap, delay);
      return () => window.clearTimeout(timeout);
    },
  };
};
