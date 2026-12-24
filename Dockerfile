# Static web server for the game. Listens on 8080 as a non-root user.
FROM nginx/nginx-unprivileged:1.31.11-alpine-slim@sha256:41186d0f4620ce732fbd36d2119ddc33df5b8e608cebbda849bf46ffbbfa2eaa
# The digest pins the base image, so Alpine security fixes only arrive through this upgrade.
USER root
RUN apk upgrade --no-cache
USER 101
COPY index.html /usr/share/nginx/html/index.html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/ >/dev/null || exit 1
