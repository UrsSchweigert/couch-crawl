#!/bin/bash
# Run by crawl-boot at every boot, as root, from the unpacked program bundle. Safe to repeat.
set -euo pipefail
. "${CRAWL_ETC:-/etc/crawl}/env" # another place only in the test
here=$(cd "$(dirname "$0")" && pwd)
# Not even the files: what crashes now would start again with half of the new ones.
if bash "$here/crawl-stay"; then exit 0; fi
game="game.$SITE"

# The newest word on when to switch off. First, so that it holds whatever fails below.
install -m 755 "$here/crawl-idle" /usr/local/bin/crawl-idle
install -m 755 "$here/crawl-park" /usr/local/bin/crawl-park

# The second address (#87), written by setup_domain.py: NEW_SITE and NEW_ZONE_ID, and MAIL_SITE
# once the invitations are to come from it. Without the file there is only $SITE. If it cannot be
# fetched, the names from before count, but not MAIL_SITE: the owner may have gone back since, and
# mails with the first address are always right.
NEW_SITE='' NEW_ZONE_ID='' MAIL_SITE=''
fetched=yes
aws s3 cp "s3://$BUCKET/secrets/domain.env" /etc/crawl/domain.env || fetched=no
if [ -s /etc/crawl/domain.env ]; then . /etc/crawl/domain.env; fi
if [ $fetched = no ]; then
  echo "no second address fetched"
  MAIL_SITE=''
fi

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

# Node.js 24 runs the game and the mail program (#156), from Amazon's signed repository. A machine
# made before that has only 22, which stays installed. If a game is running, 24 is fetched here, while
# that one goes on. If none is, somebody may be waiting: then the game starts on 22 and 24 is fetched
# at the very end, for the next start. Without 24 both programs run on 22. With neither this stops
# here, before the game is touched, and is tried again every 20 seconds.
get_node() {
  # The second limit is for a dnf that does not heed the first. Other limits only in the test.
  timeout -k "${CRAWL_NODE_GRACE:-15}" "${CRAWL_NODE_WAIT:-120}" dnf install -y nodejs24 ||
    echo "Node.js 24 could not be installed"
  node-24 --version
}
use_node_22() {
  node=node-22
  sed -i "s| node-24 | node-22 |" /etc/systemd/system/crawl-{game,mail}.service
}
node=node-24 node_later=no
if ! node-24 --version; then
  if node-22 --version && ! curl -fsS -m 5 http://127.0.0.1:8787/health >/dev/null; then
    echo "starting on Node.js 22, Node.js 24 is fetched afterwards"
    node=node-22 node_later=yes
  elif ! get_node; then
    echo "NODE.JS 24 IS MISSING: the game goes on with Node.js 22"
    node=node-22
    node-22 --version
  fi
fi

id crawl >/dev/null 2>&1 || useradd --system --no-create-home --shell /sbin/nologin crawl
id crawl-mail >/dev/null 2>&1 ||
  useradd --system --no-create-home --shell /sbin/nologin --gid crawl crawl-mail ||
  echo "no user for the mail program"
id caddy >/dev/null 2>&1 || useradd --system --create-home --home-dir /var/lib/caddy --shell /sbin/nologin caddy
install -d /etc/caddy
install -m 644 "$here/Caddyfile" /etc/caddy/Caddyfile
rm -f /etc/crawl/mail.env
if [ -n "$NEW_SITE" ]; then
  # Each name has a certificate of its own: trouble with one leaves the other alone.
  printf '\ngame.%s {\n\treverse_proxy 127.0.0.1:8787\n}\n' "$NEW_SITE" >> /etc/caddy/Caddyfile
fi
if [ -n "$MAIL_SITE" ]; then
  # It counts more than the settings in crawl-mail.service.
  printf 'SITE_URL=https://%s/play/\nMAIL_FROM="Wickwardens <invite@%s>"\n' "$MAIL_SITE" "$MAIL_SITE" \
    > /etc/crawl/mail.env
fi
install -m 644 "$here"/{crawl-game,crawl-mail,caddy}.service /etc/systemd/system/
if [ $node = node-22 ]; then use_node_22; fi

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
change() { # zone changes
  aws route53 change-resource-record-sets --hosted-zone-id "$1" --change-batch "{\"Changes\":[$2]}"
}
change "$ZONE_ID" "$(record UPSERT "$game" A "$address")"
echo "$game points to $address"
if [ -n "$NEW_SITE" ]; then
  # Never a reason not to start: the first name works without it.
  if change "$NEW_ZONE_ID" "$(record UPSERT "game.$NEW_SITE" A "$address")"; then
    echo "game.$NEW_SITE points to $address"
  else
    echo "game.$NEW_SITE COULD NOT BE POINTED at this server"
  fi
fi

# Proof that this server may change no other record. Each batch also tries to CREATE the game's
# record, which this server may do and which exists: were the permission too wide, Route 53 would
# reject the whole batch for that, so nothing changes either way.
refused() { # description change [zone game]
  local out
  if out=$(change "${3:-$ZONE_ID}" "$2,$(record CREATE "${4:-$game}" A 192.0.2.1)" 2>&1); then
    echo "DNS GUARD FAILED: $1 was accepted"
  elif [[ $out == *AccessDenied* ]]; then
    echo "dns guard: $1 is refused"
  else
    echo "DNS GUARD FAILED: $1 is not refused by IAM: $out"
  fi
}
refused "another name" "$(record CREATE "crawl-guard-test.$SITE" A 192.0.2.1)"
refused "another type" "$(record CREATE "$game" TXT '\"guard\"')"
if [ -n "$NEW_SITE" ]; then
  refused "another name of $NEW_SITE" "$(record CREATE "crawl-guard-test.$NEW_SITE" A 192.0.2.1)" \
    "$NEW_ZONE_ID" "game.$NEW_SITE"
fi

# Voice chat (#97), only where setup_voice.py has put VOICE_SITE into settings/voice.env. It needs the
# second address. Whatever goes wrong with it, the game runs as it does without it.
VOICE_SITE='' voice=no
rm -f /etc/crawl/voice.env /etc/crawl/voice-game.env
aws s3 cp "s3://$BUCKET/settings/voice.env" /etc/crawl/voice.env || echo "no voice chat set up"
if [ -s /etc/crawl/voice.env ]; then . /etc/crawl/voice.env; fi
if [ -n "$VOICE_SITE" ] && [ "$VOICE_SITE" = "$NEW_SITE" ]; then voice=yes; fi

prepare_voice() {
  timeout 20 bash "$here/voice.sh" prepare "$game" "game.$NEW_SITE" "voice.$NEW_SITE" "$address" &&
    install -m 644 "$here"/crawl-{front,voice}.service /etc/systemd/system/ && return
  echo "VOICE COULD NOT BE PREPARED: the game runs without it"
  rm -f /etc/crawl/voice-game.env
  return 1
}
open() { timeout 2 bash -c "</dev/tcp/127.0.0.1/$1" 2>/dev/null; }
start_with_voice() { # starts the game and Caddy (again), and always leaves them running
  cp /etc/caddy/Caddyfile /etc/caddy/Caddyfile.plain
  install -m 644 /etc/caddy/Caddyfile.voice /etc/caddy/Caddyfile
  systemctl daemon-reload
  systemctl restart crawl-game caddy
  systemctl start crawl-front || true
  for ((i = 0; i < 10; i++)); do
    if open 8443 && open 443; then
      # It may wait for its certificate: the game does not.
      systemctl start --no-block crawl-voice || true
      return
    fi
    sleep 1
  done
  echo "VOICE IS OFF: port 443 could not be shared, back to the game alone"
  systemctl stop crawl-front || true
  install -m 644 /etc/caddy/Caddyfile.plain /etc/caddy/Caddyfile
  rm -f /etc/crawl/voice-game.env
  systemctl restart crawl-game caddy
}

# Again, now that the slow part is done: from here on the game is interrupted.
if bash "$here/crawl-stay"; then exit 0; fi
systemctl daemon-reload
# What the game and Caddy write is in CloudWatch, for 14 days. The copies on this disk are emptied at
# every start, once the agent has sent them: it notes on the first line of its state how far it has read.
empty_sent() { # log, state
  local sent size
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    sent=$(head -n 1 "$2" 2>/dev/null || true)
    size=$(stat -c %s "$1" 2>/dev/null || echo 0)
    if ! [[ $sent =~ ^[0-9]+$ ]] || [ "$sent" -ge "$size" ]; then break; fi
    sleep 1
  done
  : > "$1" || echo "the old log could not be emptied"
}
logs=/var/log/crawl
states=/opt/aws/amazon-cloudwatch-agent/logs/state
for name in game caddy; do
  empty_sent "$logs/$name.log" "$states/_var_log_crawl_$name.log"
done
# From a run before this one; they hold port 443, which Caddy needs without voice.
systemctl stop crawl-front crawl-voice 2>/dev/null || true
last_busy() { # in seconds since this script began
  local idle
  idle=$(curl -fsS -m 5 http://127.0.0.1:8787/health | grep -o '"idleSeconds":[0-9]*' | cut -d: -f2)
  [ -n "$idle" ] && echo $((SECONDS - idle))
}
answers() { # waits for the game, and notes at once when somebody was last there
  local end=$((SECONDS + ${CRAWL_GAME_WAIT:-30}))
  until before=$(last_busy 2>/dev/null); do
    if [ $SECONDS -ge $end ]; then return 1; fi
    sleep 0.2
  done
}
installed=no before=''
if [ $voice = yes ] && bash "$here/voice.sh" installed; then installed=yes; fi
if [ $installed = yes ] && prepare_voice; then
  start_with_voice
else
  systemctl restart crawl-game caddy
fi
# At once: a session that is opened from now on must be noticed below.
if ! answers; then
  echo "the game does not answer"
  # Once, and without knowing whether that is the reason. The next start tries 24 again.
  if [ $node = node-24 ] && node-22 --version; then
    echo "THE GAME DOES NOT ANSWER ON NODE.JS 24: started again on Node.js 22"
    use_node_22
    systemctl daemon-reload
    systemctl restart crawl-game
    answers || echo "THE GAME DOES NOT ANSWER ON NODE.JS 22 EITHER"
  fi
fi
# Last: the game runs without it.
systemctl restart crawl-mail || echo "the mail program did not start"
echo "started"

# The first start with voice has to fetch programs, which can take minutes. The game runs meanwhile,
# and is started again with voice only if nobody has joined or opened a session since. Otherwise
# voice comes with the next start.
if [ $voice = yes ] && [ $installed = no ]; then
  if ! timeout 300 bash "$here/voice.sh" fetch; then
    echo "VOICE COULD NOT BE FETCHED: the game runs without it"
  elif prepare_voice; then
    now=$(last_busy) || now=''
    if [ -n "$before" ] && [ -n "$now" ] && [ "$now" -le $((before + 1)) ]; then
      start_with_voice
      echo "started again, with voice"
    else
      rm -f /etc/crawl/voice-game.env
      echo "VOICE COMES WITH THE NEXT START: somebody is here already"
    fi
  fi
fi

# For the next start. Nothing is started again for it, and it is never a reason to fail: then all of
# this would run again, beside a game that somebody plays.
if [ $node_later = yes ]; then
  if get_node; then
    echo "Node.js 24 is here, for the next start"
  else
    echo "NODE.JS 24 IS MISSING: the next start runs on Node.js 22 too"
  fi
fi
