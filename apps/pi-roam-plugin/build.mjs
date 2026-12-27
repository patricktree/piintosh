import { build } from "esbuild";
import { copyFile, writeFile } from "node:fs/promises";
import manifest from "./plugin.json" with { type: "json" };
import pkg from "./package.json" with { type: "json" };
await build({
  entryPoints: ["src/server.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  external: ["@earendil-works/pi-roam/*"],
  outfile: "dist/server.ts",
});
for (const file of ["plugin.json", "README.md"]) {
  await copyFile(file, `dist/${file}`);
}
await writeFile(
  "dist/package.json",
  JSON.stringify(
    {
      name: pkg.name,
      version: manifest.version,
      private: true,
      type: "module",
      license: "UNLICENSED",
      description: manifest.description,
      keywords: ["pi-roam-plugin"],
      peerDependencies: { "@earendil-works/pi-roam": "^1.12.0" },
    },
    null,
    2,
  ),
);
