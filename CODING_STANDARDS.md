# Coding standards

Use strict TypeScript and ESM. Keep application entry points in `apps`, reusable contracts in `libs`, browser tests in `qa`, repository-only scripts in `tooling`. Use `workspace:*` and pnpm catalogs for shared versions. Do not import code across application boundaries. Validate untrusted data before use. Prefer explicit cleanup of timers, streams and watchers. Never transmit or log session contents.

Use the stack's Oxfmt, Oxlint and Stylelint configs. Run `pnpm fix` and `pnpm lint`. Test time with a controlled clock, bind tests to OS-assigned ports, avoid retries and use the shared Playwright container for visual tests. Preserve reduced motion and keyboard access.
