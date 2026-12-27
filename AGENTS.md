# Piintosh development

Read [the documentation index](docs/README.md) and [coding standards](CODING_STANDARDS.md). Keep docs, schemas, tests and user-facing behavior in sync. Use pnpm and the pinned stack submodule. Do not edit the submodule for local overrides.

Use focused package checks while iterating. Run `pnpm gate:review` before asking for review, `pnpm gate:merge` before merging and `pnpm gate:deploy` before releasing. Inspect visual diffs; never blindly approve snapshots. Use a branch and obtain approval before merging after initial bootstrap. Do not change running Pis, deploy or publish packages without approval. Use disposable Pi Roam directories and loopback endpoints for tests.
