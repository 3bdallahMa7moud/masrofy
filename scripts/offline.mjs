import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const assets = ["/nile.svg", ...readdirSync("out/assets").filter(name => /\.(js|css|woff2?|png|webp)$/.test(name))
  .map(name => "/assets/" + name)];
const template = readFileSync("public/sw.js", "utf8");
const id = createHash("sha256").update(template).update(JSON.stringify(assets))
  .update(readFileSync("out/nile.svg")).update(readFileSync("out/index.html")).update(readFileSync("out/icon.svg"))
  .update(readFileSync("out/manifest.webmanifest")).digest("hex").slice(0, 16);
writeFileSync("out/sw.js", template.replace("BUILD_ID", id)
  .replace("/* ASSETS */", ", " + assets.map(path => JSON.stringify(path)).join(", ")));
