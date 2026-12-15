import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MetaWindowProvider } from "../../contexts/MetaWindowContext";

const account = vi.hoisted(() => ({ value: "guest" as "loading" | "guest" | "free" | "supporter" }));

vi.mock("../../app/use-is-premium", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../app/use-is-premium")>();
  return {
    ...actual,
    useAccountState: () => account.value,
  };
});

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => (key === "a11y.premiumOnly" ? "(Premium)" : key) }),
}));

vi.mock("../NavIcon", () => ({
  __esModule: true,
  default: ({ name }: { name: string }) => <span data-testid={`icon-${name}`} />,
}));

import WindowToggle from "../WindowToggle";

const renderToggle = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MetaWindowProvider>
        <WindowToggle />
      </MetaWindowProvider>
    </QueryClientProvider>
  );

const option = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`^${name.replaceAll(".", String.raw`\.`)} ?(\\(Premium\\))?$`) });

beforeEach(() => {
  account.value = "guest";
});

describe("WindowToggle", () => {
  it("offers all four windows", () => {
    renderToggle();

    expect(option("window.10d")).toBeInTheDocument();
    expect(option("window.20d")).toBeInTheDocument();
    expect(option("window.30d")).toBeInTheDocument();
    expect(option("window.all")).toBeInTheDocument();
  });

  it("opens on the 30-day window", () => {
    renderToggle();

    expect(option("window.30d")).toHaveAttribute("aria-pressed", "true");
    expect(option("window.20d")).toHaveAttribute("aria-pressed", "false");
  });

  it("marks the toggle group with a translated label", () => {
    renderToggle();

    expect(screen.getByRole("group", { name: "window.label" })).toBeInTheDocument();
  });

  it("locks everything above 30d for a guest", () => {
    renderToggle();

    expect(option("window.30d")).not.toHaveAttribute("aria-disabled");
    expect(option("window.20d")).not.toHaveAttribute("aria-disabled");
    expect(option("window.10d")).not.toHaveAttribute("aria-disabled");
    expect(option("window.all")).not.toHaveAttribute("aria-disabled");
    expect(screen.getAllByTestId("icon-lock")).toHaveLength(3);
  });

  it("names guest 20d without the Supporter suffix", () => {
    renderToggle();

    expect(screen.getByRole("button", { name: "window.20d" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "window.10d (Premium)" })).toBeInTheDocument();
  });

  it("adds 20d for a signed-in free account", () => {
    account.value = "free";
    renderToggle();

    expect(option("window.20d")).not.toHaveAttribute("aria-disabled");
    expect(option("window.10d")).not.toHaveAttribute("aria-disabled");
    expect(option("window.all")).not.toHaveAttribute("aria-disabled");
    expect(screen.getAllByTestId("icon-lock")).toHaveLength(2);
  });

  it("unlocks every window for a supporter and none while loading", () => {
    account.value = "supporter";
    const supporter = renderToggle();
    expect(screen.queryAllByTestId("icon-lock")).toHaveLength(0);
    supporter.unmount();

    account.value = "loading";
    renderToggle();
    expect(option("window.30d")).not.toHaveAttribute("aria-disabled");
    expect(option("window.10d")).not.toHaveAttribute("aria-disabled");
  });

  it("leaves the selection alone when a locked window is clicked", async () => {
    const user = userEvent.setup();
    renderToggle();

    await user.click(option("window.10d"));

    expect(option("window.30d")).toHaveAttribute("aria-pressed", "true");
    expect(option("window.10d")).toHaveAttribute("aria-pressed", "false");
  });

  it("switches windows for a free account", async () => {
    account.value = "free";
    const user = userEvent.setup();
    renderToggle();

    await user.click(option("window.20d"));

    expect(option("window.20d")).toHaveAttribute("aria-pressed", "true");
  });

  it("unlocks every window for a supporter viewer", async () => {
    account.value = "supporter";
    const user = userEvent.setup();
    renderToggle();

    expect(option("window.10d")).not.toHaveAttribute("aria-disabled");
    expect(screen.queryAllByTestId("icon-lock")).toHaveLength(0);

    await user.click(option("window.all"));

    expect(option("window.all")).toHaveAttribute("aria-pressed", "true");
  });
});
