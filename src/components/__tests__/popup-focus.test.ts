import { describe, expect, it } from "vitest";
import { takeTrigger, trackPresses } from "../popup-focus";

describe("trackPresses shared listener lifetime", () => {
  it("keeps tracking pointer presses until the last subscriber cleans up", () => {
    const stopFirst = trackPresses();
    const stopSecond = trackPresses();

    const button = document.createElement("button");
    document.body.append(button);

    stopFirst();

    button.dispatchEvent(new Event("pointerdown", { bubbles: true }));

    expect(takeTrigger()).toBe(button);

    stopSecond();
    button.remove();
  });
});
