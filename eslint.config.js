// ESLint (flat config): catches typos and unused code. Run with `npm run lint`.
const js = require("@eslint/js");
const globals = require("globals");

module.exports = [
  { ignores: ["node_modules/", "public/vendor/", "public/css/", "data/", "coverage/"] },
  js.configs.recommended,
  {
    // Server code, tests and config: Node (CommonJS)
    files: ["**/*.js"],
    languageOptions: { sourceType: "commonjs", globals: { ...globals.node } },
    rules: { "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }] },
  },
  {
    files: ["tests/**/*.js"],
    languageOptions: { globals: { ...globals.jest } },
  },
  {
    // Browser scripts share globals declared in other <script> files
    files: ["public/js/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: { ...globals.browser, Html5Qrcode: "readonly", api: "writable", UI: "writable", Icon: "writable", App: "writable", Dropdown: "writable", Ticket: "writable", Courses: "writable" },
    },
    rules: { "no-unused-vars": "off", "no-redeclare": "off" },
  },
  {
    // Shared by the browser and the server (require)
    files: ["public/js/courses.js"],
    languageOptions: { globals: { module: "writable" } },
  },
];
