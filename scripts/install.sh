#!/usr/bin/env bash
# Installs Minimotors as a hardened systemd service.
#
# Usage: sudo scripts/install.sh [-b BINARY] [-e] [-s] [-a] [-c] [-u] [-h]
#   -b BINARY  binary to install (default bin/minimotors; run "make build" first)
#   -e         enable and start the service (and the certificate watcher)
#   -s         build and load the SELinux policy (needs selinux-policy-devel)
#   -a         install and load the AppArmor profile
#   -c         generate a self-signed certificate in /etc/minimotors/tls if none
#              exists (the TLS configuration is then installed)
#   -u         uninstall (keeps /var/lib/minimotors, the high scores, and
#              /etc/minimotors; remove those by hand to delete everything)
#
# What is installed:
#   /usr/local/bin/minimotors                      the server (static binary)
#   /etc/minimotors/minimotors.json                configuration (never overwritten)
#   /etc/minimotors/tls/                           certificates (scripts/gen-selfsigned.sh,
#                                                  scripts/letsencrypt.sh)
#   /etc/systemd/system/minimotors.service         the hardened unit
#   /etc/systemd/system/minimotors-certs-reload.{path,service}
#   /var/lib/minimotors                            high scores (StateDirectory)
#   /var/lib/minimotors-acme                       ACME HTTP-01 webroot
#   /usr/local/share/doc/minimotors                documentation
set -euo pipefail

here=$(cd "$(dirname "$0")/.." && pwd)
bin=$here/bin/minimotors enable=0 selinux=0 apparmor=0 selfsigned=0 uninstall=0
while getopts "b:esacuh" o; do
  case "$o" in
    b) bin=$OPTARG ;;
    e) enable=1 ;;
    s) selinux=1 ;;
    a) apparmor=1 ;;
    c) selfsigned=1 ;;
    u) uninstall=1 ;;
    *) sed -n '2,23p' "$0"; exit 1 ;;
  esac
done
[ "$(id -u)" -eq 0 ] || { echo "run as root (sudo $0)" >&2; exit 1; }
have_systemd=0; [ -d /run/systemd/system ] && have_systemd=1

if [ "$uninstall" = 1 ]; then
  if [ "$have_systemd" = 1 ]; then
    systemctl disable --now minimotors.service minimotors-certs-reload.path 2>/dev/null || true
  fi
  rm -f /etc/systemd/system/minimotors.service /etc/systemd/system/minimotors-certs-reload.path \
        /etc/systemd/system/minimotors-certs-reload.service /usr/local/bin/minimotors \
        /etc/letsencrypt/renewal-hooks/deploy/minimotors.sh
  rm -rf /usr/local/share/doc/minimotors
  [ "$have_systemd" = 1 ] && systemctl daemon-reload
  if command -v semodule >/dev/null && semodule -l 2>/dev/null | grep -qw minimotors; then
    semodule -r minimotors || true
  fi
  if [ -f /etc/apparmor.d/usr.local.bin.minimotors ]; then
    apparmor_parser -R /etc/apparmor.d/usr.local.bin.minimotors 2>/dev/null || true
    rm -f /etc/apparmor.d/usr.local.bin.minimotors
  fi
  echo "Minimotors removed. Kept: /etc/minimotors (configuration, certificates), /var/lib/minimotors (high scores)."
  exit 0
fi

[ -x "$bin" ] || { echo "$bin not found: run 'make build' first or pass -b" >&2; exit 1; }
"$bin" -version

# 1. the service account: no shell, no home, no login
if ! getent group minimotors >/dev/null; then groupadd --system minimotors; fi
if ! getent passwd minimotors >/dev/null; then
  useradd --system --gid minimotors --home-dir /var/lib/minimotors --no-create-home \
          --shell /usr/sbin/nologin --comment "Minimotors" minimotors
fi

# 2. files
install -D -m 0755 -o root -g root "$bin" /usr/local/bin/minimotors
install -d -m 0750 -o root -g minimotors /etc/minimotors
install -d -m 0750 -o root -g minimotors /etc/minimotors/tls
install -d -m 0700 -o minimotors -g minimotors /var/lib/minimotors
install -d -m 0755 -o root -g root /var/lib/minimotors-acme

if [ "$selfsigned" = 1 ] && [ ! -f /etc/minimotors/tls/fullchain.pem ]; then
  "$here/scripts/gen-selfsigned.sh" -o /etc/minimotors/tls "$(hostname -f 2>/dev/null || hostname)" localhost
fi
if [ -f /etc/minimotors/tls/privkey.pem ]; then
  chown root:minimotors /etc/minimotors/tls/privkey.pem /etc/minimotors/tls/fullchain.pem
  chmod 0640 /etc/minimotors/tls/privkey.pem
  chmod 0644 /etc/minimotors/tls/fullchain.pem
fi

if [ ! -f /etc/minimotors/minimotors.json ]; then
  if [ -f /etc/minimotors/tls/fullchain.pem ]; then
    src=$here/configs/minimotors.json      # HTTPS on 8443, redirect + ACME on 8080
  else
    src=$here/configs/minimotors-plain.json # plain HTTP on 8080
  fi
  install -m 0640 -o root -g minimotors "$src" /etc/minimotors/minimotors.json
  echo "installed /etc/minimotors/minimotors.json (from $(basename "$src"))"
else
  echo "keeping existing /etc/minimotors/minimotors.json"
fi

install -d -m 0755 /usr/local/share/doc/minimotors
install -m 0644 "$here"/docs/*.md "$here/README.md" "$here/LICENSE" /usr/local/share/doc/minimotors/
install -m 0644 "$here/configs/minimotors.json" /usr/local/share/doc/minimotors/minimotors.json.example

# 3. systemd
if [ "$have_systemd" = 1 ]; then
  install -m 0644 "$here"/deploy/systemd/minimotors.service \
                  "$here"/deploy/systemd/minimotors-certs-reload.path \
                  "$here"/deploy/systemd/minimotors-certs-reload.service /etc/systemd/system/
  systemctl daemon-reload
fi

# 4. mandatory access control (optional)
if [ "$selinux" = 1 ]; then
  (cd "$here/deploy/selinux" && ./build.sh)
fi
if [ "$apparmor" = 1 ]; then
  install -m 0644 "$here/deploy/apparmor/usr.local.bin.minimotors" /etc/apparmor.d/
  apparmor_parser -r /etc/apparmor.d/usr.local.bin.minimotors
fi

# 5. check and start
runuser -u minimotors -- /usr/local/bin/minimotors -config /etc/minimotors/minimotors.json -check-config
if [ "$enable" = 1 ] && [ "$have_systemd" = 1 ]; then
  systemctl enable --now minimotors.service
  [ -f /etc/minimotors/tls/fullchain.pem ] && systemctl enable --now minimotors-certs-reload.path
  systemctl --no-pager status minimotors.service | head -5 || true
else
  echo "start with: systemctl enable --now minimotors.service"
fi
echo "Done. Check the sandbox with: systemd-analyze security minimotors.service"
