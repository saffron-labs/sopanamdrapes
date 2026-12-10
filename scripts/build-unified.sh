#!/usr/bin/env bash
# Builds the storefront and the backend into ONE deployable Next.js app:
#   1. Vite builds the React storefront into ./dist
#   2. that build is copied into backend/public, so the same origin serves pages, /api/v1/* and /admin
#   3. Next.js builds backend/ (run `npm start` in backend/ to serve it)
# Same-origin is required: the login session is an HttpOnly cookie, so the storefront and API must share a domain.
# Works on any host that can run Node 20+ (Vercel, a VPS, Docker). Set VITE_GOOGLE_CLIENT_ID before running to enable Google sign-in.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
npm ci --include=dev
export VITE_ANALYTICS=on
npm run build
rm -rf backend/public
mkdir -p backend/public
cp -R dist/. backend/public/
cd backend
# Vercel (or any host) may already have installed backend deps; install only if missing
[ -d node_modules/next ] || npm ci --include=dev
npm run build
