# What the server needs at run time. On its own, so that changing the code doesn't install it again.
FROM node:24-bookworm-slim AS packages
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && chmod -R a+rX .

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && chmod -R a+rX dist

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4400 DATA_DIR=/data PLAYWRIGHT_BROWSERS_PATH=/browsers XDG_CACHE_HOME=/tmp
COPY --from=packages /app/node_modules/playwright-core /tmp/pw
# The browser that proofs pages, and fonts for the scripts and emoji people use in them.
RUN node /tmp/pw/cli.js install --with-deps --only-shell chromium && fc-cache -f && rm -rf /tmp/pw /var/lib/apt/lists/* && install -d -o node -g node /data
COPY --from=packages /app ./
COPY --from=build /app/dist ./dist
USER node
VOLUME /data
EXPOSE 4400
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/healthz`).then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "--disable-warning=ExperimentalWarning", "dist/server/index.js"]
