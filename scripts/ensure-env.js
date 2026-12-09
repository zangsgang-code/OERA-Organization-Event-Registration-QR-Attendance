// Runs before `npm run dev` (the "predev" script).
// `node --env-file=.env` stops with an error when .env is missing, so on a
// fresh clone we copy .env.example to .env once. Your own .env is never touched.
import fs from "node:fs";

if (!fs.existsSync(".env")) {
  fs.copyFileSync(".env.example", ".env");
  fs.chmodSync(".env", 0o644); // editable even if the example file was read-only
  console.log("Created .env from .env.example (edit it if you need to).");
}
