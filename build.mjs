import { stripTypeScriptTypes } from "node:module";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createServer } from "node:http";
const types = {
  "/": "text/html",
  "/index.html": "text/html",
  "/style.css": "text/css",
};
for (const file of ["app", "engine"]) {
  if (!existsSync(file + ".ts")) continue;
  writeFileSync(
    file + ".js",
    stripTypeScriptTypes(readFileSync(file + ".ts", "utf8")),
  );
  types["/" + file + ".js"] = "text/javascript";
}
if (process.argv.includes("--serve")) {
  const port = Number(process.env.PORT || 4173);
  createServer((req, res) => {
    const path = req.url.split("?")[0];
    if (!Object.hasOwn(types, path)) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", types[path] + "; charset=utf-8");
    res.end(readFileSync(path === "/" ? "index.html" : path.slice(1)));
  }).listen(port, "127.0.0.1", () => console.log("http://127.0.0.1:" + port));
}
