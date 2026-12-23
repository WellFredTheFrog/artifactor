# Caddy with the plugin for your DNS provider, which a wildcard certificate needs: https://caddyserver.com/docs/modules/
ARG DNS_PROVIDER=cloudflare
FROM caddy:2-builder AS build
ARG DNS_PROVIDER
RUN xcaddy build --with github.com/caddy-dns/${DNS_PROVIDER}
FROM caddy:2
COPY --from=build /usr/bin/caddy /usr/bin/caddy
