# Nuxt 4 page server. Build context is frontend/.
FROM node:24-alpine AS build
WORKDIR /web
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-alpine
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3100
WORKDIR /web
COPY --from=build --chown=node:node /web/.output ./.output
USER node
EXPOSE 3100
HEALTHCHECK --interval=10s --timeout=4s --start-period=20s --retries=6 \
  CMD wget -q -O /dev/null http://127.0.0.1:3100/ || exit 1
CMD ["node", ".output/server/index.mjs"]
