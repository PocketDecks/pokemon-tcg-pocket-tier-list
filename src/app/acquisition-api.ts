/** Acquisition metadata for the collection section: pack names, pack points
 * and trade costs from the generated subset of the installed catalogue's
 * collection export. The subset loads lazily, only when the section renders,
 * so the full catalogue never enters the startup bundle. Unknown or failed
 * loads leave the amounts out rather than inventing them. */

export interface AcquisitionEntry {
  pack?: string;
  packPoints?: number;
  tradeCost?: number;
}

export type AcquisitionMap = Record<string, AcquisitionEntry>;

/** Generic source categories the catalogue records instead of a pack name.
 * These are translated through the locale files rather than shown verbatim;
 * proper pack names always pass through unchanged. */
export type GenericSourceKey = "shop" | "missions" | "premiumMissions" | "wonderPick" | "campaign" | "promo";

export const genericSourceKey = (pack: string): GenericSourceKey | null => {
  const value = pack.trim().toLowerCase();
  if (value === "shop") return "shop";
  if (value === "missions") return "missions";
  if (value === "premium missions") return "premiumMissions";
  if (value === "wonder pick") return "wonderPick";
  if (value === "campaign") return "campaign";
  if (/^promo([ -][a-z0-9]+)?$/.test(value)) return "promo";
  return null;
};

export type AcquisitionLabels = {
  fromPack: string;
  packPoints: string;
  viaTrade: string;
  unknown: string;
  sources?: Partial<Record<GenericSourceKey, string>>;
};

let cache: AcquisitionMap | null = null;

const isEntry = (value: unknown): value is AcquisitionEntry => {
  if (value === null || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  const packOk = entry.p === undefined || typeof entry.p === "string";
  const pointsOk = entry.pp === undefined || typeof entry.pp === "number";
  const tradeOk = entry.tc === undefined || typeof entry.tc === "number";
  return packOk && pointsOk && tradeOk;
};

export const loadAcquisition = async (): Promise<AcquisitionMap> => {
  if (cache) return cache;
  try {
    const module = await import("../content/acquisition.min.json");
    const data = (module as { default?: unknown }).default ?? module;
    const map: AcquisitionMap = {};
    for (const [id, entry] of Object.entries(data as Record<string, unknown>)) {
      if (!isEntry(entry)) continue;
      const packed = entry as { p?: unknown; pp?: unknown; tc?: unknown };
      map[id] = {
        pack: typeof packed.p === "string" ? packed.p : undefined,
        packPoints: typeof packed.pp === "number" ? packed.pp : undefined,
        tradeCost: typeof packed.tc === "number" ? packed.tc : undefined,
      };
    }
    cache = map;
    return map;
  } catch (error) {
    console.error("acquisition subset load failed:", error);
    cache = {};
    return cache;
  }
};

export const resetAcquisitionCache = (): void => {
  cache = null;
};

/** The rendered guidance line for one marked card. Amounts appear only when
 * the verified subset supplies them; costs carry a changing-values caveat in
 * the section text. Generic source categories use the supplied translations;
 * proper pack names pass through unchanged. */
export const acquisitionText = (id: string, map: AcquisitionMap, labels: AcquisitionLabels): string => {
  const entry = map[id];
  if (!entry) return labels.unknown;
  const amounts: string[] = [];
  if (entry.packPoints !== undefined) amounts.push(`${labels.packPoints}: ${entry.packPoints}`);
  if (entry.tradeCost !== undefined) amounts.push(`${labels.viaTrade}: ${entry.tradeCost}`);
  const generic = entry.pack ? genericSourceKey(entry.pack) : null;
  if (generic && labels.sources?.[generic]) {
    return amounts.length > 0 ? `${labels.sources[generic]} (${amounts.join(", ")})` : labels.sources[generic];
  }
  if (entry.pack && amounts.length > 0) return `${labels.fromPack}: ${entry.pack} (${amounts.join(", ")})`;
  if (entry.pack) return `${labels.fromPack}: ${entry.pack}`;
  if (amounts.length > 0) return amounts.join(", ");
  return labels.unknown;
};
