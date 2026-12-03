import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CardPreviewToggle from "../CardPreviewToggle";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      (
        {
          "pilotGuide.previewOpen": "Show card image",
          "pilotGuide.previewClose": "Hide card image",
          "pilotGuide.previewError": "Card image could not be loaded.",
        } as Record<string, string>
      )[key] ?? key,
  }),
}));

const IMAGE = "https://raw.githubusercontent.com/PocketDecks/pokemon-tcg-pocket-cards/refs/heads/main/images/webp/cards/b2b/007.webp";

const renderToggle = () =>
  render(<CardPreviewToggle image={IMAGE} alt="Charmander" />);

const eye = () => screen.getByTestId("card-preview-toggle");
const preview = () => screen.getByTestId("card-preview");
const previewImage = () => screen.getByTestId("card-preview-image");
const failedNote = () => screen.getByTestId("card-preview-failed");

describe("card preview toggle", () => {
  it("loads no image until the eye is pressed", () => {
    renderToggle();
    expect(document.querySelector("img")).toBeNull();
    expect(screen.queryByTestId("card-preview")).toBeNull();
  });

  it("opens the exact card image and closes it again from the same eye", async () => {
    const user = userEvent.setup();
    renderToggle();
    await user.click(eye());
    expect(previewImage().getAttribute("src")).toBe(IMAGE);
    expect(previewImage().getAttribute("alt")).toBe("Charmander");
    expect(eye().getAttribute("aria-expanded")).toBe("true");
    await user.click(eye());
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(eye().getAttribute("aria-expanded")).toBe("false");
  });

  it("opens with Enter and Space, keeping focus on the eye", async () => {
    const user = userEvent.setup();
    renderToggle();
    eye().focus();
    await user.keyboard("{Enter}");
    expect(previewImage()).toBeTruthy();
    expect(document.activeElement).toBe(eye());
    await user.keyboard(" ");
    expect(screen.queryByTestId("card-preview")).toBeNull();
    expect(document.activeElement).toBe(eye());
  });

  it("names the eye after its action in both states", async () => {
    const user = userEvent.setup();
    renderToggle();
    expect(eye().getAttribute("aria-label")).toBe("Show card image");
    await user.click(eye());
    expect(eye().getAttribute("aria-label")).toBe("Hide card image");
  });

  it("is not a modal: no dialog role and the page keeps its scroll position", async () => {
    const user = userEvent.setup();
    renderToggle();
    await user.click(eye());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(preview().getAttribute("role")).toBe("figure");
    expect(document.body.getAttribute("style")).toBeNull();
  });

  it("labels the preview figure with the card name", async () => {
    const user = userEvent.setup();
    renderToggle();
    await user.click(eye());
    expect(preview().getAttribute("aria-label")).toBe("Charmander");
  });

  it("shows the failure note when the image errors, without the image", async () => {
    const user = userEvent.setup();
    renderToggle();
    await user.click(eye());
    fireEvent.error(previewImage());
    expect(failedNote().textContent).toBe("Card image could not be loaded.");
    expect(screen.queryByTestId("card-preview-image")).toBeNull();
  });

  it("gives a closed opening a fresh attempt: a late error from the detached image never fails the reopened preview", async () => {
    // A detached image can still fire its error late in a real browser, so the
    // test keeps React's own native error listener and invokes it after the
    // attempt counter has moved on.
    const user = userEvent.setup();
    const errorListeners: EventListener[] = [];
    const addSpy = vi
      .spyOn(HTMLImageElement.prototype, "addEventListener")
      .mockImplementation(function mockAdd(this: HTMLImageElement, type, listener, options) {
        if (type === "error") errorListeners.push(listener as EventListener);
        return Element.prototype.addEventListener.call(this, type, listener, options);
      });
    try {
      renderToggle();
      await user.click(eye());
      const firstImage = previewImage();
      expect(firstImage.getAttribute("data-attempt")).toBe("1");
      await user.click(eye()); // close while the first image is still loading
      await user.click(eye()); // reopen
      const reopened = previewImage();
      expect(reopened).not.toBe(firstImage);
      expect(reopened.getAttribute("data-attempt")).toBe("3");
      expect(errorListeners.length).toBeGreaterThanOrEqual(2);
      // Deliver the stale failure the way a real browser would: the detached
      // image still carries its React listener and fires on it.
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

  it("retries cleanly after a failed attempt", async () => {
    const user = userEvent.setup();
    renderToggle();
    await user.click(eye());
    fireEvent.error(previewImage());
    expect(failedNote()).toBeTruthy();
    await user.click(eye());
    await user.click(eye());
    expect(screen.queryByTestId("card-preview-failed")).toBeNull();
    expect(previewImage()).toBeTruthy();
  });

  it("sends no telemetry and performs no fetches", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    renderToggle();
    await user.click(eye());
    fireEvent.error(previewImage());
    await user.click(eye());
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
