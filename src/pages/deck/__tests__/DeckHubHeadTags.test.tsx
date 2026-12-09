import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import DeckHubHeadTags from "../DeckHubHeadTags";

const renderAt = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="*" element={<DeckHubHeadTags name="Charizard ex" status="live" />} />
      </Routes>
    </MemoryRouter>
  );

const meta = (selector: string) =>
  document.head.querySelector(selector)?.getAttribute("content");

describe("DeckHubHeadTags", () => {
  it("gives the hub page the site Open Graph image and a Twitter card", () => {
    renderAt("/deck/charizard-ex");

    expect(meta('meta[property="og:image"]')).toBe("https://pocketdecks.top/og-image.webp");
    expect(meta('meta[name="twitter:card"]')).toBe("summary_large_image");
    expect(meta('meta[name="twitter:image"]')).toBe("https://pocketdecks.top/og-image.webp");
    expect(document.head.querySelectorAll('meta[property="og:image"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('meta[name="twitter:card"]')).toHaveLength(1);
  });

  it("keeps the Twitter title and description aligned with the Open Graph pair", () => {
    renderAt("/deck/charizard-ex");

    expect(meta('meta[name="twitter:title"]')).toBe(meta('meta[property="og:title"]'));
    expect(meta('meta[name="twitter:description"]')).toBe(
      meta('meta[property="og:description"]')
    );
  });
});
