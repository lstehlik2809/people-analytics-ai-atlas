#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
mkdir -p dist/server dist/.openai
cp worker/*.js dist/server/
cp .openai/hosting.json dist/.openai/hosting.json
cp -R drizzle dist/
