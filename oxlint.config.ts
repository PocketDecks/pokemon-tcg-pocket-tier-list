import cloudflare from "@cloudflare/oxlint-config";
import { defineConfig } from "oxlint";

const testFiles = ["**/__tests__/**/*.{ts,tsx}", "**/*.{test,spec}.{ts,tsx}"];
const pageFiles = ["src/pages/**/*.{ts,tsx}"];
const scriptFiles = ["scripts/**/*.{js,mjs}", "vite.config.mts"];

const jsxA11yRules = {
  "jsx-a11y/alt-text": "error",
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

// Rules the preset enables that the project had not adopted before the
// migration. Each one is evaluated in its own commit; a rule that stays here
// carries the reason for it in the pull request.
const pendingRules = {
  // Rules the preset enables that the project has not adopted yet. Each one
  // is evaluated in its own commit; a rule that stays here carries its reason
  // in the pull request.
    "@nkzw/no-instanceof": "off",
    "@nkzw/require-use-effect-arguments": "off",
    "eslint/array-callback-return": "off",
    "eslint/curly": "off",
    "eslint/eqeqeq": "off",
    "eslint/no-console": "off",
    "eslint/no-promise-executor-return": "off",
    "eslint/prefer-const": "error",
    "eslint/prefer-object-has-own": "error",
    "import/consistent-type-specifier-style": "error",
    "oxc/approx-constant": "off",
    "oxc/no-accumulating-spread": "off",
    "quality/no-array-filter-map": "off",
    "quality/no-chained-type-assertions": "off",
    "quality/no-conditional-empty-object-spread": "off",
    "quality/no-known-value-widening": "off",
    "quality/no-object-parameters": "off",
    "quality/no-reflect-get": "off",
    "quality/no-unknown-returns": "off",
    "quality/no-unsafe-dictionary-type": "off",
    "react/button-has-type": "off",
    "react/display-name": "off",
    "react/jsx-key": "off",
    "react/purity": "off",
    "typescript/array-type": "off",
    "typescript/await-thenable": "off",
    "typescript/consistent-type-imports": "off",
    "typescript/no-floating-promises": "off",
    "typescript/no-import-type-side-effects": "off",
    "typescript/no-misused-promises": "off",
    "typescript/no-misused-spread": "off",
    "typescript/no-non-null-assertion": "off",
    "typescript/no-unnecessary-type-assertion": "off",
    "typescript/no-unsafe-argument": "off",
    "typescript/no-unsafe-assignment": "off",
    "typescript/no-unsafe-call": "off",
    "typescript/no-unsafe-member-access": "off",
    "typescript/no-unsafe-return": "off",
    "typescript/no-unsafe-type-assertion": "off",
    "typescript/require-array-sort-compare": "off",
    "typescript/unbound-method": "error",
    "typescript/use-unknown-in-catch-callback-variable": "off",
    "unicorn/catch-error-name": "error",
    "unicorn/consistent-function-scoping": "off",
    "unicorn/no-hex-escape": "error",
    "unicorn/no-useless-spread": "off",
    "unicorn/numeric-separators-style": "off",
    "unicorn/prefer-at": "off",
    "unicorn/prefer-dom-node-append": "error",
    "unicorn/prefer-import-meta-properties": "off",
    "unicorn/prefer-native-coercion-functions": "off",
    "unicorn/prefer-node-protocol": "error",
    "unicorn/prefer-number-properties": "error",
    "unicorn/prefer-set-has": "error",
    "unicorn/prefer-single-call": "off",
    "unicorn/prefer-string-raw": "off",
    "unicorn/prefer-string-replace-all": "error",
    "unicorn/prefer-top-level-await": "off",
    "unicorn/text-encoding-identifier-case": "error",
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
    "workers/kofi/**",
    "workers/kofi/.wrangler/**",
    "workers/kofi/dist-dry/**",
  ],
  overrides: [
    {
      files: ["**/*"],
      rules: pendingRules,
    },
    {
      files: testFiles,
      env: { ...cloudflare.env, node: true },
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
      files: ["workers/kofi/**/*.ts"],
      env: { ...cloudflare.env, node: true, serviceworker: true },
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
  ],
  rules: {
    ...jsxA11yRules,
    "react/refs": "off",
    "react/set-state-in-effect": "off",
  },
});
