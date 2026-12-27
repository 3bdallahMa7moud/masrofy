import { createZipBlob } from "./zip";
import { GITIGNORE, INDEX_HTML, PACKAGE_JSON, README } from "./projectTemplates";

import indexHtmlRaw from "../../index.html?raw";
import packageJsonRaw from "../../package.json?raw";
import packageLockRaw from "../../package-lock.json?raw";
import postcssConfigRaw from "../../postcss.config.ts?raw";
import tailwindConfigRaw from "../../tailwind.config.ts?raw";
import viteConfigRaw from "../../vite.config.ts?raw";
import tsconfigRaw from "../../tsconfig.json?raw";
import tsconfigAppRaw from "../../tsconfig.app.json?raw";
import tsconfigNodeRaw from "../../tsconfig.node.json?raw";
import viteEnvRaw from "../../vite-env.d.ts?raw";
import autoImportsRaw from "../../auto-imports.d.ts?raw";

const sourceFiles = import.meta.glob("../**/*.{ts,tsx,css,json}", {
  eager: true,
  query: "?raw",
  import: "default",
});

function projectPath(modulePath: string): string {
  return `src/${modulePath.replace(/^(\.\.\/)+/, "")}`;
}

export function buildProjectArchive(): { filename: string; blob: Blob; fileCount: number; sizeKb: number } {
  const entries = [
    { path: ".gitignore", content: GITIGNORE },
    { path: "README.md", content: README },
    { path: "index.html", content: indexHtmlRaw || INDEX_HTML },
    { path: "package.json", content: packageJsonRaw || PACKAGE_JSON },
    { path: "package-lock.json", content: packageLockRaw },
    { path: "postcss.config.ts", content: postcssConfigRaw },
    { path: "tailwind.config.ts", content: tailwindConfigRaw },
    { path: "vite.config.ts", content: viteConfigRaw },
    { path: "tsconfig.json", content: tsconfigRaw },
    { path: "tsconfig.app.json", content: tsconfigAppRaw },
    { path: "tsconfig.node.json", content: tsconfigNodeRaw },
    { path: "vite-env.d.ts", content: viteEnvRaw },
    { path: "auto-imports.d.ts", content: autoImportsRaw },
    ...Object.entries(sourceFiles)
      .filter(([path]) => !path.endsWith("/projectBundle.ts"))
      .map(([path, content]) => ({
        path: projectPath(path),
        content: String(content),
      })),
  ];

  const blob = createZipBlob(entries);
  return {
    filename: "masrofy-project.zip",
    blob,
    fileCount: entries.length,
    sizeKb: Math.max(1, Math.ceil(blob.size / 1024)),
  };
}
