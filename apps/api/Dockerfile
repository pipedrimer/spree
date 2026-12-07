FROM node:22-slim

WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/

RUN npm ci --workspace=@spree/shared --workspace=@spree/api --omit=dev

COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npm install --no-save typescript && \
    npm run build -w @spree/shared && \
    npm run build -w @spree/api && \
    mkdir -p /data

ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0
ENV SQLITE_PATH=/data/spree.db

EXPOSE 4000

CMD ["node", "apps/api/dist/index.js"]
