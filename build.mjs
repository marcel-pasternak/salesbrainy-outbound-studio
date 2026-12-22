import { stripTypeScriptTypes } from "node:module";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
for (const file of ["app", "engine"]) {
  if (!existsSync(file + ".ts")) continue;
  writeFileSync(
    file + ".js",
    stripTypeScriptTypes(readFileSync(file + ".ts", "utf8")),
  );
}
