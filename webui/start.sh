#!/bin/bash

# Start OpenWebUI with environment variables
# This script loads .env and starts the OpenWebUI server

set -a  # automatically export all variables
source .env
set +a

echo "🚀 Starting OpenWebUI with Keycloak SSO..."
echo "   URL: $WEBUI_URL"
echo "   Port: $PORT"
echo "   OAuth Provider: $OAUTH_PROVIDER_NAME"
echo "   Keycloak Discovery: $OPENID_PROVIDER_URL"
echo ""

# Activate virtual environment and run
source .venv/bin/activate
open-webui serve --port $PORT --host 0.0.0.0
