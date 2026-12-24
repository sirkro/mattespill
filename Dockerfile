# The game and its multiplayer server (Colyseus) in one Node process. Listens on 8080 as a non-root user.
# All RUN steps are in the build stage, on the builder's own platform: every dependency is plain JavaScript,
# so the same node_modules works on both amd64 and arm64.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional --ignore-scripts
COPY . .
RUN npm test && rm server/*.test.js

# Distroless: no shell, npm, npx or corepack in the image that runs.
FROM gcr.io/distroless/nodejs24-debian13:nonroot
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --from=build /app ./
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:8080/').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["server/index.js"]
