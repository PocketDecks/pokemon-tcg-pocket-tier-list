import { CONSENT_PENDING_ATTRIBUTE } from "../src/consent/consent-pending-keys.mjs";

const acceptedButtons = (page) =>
  page.evaluate(() => {
    const accepted = [];
    for (const button of document.querySelectorAll("button")) {
      if (/Accept All/i.test(button.textContent ?? "")) accepted.push(accepted.length);
    }
    return accepted;
  });

const hasAcceptButton = async (page) => (await acceptedButtons(page)).length > 0;

export const settleConsent = async (page, { timeout = 8000 } = {}) => {
  const started = performance.now();
  const pending = await page.evaluate((attribute) =>
    document.documentElement.hasAttribute(attribute), CONSENT_PENDING_ATTRIBUTE);
  if (!pending && !(await hasAcceptButton(page))) {
    return { action: "skip", pending, ms: 0 };
  }
  const ready = await page
    .waitForFunction(
      (attribute) =>
        !document.documentElement.hasAttribute(attribute) ||
        [...document.querySelectorAll("button")].some((button) => /Accept All/i.test(button.textContent ?? "")),
      { timeout },
      CONSENT_PENDING_ATTRIBUTE
    )
    .then(() => "resolved")
    .catch((error) => (error?.name === "TimeoutError" ? "timeout" : String(error)));
  let clicked = false;
  let gone = "settled";
  if (await hasAcceptButton(page)) {
    await page.evaluate(() => {
      const button = [...document.querySelectorAll("button")].find((b) => /Accept All/i.test(b.textContent ?? ""));
      if (button) button.click();
    });
    clicked = true;
    gone = await page
      .waitForFunction(
        () => ![...document.querySelectorAll("button")].some((b) => /Accept All/i.test(b.textContent ?? "")),
        { timeout }
      )
      .then(() => "resolved")
      .catch((error) => (error?.name === "TimeoutError" ? "timeout" : String(error)));
  }
  if (await hasAcceptButton(page)) {
    throw new Error("consent banner remained after accept: refusing to strip #app-root");
  }
  const stillPending = await page.evaluate((attribute) =>
    document.documentElement.hasAttribute(attribute), CONSENT_PENDING_ATTRIBUTE);
  if (stillPending) {
    throw new Error("consent prompt did not settle");
  }
  return { action: clicked ? "click" : "skip", pending, ready, gone, ms: Math.round(performance.now() - started) };
};
