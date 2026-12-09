import { describe, expect, it } from "vitest";
import { isElement, isHtmlElement, isNode } from "../dom-guards";

describe("dom guards", () => {
  it("separates nodes, elements and HTML elements", () => {
    const html = document.createElement("div");
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const text = document.createTextNode("x");

    expect(isNode(text)).toBe(true);
    expect(isElement(text)).toBe(false);
    expect(isElement(html)).toBe(true);
    expect(isHtmlElement(html)).toBe(true);
    expect(isHtmlElement(svg)).toBe(false);
    expect(isNode(null)).toBe(false);
    expect(isNode("div")).toBe(false);
    expect(isElement(undefined)).toBe(false);
  });

  it("reads nodes created by another document", () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const foreign = frame.contentDocument;
    if (foreign === null) throw new Error("the frame has no document");

    const html = foreign.createElement("div");
    const svg = foreign.createElementNS("http://www.w3.org/2000/svg", "svg");
    const text = foreign.createTextNode("x");

    expect(isNode(text)).toBe(true);
    expect(isElement(text)).toBe(false);
    expect(isElement(html)).toBe(true);
    expect(isHtmlElement(html)).toBe(true);
    expect(isHtmlElement(svg)).toBe(false);

    frame.remove();
  });
});
