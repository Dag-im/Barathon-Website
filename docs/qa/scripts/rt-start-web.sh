#!/bin/bash
cd /home/user/Barathon-Website/apps/web
export REVALIDATE_SECRET=qa-revalidate-secret-0123456789-abcdefghij PREVIEW_SECRET=qa-preview-secret-0123456789-abcdefghij NEXT_PUBLIC_USE_MOCKS=0 NEXT_PUBLIC_SITE_URL=http://localhost:3400 NEXT_PUBLIC_MEDIA_BASE_URL=http://localhost:3400/media API_INTERNAL_URL=http://localhost:4400 MEDIA_PROXY_TARGET=http://localhost:4400/media PORT=3400 HOSTNAME=0.0.0.0
nohup node .next/standalone/apps/web/server.js > /tmp/rt/web.log 2>&1 &
echo $! > /tmp/rt/web.pid
