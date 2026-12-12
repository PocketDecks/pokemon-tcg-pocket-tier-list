import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { asksForAnotherComparison, prepareAppMount } from "../../../app/app-bootstrap";

// Mirrors the served /compare markup: the page head stays for every URL, while
// the blocks that name a pair belong to the query-free comparison only.
const served = `
  <header>Site header</header>
  <div>
    <h1>Compare decks</h1>
    <p>Pick two decks to see how their numbers and card lists line up.</p>
    <div data-compare-pair=""><span>Altaria / Espeon</span><span>Charizard ex / Pidgeot</span></div>
    <section data-compare-pair=""><table><caption>Deck statistics</caption><tr><th>Power score</th><td>90.0</td></tr></table></section>
  </div>
  <section><h2>How to compare decks</h2><p>Copy</p></section>
`;

const mountServed = (search: string) => {
  document.body.innerHTML = `<div id="root">${served}</div>`;
  const root = document.getElementById("root")!;
  return { root, mount: prepareAppMount(root, search) };
};

describe("asksForAnotherComparison", () => {
  it.each(["?a=altaria-espeon", "?b=charizard-pidgeot", "?a=x&b=y", "?window=10d", "?window=all"])(
    "sees a comparison of its own in %s",
    (search) => {
      expect(asksForAnotherComparison(search)).toBe(true);
    }
  );

  it.each(["", "?", "?window=20d", "?window=unknown", "?a="])(
    "reads %s as the served comparison",
    (search) => {
      expect(asksForAnotherComparison(search)).toBe(false);
    }
  );
});

describe("prepareAppMount with a served comparison", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-app-visible");
  });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("drops the served pair before paint when the URL names another pair", () => {
    const { root } = mountServed("?a=altaria-espeon&b=charizard-pidgeot");

    expect(root.querySelectorAll("[data-compare-pair]")).toHaveLength(0);
    expect(root.textContent).toContain("Compare decks");
    expect(root.textContent).toContain("Pick two decks");
    expect(root.textContent).toContain("Site header");
    expect(root.textContent).not.toContain("Altaria / Espeon");
    expect(root.textContent).not.toContain("90.0");
  });

  it("drops the served pair when the URL asks for another window", () => {
    const { root } = mountServed("?window=10d");

    expect(root.querySelectorAll("[data-compare-pair]")).toHaveLength(0);
    expect(root.textContent).not.toContain("Deck statistics");
    expect(root.textContent).toContain("Pick two decks");
  });

  it("keeps the served pair for the query-free URL and holds it until the app is ready", () => {
    const { root, mount } = mountServed("");

    expect(root.querySelectorAll("[data-compare-pair]")).toHaveLength(2);
    expect(root.textContent).toContain("90.0");
    expect(mount.prerendered).toBe(true);
    expect(mount.mount.id).toBe("app-root");
    expect(mount.mount.style.visibility).toBe("hidden");
  });

  it("keeps the served pair when the URL names the default window", () => {
    const { root } = mountServed("?window=20d");

    expect(root.querySelectorAll("[data-compare-pair]")).toHaveLength(2);
    expect(root.textContent).toContain("90.0");
  });

  it("leaves a served page without pair blocks untouched", () => {
    document.body.innerHTML = '<div id="root"><header>Site header</header><main>Static page</main></div>';
    const root = document.getElementById("root")!;
    const mount = prepareAppMount(root, "?a=altaria-espeon");

    expect(root.textContent).toBe("Site headerStatic page");
    expect(mount.mount.id).toBe("app-root");
  });
});
