import { describe, it, expect } from "vitest";
import { createInstance } from "i18next";
import en from "../en_translation.json";
import de from "../de_translation.json";
import es from "../es_translation.json";
import fr from "../fr_translation.json";
import itTranslation from "../it_translation.json";
import ja from "../ja_translation.json";
import ko from "../ko_translation.json";
import pt from "../pt_translation.json";
import ro from "../ro_translation.json";
import zhCN from "../zh-CN_translation.json";
import zhTW from "../zh-TW_translation.json";
import enSeo from "../en_seo.json";
import jaSeo from "../ja_seo.json";
import { isJsonObject } from "../../app/json";
import type { JsonObject } from "../../app/json";

const jsonObjectOf = (value: unknown, label: string): JsonObject => {
  if (!isJsonObject(value)) throw new Error(`${label} is not an object`);
  return value;
};

const withoutOldSubscriptionLabel = (localeData: unknown) => {
  const copy = structuredClone(jsonObjectOf(localeData, "locale"));
  const feedback = copy.feedback;
  if (isJsonObject(feedback)) {
    const categories = feedback.categories;
    if (isJsonObject(categories)) delete categories.stripe;
  }
  return copy;
};
const readStats = (localeData: LocaleData, key: string): string => {
  const statistics = jsonObjectOf(localeData.statistics, "statistics");
  const value = statistics[key];
  if (typeof value !== "string") throw new Error(`statistics.${key} is not a string`);
  return value;
};
const locales = {
  en,
  de,
  es,
  fr,
  it: itTranslation,
  ja,
  ko,
  pt,
  ro,
  "zh-CN": zhCN,
  "zh-TW": zhTW,
};

type LocaleData = JsonObject;

interface CanadaNames {
  [locale: string]: string;
}

const canadaNames: CanadaNames = {
  de: "Kanada",
  en: "Canada",
  es: "Canadá",
  fr: "Canada",
  it: "Canada",
  ja: "カナダ",
  ko: "캐나다",
  pt: "Canadá",
  ro: "Canada",
  "zh-CN": "加拿大",
  "zh-TW": "加拿大",
};

export const flattenKeys = (obj: JsonObject, prefix = ""): string[] =>
  Object.entries(obj).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (isJsonObject(value)) {
      return flattenKeys(value, path);
    }
    return [path];
  });

const PLURAL_PATTERN =
  /^(?:feedback\.rateLimitedFor|compare\.gameCount|deckHub\.(?:liveSummary|coreScope|showRareCards|copiesLine|listsLine))(?:_(?:zero|one|two|few|many|other))?$/;

const comparableKeys = (obj: JsonObject) =>
  flattenKeys(obj).map((key) =>
    PLURAL_PATTERN.test(key) ? key.replace(/_(?:zero|one|two|few|many|other)$/, "") : key
  );

describe("translation key parity", () => {
  const englishKeys = comparableKeys(en).sort();

  it.each(Object.entries(locales))(
    "%s has every key that en_translation.json has",
    (_localeName, localeData) => {
      void _localeName;
      const localeKeys = new Set(comparableKeys(localeData));
      const missing = englishKeys.filter((key) => !localeKeys.has(key));
      expect(missing).toEqual([]);
    }
  );

  it("every locale has no keys that en_translation.json lacks", () => {
    const englishSet = new Set(englishKeys);
    for (const [, localeData] of Object.entries(locales)) {
      const stale = comparableKeys(localeData).filter(
        (key) => !englishSet.has(key)
      );
      expect(stale).toEqual([]);
    }
  });


  it("names Stripe in the old subscription feedback label of every locale", () => {
    for (const [path, localeData] of Object.entries(locales)) {
      const label = (localeData as { feedback: { categories: Record<string, string> } }).feedback
        .categories.stripe;
      expect(label, path).toMatch(/Stripe/);
    }
  });

  it("contains no removed payment processor or wind-down copy outside that label", () => {
    const localeDataSet: [string, unknown][] = [
      ...Object.entries(locales).map(([path, data]): [string, unknown] => [path, withoutOldSubscriptionLabel(data)]),
      ["en_seo", enSeo],
      ["ja_seo", jaSeo],
    ];
    for (const [path, localeData] of localeDataSet) {
      const strings = Object.values(jsonObjectOf(localeData, path));
      const collect = (value: unknown): string[] =>
        typeof value === "string"
          ? [value]
          : value && typeof value === "object"
            ? Object.values(value).flatMap(collect)
            : [];
      expect(collect(strings).join(" ")).not.toMatch(/stripe|wind.?down/i);
    }
  });

  it.each(Object.entries(locales))("%s consent copy names Canada", (locale, localeData) => {
    const consent = (localeData as { privacyPage: { consent: { heading: string; body: string } } })
      .privacyPage.consent;
    expect(consent.heading).toContain(canadaNames[locale]);
    expect(consent.body).toContain(canadaNames[locale]);
  });

  interface AdFreeSupporterCopy {
    [locale: string]: string;
  }

  const adFreeSupporterCopy: AdFreeSupporterCopy = {
    de: "Unterstützer sehen keine Werbung.",
    en: "Supporters do not see ads.",
    es: "Los colaboradores no ven anuncios.",
    fr: "Les soutiens ne voient pas de publicité.",
    it: "I sostenitori non vedono annunci.",
    ja: "サポーター会員には広告は表示されません。",
    ko: "서포터에게는 광고가 표시되지 않습니다.",
    pt: "Os apoiantes não veem anúncios.",
    ro: "Susținătorii nu văd reclame.",
    "zh-CN": "支持者用户不会看到广告。",
    "zh-TW": "支持者使用者不會看到廣告。",
  };

  it.each(Object.entries(locales))("%s describes Supporter ad-free users neutrally", (locale, localeData) => {
    const body = (localeData as { privacyPage: { rights: { body: string } } }).privacyPage.rights.body;
    expect(body).toContain(adFreeSupporterCopy[locale]);
  });
});

// Only en and ja ship SEO prose; the other nine fall back to English.
describe("seo namespace key parity", () => {
  it("ja_seo.json has every key that en_seo.json has", () => {
    const englishKeys = new Set(flattenKeys(enSeo));
    const japaneseKeys = new Set(flattenKeys(jaSeo));
    expect(englishKeys.size).toBeGreaterThan(0);
    expect([...englishKeys].filter((key) => !japaneseKeys.has(key))).toEqual([]);
  });

  it("ja_seo.json has no keys that en_seo.json lacks", () => {
    const englishKeys = new Set(flattenKeys(enSeo));
    const stale = flattenKeys(jaSeo as JsonObject).filter(
      (key) => !englishKeys.has(key)
    );
    expect(stale).toEqual([]);
  });
});

describe("weeklyUpdates copy", () => {
  const MONDAY =
    /monday|montag|lunes|lundi|lunedì|segunda|luni|月曜|월요일|星期一|週一/i;

  interface Cadence {
    [locale: string]: RegExp;
  }

  const CADENCE: Cadence = {
    en: /four times a week/,
    de: /viermal pro Woche/,
    es: /cuatro veces por semana/,
    fr: /quatre fois par semaine/,
    it: /quattro volte a settimana/,
    ja: /週4回/,
    ko: /주 4회/,
    pt: /quatro vezes por semana/,
    ro: /de patru ori pe săptămână/,
    "zh-CN": /一周更新四次/,
    "zh-TW": /一週更新四次/,
  };

  it.each(Object.entries(locales))("%s says neither Monday nor weekly", (localeName, localeData) => {
    const block = (localeData as { features: { weeklyUpdates: { title: string; description: string } } })
      .features.weeklyUpdates;
    const text = `${block.title} ${block.description}`;
    expect(text).not.toMatch(/weekly/i);
    expect(text).not.toMatch(MONDAY);
    expect(text).toMatch(CADENCE[localeName]);
  });
});

describe("plural families", () => {
  const COUNTS = [1, 2, 19, 20, 101];
  const SUFFIX_PATTERN = /_(zero|one|two|few|many|other)$/;

  const pluralSuffixes = (localeData: LocaleData): string[] =>
    flattenKeys(localeData)
      .flatMap((key) => (key.startsWith("compare.gameCount") ? [key.match(SUFFIX_PATTERN)?.[1]] : []))
      .filter((suffix): suffix is string => suffix !== undefined);

  it.each(Object.entries(locales))(
    "%s carries every game count plural category its language needs",
    (locale, localeData) => {
      const needed = new Set(COUNTS.map((count) => new Intl.PluralRules(locale).select(count)));
      const present = new Set(pluralSuffixes(localeData));

      expect([...needed].filter((category) => !present.has(category))).toEqual([]);
    }
  );

  it.each(Object.entries(locales))(
    "%s renders every game count with its number visible",
    async (locale, localeData) => {
      const instance = createInstance();
      await instance.init({
        lng: locale,
        fallbackLng: false,
        resources: { [locale]: { translation: localeData } },
        interpolation: { escapeValue: false },
      });

      for (const count of COUNTS) {
        const rendered = instance.t("compare.gameCount", { count });
        expect(rendered).toContain(String(count));
        expect(rendered).not.toBe("compare.gameCount");
      }
    }
  );

  it("renders Romanian game counts in the few and other forms", async () => {
    const instance = createInstance();
    await instance.init({
      lng: "ro",
      fallbackLng: false,
      resources: { ro: { translation: ro } },
      interpolation: { escapeValue: false },
    });

    const render = (count: number) => instance.t("compare.gameCount", { count });

    expect(render(1)).toBe("1 meci");
    expect(render(2)).toBe("2 meciuri");
    expect(render(19)).toBe("19 meciuri");
    expect(render(20)).toBe("20 de meciuri");
    expect(render(101)).toBe("101 meciuri");
  });

  it("renders Romanian deck hub counts in Romanian at every sampled count", async () => {
    const instance = createInstance();
    await instance.init({
      lng: "ro",
      fallbackLng: false,
      resources: { ro: { translation: ro } },
      interpolation: { escapeValue: false },
    });

    const keys = [
      "deckHub.liveSummary",
      "deckHub.coreScope",
      "deckHub.showRareCards",
      "deckHub.copiesLine",
      "deckHub.listsLine",
    ];

    for (const key of keys) {
      for (const count of [0, 2, 101]) {
        const result = instance.t(key, {
          count,
          returnDetails: true,
          listsPhrase: "2 liste",
        }) as { res: string; exactUsedKey: string };
        expect(result.res).toContain(String(count));
        expect(result.exactUsedKey.endsWith("_few"), `${key} ${count}`).toBe(true);
      }
    }
  });
});

describe("statistics matrix labels", () => {

  it.each(Object.entries(locales).filter(([locale]) => locale !== "en"))(
    "%s labels the archetype column in its own words",
    (_locale, localeData) => {
      const label = readStats(localeData, "deckArchetype");
      expect(label.trim()).not.toBe("");
      expect(label).not.toBe(readStats(en, "deckArchetype"));
    }
  );

  it.each(Object.entries(locales))("%s carries every cellTitle placeholder", (_locale, localeData) => {
    const title = readStats(localeData, "cellTitle");
    expect(title).toContain("{{winRate}}");
    expect(title).toContain("{{deck}}");
    expect(title).toContain("{{games}}");
  });
});

describe("compare section headings", () => {
  it.each(Object.entries(locales))("%s titles head-to-head and matchups differently", (_locale, localeData) => {
    const compare = localeData.compare as Record<string, string>;
    expect(compare.matchupHeading).not.toBe(compare.headToHead);
  });
});

describe("hub stat labels", () => {
  const STAT_KEYS = ["statWinRate", "statMetaShare"] as const;

  const readLabel = (localeData: LocaleData, key: (typeof STAT_KEYS)[number]): string => {
    const deckHub = jsonObjectOf(localeData.deckHub, "deckHub");
    const value = deckHub[key];
    if (typeof value !== "string") throw new Error(`deckHub.${key} is not a string`);
    return value;
  };

  it.each(Object.entries(locales).filter(([locale]) => locale !== "en"))(
    "%s names the top-ranked variant instead of the English superlative",
    (_locale, localeData) => {
      for (const key of STAT_KEYS) {
        const label = readLabel(localeData, key);
        expect(label.trim()).not.toBe("");
        expect(label).not.toBe(readLabel(en, key));
      }
    }
  );
});
