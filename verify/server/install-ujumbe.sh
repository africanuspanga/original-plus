#!/bin/bash
# Installs the Original Plus SMS service (sender UJUMBE) beside the one that is
# already on this server. It only adds files. It does not edit, restart or
# remove the SMS service that is already there, and it reloads nginx only after
# nginx says the whole configuration is valid.
set -euo pipefail
{ # read everything first, so no program can swallow the rest of the script
HOST=sms.originalplus.co.tz
DIR=/opt/ujumbe-sms
OLD=@@EXISTING_ENV@@

[ "$(id -u)" = 0 ] || { echo "Run this as root."; exit 1; }
[ -r "$OLD" ] || { echo "Cannot find $OLD, so there is no gateway login to reuse. Nothing was changed."; exit 1; }
NODE=$(command -v node) || { echo "Node is not installed. Nothing was changed."; exit 1; }
for K in MOBISHASTRA_USER MOBISHASTRA_PASSWORD; do grep -q "^$K=." "$OLD" || { echo "$K is missing in $OLD. Nothing was changed."; exit 1; }; done
for T in nginx certbot ss curl; do command -v $T >/dev/null || { echo "$T is not installed on this server. Nothing was changed."; exit 1; }; done
[ -d /etc/nginx/sites-available ] && [ -d /etc/nginx/sites-enabled ] || { echo "nginx is set up differently here. Nothing was changed."; exit 1; }
# Keep the port from an earlier run, otherwise take the first one nobody uses
PORT=$(sed -n 's/^PORT=//p' "$DIR/.env" 2>/dev/null || true)
if [ -z "$PORT" ]; then
  BUSY=$(ss -ltnH | awk '{print $4}')
  for P in 18089 18090 18091 18092 18093 18094 18095; do
    if ! grep -q ":$P\$" <<<"$BUSY"; then PORT=$P; break; fi
  done
fi
[ -n "$PORT" ] || { echo "No free port found. Nothing was changed."; exit 1; }
echo "Using port $PORT inside the server"

mkdir -p "$DIR"; chmod 700 "$DIR"
cat > "$DIR/relay.mjs" <<'RELAY'
@@RELAY@@
RELAY
umask 077
{
  grep -E '^MOBISHASTRA_(USER|PASSWORD|BASE_URL)=' "$OLD"
  echo "SENDER_ID=UJUMBE"
  echo "PORT=$PORT"
  echo "RELAY_KEY=@@KEY@@"
} > "$DIR/.env"
umask 022

cat > /etc/systemd/system/ujumbe-sms.service <<UNIT
[Unit]
Description=Original Plus SMS service (sender UJUMBE)
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=$DIR
EnvironmentFile=$DIR/.env
ExecStart=$NODE $DIR/relay.mjs
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable ujumbe-sms >/dev/null 2>&1
systemctl restart ujumbe-sms
for _ in 1 2 3 4 5 6 7 8 9 10; do curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null 2>&1 && break; sleep 0.5; done
curl -fsS "http://127.0.0.1:$PORT/health" >/dev/null || { journalctl -u ujumbe-sms -n 15 --no-pager; exit 1; }
echo "1/3 SMS service is running as UJUMBE"

SITE=/etc/nginx/sites-available/ujumbe-sms
if [ ! -f "$SITE" ]; then
V6=""; [ -f /proc/net/if_inet6 ] && V6=$'    listen [::]:80;\n'
cat > "$SITE" <<NGINX
server {
    listen 80;
$V6    server_name $HOST;
    location = /send   { proxy_pass http://127.0.0.1:$PORT; proxy_read_timeout 30s; }
    location = /health { proxy_pass http://127.0.0.1:$PORT; }
    location / { return 404; }
}
NGINX
ln -sf "$SITE" /etc/nginx/sites-enabled/ujumbe-sms
fi
if ! nginx -t 2>/tmp/ujumbe-nginx.txt; then
  cat /tmp/ujumbe-nginx.txt; rm -f /etc/nginx/sites-enabled/ujumbe-sms "$SITE"
  echo "nginx did not accept the new site, so it was taken out again. Your other sites were not touched."; exit 1
fi
systemctl reload nginx
echo "2/3 Web address added"

certbot --nginx -d "$HOST" --redirect --agree-tos --register-unsafely-without-email --non-interactive >/tmp/ujumbe-certbot.txt 2>&1 \
  || { tail -15 /tmp/ujumbe-certbot.txt; echo "The certificate step failed. Check that $HOST points to this server, then run this again."; exit 1; }
echo "3/3 Secure connection ready"
echo "The other SMS service: $(systemctl is-active @@EXISTING_SERVICE@@)"
echo "Done. https://$HOST/health says: $(curl -fsS "https://$HOST/health")"
exit 0
}
