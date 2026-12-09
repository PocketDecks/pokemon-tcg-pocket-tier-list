// scripts/meta-stamp.js
//
// Shared per-route <head> surgery for both prerenderers. The template ships
// without a canonical tag; anything stamped here is authoritative for the page.
const SITE_URL = "https://pocketdecks.top";

const escapeXml = (s) =>
  String(s)
    .replaceAll('&', "&amp;")
    .replaceAll('<', "&lt;")
    .replaceAll('>', "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll('\'', "&apos;");

const stampHead = (
  html,
  { title, description, canonical, robots, jsonLd, metas, alternates, lang } = {}
) => {
  if (!/<\/head>/i.test(html)) throw new Error("No </head> in template");
  let out = html;
  if (lang) {
    out = out.replace(/<html\b[^>]*>/i, (tag) =>
      /\slang=/i.test(tag)
        ? tag.replace(/\slang=["'][^"']*["']/i, ` lang="${escapeXml(lang)}"`)
        : tag.replace(/>$/, ` lang="${escapeXml(lang)}">`)
    );
  }
  if (title) {
    out = out.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, (head) =>
      head
        .replaceAll(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "")
        .replace(/<\/head>/i, `  <title>${escapeXml(title)}</title>\n  </head>`)
    );
  }
  if (description) {
    out = out.replaceAll(/<meta[^>]+name="description"[^>]*>/gi, "");
    out = out.replace(/<\/head>/i, `  <meta name="description" content="${escapeXml(description)}">\n  </head>`);
  }
  if (robots) {
    out = out.replaceAll(/<meta[^>]+name="robots"[^>]*>/gi, "");
    out = out.replace(/<\/head>/i, `  <meta name="robots" content="${escapeXml(robots)}">\n  </head>`);
  }
  if (metas) {
    for (const attr of [
      "og:type",
      "og:title",
      "og:description",
      "og:image",
      "og:url",
      "twitter:title",
      "twitter:description",
      "twitter:image",
      "twitter:card",
    ]) {
      out = out.replaceAll(
        new RegExp(`<meta[^>]+(?:property|name)="${attr}"[^>]*>`, "gi"),
        ""
      );
    }
    const metaLines = metas.map((m) => `    ${m}`).join("\n");
    out = out.replace(/<\/head>/i, `${metaLines}\n  </head>`);
  }
  if (canonical) {
    out = out.replaceAll(/<link[^>]+rel="canonical"[^>]*>/gi, "");
    out = out.replace(/<\/head>/i, `  <link rel="canonical" href="${escapeXml(canonical)}">\n  </head>`);
  }
  if (alternates) {
    out = out.replaceAll(/<link\s[^>]*>/gi, (tag) =>
      /rel=["']alternate["']/i.test(tag) && /hreflang=/i.test(tag) ? "" : tag
    );
    const lines = alternates
      .map(
        (alternate) =>
          `  <link rel="alternate" hreflang="${escapeXml(alternate.hreflang)}" href="${escapeXml(alternate.href)}">`
      )
      .join("\n");
    out = out.replace(/<\/head>/i, `${lines}\n  </head>`);
  }
  if (jsonLd) {
    // Raw quotes are correct inside a script tag; do not XML-escape JSON.
    // Angle brackets and ampersands ARE escaped so a value containing "</script>"
    // cannot close the block early.
    const json = JSON.stringify(jsonLd)
      .replaceAll('&', String.raw`\u0026`)
      .replaceAll('<', String.raw`\u003c`)
      .replaceAll('>', String.raw`\u003e`);
    const block = `  <script type="application/ld+json">${json}</script>\n  </head>`;
    out = out.replace(/<\/head>/i, block);
  }
  return out;
};

module.exports = { stampHead, escapeXml, SITE_URL };
