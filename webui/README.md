# OpenWebUI - Local Installation

This directory contains the locally installed OpenWebUI instance configured with Keycloak SSO.

## Installation

OpenWebUI was installed using:
```bash
uv pip install open-webui
```

## Configuration

Environment variables are configured in `.env` file:
- **Port**: 3001
- **Auth Provider**: Keycloak (http://localhost:8080)
- **Client ID**: `openwebui`
- **Realm**: `dev`

## Usage

### Start OpenWebUI
```bash
./start.sh
```

Or manually:
```bash
source .venv/bin/activate
source .env
open-webui serve
```

### Access
- **URL**: http://localhost:3001
- **Login**: Click "Login with Keycloak" button

## Keycloak Client Configuration

Make sure the Keycloak client `openwebui` has these settings:

1. **Valid Redirect URIs**:
   - `http://localhost:3001/oauth/oidc/callback`
   - `http://localhost:3001/*`

2. **Web Origins**:
   - `http://localhost:3001`

3. **Access Type**: `confidential`

4. **Client Secret**: `AxHrbDcxLnycidyu8y2fP7StWXpIVivW`

## Testing SSO Flow

1. Start Keycloak: `docker compose up -d` (from project root)
2. Start Next.js app: `cd nextjs-app && pnpm dev` (port 3000)
3. Start OpenWebUI: `./start.sh` (port 3001)
4. Test:
   - Login to Next.js → Should authenticate via Keycloak
   - Open OpenWebUI → Should auto-login (SSO)
   - Logout from either → Should logout from both (backchannel logout)
