import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

const testFiles = ["**/__tests__/**/*.{ts,tsx,js,cjs,mjs}", "**/*.{test,spec}.{ts,tsx,js,cjs,mjs}"];
const pageFiles = ["src/pages/**/*.{ts,tsx}"];
const appPureFiles = ["src/app/**/*.ts"];
const scriptFiles = ["scripts/**/*.{js,mjs}", "vite.config.mts"];

// The jsx-a11y rules the ESLint recommended set ran; the preset enables
// alt-text alone and Oxlint's category defaults are off.
const jsxA11yRules = {
  "jsx-a11y/anchor-has-content": "error",
  "jsx-a11y/anchor-is-valid": "error",
  "jsx-a11y/aria-activedescendant-has-tabindex": "error",
  "jsx-a11y/aria-props": "error",
  "jsx-a11y/aria-proptypes": "error",
  "jsx-a11y/aria-role": "error",
  "jsx-a11y/aria-unsupported-elements": "error",
  "jsx-a11y/autocomplete-valid": "error",
  "jsx-a11y/click-events-have-key-events": "error",
  "jsx-a11y/control-has-associated-label": "error",
  "jsx-a11y/heading-has-content": "error",
  "jsx-a11y/html-has-lang": "error",
  "jsx-a11y/iframe-has-title": "error",
  "jsx-a11y/img-redundant-alt": "error",
  "jsx-a11y/interactive-supports-focus": "error",
  "jsx-a11y/label-has-associated-control": "error",
  "jsx-a11y/media-has-caption": "error",
  "jsx-a11y/mouse-events-have-key-events": "error",
  "jsx-a11y/no-access-key": "error",
  "jsx-a11y/no-autofocus": "error",
  "jsx-a11y/no-distracting-elements": "error",
  "jsx-a11y/no-interactive-element-to-noninteractive-role": "error",
  "jsx-a11y/no-noninteractive-element-interactions": "error",
  "jsx-a11y/no-noninteractive-element-to-interactive-role": "error",
  "jsx-a11y/no-noninteractive-tabindex": "error",
  "jsx-a11y/no-redundant-roles": "error",
  "jsx-a11y/no-static-element-interactions": "error",
  "jsx-a11y/role-has-required-aria-props": "error",
  "jsx-a11y/role-supports-aria-props": "error",
  "jsx-a11y/scope": "error",
  "jsx-a11y/tabindex-no-positive": "error",
} as const;

// Rules the preset enables that this project has not adopted. Each one was
// evaluated in its own commit; a rule that stays here carries its reason in the
// pull request.
const disabledRules = {
} as const;

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [
    ...cloudflare.ignorePatterns,
    "dist/**",
    "analysis/out/**",
    "analysis/dist/**",
    "analysis/data/**",
    "analysis/data-backup/**",
    "public/**",
    ".agents/**",
    ".hermes/**",
    "private/**",
    "coverage/**",
    "workers/kofi/node_modules/**",
    "workers/kofi/.wrangler/**",
    "workers/kofi/dist-dry/**",
  ],
  overrides: [
    {
      files: ["**/*"],
      rules: disabledRules,
    },
    {
      files: testFiles,
      env: { ...cloudflare.env, node: true },
      rules: {
        "oxc/approx-constant": "off",
        "typescript/no-non-null-assertion": "error",
        "eslint/no-console": ["error", { allow: ["warn", "error", "log"] }],
      },
    },
    {
      files: ["analysis/**/*.{ts,cjs}", ...scriptFiles, "workers/**/*.{ts,tsx,js,cjs,mjs}"],
      rules: {
        "eslint/no-console": ["error", { allow: ["warn", "error", "log"] }],
      },
    },
    {
      files: ["analysis/**/*.{ts,cjs}", ...scriptFiles],
      env: { ...cloudflare.env, node: true },
    },
    {
      files: scriptFiles,
      rules: {
        // the build scripts are CommonJS and load their plugins with require
        "typescript/no-require-imports": "off",
        "no-undef": "off",
      },
    },
    {
      // the rule asks for an annotation, which plain JavaScript cannot carry
      files: ["scripts/**/*.{js,mjs}"],
      rules: {
        "typescript/use-unknown-in-catch-callback-variable": "off",
      },
    },
    {
      files: [
        "analysis/scripts/verify-premium.ts",
        "analysis/src/__tests__/store-lock-reclaim.test.ts",
        "src/components/__tests__/Popup.keyboard.test.tsx",
        "src/consent/__tests__/ConsentProvider.test.tsx",
        "src/pages/deck/__tests__/DeckMissingSection.test.tsx",
      ],
      rules: {
        // each one captures a method reference before stubbing it and calls it
        // through the same receiver
        "typescript/unbound-method": "off",
      },
    },
    {
      files: ["src/pages/stats/MovementSection.tsx"],
      rules: {
        // the cell holds text, not a control; jsx-a11y's own implementation
        // leaves a table cell alone
        "jsx-a11y/control-has-associated-label": "off",
      },
    },
    {
      files: pageFiles,
      excludeFiles: ["**/__tests__/**"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            patterns: [
              {
                group: ["**/contexts/*"],
                message:
                  "Pages must not reach into src/contexts/ directly. Depend on src/app/ instead, so page code stays testable without a provider tree.",
              },
            ],
          },
        ],
      },
    },
    {
      files: appPureFiles,
      excludeFiles: ["src/app/use-*.ts", "**/__tests__/**"],
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [
              {
                name: "react",
                message:
                  "src/app/ holds pure helpers. React belongs in hooks (src/app/use-*.ts) and in components.",
              },
            ],
            patterns: [
              {
                group: ["**/components/*", "**/contexts/*"],
                message:
                  "App pure layer must depend only on types from src/types/. No component or context imports.",
              },
            ],
          },
        ],
      },
    },
  ],
  rules: {
    ...jsxA11yRules,
    "eslint/no-console": ["error", { allow: ["warn", "error"] }],
    "eslint/curly": ["error", "multi-line"],
    "eslint/prefer-object-has-own": "error",
    "quality/no-known-value-widening": "error",
    "quality/no-object-parameters": "error",
    "quality/no-unknown-returns": "error",
    "quality/no-unsafe-dictionary-type": "error",
    "quality/no-reflect-get": "error",
    "quality/no-chained-type-assertions": "error",
    "quality/no-array-filter-map": "error",
    "import/consistent-type-specifier-style": "error",
    "typescript/consistent-type-imports": "error",
    "typescript/array-type": "error",
    "typescript/await-thenable": "error",
    "typescript/no-import-type-side-effects": "error",
    "typescript/no-misused-promises": "error",
    "typescript/no-floating-promises": "error",
    "typescript/no-misused-spread": "error",
    "typescript/no-non-null-assertion": "error",
    "typescript/no-unsafe-type-assertion": "error",
    "typescript/no-unsafe-argument": "error",
    "typescript/no-unsafe-assignment": "error",
    "typescript/no-unsafe-call": "error",
    "typescript/no-unsafe-member-access": "error",
    "typescript/no-unsafe-return": "error",
    "typescript/require-array-sort-compare": "error",
    "typescript/no-unnecessary-type-assertion": "error",
    "@nkzw/no-instanceof": "error",
    "typescript/use-unknown-in-catch-callback-variable": "error",
    "unicorn/catch-error-name": "error",
    "unicorn/prefer-at": "error",
    "unicorn/numeric-separators-style": "error",
    "unicorn/prefer-import-meta-properties": "error",
    "unicorn/prefer-top-level-await": "error",
    "unicorn/prefer-single-call": "error",
    "unicorn/prefer-string-raw": "error",
    "unicorn/prefer-string-replace-all": "error",
    "unicorn/consistent-function-scoping": "error",
    "eslint/eqeqeq": ["error", "always", { "null": "ignore" }],
    "eslint/no-promise-executor-return": "error",
    "oxc/approx-constant": "error",
    "quality/no-conditional-empty-object-spread": "error",
    "react/button-has-type": "error",
    "react/display-name": "error",
    "react/refs": "off",
    "react/set-state-in-effect": "off",
  },
});
