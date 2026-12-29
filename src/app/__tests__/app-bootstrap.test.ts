import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prepareAppMount } from "../app-bootstrap";

const rootElement = (): HTMLElement => {
  const root = document.getElementById("root");
  if (!root) throw new Error("missing root element");
  return root;
};

describe("prepareAppMount", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-app-visible");
    document.body.innerHTML = "";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("keeps prerendered content until the app is ready", () => {
    document.body.innerHTML = '<div id="root"><main>Static page</main></div>';
    const root = rootElement();
    const mount = prepareAppMount(root);

    expect(root.textContent).toBe("Static page");
    expect(mount.mount.id).toBe("app-root");
    expect(mount.mount.style.visibility).toBe("hidden");
  });

  it("swaps the app when the route is ready", () => {
    document.body.innerHTML = '<div id="root"><main>Static page</main></div>';
    const root = rootElement();
    const mount = prepareAppMount(root);
    mount.mount.innerHTML = "<main>Client page</main>";

    mount.swap();

    expect(root.textContent).toBe("");
    expect(mount.mount.textContent).toBe("Client page");
    expect(mount.mount.style.visibility).toBe("");
    expect(document.documentElement.dataset.appVisible).toBe("true");
  });

  it("swaps the app once when swap is called repeatedly", () => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Object.defineProperty(window, "scrollY", { configurable: true, value: 240 });
    document.body.innerHTML = '<div id="root"><main>Static page</main></div>';
    const root = rootElement();
    const mount = prepareAppMount(root);
    mount.mount.innerHTML = "<main>Client page</main>";

    mount.swap();
    mount.swap();

    expect(root.textContent).toBe("");
    expect(mount.mount.textContent).toBe("Client page");
    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledWith(0, 240);
  });

  it("keeps prerendered content when the cap is cancelled", () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="root"><main>Static page</main></div>';
    const root = rootElement();
    const mount = prepareAppMount(root);

    const cancel = mount.startCap(4000);
    cancel();
    vi.advanceTimersByTime(4000);

    expect(root.textContent).toBe("Static page");
  });

  it("swaps at the cap", () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="root"><main>Static page</main></div>';
    const root = rootElement();
    const mount = prepareAppMount(root);
    mount.startCap(4000);

    vi.advanceTimersByTime(3999);
    expect(root.textContent).toBe("Static page");
    vi.advanceTimersByTime(1);
    expect(root.textContent).toBe("");
  });

  it("mounts immediately when root is empty", () => {
    document.body.innerHTML = '<div id="root"></div>';
    const root = rootElement();
    const mount = prepareAppMount(root);

    expect(mount.mount).toBe(root);
    expect(mount.prerendered).toBe(false);
    expect(document.documentElement.dataset.appVisible).toBe("true");
  });
});
