import { useMemo } from "react";
import { useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { splitLocale } from "./locale-route";
import { expansionCode } from "./expansion-policy.mjs";
import { ALL_EXPANSIONS } from "./constants";
import { newestCoveredExpansion } from "./expansion-feed.mjs";
import type { ExpansionType } from "./use-expansions";
import { useDecks } from "./use-decks";
import useExpansions from "./use-expansions";
import { useSocialHead } from "./use-social-head";
import type { SocialHeadTag } from "./use-social-head";

const SITE_URL = "https://pocketdecks.top";

export interface RouteHead {
  title: string;
  description: string;
}

interface HeadCopy {
  [path: string]: RouteHead;
}

const EN_COPY: HeadCopy = {
  "/": {
    title: "Pokemon TCG Pocket Best Decks & Tier List | Top Pocket Decks",
    description:
      "Pokemon TCG Pocket best decks and tier list, ranked from tournament results. See win rates and matchups.",
  },
  "/tier-list": {
    title: "Pokemon TCG Pocket Tier List: Best Decks | Top Pocket Decks",
    description:
      "Pokemon TCG Pocket tier list, ranked by power score from tournament data, updated four times a week. Tiers, win rates, matchups.",
  },
  "/cards-list": {
    title: "Pokemon TCG Pocket Card Tier List: Best Cards | Top Pocket Decks",
    description:
      "Which Pokemon TCG Pocket cards actually win games. Card rankings scored from tournament deck lists, refreshed with every pipeline run.",
  },
  "/expansion-list": {
    title: "Pokemon TCG Pocket Expansions & Set List | Top Pocket Decks",
    description:
      "All Pokemon TCG Pocket expansions with card counts and meta impact, tracked since Genetic Apex.",
  },
  "/statistics": {
    title: "Pokemon TCG Pocket Meta Statistics & Trends | Top Pocket Decks",
    description:
      "Pokemon TCG Pocket meta share, weekly deck movement and matchup statistics computed from tournament results. See which decks are rising or falling.",
  },
  "/deck": {
    title: "Browse Pokemon TCG Pocket Deck Profiles | Top Pocket Decks",
    description:
      "Every ranked Pokemon TCG Pocket deck with card lists, matchups and win rates. Pick an archetype to see its full profile.",
  },
  "/compare": {
    title: "Compare Pokemon TCG Pocket Decks Side by Side | Top Pocket Decks",
    description:
      "Compare two Pokemon TCG Pocket decks side by side: power score, tier, meta share, head-to-head win rate and the cards each list runs.",
  },
  "/about": {
    title: "About Top Pocket Decks: Methodology & Data Sources",
    description:
      "How Top Pocket Decks ranks Pokemon TCG Pocket decks from Limitless tournament data, and who maintains the project.",
  },
  "/premium": {
    title: "Become a Supporter | Top Pocket Decks",
    description:
      "Support Top Pocket Decks with a £1 monthly Ko-fi tip. Supporters get no ads, the 10-day and since-expansion windows, deck filters and up to 100 decks.",
  },
  "/privacy": {
    title: "Privacy Policy | Top Pocket Decks",
    description:
      "How Top Pocket Decks handles analytics, advertising and your account data.",
  },
};

const JA_COPY: HeadCopy = {
  "/": {
    title: "ポケポケ 最強デッキ＆ティアリスト | Top Pocket Decks",
    description:
      "大会結果から集計したポケモンカードゲーム ポケットの最強デッキとティアリストです。デッキランキング、勝率、相性を確認できます。",
  },
  "/tier-list": {
    title: "ポケポケ ティアリスト 最強デッキ一覧 | Top Pocket Decks",
    description:
      "大会データをもとに全アーキタイプをパワースコア順にランク付けし、週4回更新しています。各デッキのティア、勝率、相性を確認できます。",
  },
  "/cards-list": {
    title: "ポケポケ カード ティアリスト 最強カード | Top Pocket Decks",
    description:
      "実際に勝てるポケモンカードゲーム ポケットのカードをランキング形式で紹介します。大会のデッキリストからスコアを算出しています。",
  },
  "/expansion-list": {
    title: "ポケポケ 拡張パック一覧と収録カード | Top Pocket Decks",
    description:
      "ポケモンカードゲーム ポケットの全拡張パックをカード枚数と環境への影響つきでまとめています。最強の遺伝子から収録しています。",
  },
  "/statistics": {
    title: "ポケポケ 環境統計とメタ推移 | Top Pocket Decks",
    description:
      "大会結果から集計したポケモンカードゲーム ポケットのメタシェア、週ごとのデッキ順位変動、相性データを掲載しています。",
  },
  "/deck": {
    title: "ポケポケ デッキ一覧とデッキレシピ | Top Pocket Decks",
    description:
      "ランク付けされたポケモンカードゲーム ポケットのデッキを一覧で紹介します。デッキリスト、相性、勝率をデッキごとに確認できます。",
  },
  "/compare": {
    title: "ポケポケ デッキ比較 勝率とデッキリスト | Top Pocket Decks",
    description:
      "2つのポケモンカードゲーム ポケットのデッキを並べて、パワースコア、ティア、メタシェア、相性、デッキリストの違いを比較できます。",
  },
  "/about": {
    title: "Top Pocket Decksについて 集計方法とデータ | Top Pocket Decks",
    description:
      "Top Pocket DecksがLimitlessの大会データからポケモンカードゲーム ポケットのデッキをどうランク付けしているかを説明します。",
  },
  "/premium": {
    title: "サポーターになる | Top Pocket Decks",
    description:
      "月1ポンドのKo-fiチップでTop Pocket Decksを支援できます。サポーターは広告なし、10日間と現在の拡張以降の集計、デッキフィルター、最大100デッキを利用できます。",
  },
  "/privacy": {
    title: "プライバシーポリシー | Top Pocket Decks",
    description:
      "Top Pocket Decksにおけるアクセス解析、広告、アカウントデータの取り扱いについて説明します。",
  },
};

const TITLE_LIMIT = 75;

const tierListTitle = (latest: string | null): string => {
  if (!latest) return EN_COPY["/tier-list"].title;
  return [
    `Pokemon TCG Pocket Tier List: Best ${latest} Decks | Top Pocket Decks`,
    `Pokemon TCG Pocket Tier List: ${latest} | Top Pocket Decks`,
    `${latest} Tier List | Top Pocket Decks`,
  ].find((title) => title.length <= TITLE_LIMIT) ?? `${latest} Tier List | Top Pocket Decks`;
};

const expansionTitle = (name: string, id: string): string => {
  const full = `Pokemon TCG Pocket ${name} (${id}): Cards & Decks | Top Pocket Decks`;
  return full.length <= TITLE_LIMIT ? full : `${name} (${id}) Cards & Decks | Top Pocket Decks`;
};

const routeKey = (path: string): string => {
  if (path === "/") return "/";
  return path.replace(/\/+$/, "") || "/";
};

export const routeHeadFor = (
  path: string,
  locale: string,
  latest: string | null,
  expansions: readonly ExpansionType[],
  feedback?: { title: string; intro: string }
): RouteHead | null => {
  const key = routeKey(path);
  const copy = locale === "ja" ? JA_COPY : EN_COPY;

  if (key === "/" || key === "/tier-list") {
    if (!latest) return null;
    if (key === "/") {
      return {
        title: copy["/"].title,
        description: locale === "ja"
          ? `${latest}の最強デッキとティアリストを大会結果から集計しています。デッキランキング、勝率、相性を確認できます。`
          : `Pokemon TCG Pocket best decks and tier list for ${latest}, ranked from tournament results. See win rates and matchups.`,
      };
    }
    return locale === "ja"
      ? {
          title: `ポケポケ ティアリスト ${latest} 最強デッキ | Top Pocket Decks`,
          description: `${latest}のデッキを大会データをもとにパワースコア順にランク付けし、週4回更新しています。各デッキのティア、勝率、相性を確認できます。`,
        }
      : {
          title: tierListTitle(latest),
          description: `Pokemon TCG Pocket tier list for ${latest}, ranked by power score from tournament data, updated four times a week. Tiers, win rates, matchups.`,
        };
  }

  if (key === "/feedback" && feedback) {
    return {
      title: `${feedback.title} | Top Pocket Decks`,
      description: feedback.intro,
    };
  }

  if (key.startsWith("/expansion-list/")) {
    const id = key.slice("/expansion-list/".length);
    const expansion = expansions.find((entry) => entry.id === id);
    if (!expansion) return { title: "Page not found | Top Pocket Decks", description: "That page is not on Top Pocket Decks. Head back to the Pokemon TCG Pocket tier list for the current deck rankings." };
    const code = expansionCode(expansion.id);
    return locale === "ja"
      ? {
          title: `ポケポケ ${expansion.name} (${code}) カードとデッキ | Top Pocket Decks`,
          description: `${expansion.name} (${code})のカードと、現在の大会デッキでの採用状況を確認できます。`,
        }
      : {
          title: expansionTitle(expansion.name, code),
          description: `Pokemon TCG Pocket ${expansion.name} (${code}) cards used in live decks and the current deck meta.`,
        };
  }

  const head = copy[key];
  if (head) return head;

  return {
    title: "Page not found | Top Pocket Decks",
    description:
      "That page is not on Top Pocket Decks. Head back to the Pokemon TCG Pocket tier list for the current deck rankings.",
  };
};

const StaticRouteHead = () => {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const { rawDecks } = useDecks();
  const expansions = useExpansions();
  const { locale, rest } = splitLocale(pathname);
  const latest = rawDecks ? newestCoveredExpansion(ALL_EXPANSIONS, rawDecks) : null;
  const head = routeHeadFor(rest, locale, latest?.name ?? null, expansions, {
    title: t("feedback.title"),
    intro: t("feedback.intro"),
  });

  const title = head?.title ?? null;
  const description = head?.description ?? null;
  const tags = useMemo<SocialHeadTag[]>(
    () =>
      title !== null && description !== null
        ? [
            { attribute: "name", key: "description", content: description },
            { attribute: "property", key: "og:title", content: title },
            { attribute: "property", key: "og:description", content: description },
            { attribute: "name", key: "twitter:title", content: title },
            { attribute: "name", key: "twitter:description", content: description },
            { attribute: "property", key: "og:url", content: `${SITE_URL}${pathname}` },
          ]
        : [],
    [title, description, pathname]
  );

  useSocialHead(tags);

  if (!head) return null;
  return <title>{head.title}</title>;
};

const RouteHead = () => {
  const { pathname } = useLocation();
  const { rest } = splitLocale(pathname);
  if (rest === "/deck/" || rest === "/deck") return <StaticRouteHead />;
  if (rest.startsWith("/deck/")) return null;
  return <StaticRouteHead />;
};

export default RouteHead;
