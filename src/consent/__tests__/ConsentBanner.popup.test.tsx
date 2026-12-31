import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConsentBanner, ConsentProvider, local } from "@c15t/react";
import { useState } from "react";
import Popup from "../../components/Popup";
import { consentMessages } from "../consent-messages";

interface TranslationMessages {
  [key: string]: string;
}

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      (
        {
          "a11y.closePopup": "Close panel",
          "panel.title": "Panel title",
        } as TranslationMessages
      )[key] ?? key,
  }),
}));

const PopupBesideBanner = () => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsOpen(true)}>
        Open panel
      </button>
      <Popup isOpen={isOpen} header="panel.title" close={() => setIsOpen(false)}>
        <button type="button">Inside action</button>
      </Popup>
    </>
  );
};

const Providers = ({ children }: { children: React.ReactNode }) => (
  <ConsentProvider
    options={{
      mode: local(),
      legalLinks: { privacyPolicy: { href: "/privacy/", target: "_self" } },
      i18n: { locale: "en", messages: consentMessages },
    }}
  >
    {children}
  </ConsentProvider>
);

const Scene = ({ withBanner }: { withBanner: boolean }) => (
  <Providers>
    <PopupBesideBanner />
    {withBanner ? <ConsentBanner hideBranding legalLinks={["privacyPolicy"]} /> : null}
  </Providers>
);

const bannerControls = (card: HTMLElement) =>
  Array.from(card.querySelectorAll<HTMLElement>("a[href], button"));

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
});

describe("consent banner beside an open popup", () => {
  it("keeps the real banner card and its buttons operable while a popup is open", async () => {
    const user = userEvent.setup();
    render(
      <Providers>
        <PopupBesideBanner />
        <ConsentBanner hideBranding legalLinks={["privacyPolicy"]} />
      </Providers>
    );

    const card = await screen.findByRole("region", { name: "We value your privacy" });
    expect(card).toHaveAttribute("role", "region");

    await user.click(screen.getByRole("button", { name: "Open panel" }));
    expect(screen.getByRole("dialog", { name: "Panel title" })).toBeInTheDocument();

    expect(card.closest("[inert]")).toBeNull();
    for (const name of ["Reject All", "Accept All", "Customise"]) {
      expect(screen.getByRole("button", { name }).closest("[inert]")).toBeNull();
    }
  });

  it("moves Tab and Shift+Tab both ways between the popup and the real banner", async () => {
    const user = userEvent.setup();
    render(
      <Providers>
        <PopupBesideBanner />
        <ConsentBanner hideBranding legalLinks={["privacyPolicy"]} />
      </Providers>
    );

    const card = await screen.findByRole("region", { name: "We value your privacy" });
    const controls = bannerControls(card);
    const bannerFirst = controls[0];
    const bannerLast = controls.at(-1);

    await user.click(screen.getByRole("button", { name: "Open panel" }));
    const popupInside = screen.getByRole("button", { name: "Inside action" });
    expect(screen.getByRole("button", { name: "Close panel" })).toHaveFocus();
    await user.tab();
    expect(popupInside).toHaveFocus();
    await user.tab();
    expect(bannerFirst).toHaveFocus();

    await user.tab({ shift: true });
    expect(popupInside).toHaveFocus();
    await user.tab();
    expect(bannerFirst).toHaveFocus();

    for (let step = 0; step < controls.length - 1; step += 1) {
      await user.tab();
    }
    expect(bannerLast).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Close panel" })).toHaveFocus();

    await user.tab({ shift: true });
    expect(bannerLast).toHaveFocus();
  });

  it("keeps a banner that mounts after the popup opened operable and reachable by Tab", async () => {
    const user = userEvent.setup();
    const view = render(<Scene withBanner={false} />);

    await user.click(screen.getByRole("button", { name: "Open panel" }));
    const popupInside = screen.getByRole("button", { name: "Inside action" });
    view.rerender(<Scene withBanner />);

    const card = await screen.findByRole("region", { name: "We value your privacy" });
    await new Promise((resolve) => { setTimeout(resolve, 0); });
    expect(card.closest("[inert]")).toBeNull();
    for (const control of bannerControls(card)) {
      expect(control.closest("[inert]")).toBeNull();
    }

    popupInside.focus();
    expect(popupInside).toHaveFocus();
    await user.tab();
    expect(bannerControls(card)[0]).toHaveFocus();
    await user.tab({ shift: true });
    expect(popupInside).toHaveFocus();
  });
});
