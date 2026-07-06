FROM nginx:1-alpine

# Single catch-all cloak gateway in front of pwa-template. auth_request → the
# cloak-service /decide endpoint (bot/VPN + per-PWA geo); allowed → proxy to the
# template, blocked → the white page.
COPY default.conf /etc/nginx/conf.d/default.conf
COPY white.html /usr/share/nginx/html/white.html

EXPOSE 80
