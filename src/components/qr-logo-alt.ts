import { useEffect, useState } from "react";
import type { RefObject } from "react";

export const useQrLogoAlt = (
  hostRef: RefObject<HTMLElement | null>
): ((node: HTMLElement | null) => void) => {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!host) return;
    const img = host.querySelector("img");
    if (img && !img.hasAttribute("alt")) img.setAttribute("alt", "");
  }, [host]);
  return (node) => {
    hostRef.current = node;
    setHost(node);
  };
};
