FROM node:22-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN npm ci --workspace=@spree/shared --workspace=@spree/api

COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npm run build -w @spree/shared && \
    npm run build -w @spree/api

FROM node:22-slim AS runner

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN npm ci --workspace=@spree/shared --workspace=@spree/api --omit=dev

COPY --from=builder /app/packages/shared/dist packages/shared/dist
COPY --from=builder /app/apps/api/dist apps/api/dist
COPY --from=builder /app/apps/api/assets apps/api/assets

RUN mkdir -p /data

ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0
ENV SQLITE_PATH=/data/spree.db

EXPOSE 4000

CMD ["node", "apps/api/dist/index.js"]
