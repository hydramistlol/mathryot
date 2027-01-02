FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@10.26.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig*.json ./
COPY lib ./lib
COPY artifacts/api-server ./artifacts/api-server
COPY artifacts/memory-chat ./artifacts/memory-chat
RUN pnpm install --frozen-lockfile && node artifacts/api-server/build.mjs
RUN artifacts/api-server/node_modules/.bin/esbuild lib/db/bootstrap.mjs --bundle --platform=node --external:pg-native --outfile=bootstrap.cjs
RUN cd artifacts/memory-chat && PORT=3000 BASE_PATH=/ node_modules/.bin/vite build

FROM node:24-bookworm-slim
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends msmtp ca-certificates && rm -rf /var/lib/apt/lists/* && install -d -o node -m 0700 /etc/masikov
WORKDIR /app
COPY --from=build /app/artifacts/api-server/dist ./server
COPY --from=build /app/artifacts/memory-chat/dist/public ./public
COPY --from=build /app/bootstrap.cjs ./
COPY lib/db/migrations ./migrations
COPY lib/db/runtime-grants.sql ./
COPY --chown=node:node deploy/timeweb/common-passwords.sha256 /etc/masikov/passwords.sha256
COPY deploy/timeweb/start.sh ./
ENV TIMEWEB_DB=1 NODE_ENV=production WEB_ROOT=/app/public BIND_HOST=0.0.0.0 PORT=3100 MAIL_TRANSPORT=msmtp COMPROMISED_PASSWORD_FILE=/etc/masikov/passwords.sha256
USER node
EXPOSE 3100
CMD ["sh","start.sh"]
