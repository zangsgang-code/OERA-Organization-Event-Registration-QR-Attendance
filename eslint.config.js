// ESLint (flat config): catches typos and unused code. Run with `npm run lint`.
import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules/", "public/vendor/", "public/css/", "data/", "coverage/", "logs/", "ai-slop/main-screen/", "ai-slop/feature/"] },
  js.configs.recommended,
  {
    // Server code, tests and scripts: Node.js ES Modules
    files: ["**/*.js"],
    languageOptions: { sourceType: "module", ecmaVersion: "latest", globals: { ...globals.node } },
    rules: { "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }] },
  },
  {
    // Browser scripts share globals declared in other <script> files
    files: ["public/js/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: { ...globals.browser, Html5Qrcode: "readonly", api: "writable", UI: "writable", Icon: "writable", App: "writable", Dropdown: "writable", Ticket: "writable", Courses: "readonly", Categories: "readonly" },
    },
    rules: { "no-unused-vars": "off", "no-redeclare": "off" },
  },
];
