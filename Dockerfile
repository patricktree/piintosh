# pnpm build produces two architecture-independent bundles. No dev tools or dependencies in the runtime image.
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f
WORKDIR /app
ENV NODE_ENV=production WEB_ROOT=/app/web HOST=0.0.0.0 PORT=1984
COPY apps/hub/dist/index.mjs ./index.mjs
COPY apps/web-app/dist/ ./web/
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=3s CMD ["node", "-e", "fetch('http://127.0.0.1:1984/health').then(r=>process.exit(r.ok?0:1))"]
CMD ["node", "index.mjs"]
