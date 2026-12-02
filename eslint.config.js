// @ts-check
// ESLint flat config: typed typescript-eslint rules, React hooks rules, and the banned APIs that
// guard CLAUDE.md hard constraints 3 (HAR content is untrusted), 4 (secrets never logged) and
// 5 (network silence). Inline `eslint-disable` comments are ignored, so a ban cannot be waived
// from inside a file.
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

const NETWORK = "Hard constraint 5 (network silence): the app opens no connection.";
const MARKUP =
  "Hard constraint 3 (untrusted input): captured text is rendered as text, never markup.";
const CODE = "Hard constraint 3 (untrusted input): never evaluate strings as code.";
const STORAGE = "SPEC §5.1 / THREAT_MODEL T10: a capture lives only in memory, never in storage.";
const LOGS = "Hard constraint 4 (secrets never reach logs): use value-free diagnostics instead.";
const BRAND = "I2 redaction boundary: only src/engine/view/safe.ts may construct SafeText.";
const ID = "Ids are made only by the range-checked constructors in src/engine/model/ids.ts.";
const ID_TYPES = ["EntryId", "EndpointId", "SessionId", "TextRef"];

/** Globals that would open a connection, run code from strings or persist data. */
const restrictedGlobals = [
  ...["fetch", "XMLHttpRequest", "WebSocket", "EventSource"].map((name) => ({
    name,
    message: NETWORK,
  })),
  { name: "importScripts", message: `${NETWORK} ${CODE}` },
  { name: "eval", message: CODE },
  { name: "Function", message: CODE },
  ...["localStorage", "sessionStorage", "indexedDB", "caches"].map((name) => ({
    name,
    message: STORAGE,
  })),
];

/** The same APIs reached through a global object, plus markup sinks on any object. */
const restrictedProperties = [
  { object: "navigator", property: "sendBeacon", message: NETWORK },
  ...["window", "self", "globalThis"].flatMap((object) => [
    ...["fetch", "XMLHttpRequest", "WebSocket", "EventSource"].map((property) => ({
      object,
      property,
      message: NETWORK,
    })),
    { object, property: "importScripts", message: `${NETWORK} ${CODE}` },
    { object, property: "eval", message: CODE },
    { object, property: "Function", message: CODE },
    ...["localStorage", "sessionStorage", "indexedDB", "caches"].map((property) => ({
      object,
      property,
      message: STORAGE,
    })),
  ]),
  ...["innerHTML", "outerHTML", "insertAdjacentHTML"].map((property) => ({
    property,
    message: MARKUP,
  })),
];

/**
 * The same rule lists minus localStorage, for the theme-preference files only (ADR-0027).
 * @template {{ name?: string, property?: string }} T
 * @param {T[]} rules
 * @returns {T[]}
 */
const withoutLocalStorage = (rules) =>
  rules.filter((r) => r.name !== "localStorage" && r.property !== "localStorage");

const restrictedSyntax = [
  { selector: "NewExpression[callee.name='Function']", message: CODE },
  { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: MARKUP },
  { selector: "Property[key.name='dangerouslySetInnerHTML']", message: MARKUP },
  { selector: "TSAsExpression[typeAnnotation.typeName.name='SafeText']", message: BRAND },
  { selector: "TSTypeAssertion[typeAnnotation.typeName.name='SafeText']", message: BRAND },
  ...ID_TYPES.flatMap((name) => [
    { selector: `TSAsExpression[typeAnnotation.typeName.name='${name}']`, message: ID },
    { selector: `TSTypeAssertion[typeAnnotation.typeName.name='${name}']`, message: ID },
  ]),
];

export default defineConfig(
  globalIgnores([
    "dist/",
    "coverage/",
    "src-tauri/target/",
    "src-tauri/gen/",
    ".claude/",
    ".playwright-mcp/",
  ]),
  {
    linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: "error" },
  },
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    extends: [js.configs.recommended, tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        project: ["./tsconfig.json", "./tsconfig.node.json"],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ["**/*.{js,mjs}"],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    rules: {
      "no-restricted-globals": ["error", ...restrictedGlobals],
      "no-restricted-properties": ["error", ...restrictedProperties],
      "no-restricted-syntax": ["error", ...restrictedSyntax],
      "no-eval": "error",
      "no-implied-eval": "off",
      "@typescript-eslint/no-implied-eval": "error",
      "no-new-func": "error",
    },
  },
  {
    files: ["src/engine/view/safe.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...restrictedSyntax.filter((r) => !r.selector.includes("SafeText")),
      ],
    },
  },
  {
    files: ["src/engine/model/ids.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...restrictedSyntax.filter((r) => r.message !== ID)],
    },
  },
  {
    files: ["src/engine/**", "src/worker/**"],
    rules: {
      "no-restricted-globals": ["error", ...restrictedGlobals, { name: "console", message: LOGS }],
    },
  },
  {
    files: ["tests/**/*.ts", "vite.config.ts"],
    languageOptions: { globals: globals.node },
  },
  {
    // The theme preference is the one stored value: one key, "light" | "dark", never capture
    // data (ADR-0027). sessionStorage, indexedDB and caches stay banned here too.
    files: ["src/ui/theme.ts", "src/ui/theme.test.ts", "public/theme-init.js"],
    languageOptions: { globals: globals.browser },
    rules: {
      "no-restricted-globals": ["error", ...withoutLocalStorage(restrictedGlobals)],
      "no-restricted-properties": ["error", ...withoutLocalStorage(restrictedProperties)],
    },
  },
);
