# The Atlas server with the built web app. State is not in the image: mount a directory at /data
# (ATLAS_DATA_DIR) and one at /home/node, where Claude Code and OpenCode keep their own sessions.
# deploy/gcp/README.md has one way to run it.

FROM node:24-bookworm-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-bookworm-slim
# git is what Atlas clones and compares repositories with.
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# OpenCode is not a dependency of the app: the backend looks for it on PATH. The version is the one
# the pinned @opencode-ai/sdk in package.json talks to. Build with --build-arg OPENCODE_VERSION=
# (empty) for an image without it.
ARG OPENCODE_VERSION=1.19.6
RUN if [ -n "$OPENCODE_VERSION" ]; then npm install -g "opencode-ai@$OPENCODE_VERSION" && npm cache clean --force; fi

WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY shared ./shared
COPY --from=web /app/dist ./dist

ENV ATLAS_DATA_DIR=/data \
    ATLAS_HOST=0.0.0.0 \
    ATLAS_PORT=4417
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 4417
# Run it with an init process (docker run --init): the server has no SIGTERM handler of its own,
# and its agent backends start child processes.
CMD ["node", "--disable-warning=ExperimentalWarning", "server/index.ts"]
