#!/usr/bin/env bash
# Obtains a Let's Encrypt certificate for Minimotors with certbot and
# installs a renewal hook that copies renewed certificates to
# /etc/minimotors/tls and tells the server to reload them (SIGHUP; no
# connections are dropped).
#
# Usage: sudo scripts/letsencrypt.sh -d DOMAIN [-d DOMAIN...] -m EMAIL [-w WEBROOT | -s] [-t] [-n]
#   -d DOMAIN   domain name(s) for the certificate (the first is the name)
#   -m EMAIL    contact address for Let's Encrypt (expiry notices)
#   -w WEBROOT  webroot mode (default /var/lib/minimotors-acme): the game's
#               HTTP listener (tls.redirectPort 80 + tls.acmeWebroot)
#               answers the challenge, no downtime
#   -s          standalone mode: certbot listens on port 80 itself (port 80
#               must be free, e.g. for the very first certificate)
#   -t          use the Let's Encrypt staging environment (testing)
#   -n          dry run (certbot --dry-run)
set -euo pipefail

domains=() email="" webroot=/var/lib/minimotors-acme mode=webroot extra=()
while getopts "d:m:w:stnh" o; do
  case "$o" in
    d) domains+=("$OPTARG") ;;
    m) email=$OPTARG ;;
    w) webroot=$OPTARG; mode=webroot ;;
    s) mode=standalone ;;
    t) extra+=(--staging) ;;
    n) extra+=(--dry-run) ;;
    *) sed -n '2,19p' "$0"; exit 1 ;;
  esac
done
[ ${#domains[@]} -gt 0 ] || { echo "at least one -d DOMAIN is required" >&2; exit 1; }
[ -n "$email" ] || { echo "-m EMAIL is required" >&2; exit 1; }
[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }
command -v certbot >/dev/null || { echo "certbot is not installed (apt install certbot / dnf install certbot)" >&2; exit 1; }
for d in "${domains[@]}"; do
  case "$d" in *[!A-Za-z0-9.-]*|.*|*..*) echo "bad domain: $d" >&2; exit 1 ;; esac
done

name=${domains[0]}
args=(certonly --non-interactive --agree-tos -m "$email" --cert-name minimotors --key-type ecdsa --elliptic-curve secp256r1)
for d in "${domains[@]}"; do args+=(-d "$d"); done
if [ "$mode" = webroot ]; then
  install -d -m 0755 "$webroot/.well-known/acme-challenge"
  command -v restorecon >/dev/null && restorecon -R "$webroot" 2>/dev/null || true
  args+=(--webroot -w "$webroot")
  echo "webroot mode: minimotors must serve http://$name/.well-known/acme-challenge/ from $webroot"
  echo "  (config: \"tls\": {\"redirectPort\": 80, \"acmeWebroot\": \"$webroot\", ...})"
else
  args+=(--standalone)
fi

# Renewal hook: copy into /etc/minimotors/tls (readable by the minimotors group only)
# and reload the server.
hook=/etc/letsencrypt/renewal-hooks/deploy/minimotors.sh
install -d -m 0755 "$(dirname "$hook")"
cat > "$hook" <<'HOOK'
#!/bin/sh
# Installed by minimotors scripts/letsencrypt.sh
set -e
[ "${RENEWED_LINEAGE##*/}" = minimotors ] || exit 0
install -d -m 0750 /etc/minimotors/tls
install -m 0644 "$RENEWED_LINEAGE/fullchain.pem" /etc/minimotors/tls/fullchain.pem.new
install -m 0640 "$RENEWED_LINEAGE/privkey.pem" /etc/minimotors/tls/privkey.pem.new
if getent group minimotors >/dev/null; then chgrp minimotors /etc/minimotors/tls /etc/minimotors/tls/privkey.pem.new; fi
mv /etc/minimotors/tls/privkey.pem.new /etc/minimotors/tls/privkey.pem
mv /etc/minimotors/tls/fullchain.pem.new /etc/minimotors/tls/fullchain.pem
command -v restorecon >/dev/null && restorecon -R /etc/minimotors/tls 2>/dev/null || true
systemctl reload minimotors.service 2>/dev/null || pkill -HUP -x minimotors 2>/dev/null || true
HOOK
chmod 0755 "$hook"

certbot "${args[@]}" "${extra[@]}"

if printf '%s\n' "${extra[@]}" | grep -q -- --dry-run; then echo "dry run done"; exit 0; fi
RENEWED_LINEAGE=/etc/letsencrypt/live/minimotors "$hook"
echo
echo "certificate installed in /etc/minimotors/tls. In /etc/minimotors/minimotors.json set:"
cat <<CFG
  "port": 443,
  "tls": {
    "certFile": "/etc/minimotors/tls/fullchain.pem",
    "keyFile": "/etc/minimotors/tls/privkey.pem",
    "redirectPort": 80,
    "acmeWebroot": "$webroot"
  }
CFG
echo "and allow ports 80/443 (see docs/INSTALL.md, \"Ports below 1024\"). Renewals run automatically (certbot.timer)."
