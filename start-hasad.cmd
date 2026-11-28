@echo off
chcp 65001 >nul
title Hasad
set TEMP=D:\tools\tmp
set TMP=D:\tools\tmp
set NODE_OPTIONS=--max-old-space-size=700
if not exist D:\tools\tmp mkdir D:\tools\tmp

echo Starting Hasad server...
start "Hasad API" /min cmd /c "cd /d D:\projects\hasad\backend && node dist/main.js > D:\tools\tmp\api.log 2>&1"
start "Hasad Web" /min cmd /c "cd /d D:\projects\hasad\frontend && npx vite preview --port 4173 > D:\tools\tmp\web.log 2>&1"

timeout /t 8 /nobreak >nul
start "" http://localhost:4173
echo.
echo Hasad is running at http://localhost:4173
echo Keep the two minimized windows open while you work.
timeout /t 5 >nul
