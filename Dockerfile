# The Raynlens server as a host runs it (Railway): the collection, the site and its data at one address.
# The database, the photos and the daily copies live on a disk mounted at /data: they outlast every new version.

# Node 22 (22.18 or later). Another registry's copy of the same image can stand in: --build-arg NODE_IMAGE=…
ARG NODE_IMAGE=node:22-slim

# The site, built once.
FROM ${NODE_IMAGE} AS site
WORKDIR /app/prototype
COPY prototype/package.json prototype/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY prototype/ ./
RUN npm run build

# The server: the collector's code and packages, the server's code, the built site.
FROM ${NODE_IMAGE}
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    EA_DB=/data/raynlens.db \
    PHOTO_DIR=/data/photos \
    BACKUP_DIR=/data/backups \
    SITE_DIR=/app/prototype/dist
WORKDIR /app
COPY collector/package.json collector/package-lock.json collector/
RUN cd collector && npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY collector/src collector/src
COPY server/package.json server/package-lock.json server/
RUN cd server && npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server/src server/src
# The site's own rules, which the server reads too: the analyses (src/access.ts), the lots as the site takes them (src/web.ts),
# the car on a hall's block (src/halls.ts) and the prices (src/stripe.ts).
COPY prototype/package.json prototype/
COPY prototype/src/lib/block.ts prototype/src/lib/car.ts prototype/src/lib/light.ts prototype/src/lib/money.ts prototype/src/lib/makes.ts prototype/src/lib/lot.ts prototype/src/lib/repair-ops.ts prototype/src/lib/outcome.ts prototype/src/lib/deals.ts prototype/src/lib/prices.ts prototype/src/lib/
COPY --from=site /app/prototype/dist prototype/dist
WORKDIR /app/server
EXPOSE 8080
CMD ["node", "--disable-warning=ExperimentalWarning", "src/main.ts"]
