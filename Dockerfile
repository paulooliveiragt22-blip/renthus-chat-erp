FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm install --no-audit --no-fund

FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS build
WORKDIR /app
ARG NODE_HEAP_MB=3072
ENV NODE_ENV=production
ENV DOCKER_BUILD=1
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_OPTIONS="--max-old-space-size=${NODE_HEAP_MB} --require /app/scripts/docker-build-dns.cjs"
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN --mount=type=secret,id=prodenv,target=/app/.env.production.local \
    node --max-old-space-size=${NODE_HEAP_MB} ./node_modules/next/dist/bin/next build --webpack

FROM public.ecr.aws/docker/library/node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
RUN chown -R node:node /app
EXPOSE 3000
USER node
CMD ["node", "server.js"]
