#!/bin/bash
# First boot of the game server (run once by cloud-init; @...@ is filled in by create.py).
# It installs only what must work even if the rest fails: the idle stop, the log shipping and
# crawl-boot, which at every boot fetches the program and its setup from the deploy bucket.
# There is no shell access: everything to be seen is in the CloudWatch log group /crawl/game.
set -euxo pipefail

install -d /etc/crawl /var/log/crawl /opt/crawl
cat > /etc/crawl/env <<'CRAWL'
BUCKET=@BUCKET@
ZONE_ID=@ZONE_ID@
SITE=@SITE@
CRAWL

# Point the game's name at a reserved address: the one given up at a stop goes to someone else.
cat > /usr/local/bin/crawl-park <<'CRAWL'
#!/bin/bash
. /etc/crawl/env
aws route53 change-resource-record-sets --hosted-zone-id "$ZONE_ID" --change-batch \
  "{\"Changes\":[{\"Action\":\"UPSERT\",\"ResourceRecordSet\":{\"Name\":\"game.$SITE\",\"Type\":\"A\",\"TTL\":60,\"ResourceRecords\":[{\"Value\":\"192.0.2.1\"}]}}]}"
CRAWL
chmod 755 /usr/local/bin/crawl-park
# Its ExecStop runs at every shutdown, however it was asked for, while the network is still up.
cat > /etc/systemd/system/crawl-park.service <<'CRAWL'
[Unit]
Description=Give up the game's name before the server stops
Wants=network-online.target
After=network-online.target
Before=crawl-boot.service
[Service]
Type=oneshot
RemainAfterExit=true
ExecStart=/bin/true
ExecStop=/usr/local/bin/crawl-park
TimeoutStopSec=30
StandardOutput=append:/var/log/crawl/boot.log
StandardError=append:/var/log/crawl/boot.log
[Install]
WantedBy=multi-user.target
CRAWL

# Stop after 30 minutes without players or without a server that answers, and after 6 hours up
# whatever the server says.
cat > /usr/local/bin/crawl-idle <<'CRAWL'
#!/bin/bash
limit=1800
max_up=21600
now=$(cut -d. -f1 /proc/uptime)
seen=/run/crawl-last-seen
idle=$(curl -fsS -m 5 http://127.0.0.1:8787/health | grep -o '"idleSeconds":[0-9]*' | cut -d: -f2)
if [ -n "$idle" ]; then
  echo "$now" > "$seen"
else
  idle=$((now - $(cat "$seen" 2>/dev/null || echo 0)))
fi
if [ "$idle" -ge "$limit" ] || [ "$now" -ge "$max_up" ]; then
  echo "$(date -Is) idle for ${idle}s, up for ${now}s, stopping" >> /var/log/crawl/boot.log
  /usr/local/bin/crawl-park >> /var/log/crawl/boot.log 2>&1
  shutdown -h now
fi
CRAWL
chmod 755 /usr/local/bin/crawl-idle
cat > /etc/systemd/system/crawl-idle.service <<'CRAWL'
[Unit]
Description=Stop the idle game server
[Service]
Type=oneshot
ExecStart=/usr/local/bin/crawl-idle
CRAWL
cat > /etc/systemd/system/crawl-idle.timer <<'CRAWL'
[Unit]
Description=Look every minute whether the game server is idle
[Timer]
OnBootSec=5min
OnUnitActiveSec=1min
[Install]
WantedBy=timers.target
CRAWL
systemctl daemon-reload
systemctl enable --now crawl-idle.timer
systemctl enable --now crawl-park.service

cat > /usr/local/bin/crawl-boot <<'CRAWL'
#!/bin/bash
# Fetch the newest program; if that fails, run the one already here.
set -euo pipefail
. /etc/crawl/env
new=$(mktemp -d /opt/crawl/new.XXXXXX)
if aws s3 cp "s3://$BUCKET/server.tar.gz" "$new/server.tar.gz" && tar -xzf "$new/server.tar.gz" -C "$new"; then
  rm -rf /opt/crawl/current
  mv "$new" /opt/crawl/current
  chmod 755 /opt/crawl/current
else
  echo "could not fetch the program; keeping the previous one"
  rm -rf "$new"
fi
exec bash /opt/crawl/current/setup.sh
CRAWL
chmod 755 /usr/local/bin/crawl-boot
cat > /etc/systemd/system/crawl-boot.service <<'CRAWL'
[Unit]
Description=Fetch and start the game server
Wants=network-online.target
After=network-online.target
[Service]
Type=oneshot
ExecStart=/usr/local/bin/crawl-boot
StandardOutput=append:/var/log/crawl/boot.log
StandardError=append:/var/log/crawl/boot.log
Restart=on-failure
RestartSec=20
[Install]
WantedBy=multi-user.target
CRAWL

dnf install -y nodejs24 amazon-cloudwatch-agent
# Only for going back to a release from before #156, and if the game does not answer on 24.
timeout -k 15 120 dnf install -y nodejs22 || echo "WITHOUT NODE.JS 22: no way back to releases from before #156"
cat > /etc/crawl/cloudwatch.json <<'CRAWL'
{
  "logs": {
    "logs_collected": {
      "files": {
        "collect_list": [
          { "file_path": "/var/log/crawl/boot.log", "log_group_name": "/crawl/game", "log_stream_name": "{instance_id}/boot" },
          { "file_path": "/var/log/crawl/game.log", "log_group_name": "/crawl/game", "log_stream_name": "{instance_id}/game" },
          { "file_path": "/var/log/crawl/caddy.log", "log_group_name": "/crawl/game", "log_stream_name": "{instance_id}/caddy" },
          { "file_path": "/var/log/cloud-init-output.log", "log_group_name": "/crawl/game", "log_stream_name": "{instance_id}/first-boot" }
        ]
      }
    }
  }
}
CRAWL
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -s -c file:/etc/crawl/cloudwatch.json
systemctl enable amazon-cloudwatch-agent

systemctl daemon-reload
systemctl enable crawl-boot
systemctl start --no-block crawl-boot
