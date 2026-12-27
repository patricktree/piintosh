import { spawnSync } from "node:child_process";
const gate = process.argv[2];
if (!gate || !["review", "merge", "deploy"].includes(gate)) {
  throw new Error("Choose review, merge or deploy");
}
const steps = ["format:check", "docs:check", "typecheck", "lint", "build", "test", "declutter"];
if (gate !== "review") {
  steps.push("test:e2e");
}
if (gate === "deploy") {
  steps.push("image:check");
}
for (const step of steps) {
  const result = spawnSync("pnpm", ["run", step], { stdio: "inherit" });
  if (result.status !== 0) {
    throw result.error ?? new Error(`Failed ${gate}: ${step}`);
  }
}
