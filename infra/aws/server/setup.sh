#!/bin/bash
# Run by crawl-boot at every boot, as root, from the unpacked program bundle. Safe to repeat.
set -euo pipefail
. /etc/crawl/env
here=$(cd "$(dirname "$0")" && pwd)
game="game.$SITE"

# The newest word on when to switch off. First, so that it holds whatever fails below.
install -m 755 "$here/crawl-idle" /usr/local/bin/crawl-idle

# The official Caddy release, pinned and checked.
caddy_version=2.11.9
caddy_sha256=5e377cff994fc9362a6fcf695c53f226cfca3a3ef85bd3a3687cf252d6310165
caddy="/usr/local/bin/caddy-$caddy_version"
if [ ! -x "$caddy" ]; then
  tmp=$(mktemp -d)
  curl -fsSL --retry 5 -o "$tmp/caddy.tar.gz" \
    "https://github.com/caddyserver/caddy/releases/download/v$caddy_version/caddy_${caddy_version}_linux_arm64.tar.gz"
  echo "$caddy_sha256  $tmp/caddy.tar.gz" | sha256sum -c -
  tar -xzf "$tmp/caddy.tar.gz" -C "$tmp" caddy
  install -m 755 "$tmp/caddy" "$caddy"
  rm -rf "$tmp"
fi
ln -sfn "$caddy" /usr/local/bin/caddy

id crawl >/dev/null 2>&1 || useradd --system --no-create-home --shell /sbin/nologin crawl
id crawl-mail >/dev/null 2>&1 ||
  useradd --system --no-create-home --shell /sbin/nologin --gid crawl crawl-mail ||
  echo "no user for the mail program"
id caddy >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/caddy --shell /sbin/nologin caddy
install -d /etc/caddy
install -m 644 "$here/Caddyfile" /etc/caddy/Caddyfile
install -m 644 "$here"/{crawl-game,crawl-mail,caddy}.service /etc/systemd/system/

# The create key. Kept readable by root only; systemd hands it to the server.
(umask 077 && aws s3 cp "s3://$BUCKET/secrets/server.env" /etc/crawl/server.env) ||
  [ -s /etc/crawl/server.env ]

# The operator's words for invitations, written by the account service. This server can only read
# them; without the object the mail program uses its own.
aws s3 cp "s3://$BUCKET/templates/invitation.json" /etc/crawl/invitation.json ||
  rm -f /etc/crawl/invitation.json

# The public address is new at every start: point the name at it.
token=$(curl -fsS -X PUT http://169.254.169.254/latest/api/token -H 'X-aws-ec2-metadata-token-ttl-seconds: 60')
address=$(curl -fsS -H "X-aws-ec2-metadata-token: $token" http://169.254.169.254/latest/meta-data/public-ipv4)
record() { # action name type value
  printf '{"Action":"%s","ResourceRecordSet":{"Name":"%s","Type":"%s","TTL":60,"ResourceRecords":[{"Value":"%s"}]}}' "$@"
}
change() {
  aws route53 change-resource-record-sets --hosted-zone-id "$ZONE_ID" --change-batch "{\"Changes\":[$1]}"
}
change "$(record UPSERT "$game" A "$address")"
echo "$game points to $address"

# Proof that this server may change no other record. Each batch also tries to CREATE the game's
# record, which this server may do and which exists: were the permission too wide, Route 53 would
# reject the whole batch for that, so nothing changes either way.
refused() { # description change
  local out
  if out=$(change "$2,$(record CREATE "$game" A 192.0.2.1)" 2>&1); then
    echo "DNS GUARD FAILED: $1 was accepted"
  elif [[ $out == *AccessDenied* ]]; then
    echo "dns guard: $1 is refused"
  else
    echo "DNS GUARD FAILED: $1 is not refused by IAM: $out"
  fi
}
refused "another name" "$(record CREATE "crawl-guard-test.$SITE" A 192.0.2.1)"
refused "another type" "$(record CREATE "$game" TXT '\"guard\"')"

systemctl daemon-reload
systemctl restart crawl-game caddy
# Last: the game runs without it.
systemctl restart crawl-mail || echo "the mail program did not start"
echo "started"
