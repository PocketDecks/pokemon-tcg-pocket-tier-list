import { isHtmlElement, isNode } from "../components/dom-guards";

export const requireElement = <T extends Element>(value: T | null | undefined): T => {
  if (value === null || value === undefined) throw new Error("Expected an element");
  return value;
};

export const isInputElement = (value: Element | null | undefined): value is HTMLInputElement =>
  value !== null && value !== undefined && value.tagName === "INPUT";

export const isAnchorElement = (value: Element | null | undefined): value is HTMLAnchorElement =>
  value !== null && value !== undefined && value.tagName === "A";

export const requireHtmlElement = (value: Element | null | undefined): HTMLElement => {
  if (!isHtmlElement(value)) throw new Error("Expected an HTMLElement");
  return value;
};

export const requireAnchorElement = (value: Element | null | undefined): HTMLAnchorElement => {
  if (!isAnchorElement(value)) throw new Error("Expected an HTMLAnchorElement");
  return value;
};

export const requireNode = (value: EventTarget | null | undefined): Node => {
  if (!isNode(value)) throw new Error("Expected a Node");
  return value;
};
