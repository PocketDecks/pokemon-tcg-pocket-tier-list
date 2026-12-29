import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import CardPreviewEye from "../CardPreviewEye";
import { isStyleRule } from "../../test-utils/css-rules";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      (
        {
          "pilotGuide.previewOpen": "Show card image",
          "pilotGuide.previewClose": "Hide card image",
          "pilotGuide.previewError": "Card image could not be loaded.",
          "pilotGuide.previewLoading": "Loading card image…",
        } as Record<string, string>
      )[key] ?? key,
  }),
}));

const IMAGE =
  "https://raw.githubusercontent.com/PocketDecks/pokemon-tcg-pocket-cards/refs/heads/main/images/webp/cards/b2b/007.webp";

const Harness = ({ image = IMAGE }: { image?: string }) => {
  const linkRef = useRef<HTMLAnchorElement>(null);
  return (
    <p>
      <a ref={linkRef} href="https://pocket.limitlesstcg.com/cards/B2b/7" target="_blank" rel="noopener noreferrer">
        Charmander
      </a>
      <CardPreviewEye image={image} alt="Charmander" linkRef={linkRef} />
      <button type="button" data-testid="following-row">next row</button>
    </p>
  );
};

const TwoCards = () => {
  const first = useRef<HTMLAnchorElement>(null);
  const second = useRef<HTMLAnchorElement>(null);
  return (
    <div>
      <p>
        <a ref={first} href="https://pocket.limitlesstcg.com/cards/A1/89" target="_blank" rel="noopener noreferrer">
          Greninja
        </a>
        <CardPreviewEye image={IMAGE} alt="Greninja" linkRef={first} />
      </p>
      <p>
        <a ref={second} href="https://pocket.limitlesstcg.com/cards/B2b/7" target="_blank" rel="noopener noreferrer">
          Charmander
        </a>
        <CardPreviewEye image={`${IMAGE}?second`} alt="Charmander" linkRef={second} />
      </p>
    </div>
  );
};

const link = () => screen.getByRole("link", { name: "Charmander" });
const eye = () => screen.getByTestId("card-preview-eye");
const wrapper = () => screen.getByTestId("card-preview-toggle");
const panel = () => screen.getByTestId("card-preview");
const panelImage = () => screen.getByTestId("card-preview-image");
const failedNote = () => screen.getByTestId("card-preview-failed");

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("card preview eye", () => {
  it("keeps the eye glyph-sized so its overlay never grows the line box", () => {
    render(<Harness />);
    // jsdom has no layout and does not expand the coarse-pointer media block,
    // so the guard reads the declared base box: the button itself stays
    // glyph-sized (the 24px WCAG 2.5.8 touch square is the positioned
    // ::after overlay, which the placement gate measures by hit-testing)
    expect(getComputedStyle(eye()).minWidth).toBe("auto");
    expect(getComputedStyle(eye()).minHeight).toBe("auto");
    const glyph = eye().querySelector("svg");
    if (!glyph) throw new Error("missing eye glyph");
    expect(getComputedStyle(glyph).width).toBe("17.6px");
  });

  it("loads no image until there is intent", () => {
    render(<Harness />);
    expect(document.querySelector("img")).toBeNull();
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("shows a localised loading status until the loaded image is actually visible", () => {
    render(<Harness />);
    fireEvent.click(eye());
    const loading = screen.getByTestId("card-preview-loading");
    expect(loading.textContent).toBe("Loading card image…");
    const status = screen.getByTestId("card-preview-status");
    expect(status.getAttribute("role")).toBe("status");
    expect(status.contains(loading)).toBe(true);
    expect(panelImage().getAttribute("data-visible")).toBe("false");
    expect(getComputedStyle(panelImage()).visibility).toBe("hidden");
    fireEvent.load(panelImage());
    expect(screen.queryByTestId("card-preview-loading")).toBeNull();
    // the live region stays mounted across the change and empties
    expect(screen.getByTestId("card-preview-status")).toBe(status);
    expect(status.textContent).toBe("");
    expect(panelImage().getAttribute("data-visible")).toBe("true");
    // the loaded image must paint, not merely drop the placeholder
    expect(getComputedStyle(panelImage()).visibility).toBe("visible");
  });

  it("never feeds the measured panel width back into its own width cap", () => {
    // the width cap stays the stylesheet's viewport bound: writing a measured
    // width back as maxWidth latches a narrow or collapsed frame in place
    render(<Harness />);
    fireEvent.click(eye());
    expect(panel().style.maxWidth).toBe("");
    fireEvent.load(panelImage());
    expect(panel().style.maxWidth).toBe("");
    fireEvent.resize(window);
    expect(panel().style.maxWidth).toBe("");
    fireEvent.error(panelImage());
    expect(screen.getByTestId("card-preview-failed")).toBeTruthy();
    expect(panel().style.maxWidth).toBe("");
  });

  it("closes when the pointer leaves the link for the page without touching the eye", () => {
    // the eye wrapper sits beside the link, so a departure off the link's own
    // edge never fires the wrapper's leave: the link's own leave closes
    render(<Harness />);
    fireEvent.mouseEnter(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    fireEvent.mouseLeave(link());
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("keeps the preview open while keyboard focus moves from the link to the eye", () => {
    render(<Harness />);
    act(() => link().focus());
    expect(panel()).toBeTruthy();
    act(() => eye().focus());
    act(() => vi.advanceTimersByTime(1000));
    // the pointer never moved; the preview stays while the eye holds focus
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    act(() => screen.getByTestId("following-row").focus());
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("re-places the panel after the loading placeholder gives way to the image", () => {
    // anchor near the bottom edge, so the panel opens above it and its top
    // depends on the panel height the content currently needs
    const rect = (top: number, bottom: number, height: number): DOMRect => ({
      top,
      bottom,
      height,
      left: 10,
      right: 346,
      width: 336,
      x: 10,
      y: top,
      toJSON: () => ({}),
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const pending = document.querySelector('[data-testid="card-preview-loading"]') !== null;
        return rect(250, 250 + (pending ? 200 : 40), pending ? 200 : 40);
      }
      return rect(700, 760, 60);
    });
    render(<Harness />);
    fireEvent.click(eye());
    expect(panel().style.top).toBe("494px");
    fireEvent.load(panelImage());
    // 760 + 6 + 40 still overflows, so the panel stays above: 700 - 6 - 40
    expect(panel().style.top).toBe("654px");
  });

  it("closes the open preview when another eye opens its own", () => {
    render(<TwoCards />);
    const eyes = screen.getAllByTestId("card-preview-eye");
    fireEvent.click(eyes[0]);
    expect(screen.getAllByTestId("card-preview")).toHaveLength(1);
    expect(screen.getByTestId("card-preview-image").getAttribute("alt")).toBe("Greninja");
    fireEvent.click(eyes[1]);
    expect(screen.getAllByTestId("card-preview")).toHaveLength(1);
    expect(screen.getByTestId("card-preview-image").getAttribute("alt")).toBe("Charmander");
    expect(eyes[0].getAttribute("aria-expanded")).toBe("false");
    expect(eyes[1].getAttribute("aria-expanded")).toBe("true");
    // the displaced eye still opens on its own later press
    fireEvent.click(eyes[0]);
    expect(screen.getByTestId("card-preview-image").getAttribute("alt")).toBe("Greninja");
  });

  it("resets the loading state on every opening", () => {
    render(<Harness />);
    fireEvent.click(eye());
    fireEvent.load(panelImage());
    fireEvent.click(eye());
    fireEvent.click(eye());
    expect(screen.getByTestId("card-preview-loading")).toBeTruthy();
    expect(panelImage().getAttribute("data-visible")).toBe("false");
  });

  it("opens the exact card image in a body-level panel and closes it from the same eye", () => {
    render(<Harness />);
    fireEvent.click(eye());
    expect(panelImage().getAttribute("src")).toBe(IMAGE);
    expect(panelImage().getAttribute("alt")).toBe("Charmander");
    expect(eye().getAttribute("aria-expanded")).toBe("true");
    expect(panel().parentElement).toBe(document.body);
    expect(eye().getAttribute("aria-label")).toBe("Hide card image (Charmander)");
    fireEvent.click(eye());
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(eye().getAttribute("aria-expanded")).toBe("false");
    expect(eye().getAttribute("aria-label")).toBe("Show card image (Charmander)");
  });

  it("keeps focus on the eye and leaves the paragraph's DOM children in place", () => {
    render(<Harness />);
    const parent = link().parentElement;
    if (!parent) throw new Error("missing paragraph");
    const paragraph = parent;
    const childrenBefore = [...paragraph.childNodes].map((node) => node.nodeName);
    eye().focus();
    fireEvent.click(eye());
    expect(document.activeElement).toBe(eye());
    const childrenAfter = [...paragraph.childNodes].map((node) => node.nodeName);
    expect(childrenAfter).toEqual(childrenBefore);
    expect(wrapper()).toBe(link().nextElementSibling);
    expect(screen.getByTestId("following-row").previousElementSibling).toBe(wrapper());
  });

  it("opens on link hover and stays open while the pointer reaches the panel", () => {
    render(<Harness />);
    fireEvent.mouseEnter(link());
    expect(panelImage().getAttribute("src")).toBe(IMAGE);
    fireEvent.mouseLeave(link());
    fireEvent.mouseEnter(panel());
    act(() => {
      vi.advanceTimersByTime(500); // past the close bridge
    });
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    fireEvent.mouseLeave(panel());
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("dismisses a hover preview with Escape without moving focus", () => {
    render(<Harness />);
    link().focus();
    fireEvent.focus(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    expect(document.activeElement).toBe(link());
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(document.activeElement).toBe(link());
  });

  it("dismisses a hover-opened preview with Escape while focus sits elsewhere", () => {
    // the pointer opened the preview (no focus on the anchor); a control
    // elsewhere holds focus, and Escape must close the panel without
    // dragging focus to the anchor or anywhere else
    render(<Harness />);
    fireEvent.mouseEnter(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    expect(document.activeElement).not.toBe(link());
    const neutral = screen.getByTestId("following-row");
    neutral.focus();
    expect(document.activeElement).toBe(neutral);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(document.activeElement).toBe(neutral);
    expect(eye().getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps a focus-opened preview while the anchor stays focused, even when the pointer departs", () => {
    render(<Harness />);
    link().focus();
    fireEvent.focus(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    fireEvent.mouseLeave(link());
    act(() => {
      vi.advanceTimersByTime(300); // past the close bridge
    });
    expect(screen.getByTestId("card-preview")).toBeTruthy(); // pointer left, focus stayed
    screen.getByTestId("following-row").focus(); // focus actually leaves
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("keeps the transient preview while focus leaves but the pointer stays on the trigger", () => {
    // departure order 1: focus departs first, the pointer is still hovering
    render(<Harness />);
    link().focus();
    fireEvent.focus(link());
    fireEvent.mouseEnter(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    act(() => screen.getByTestId("following-row").focus());
    act(() => {
      vi.advanceTimersByTime(500); // past the close bridge
    });
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    // departure order 2: the pointer leaves too, so both inputs are gone now
    fireEvent.mouseLeave(wrapper());
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("does not open on eye focus alone; activation still toggles", () => {
    // Native Enter/Space activation on the focused eye is browser behaviour;
    // the browser probe covers it. jsdom cannot fire it.
    render(<Harness />);
    eye().focus();
    expect(screen.queryByTestId("card-preview")).toBeNull();
    fireEvent.click(eye());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    fireEvent.click(eye());
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("opens on keyboard focus but not on a pointer-driven focus", () => {
    render(<Harness />);
    fireEvent.focus(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    fireEvent.pointerDown(link());
    fireEvent.focus(link());
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("lets a fresh keyboard focus reopen a preview dismissed while the pointer rested on it", () => {
    // Escape suppresses the stationary pointer, not the keyboard: tabbing onto
    // the link without moving the mouse is a deliberate new intent
    render(<Harness />);
    fireEvent.mouseEnter(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    fireEvent.focus(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
  });

  it("closes a pinned preview on Escape without moving focus off the eye", () => {
    // a keyboard reader who pins the preview must be able to dismiss it without
    // tabbing back to the eye: Escape closes either state and leaves focus put
    render(<Harness />);
    eye().focus();
    fireEvent.click(eye());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    expect(document.activeElement).toBe(eye());
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(document.activeElement).toBe(eye());
    // the eye still works afterwards: the Escape did not leave a stale pin
    fireEvent.click(eye());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
  });

  it("keeps a link's pointer hold when Escape removes the panel that hover opened", () => {
    // the reader hovers the link, dismisses with Escape and then reaches the
    // link with the keyboard while the pointer has not moved: the pointer is
    // still on the link, so a focus-opened panel must not be closed under it
    render(<Harness />);
    fireEvent.mouseEnter(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    fireEvent.focus(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    fireEvent.blur(link());
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByTestId("card-preview")).toBeTruthy();
  });

  it("closes a shown preview on the eye press and keeps a held pointer from reopening it", () => {
    render(<Harness />);
    // the pointer approaches over the card link, which shows the preview,
    // then settles on the eye
    fireEvent.mouseEnter(link());
    fireEvent.mouseEnter(wrapper());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    // the eye reads "Hide card image": the press closes, whatever opened it
    fireEvent.click(eye());
    expect(screen.queryByTestId("card-preview")).toBeNull();
    // the pointer never left the link, so the held pointer's next link enter is
    // the one that must be consumed: dispatching on the wrapper would assert
    // nothing, because the wrapper's enter never opens a preview
    fireEvent.mouseEnter(link());
    expect(screen.queryByTestId("card-preview")).toBeNull();
    fireEvent.mouseLeave(link());
    fireEvent.mouseMove(window); // a real hover carries pointer movement
    fireEvent.mouseEnter(link()); // a fresh deliberate hover opens again
    expect(screen.getByTestId("card-preview")).toBeTruthy();
  });

  it("opens on the first deliberate eye press from idle and closes on the next", () => {
    // pointer arrival on the eye is not a deliberate hover: the eye is a
    // control, so the press opens and the next press closes
    render(<Harness />);
    fireEvent.mouseEnter(wrapper());
    expect(screen.queryByTestId("card-preview")).toBeNull();
    fireEvent.click(eye());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    expect(eye().getAttribute("aria-label")).toBe("Hide card image (Charmander)");
    fireEvent.click(eye());
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("stays closed while the pointer is stationary after Escape and reopens on the first real hover", () => {
    render(<Harness />);
    fireEvent.mouseEnter(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    // a synthesized link re-enter with no pointer movement does not reopen;
    // the assertion sits before the wrapper entry so a wrapper that opens
    // nothing cannot mask a link that reopened
    fireEvent.mouseEnter(link());
    expect(screen.queryByTestId("card-preview")).toBeNull();
    fireEvent.mouseEnter(wrapper());
    expect(screen.queryByTestId("card-preview")).toBeNull();
    // a real deliberate hover carries movement, so the first enter opens
    fireEvent.mouseMove(window);
    fireEvent.mouseEnter(link());
    expect(screen.getByTestId("card-preview")).toBeTruthy();
  });

  it("shows the failure note when the image errors, without the image", () => {
    render(<Harness />);
    fireEvent.click(eye());
    fireEvent.error(panelImage());
    expect(failedNote().textContent).toBe("Card image could not be loaded.");
    expect(screen.getByTestId("card-preview-status").contains(failedNote())).toBe(true);
    expect(screen.queryByTestId("card-preview-image")).toBeNull();
  });

  it("retries cleanly after a failed attempt", () => {
    render(<Harness />);
    fireEvent.click(eye());
    fireEvent.error(panelImage());
    expect(failedNote()).toBeTruthy();
    fireEvent.click(eye());
    fireEvent.click(eye());
    expect(screen.queryByTestId("card-preview-failed")).toBeNull();
    expect(panelImage()).toBeTruthy();
  });

  it("gives a closed opening a fresh attempt: a late error from the detached image never fails the reopened preview", () => {
    // A detached image can still fire its error late in a real browser, so the
    // test keeps React's own native error listener and delivers the failure
    // after the attempt counter has moved on.
    const errorListeners: EventListener[] = [];
    const addSpy = vi
      .spyOn(HTMLImageElement.prototype, "addEventListener")
      .mockImplementation(function mockAdd(this: HTMLImageElement, type, listener, options) {
        if (type === "error") errorListeners.push(listener as EventListener);
        return Element.prototype.addEventListener.call(this, type, listener, options);
      });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      const firstImage = panelImage();
      expect(panel().getAttribute("data-attempt")).toBe("1");
      fireEvent.click(eye()); // close while the first image is still loading
      fireEvent.click(eye()); // reopen
      const reopened = panelImage();
      expect(reopened).not.toBe(firstImage);
      expect(panel().getAttribute("data-attempt")).toBe("2");
      // the reopened request starts hidden again, in computed style, and only
      // paints once its own load lands
      expect(getComputedStyle(reopened).visibility).toBe("hidden");
      fireEvent.load(reopened);
      expect(getComputedStyle(reopened).visibility).toBe("visible");
      expect(errorListeners.length).toBeGreaterThanOrEqual(2);
      firstImage.addEventListener("error", errorListeners[0]);
      firstImage.dispatchEvent(new Event("error"));
      firstImage.removeEventListener("error", errorListeners[0]);
      expect(screen.queryByTestId("card-preview-failed")).toBeNull();
      fireEvent.error(reopened); // the fresh image's own failure still lands
      expect(failedNote().textContent).toBe("Card image could not be loaded.");
    } finally {
      addSpy.mockRestore();
    }
  });

  it("starts a fresh attempt when the image changes on a reused open preview", () => {
    // a registry-only case: no provider remounts the preview, the same instance
    // simply receives a different card while it is still open
    const errorListeners: EventListener[] = [];
    const addSpy = vi
      .spyOn(HTMLImageElement.prototype, "addEventListener")
      .mockImplementation(function mockAdd(this: HTMLImageElement, type, listener, options) {
        if (type === "error") errorListeners.push(listener as EventListener);
        return Element.prototype.addEventListener.call(this, type, listener, options);
      });
    try {
      const { rerender } = render(<Harness image={IMAGE} />);
      fireEvent.click(eye());
      const firstImage = panelImage();
      expect(panel().getAttribute("data-attempt")).toBe("1");
      fireEvent.error(firstImage);
      expect(failedNote()).toBeTruthy();
      rerender(<Harness image={`${IMAGE}?second`} />);
      expect(panel().getAttribute("data-attempt")).toBe("2");
      expect(screen.queryByTestId("card-preview-failed")).toBeNull();
      const secondImage = panelImage();
      expect(secondImage).not.toBe(firstImage);
      fireEvent.load(secondImage);
      expect(getComputedStyle(secondImage).visibility).toBe("visible");
      // A's error arrives after B has loaded
      firstImage.dispatchEvent(new Event("error"));
      expect(screen.queryByTestId("card-preview-failed")).toBeNull();
      expect(panelImage()).toBe(secondImage);
      expect(getComputedStyle(secondImage).visibility).toBe("visible");
    } finally {
      addSpy.mockRestore();
    }
  });

  it("clamps the panel position to the 8px viewport inset and keeps focus on the eye", () => {
    render(<Harness />);
    eye().focus();
    fireEvent.click(eye());
    const panelElement = panel();
    expect(Number.parseFloat(panelElement.style.left)).toBe(8);
    expect(Number.parseFloat(panelElement.style.top)).toBe(8);
    expect(document.activeElement).toBe(eye());
  });

  it("caps the panel width only while the placement shifts it beside the trigger", () => {
    // the trigger sits mid-right on a 320x568 window: neither side fits the
    // full panel, so the placement narrows it to the left room and the caller
    // caps the box; on a wider window the cap is dropped again
    const rect = (left: number, right: number, top: number, bottom: number): DOMRect => ({
      top,
      bottom,
      height: bottom - top,
      left,
      right,
      width: right - left,
      x: left,
      y: top,
      toJSON: () => ({}),
    });
    let inner = { w: 320, h: 568 };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const left = Number.parseFloat(this.style.left || "0");
        const top = Number.parseFloat(this.style.top || "0");
        return rect(left, left + 212.44, top, top + 285.02);
      }
      return rect(188.78, 208.44, 275.39, 292.05);
    });
    const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerWidth", { get: () => inner.w, configurable: true });
    Object.defineProperty(window, "innerHeight", { get: () => inner.h, configurable: true });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      // the narrowed panel hugs the left inset with the cap applied
      expect(panel().style.maxWidth).toBe("174.78px");
      expect(Number.parseFloat(panel().style.left)).toBe(8);
      // room returns: the cap is dropped and the frame regrows
      inner = { w: 1280, h: 800 };
      fireEvent.resize(window);
      expect(panel().style.maxWidth).toBe("");
    } finally {
      if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
      if (originalHeight) Object.defineProperty(window, "innerHeight", originalHeight);
    }
  });

  it("keeps the panel's document position while the page scrolls", () => {
    // QA's fixture: the panel sits below its trigger at scrollY 2712; wheel up
    // 300 and back — the panel rides with the article and its document top
    // never moves, even at rest with the box poking past an edge
    const rect = (left: number, right: number, top: number, bottom: number): DOMRect => ({
      top,
      bottom,
      height: bottom - top,
      left,
      right,
      width: right - left,
      x: left,
      y: top,
      toJSON: () => ({}),
    });
    let scroll = { y: 2712 };
    const wrapDocTop = 3103.609375;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const left = Number.parseFloat(this.style.left || "0");
        const docTop = Number.parseFloat(this.style.top || "0");
        const top = docTop - scroll.y;
        return rect(left, left + 212.44, top, top + 285.02);
      }
      const top = wrapDocTop - scroll.y;
      return rect(517.05, 533.71, top, top + 16.65625);
    });
    const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    const originalScrollY = Object.getOwnPropertyDescriptor(window, "scrollY");
    Object.defineProperty(window, "innerWidth", { get: () => 1280, configurable: true });
    Object.defineProperty(window, "innerHeight", { get: () => 800, configurable: true });
    Object.defineProperty(window, "scrollY", { get: () => scroll.y, configurable: true });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      const initial = panel().style.top;
      expect(Number.parseFloat(initial)).toBeCloseTo(3126.265625, 3);
      scroll = { y: 2412 };
      act(() => vi.advanceTimersByTime(250));
      expect(panel().style.top).toBe(initial);
      act(() => vi.advanceTimersByTime(500));
      expect(panel().style.top).toBe(initial);
      scroll = { y: 2712 };
      act(() => vi.advanceTimersByTime(250));
      expect(panel().style.top).toBe(initial);
      expect(Number.parseFloat(panel().style.top) - 2712).toBeGreaterThan(408.266);
    } finally {
      if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
      if (originalHeight) Object.defineProperty(window, "innerHeight", originalHeight);
      if (originalScrollY) Object.defineProperty(window, "scrollY", originalScrollY);
    }
  });

  it("keeps the pending preview's document top when the image loads after a scroll", async () => {
    // the held-request fixture: the pending box is placed at its document top,
    // the page scrolls while the image request is held, then the response
    // arrives — the loaded frame must keep its document position and side
    const rect = (left: number, right: number, top: number, bottom: number): DOMRect => ({
      top,
      bottom,
      height: bottom - top,
      left,
      right,
      width: right - left,
      x: left,
      y: top,
      toJSON: () => ({}),
    });
    let scroll = { y: 2712 };
    let pending = { on: true };
    const wrapDocTop = 3103.609375;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const left = Number.parseFloat(this.style.left || "0");
        const docTop = Number.parseFloat(this.style.top || "0");
        const top = docTop - scroll.y;
        const width = pending.on ? 214.44 : 212.44;
        const height = pending.on ? 297.02 : 285.02;
        return rect(left, left + width, top, top + height);
      }
      const top = wrapDocTop - scroll.y;
      return rect(517.05, 533.71, top, top + 16.65625);
    });
    const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    const originalScrollY = Object.getOwnPropertyDescriptor(window, "scrollY");
    Object.defineProperty(window, "innerWidth", { get: () => 1280, configurable: true });
    Object.defineProperty(window, "innerHeight", { get: () => 800, configurable: true });
    Object.defineProperty(window, "scrollY", { get: () => scroll.y, configurable: true });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      const placed = panel().style.top;
      expect(Number.parseFloat(placed)).toBeCloseTo(3126.265625, 3);
      scroll = { y: 2412 };
      pending = { on: false };
      fireEvent.load(panelImage());
      await act(async () => {
        await Promise.resolve();
      });
      expect(panel().style.top).toBe(placed);
      scroll = { y: 2712 };
      act(() => vi.advanceTimersByTime(250));
      expect(panel().style.top).toBe(placed);
      expect(Number.parseFloat(panel().style.top) - 2712).toBeGreaterThan(408.266);
    } finally {
      if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
      if (originalHeight) Object.defineProperty(window, "innerHeight", originalHeight);
      if (originalScrollY) Object.defineProperty(window, "scrollY", originalScrollY);
    }
  });

  it("keeps the beside placement's document top when the pending box loads in place", async () => {
    // the 667x280 release: neither vertical side fits, the placement shifts
    // beside the eye and pins its document top, and the loaded frame must keep
    // that document top instead of re-choosing a side against the clamp
    const rect = (left: number, right: number, top: number, bottom: number): DOMRect => ({
      top,
      bottom,
      height: bottom - top,
      left,
      right,
      width: right - left,
      x: left,
      y: top,
      toJSON: () => ({}),
    });
    let loaded = { on: false };
    const wrapTop = 5871.703125;
    const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    const originalScrollY = Object.getOwnPropertyDescriptor(window, "scrollY");
    Object.defineProperty(window, "innerWidth", { get: () => 667, configurable: true });
    Object.defineProperty(window, "innerHeight", { get: () => 280, configurable: true });
    Object.defineProperty(window, "scrollY", { get: () => 5740, configurable: true });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const left = Number.parseFloat(this.style.left || "0");
        const docTop = Number.parseFloat(this.style.top || "0");
        const top = docTop - 5740;
        const height = loaded.on ? 207.578125 : 213.578125;
        const width = loaded.on ? 150.5 : 156.328125;
        return rect(left, left + width, top, top + height);
      }
      return rect(241, 249.90625, wrapTop - 5740, wrapTop - 5740 + 16.65625);
    });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      const pendingTop = panel().style.top;
      // the beside placement pins the top at the 8 px inset
      expect(Number.parseFloat(pendingTop)).toBeCloseTo(5748, 3);
      loaded = { on: true };
      fireEvent.load(panelImage());
      await act(async () => {
        await Promise.resolve();
      });
      expect(panel().style.top).toBe(pendingTop);
      act(() => vi.advanceTimersByTime(250));
      expect(panel().style.top).toBe(pendingTop);
    } finally {
      if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
      if (originalHeight) Object.defineProperty(window, "innerHeight", originalHeight);
      if (originalScrollY) Object.defineProperty(window, "scrollY", originalScrollY);
    }
  });

  it("keeps the 8 px right inset when the image fails on a narrow window", async () => {
    // the failed box fills the space to its right unless its own max-width
    // bounds it; the placement and the post-write clamp must still leave the
    // 8 px inset at 320x280
    const rect = (left: number, right: number, top: number, bottom: number): DOMRect => ({
      top,
      bottom,
      height: bottom - top,
      left,
      right,
      width: right - left,
      x: left,
      y: top,
      toJSON: () => ({}),
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const left = Number.parseFloat(this.style.left || "0");
        const failed = !!this.querySelector('[data-testid="card-preview-failed"]');
        const width = failed ? Math.min(206.44, 320 - left) : 212.44;
        const top = Number.parseFloat(this.style.top || "0");
        const height = failed ? 67.19 : 285.02;
        return rect(left, left + width, top, top + height);
      }
      return rect(188.78, 208.44, 123.39, 140.05);
    });
    const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerWidth", { get: () => 320, configurable: true });
    Object.defineProperty(window, "innerHeight", { get: () => 280, configurable: true });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      fireEvent.error(panelImage());
      await act(async () => {
        await Promise.resolve();
      });
      const left = Number.parseFloat(panel().style.left);
      const box = panel().getBoundingClientRect();
      expect(box.right).toBeLessThanOrEqual(312.01);
      expect(left).toBeCloseTo(100, 2);
    } finally {
      if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
      if (originalHeight) Object.defineProperty(window, "innerHeight", originalHeight);
    }
  });

  it("re-judges the width cap when the pending box turns into the error", async () => {
    // a short error box fits below the trigger where the tall pending box
    // could not: the cap sized for the pending state must not outlive it
    const rect = (left: number, right: number, top: number, bottom: number): DOMRect => ({
      top,
      bottom,
      height: bottom - top,
      left,
      right,
      width: right - left,
      x: left,
      y: top,
      toJSON: () => ({}),
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const left = Number.parseFloat(this.style.left || "0");
        const failed = !!this.querySelector('[data-testid="card-preview-failed"]');
        const maxWidth = this.style.maxWidth ? Number.parseFloat(this.style.maxWidth) : Infinity;
        const width = failed ? Math.min(206.44, 320 - left, maxWidth) : 212.44;
        const top = Number.parseFloat(this.style.top || "0");
        const height = failed ? 67.19 : 297.02;
        return rect(left, left + width, top, top + height);
      }
      return rect(188.78, 208.44, 20, 36.65625);
    });
    const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerWidth", { get: () => 320, configurable: true });
    Object.defineProperty(window, "innerHeight", { get: () => 340, configurable: true });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      expect(panel().style.maxWidth).not.toBe("");
      fireEvent.error(panelImage());
      await act(async () => {
        await Promise.resolve();
      });
      expect(panel().style.maxWidth).toBe("");
      const box = panel().getBoundingClientRect();
      expect(box.right).toBeLessThanOrEqual(312.01);
      expect(box.bottom).toBeLessThanOrEqual(332.01);
      // the error frame must clear the eye rectangle, not just the insets: the
      // whole frame sits below the eye so the control stays hit-testable
      expect(box.top).toBeGreaterThanOrEqual(36.65625 + 6 - 0.01);
      expect(
        box.left < 188.78 && box.right > 188.78 && box.top < 36.65625 && box.bottom > 36.65625
      ).toBe(false);
    } finally {
      if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
      if (originalHeight) Object.defineProperty(window, "innerHeight", originalHeight);
    }
  });

  it("keeps the placed panel clear of the trigger's own box on a short viewport", () => {
    // QA's 667x280 case: the trigger near the middle, the clamped panel would
    // cover it, so the placement shifts right past the trigger's right edge
    const rect = (left: number, right: number, top: number, bottom: number): DOMRect => ({
      top,
      bottom,
      height: bottom - top,
      left,
      right,
      width: right - left,
      x: left,
      y: top,
      toJSON: () => ({}),
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const left = Number.parseFloat(this.style.left || "0");
        const width = 150.5;
        return rect(left, left + width, Number.parseFloat(this.style.top || "0"), Number.parseFloat(this.style.top || "0") + 207.578);
      }
      return rect(242, 261.65625, 131.46875, 148.125);
    });
    const originalWidth = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const originalHeight = Object.getOwnPropertyDescriptor(window, "innerHeight");
    Object.defineProperty(window, "innerWidth", { get: () => 667, configurable: true });
    Object.defineProperty(window, "innerHeight", { get: () => 280, configurable: true });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      // the panel's left edge sits at least the gap past the trigger's right
      const wrapRight = 261.65625;
      expect(Number.parseFloat(panel().style.left)).toBeGreaterThanOrEqual(wrapRight + 6 - 0.01);
      expect(panel().style.maxWidth).toBe("");
    } finally {
      if (originalWidth) Object.defineProperty(window, "innerWidth", originalWidth);
      if (originalHeight) Object.defineProperty(window, "innerHeight", originalHeight);
    }
  });

  it("bounds the pending placeholder by the same height limit as the image", () => {
    render(<Harness />);
    fireEvent.click(eye());
    const rulesFor = (element: Element): string => {
      const rules: string[] = [];
      for (const sheet of document.styleSheets) {
        for (const rule of sheet.cssRules) {
          if (!isStyleRule(rule)) continue;
          const matches = element.classList.length > 0 &&
            [...element.classList].some((name) => rule.selectorText?.includes(`.${name}`));
          if (matches) rules.push(rule.style.cssText);
        }
      }
      return rules.join("\n");
    };
    // jsdom has no layout, so the guard reads the declared bound: the pending
    // box takes the image's height limit as its width through the card ratio
    // (so a narrowed panel keeps the placeholder unwarped) and keeps the same
    // aspect ratio as the image.
    expect(rulesFor(screen.getByTestId("card-preview-loading"))).toContain(
      "width: min(100%, calc(min(72vh, 28.8rem) *0.7159))"
    );
    expect(rulesFor(screen.getByTestId("card-preview-loading"))).toContain("aspect-ratio: 0.7159");
    expect(rulesFor(panelImage())).toContain("max-height: min(72vh, 28.8rem)");
  });

  it("sends no telemetry and performs no fetches", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<Harness />);
    fireEvent.mouseEnter(link());
    fireEvent.error(panelImage());
    fireEvent.click(eye());
    fireEvent.click(eye());
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("marks the shown state on the eye: crossed glyph, hide label and expanded", () => {
    render(<Harness />);
    expect(eye().getAttribute("aria-expanded")).toBe("false");
    expect(eye().getAttribute("aria-label")).toBe("Show card image (Charmander)");
    expect(eye().querySelector("svg")?.innerHTML).toContain("circle");
    expect(eye().querySelector("svg")?.innerHTML).not.toContain("M4 3.5");
    fireEvent.mouseEnter(link());
    expect(eye().getAttribute("aria-expanded")).toBe("true");
    expect(eye().getAttribute("aria-label")).toBe("Hide card image (Charmander)");
    expect(eye().getAttribute("data-open")).toBe("true");
    expect(eye().querySelector("svg")?.innerHTML).toContain("M4 3.5");
    fireEvent.mouseLeave(link());
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(eye().getAttribute("aria-expanded")).toBe("false");
    expect(eye().getAttribute("aria-label")).toBe("Show card image (Charmander)");
    expect(eye().querySelector("svg")?.innerHTML).toContain("circle");
  });

  it("writes the panel in document coordinates and leaves it with the article on scroll", () => {
    const rect = (top: number, bottom: number, height: number): DOMRect => ({
      top,
      bottom,
      height,
      left: 10,
      right: 346,
      width: 336,
      x: 10,
      y: top,
      toJSON: () => ({}),
    });
    const scrollY = { value: 0 };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const top = Number.parseFloat(this.style.top || "0") - scrollY.value;
        return rect(top, top + 200, 200);
      }
      return rect(700, 760, 60);
    });
    const original = Object.getOwnPropertyDescriptor(window, "scrollY");
    Object.defineProperty(window, "scrollY", { get: () => scrollY.value, configurable: true });
    try {
      scrollY.value = 2000;
      render(<Harness />);
      fireEvent.click(eye());
      // above placement 700 - 6 - 200 = 494, carried into document coordinates
      expect(panel().style.top).toBe("2494px");
      fireEvent.scroll(window);
      // scrolling never re-places the panel: it rides the document
      expect(panel().style.top).toBe("2494px");
    } finally {
      if (original) Object.defineProperty(window, "scrollY", original);
    }
  });

  it("parks the panel beside an off-screen trigger instead of clamping it back", () => {
    const rect = (top: number, bottom: number, height: number): DOMRect => ({
      top,
      bottom,
      height,
      left: 10,
      right: 346,
      width: 336,
      x: 10,
      y: top,
      toJSON: () => ({}),
    });
    let anchor = rect(700, 760, 60);
    const scrollY = { value: 2000 };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        const top = Number.parseFloat(this.style.top || "0") - scrollY.value;
        return rect(top, top + 200, 200);
      }
      return anchor;
    });
    const original = Object.getOwnPropertyDescriptor(window, "scrollY");
    Object.defineProperty(window, "scrollY", { get: () => scrollY.value, configurable: true });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      expect(panel().style.top).toBe("2494px");
      // the image is still loading while the article scrolls on past the
      // trigger: a re-place keeps the stored side in document coordinates —
      // the panel rides with the article above the anchor instead of being
      // clamped back onto the screen
      anchor = rect(-1608.390625, -1591.734375, 16.65625);
      fireEvent.resize(window);
      expect(panel().style.top).toBe("185.609375px");
    } finally {
      if (original) Object.defineProperty(window, "scrollY", original);
    }
  });

  it("re-clamps the written panel inside the inset when the box outgrew its measure", () => {
    const rect = (top: number, bottom: number, height: number): DOMRect => ({
      top,
      bottom,
      height,
      left: 10,
      right: 346,
      width: 336,
      x: 10,
      y: top,
      toJSON: () => ({}),
    });
    let panelReads = 0;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-testid") === "card-preview") {
        panelReads += 1;
        const height = panelReads === 1 ? 100 : 300;
        const top = Number.parseFloat(this.style.top || "0");
        return rect(top, top + height, height);
      }
      return rect(620, 700, 80);
    });
    render(<Harness />);
    fireEvent.click(eye());
    // the measured 100px box placed the panel at 514; the box really renders
    // 300px tall, so the written bound pulls the top back inside the inset
    expect(panel().style.top).toBe("460px");
  });

  it("dismisses a hover preview when the pointer presses outside and keeps the press flowing", () => {
    render(<Harness />);
    fireEvent.mouseEnter(link());
    expect(panel()).toBeTruthy();
    let propagated = false;
    screen.getByTestId("following-row").addEventListener("pointerdown", () => {
      propagated = true;
    });
    fireEvent.pointerDown(screen.getByTestId("following-row"));
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(propagated).toBe(true);
  });

  it("keeps the preview open when the press lands inside the panel", () => {
    render(<Harness />);
    fireEvent.mouseEnter(link());
    fireEvent.pointerDown(panel());
    expect(panel()).toBeTruthy();
  });

  it("keeps a pinned preview while the pointer presses outside", () => {
    render(<Harness />);
    fireEvent.click(eye());
    fireEvent.pointerDown(screen.getByTestId("following-row"));
    expect(panel()).toBeTruthy();
    fireEvent.click(eye());
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("opens a transient preview on a single tap and closes it on the next tap when hover is unavailable", () => {
    // jsdom ships no matchMedia; the component's fallback treats that as a
    // hover-capable pointer, so the tap case needs an explicit pointerless one
    const original = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      value: (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener() {},
          removeEventListener() {},
          addListener() {},
          removeListener() {},
          onchange: null,
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList,
      configurable: true,
    });
    try {
      render(<Harness />);
      fireEvent.click(eye());
      expect(panel()).toBeTruthy();
      // the tap-open preview is transient: an outside press dismisses it
      fireEvent.pointerDown(screen.getByTestId("following-row"));
      expect(screen.queryByTestId("card-preview")).toBeNull();
      // a later tap opens again, and a tap on the shown eye closes it
      fireEvent.click(eye());
      expect(panel()).toBeTruthy();
      fireEvent.click(eye());
      expect(screen.queryByTestId("card-preview")).toBeNull();
    } finally {
      if (original) Object.defineProperty(window, "matchMedia", original);
      else delete (window as { matchMedia?: unknown }).matchMedia;
    }
  });

  it("reopens on the first fresh hover after Escape", () => {
    render(<Harness />);
    fireEvent.focus(link());
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    // the pointer approaches from elsewhere, so its first deliberate enter
    // must open the preview again
    fireEvent.mouseEnter(link());
    expect(panel()).toBeTruthy();
  });

  it("resolves aria-controls to the displayed panel while a transient preview is shown", () => {
    render(<Harness />);
    fireEvent.mouseEnter(link());
    const hoverId = eye().getAttribute("aria-controls");
    expect(hoverId).toBeTruthy();
    if (!hoverId) throw new Error("missing aria-controls");
    expect(document.getElementById(hoverId)).toBe(panel());
    fireEvent.mouseLeave(link());
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(eye().getAttribute("aria-controls")).toBeNull();
    // a touch opening shows the same panel and the same relationship
    const original = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      value: (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener() {},
          removeEventListener() {},
          addListener() {},
          removeListener() {},
          onchange: null,
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList,
      configurable: true,
    });
    try {
      fireEvent.click(eye());
      const tapId = eye().getAttribute("aria-controls");
      expect(tapId).toBeTruthy();
      if (!tapId) throw new Error("missing aria-controls");
      expect(document.getElementById(tapId)).toBe(panel());
    } finally {
      if (original) Object.defineProperty(window, "matchMedia", original);
      else delete (window as { matchMedia?: unknown }).matchMedia;
    }
  });

  it("reopens on the first fresh hover after Escape with the pointer resting on the panel", () => {
    render(<Harness />);
    fireEvent.mouseEnter(link());
    fireEvent.mouseEnter(panel()); // the pointer reached the portal image
    fireEvent.mouseLeave(link()); // and so left the link, as a browser delivers
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    // the pointer was never held on a trigger, so its first deliberate enter
    // after moving away must open the preview again
    fireEvent.mouseEnter(link());
    expect(panel()).toBeTruthy();
  });

  it("closes a focus-reopened preview once focus departs, after Escape cleared a panel hold", () => {
    render(<Harness />);
    fireEvent.mouseEnter(link());
    fireEvent.mouseEnter(panel()); // the hold was set while the pointer sat on the panel
    fireEvent.mouseLeave(link()); // the pointer left the link to reach it
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    // focus reopens away from the mouse: no pointer enter fires on the way
    link().focus();
    fireEvent.focus(link());
    expect(panel()).toBeTruthy();
    // the removed panel's hold must not keep the fresh preview open: a Tab
    // departure closes it through the ordinary close bridge
    screen.getByTestId("following-row").focus();
    act(() => {
      vi.advanceTimersByTime(300); // past the close bridge
    });
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("does not instantly reopen under a pointer that was held on the trigger at Escape", () => {
    render(<Harness />);
    fireEvent.mouseEnter(link());
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("card-preview")).toBeNull();
    fireEvent.mouseEnter(link()); // the held pointer's next enter is consumed
    expect(screen.queryByTestId("card-preview")).toBeNull();
    fireEvent.mouseLeave(link());
    fireEvent.mouseEnter(link()); // a fresh deliberate enter opens
    expect(panel()).toBeTruthy();
  });

  it("styles the idle eye from the muted text token at full opacity", () => {
    render(<Harness />);
    const css = [...document.querySelectorAll("style")].map((style) => style.textContent ?? "").join("\n");
    expect(css).toContain("color:var(--text-muted)");
    expect(css).toContain("position:absolute");
    expect(css).not.toContain("opacity:0.5");
  });
});
