#!/bin/bash
# Prepares voice chat (#97) at a start of the game server. setup.sh runs it as root where
# settings/voice.env asks for voice:
#
#   voice.sh <first name of the game> <second name of the game> <name of the relay> <public address>
#
# It installs and writes, and tries what it wrote; it starts and changes nothing that the game uses.
# If it fails, setup.sh goes on without voice.
#
# One address and one port 443 for three things, told apart by the name the browser asks for (SNI):
#
#   443 -> HAProxy (crawl-front) -- game names --> Caddy, 8443 -- /rtc --> LiveKit, 7880
#                                |                              `- the rest --> the game, 8787
#                                `- relay name --> LiveKit's TURN over TLS, 5349
#
# HAProxy opens no TLS and needs no certificate, so trouble with a certificate stops one name only.
# Caddy gets the relay's certificate too, over port 80, and crawl-voice-cert hands it to LiveKit.
# Straight to LiveKit go 7882/udp and 7881/tcp. The security group keeps every other port closed.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
first=$1 second=$2 relay=$3 address=$4
# Another place only in the test.
root=${CRAWL_ROOT:-}
etc="$root/etc/crawl"

# From Amazon's signed repository, in the version that belongs to the machine's image.
command -v haproxy >/dev/null && command -v openssl >/dev/null || dnf install -y haproxy openssl

# The official LiveKit release, pinned and checked. The version of the voice test in ci.yml.
version=1.14.1
sha256=b1c0e69aee187f43b31bf819abd269458a1d592cea10a6b2e7b839739740d21b
livekit="$root/usr/local/bin/livekit-server-$version"
if [ ! -x "$livekit" ]; then
  tmp=$(mktemp -d)
  trap 'rm -rf "$tmp"' EXIT
  curl -fsSL --retry 5 -m 120 -o "$tmp/livekit.tar.gz" \
    "https://github.com/livekit/livekit/releases/download/v$version/livekit_${version}_linux_arm64.tar.gz"
  echo "$sha256  $tmp/livekit.tar.gz" | sha256sum -c -
  tar -xzf "$tmp/livekit.tar.gz" -C "$tmp" livekit-server
  install -m 755 "$tmp/livekit-server" "$livekit"
fi
ln -sfn "$livekit" "$root/usr/local/bin/livekit-server"
install -m 755 "$here/crawl-voice-cert" "$root/usr/local/bin/crawl-voice-cert"
id crawl-voice >/dev/null 2>&1 || useradd --system --no-create-home --shell /sbin/nologin crawl-voice

# Keys of their own at every start. They never leave this machine and are never shown.
key="crawl$(openssl rand -hex 8)" secret=$(openssl rand -hex 32)
umask 077
printf 'LIVEKIT_KEYS="%s: %s"\n' "$key" "$secret" > "$etc/voice-keys.env"
printf 'LIVEKIT_URL=wss://%s\nLIVEKIT_API_URL=http://127.0.0.1:7880\nLIVEKIT_API_KEY=%s\nLIVEKIT_API_SECRET=%s\n' \
  "$second" "$key" "$secret" > "$etc/voice-game.env"
umask 022

# crawl-voice-cert adds the relay (turn) once there is a certificate for it.
cat > "$etc/voice.yaml" <<YAML
port: 7880
bind_addresses: ["127.0.0.1"]
rtc:
  tcp_port: 7881
  udp_port: 7882
  node_ip: $address
  use_external_ip: false
room:
  # Only the game server makes rooms.
  auto_create: false
  empty_timeout: 300
  departure_timeout: 60
logging:
  # Less would name the players' network addresses.
  level: error
  pion_level: error
YAML
echo "RELAY=$relay" > "$etc/voice-relay.env"

cat > "$etc/front.cfg" <<CFG
global
	maxconn 4000
defaults
	mode tcp
	timeout connect 5s
	# A WebSocket may be silent; whoever has gone is found by the keepalive.
	timeout client 24h
	timeout server 24h
	option clitcpka
	option srvtcpka
frontend https
	bind :443
	tcp-request inspect-delay 5s
	tcp-request content accept if { req.ssl_hello_type 1 }
	use_backend relay if { req.ssl_sni -i $relay }
	default_backend game
# Both are told the player's own address (PROXY protocol).
backend game
	server caddy 127.0.0.1:8443 send-proxy-v2
backend relay
	server livekit 127.0.0.1:5349 send-proxy-v2
CFG

# In the place of Caddyfile while there is voice. Port 80 stays with Caddy, for the certificates.
cat > "$root/etc/caddy/Caddyfile.voice" <<CADDY
{
	admin off
	https_port 8443
	auto_https disable_redirects
	servers 127.0.0.1:8443 {
		protocols h1 h2
		listener_wrappers {
			proxy_protocol {
				timeout 5s
				allow 127.0.0.1/32
			}
			tls
		}
	}
}

http:// {
	redir https://{host}{uri} 308
}

(game) {
	bind 127.0.0.1
	@voice path /rtc /rtc/*
	reverse_proxy @voice 127.0.0.1:7880
	reverse_proxy 127.0.0.1:8787
}

https://$first {
	import game
}

https://$second {
	import game
}

# Only for its certificate: 443 for this name leads to LiveKit, so the check has to come by port 80.
https://$relay {
	bind 127.0.0.1
	tls {
		issuer acme {
			disable_tlsalpn_challenge
		}
	}
	respond 404
}
CADDY

haproxy -c -f "$etc/front.cfg"
"$root/usr/local/bin/caddy" validate --adapter caddyfile --config "$root/etc/caddy/Caddyfile.voice"
echo "voice is prepared"
