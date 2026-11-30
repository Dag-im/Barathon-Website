#!/bin/bash
cd /home/user/Barathon-Website/apps/api
STORAGE_DRIVER=memory RATE_LIMITS_ENABLED=true PORT=4410 ALLOWED_ORIGINS=http://localhost:3400 PUBLIC_SITE_URL=http://localhost:3400 PUBLIC_MEDIA_BASE_URL=http://localhost:3400/media API_PUBLIC_URL=http://localhost:4410/api/v1 nohup node dist/main.js > /tmp/rt/api2.log 2>&1 &
echo $! > /tmp/rt/api2.pid
