import { createElement } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import i18n from "../../i18n";
import ShareDeckCode from "../ShareDeckCode";

vi.mock("qrcode.react", () => ({
  QRCodeCanvas: () => (
    <>
      <canvas data-testid="qr-canvas" />
      {createElement("img", { src: "/logo.webp", style: { display: "none" } })}
    </>
  ),
}));

const CODE = "AAQAAAoAAAoAACgAACgBAg==";

describe("ShareDeckCode QR logo image", () => {
  beforeAll(async () => {
    await i18n.init();
    await i18n.changeLanguage("en");
    await i18n.loadNamespaces("translation");
  });

  it("gives the hidden QR logo preload image an empty alt", () => {
    const { container } = render(
      <ShareDeckCode deckName="hoopa-ex-b4-103" code={CODE} energyCount={1} />
    );
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute("alt", "");
    expect(screen.getByTestId("qr-canvas")).toBeInTheDocument();
  });
});
