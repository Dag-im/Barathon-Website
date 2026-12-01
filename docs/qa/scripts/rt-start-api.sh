#!/bin/bash
ROOT=/home/user/Barathon-Website
export REVALIDATE_SECRET=qa-revalidate-secret-0123456789-abcdefghij PREVIEW_SECRET=qa-preview-secret-0123456789-abcdefghij
cd $ROOT/apps/api
STORAGE_DRIVER=memory RATE_LIMITS_ENABLED=false WEB_REVALIDATE_URL=http://localhost:3400/api/revalidate PORT=4400 ALLOWED_ORIGINS=http://localhost:3400 PUBLIC_SITE_URL=http://localhost:3400 PUBLIC_MEDIA_BASE_URL=http://localhost:3400/media API_PUBLIC_URL=http://localhost:4400/api/v1 FFMPEG_PATH=/usr/bin/ffmpeg nohup node dist/main.js > /tmp/rt/api.log 2>&1 &
echo $! > /tmp/rt/api.pid
