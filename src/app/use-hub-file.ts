import { useQuery } from "@tanstack/react-query";

export interface HubEraSighting {
  era: string;
  date: string;
}

export interface HubVariantRecord {
  variant: string;
  name: string;
  firstSeen: string;
  lastSeen: string;
  peakShare: number | null;
  peakDate: string | null;
  cards: string[];
  eras?: HubEraSighting[];
}

export interface HubFile {
  hub: string;
  name: string;
  variants: HubVariantRecord[];
}

const isHubEraSighting = (value: unknown): value is HubEraSighting =>
  typeof value === "object" &&
  value !== null &&
  "era" in value &&
  typeof value.era === "string" &&
  "date" in value &&
  typeof value.date === "string";

const isHubVariantRecord = (value: unknown): value is HubVariantRecord => {
  if (typeof value !== "object" || value === null) return false;
  if (!("variant" in value) || typeof value.variant !== "string") return false;
  if (!("name" in value) || typeof value.name !== "string") return false;
  if (!("firstSeen" in value) || typeof value.firstSeen !== "string") return false;
  if (!("lastSeen" in value) || typeof value.lastSeen !== "string") return false;
  if (!("peakShare" in value) || (value.peakShare !== null && typeof value.peakShare !== "number")) return false;
  if (!("peakDate" in value) || (value.peakDate !== null && typeof value.peakDate !== "string")) return false;
  if (!("cards" in value) || !Array.isArray(value.cards) || !value.cards.every((card) => typeof card === "string")) return false;
  if ("eras" in value && value.eras !== undefined && (!Array.isArray(value.eras) || !value.eras.every(isHubEraSighting))) return false;
  return true;
};

const isHubFile = (value: unknown): value is HubFile => {
  if (typeof value !== "object" || value === null) return false;
  if (!("hub" in value) || typeof value.hub !== "string") return false;
  if (!("name" in value) || typeof value.name !== "string") return false;
  if (!("variants" in value) || !Array.isArray(value.variants) || !value.variants.every(isHubVariantRecord)) return false;
  return true;
};

const fetchHubFile = async (hub: string): Promise<HubFile> => {
  const response = await fetch(`/data/hubs/${encodeURIComponent(hub)}.json`);
  if (!response.ok) {
    throw new Error(`Failed to fetch hub ${hub}: ${response.status} ${response.statusText}`);
  }
  const data: unknown = await response.json();
  if (!isHubFile(data)) throw new Error(`Hub ${hub} has an invalid shape`);
  return data;
};

export const useHubFile = (hub: string | undefined) =>
  useQuery({
    queryKey: ["hub-file", hub],
    queryFn: () => fetchHubFile(hub ?? ""),
    enabled: Boolean(hub),
  });
