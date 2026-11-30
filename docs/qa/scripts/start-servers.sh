#!/bin/bash
# Starts the QA API (memory storage, port 4010) and the production web app (port 3100). Logs in /tmp/qa.
mkdir -p /tmp/qa; ROOT=/home/user/Barathon-Website
export REVALIDATE_SECRET=qa-revalidate-secret-0123456789-abcdefghij PREVIEW_SECRET=qa-preview-secret-0123456789-abcdefghij
(cd $ROOT/apps/api && WEB_REVALIDATE_URL=http://localhost:3100/api/revalidate PORT=4010 ALLOWED_ORIGINS=http://localhost:3100 PUBLIC_SITE_URL=http://localhost:3100 PUBLIC_MEDIA_BASE_URL=http://localhost:3100/media API_PUBLIC_URL=http://localhost:4010/api/v1 FFMPEG_PATH=/usr/bin/ffmpeg nohup node ../../docs/qa/scripts/api-memory.js > /tmp/qa/api.log 2>&1 &)
sleep 8
(cd $ROOT/apps/web && NEXT_PUBLIC_USE_MOCKS=0 NEXT_PUBLIC_SITE_URL=http://localhost:3100 API_INTERNAL_URL=http://localhost:4010 NEXT_PUBLIC_MEDIA_BASE_URL=http://localhost:3100/media nohup pnpm exec next start -p 3100 > /tmp/qa/web.log 2>&1 &)
sleep 6
curl -s -o /dev/null -w "api %{http_code} " localhost:4010/api/v1/health/live; curl -s -o /dev/null -w "web %{http_code}\n" localhost:3100/
