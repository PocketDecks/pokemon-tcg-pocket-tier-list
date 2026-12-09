export const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "nodeType" in value;

export const isElement = (value: unknown): value is Element =>
  isNode(value) && value.nodeType === Node.ELEMENT_NODE;

export const isHtmlElement = (value: unknown): value is HTMLElement =>
  isElement(value) && value.namespaceURI === "http://www.w3.org/1999/xhtml";
