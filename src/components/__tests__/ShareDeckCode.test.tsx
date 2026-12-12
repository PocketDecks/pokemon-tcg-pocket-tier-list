import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import i18n from "../../i18n";
import ShareDeckCode from "../ShareDeckCode";

// jsdom lacks canvas; stand in a labelled image.
vi.mock("qrcode.react", () => ({
  QRCodeCanvas: (props: { title?: string }) => (
    <img aria-label={props.title ?? ""} alt={props.title ?? ""} />
  ),
}));

const CODE = "AAQAAAoAAAoAACgAACgBAg==";

describe("ShareDeckCode", () => {
  beforeAll(async () => {
    await i18n.init();
    await i18n.changeLanguage("en");
    await i18n.loadNamespaces("translation");
  });

  it("renders the QR, the raw code and the single download action", () => {
    render(<ShareDeckCode deckName="hoopa-ex-b4-103" code={CODE} energyCount={1} />);

    expect(screen.getByRole("img")).toHaveAttribute("aria-label", expect.stringContaining("hoopa"));
    expect(screen.getByText(CODE)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /download qr/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /copy/i })).toBeNull();
  });

  it("downloads the QR canvas as a PNG", async () => {
    const clicked: { href: string; download: string }[] = [];
    const toDataURL = vi.fn(() => "data:image/png;base64,abc");
    const sendCanvas = document.createElement("canvas");
    Object.defineProperty(sendCanvas, "toDataURL", { value: toDataURL });
    const originalCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const element = originalCreate(tag);
      if (tag === "a") {
        const anchor = element as HTMLAnchorElement;
        anchor.click = () => clicked.push({ href: anchor.href, download: anchor.download });
      }
      return element;
    });
    // Replace the tile's own first canvas with the controlled one, so the
    // production lookup runs for real instead of a global stub supplying it.
    const originalTileQuery = HTMLDivElement.prototype.querySelector;
    vi.spyOn(HTMLDivElement.prototype, "querySelector").mockImplementation(function (this: HTMLDivElement, selector: string) {
      if (selector === "canvas") return sendCanvas;
      return originalTileQuery.call(this, selector);
    });

    render(<ShareDeckCode deckName="hoopa-ex-b4-103" code={CODE} energyCount={1} />);
    await userEvent.click(screen.getByRole("button", { name: /download qr/i }));

    expect(toDataURL).toHaveBeenCalledWith("image/png");
    expect(clicked).toEqual([{ href: "data:image/png;base64,abc", download: "hoopa-ex-b4-103.png" }]);
    vi.restoreAllMocks();
  });

  it("does nothing on Download QR when the tile holds no canvas", async () => {
    const clicked: { href: string; download: string }[] = [];
    const originalCreate = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
      const element = originalCreate(tag);
      if (tag === "a") {
        const anchor = element as HTMLAnchorElement;
        anchor.click = () => clicked.push({ href: anchor.href, download: anchor.download });
      }
      return element;
    });
    // An empty tile stands in for a broken QR ref: the production lookup
    // finds no canvas, so the click must produce no download at all.
    vi.spyOn(HTMLDivElement.prototype, "querySelector").mockImplementation(function (
      this: HTMLDivElement,
      selector: string
    ) {
      if (selector === "canvas") return null;
      return HTMLDivElement.prototype.querySelector.call(this, selector);
    });

    render(<ShareDeckCode deckName="hoopa-ex-b4-103" code={CODE} energyCount={1} />);
    await userEvent.click(screen.getByRole("button", { name: /download qr/i }));

    expect(clicked).toEqual([]);
    vi.restoreAllMocks();
  });
});
