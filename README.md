# Unified Authentication Architecture

## Overview

A unified authentication system using Keycloak as the central identity provider, with Privy for wallet management. Supports multiple frontend applications with:

- **Silent SSO**: Log in once, instantly authenticated on all apps
- **Unified logout**: Log out anywhere, logged out everywhere
- **Social-only auth**: Google, GitHub (no email/password)
- **Wallet provisioning**: Privy wallets created automatically on first login

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         End Users                                │
└─────────────────────────────────────────────────────────────────┘
                                │
                    "Sign in with Google"
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                         Keycloak                                 │
│                    auth.example.com                              │
│                                                                  │
│  - Identity Providers: Google, GitHub                            │
│  - Clients: nextjs-app, openwebui, other apps                    │
│  - Event Listener: Webhook on REGISTER/LOGIN                     │
│                                                                  │
│  On REGISTER: POST to Go backend (create user + wallet)          │
│  On logout: Backchannel POST to all clients (kill sessions)      │
└─────────────────────────────────────────────────────────────────┘
         │                    │                         │
         │ OIDC               │ Webhook                 │ OIDC
         │ + Backchannel      │ (on register)           │ + Backchannel
         ▼                    ▼                         ▼
┌─────────────┐      ┌─────────────────┐       ┌─────────────┐
│   NextJS    │      │   Go Backend    │       │  OpenWebUI  │
│ app.example │      │  api.example    │       │webui.example│
└─────────────┘      └────────┬────────┘       └─────────────┘
                              │
                              │ HTTPS
                              ▼
                     ┌─────────────────┐
                     │   Privy API     │
                     │ api.privy.io    │
                     └─────────────────┘
```

---

## Key Components

### Keycloak

- Central identity provider
- Handles all authentication (Google, GitHub, etc.)
- Stores users in its own database
- Fires events on user actions (register, login, logout)
- Issues JWT tokens to applications
- **Event selection via UI**: Admin UI controls which events are captured

### Event Listener SPI (Generic)

- Simple "dumb pipe" that forwards ALL events to Go backend
- No business logic, no filtering
- Never needs to be rebuilt or redeployed
- Event selection is controlled in Keycloak UI, not in code

### Go Backend

- Source of truth for YOUR application data
- Receives ALL events from Keycloak webhook
- **Decides which events to act on** (the "brain")
- Creates users in your database
- **Calls Privy REST API directly** to provision wallets
- Stores wallet addresses in your database

### Frontend Apps (NextJS, OpenWebUI, etc.)

- Authenticate via OIDC with Keycloak
- Receive backchannel logout notifications
- Fetch user data from Go backend

---

## Data Flow: New User Registration

```
Step 1: User initiates login
        User clicks "Sign in with Google" on NextJS app
                            │
                            ▼
Step 2: Keycloak redirects to Google
        User authenticates with Google
        Google returns profile to Keycloak
                            │
                            ▼
Step 3: Keycloak creates user
        Keycloak creates user in KEYCLOAK'S database
        (This is Keycloak's internal user store, not yours)
                            │
                            ▼
Step 4: Event fires
        REGISTER event triggers Event Listener SPI
        (SPI is enabled in Keycloak UI for REGISTER events)
                            │
                            ▼
Step 5: SPI forwards to Go backend
        Generic webhook POST (no filtering in SPI):
        {
          "event_type": "REGISTER",
          "keycloak_sub": "uuid-from-keycloak",
          "email": "user@example.com",
          "name": "John Doe",
          "provider": "google",
          "details": { ... }
        }
                            │
                            ▼
Step 6: Go backend processes
        Sees event_type = "REGISTER"
        a) Creates user in YOUR database
        b) Calls Privy API to create embedded wallet
        c) Stores wallet address in YOUR database
        d) Returns 200 OK to Keycloak
                            │
                            ▼
Step 7: Keycloak completes login
        Issues tokens (JWT)
        Redirects user back to NextJS
                            │
                            ▼
Step 8: User lands in app
        User is authenticated
        User record + wallet already exist in your database
```

---

## Data Flow: Returning User Login

```
Step 1: User clicks "Sign in" on NextJS
                            │
                            ▼
Step 2: Redirect to Keycloak
        Keycloak redirects to Google (or shows provider selection)
                            │
                            ▼
Step 3: Google authenticates
        User already authorized, quick redirect back
                            │
                            ▼
Step 4: Keycloak recognizes user
        User already exists in Keycloak's database
        LOGIN event fires → SPI forwards to Go backend
                            │
                            ▼
Step 5: Go backend processes
        Sees event_type = "LOGIN"
        Updates last_login timestamp (or ignores)
        No wallet creation needed
                            │
                            ▼
Step 6: Tokens issued
        User redirected to app, authenticated
```

---

## Data Flow: Silent SSO (Cross-App Login)

```
Precondition: User already logged in on NextJS

Step 1: User visits OpenWebUI
        No OpenWebUI session exists
                            │
                            ▼
Step 2: OpenWebUI redirects to Keycloak
        For OIDC authentication
                            │
                            ▼
Step 3: Keycloak checks session
        Keycloak SSO session cookie exists!
        User is already authenticated
                            │
                            ▼
Step 4: Immediate redirect back
        NO login prompt shown
        Keycloak issues tokens for OpenWebUI
                            │
                            ▼
Step 5: User lands in OpenWebUI
        Fully authenticated
        Total time: < 1 second (just redirects)
```

---

## Data Flow: Unified Logout (Backchannel)

```
Step 1: User clicks "Logout" on NextJS
                            │
                            ▼
Step 2: NextJS calls Keycloak logout
        Keycloak invalidates SSO session
                            │
                            ▼
Step 3: Keycloak notifies all clients
        POST to NextJS backchannel logout URL
        POST to OpenWebUI backchannel logout URL
        POST to any other registered clients
                            │
                            ▼
Step 4: Each app kills local session
        NextJS deletes session
        OpenWebUI deletes session
                            │
                            ▼
Step 5: User is logged out everywhere
        Next visit to any app requires fresh login
```

---

## Event System Design

### Philosophy: Dumb Pipe, Smart Backend

The event system is designed so you never need to rebuild the Keycloak SPI:

```
┌─────────────────────────────────────────────────────────────────┐
│                      Keycloak Admin UI                           │
│                                                                  │
│  Events Config → Select which events to capture:                 │
│  ☑ REGISTER                                                      │
│  ☑ LOGIN                                                         │
│  ☑ LOGOUT                                                        │
│  ☑ UPDATE_PROFILE                                                │
│  ☐ LOGIN_ERROR                                                   │
│  ☐ UPDATE_PASSWORD                                               │
│  ☐ ... (many more available)                                     │
│                                                                  │
│  Only checked events will fire the listener                      │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Generic Webhook SPI                            │
│                      (Dumb Pipe)                                 │
│                                                                  │
│  - Receives ANY event that Keycloak fires                        │
│  - Serializes to JSON                                            │
│  - POSTs to configured webhook URL                               │
│  - No filtering, no business logic                               │
│  - NEVER needs to be rebuilt                                     │
└─────────────────────────────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                        Go Backend                                │
│                      (Smart Brain)                               │
│                                                                  │
│  Receives event → checks event_type:                             │
│                                                                  │
│  REGISTER      → Create user + call Privy API for wallet         │
│  LOGIN         → Update last_login timestamp                     │
│  LOGOUT        → Log for analytics                               │
│  UPDATE_PROFILE→ Sync profile changes to your DB                 │
│  (unknown)     → Log and ignore                                  │
│                                                                  │
│  Adding new event handling = code change in Go only              │
└─────────────────────────────────────────────────────────────────┘
```

### Making Changes

| Change                        | What to do                                         |
| ----------------------------- | -------------------------------------------------- |
| Start handling a new event    | Enable in Keycloak UI + add handler in Go          |
| Stop handling an event        | Disable in Keycloak UI (or just remove Go handler) |
| Modify event handling logic   | Change Go code only                                |
| Change webhook payload format | Rebuild SPI (rare)                                 |

### Available Keycloak Events

Common user events you might enable:

| Event                     | When it fires                         |
| ------------------------- | ------------------------------------- |
| REGISTER                  | New user created (first social login) |
| LOGIN                     | User logs in successfully             |
| LOGOUT                    | User logs out                         |
| LOGIN_ERROR               | Failed login attempt                  |
| UPDATE_PROFILE            | User updates their profile            |
| UPDATE_EMAIL              | User changes email                    |
| VERIFY_EMAIL              | User verifies email address           |
| UPDATE_PASSWORD           | User changes password                 |
| RESET_PASSWORD            | Password reset completed              |
| FEDERATED_IDENTITY_LINK   | Social account linked                 |
| REMOVE_FEDERATED_IDENTITY | Social account unlinked               |

Admin events (separate category):

| Event  | When it fires               |
| ------ | --------------------------- |
| CREATE | Admin creates user/resource |
| UPDATE | Admin updates user/resource |
| DELETE | Admin deletes user/resource |

### Webhook Payload Structure

The SPI sends a generic payload for ALL events:

```json
{
  "event_type": "REGISTER",
  "realm": "dev",
  "keycloak_sub": "user-uuid",
  "email": "user@example.com",
  "name": "John Doe",
  "ip_address": "192.168.1.1",
  "provider": "google",
  "details": {
    // Event-specific details from Keycloak
    // Varies by event type
  },
  "timestamp": 1699999999999
}
```

Your Go backend inspects `event_type` and decides what to do.

---

## Database Design

### Keycloak's Database

- Managed entirely by Keycloak
- Contains: users, credentials, sessions, realm config
- You don't write to this directly
- Keycloak creates users here when they authenticate

### Your Application Database

- Managed by your Go backend
- Contains: users, wallets, balances, app-specific data
- Populated via webhook when Keycloak fires REGISTER event
- Keycloak's `sub` (user ID) is the foreign key linking both

```
Keycloak DB                      Your App DB
┌─────────────────┐              ┌─────────────────────────┐
│ user_entity     │              │ users                   │
│ - id (sub)      │─────────────▶│ - id (= keycloak sub)   │
│ - email         │              │ - email                 │
│ - first_name    │              │ - name                  │
│ - ...           │              │ - wallet_address        │
└─────────────────┘              │ - privy_user_id         │
                                 │ - balance               │
                                 │ - role                  │
                                 │ - ...                   │
                                 └─────────────────────────┘
```

---

## Privy Integration

### What Privy Does

- Creates embedded crypto wallets
- Manages wallet keys securely
- No Privy authentication flow (we use Keycloak for auth)

### Go Backend Calls Privy API

The Go backend calls Privy's REST API directly using your App ID and App Secret:

```go
// Example: Creating a wallet via Privy API
func (s *PrivyService) CreateWallet(ctx context.Context, userID, email string) (*Wallet, error) {
    payload := map[string]interface{}{
        "create_solana_wallet": true,
        "linked_accounts": []map[string]string{
            {"type": "email", "address": email},
        },
    }

    req, _ := http.NewRequestWithContext(ctx, "POST",
        "https://auth.privy.io/api/v1/users",
        toJSON(payload))

    req.Header.Set("Authorization", "Basic "+s.basicAuth)
    req.Header.Set("privy-app-id", s.appID)
    req.Header.Set("Content-Type", "application/json")

    resp, err := s.client.Do(req)
    // ... handle response
}
```

### When Wallet is Created

- On REGISTER event (new user)
- Go backend calls Privy API directly
- Wallet created before user ever sees your app

### Wallet Data Storage

- Privy stores wallet keys (secure, in their infrastructure)
- Your database stores wallet address and Privy user ID (references)
- Users can interact with wallet via Privy SDK on frontend

### Privy API Authentication

```
Authorization: Basic base64(app_id:app_secret)
privy-app-id: your-app-id
```

Store credentials securely (environment variables, secrets manager).

---

## Why This Architecture?

### Why Keycloak as IdP?

- Battle-tested, enterprise-grade authentication
- Built-in support for social providers (Google, GitHub, etc.)
- SSO across multiple applications out of the box
- Handles token issuance, refresh, and validation

### Why Generic SPI + Smart Backend?

- SPI never needs rebuilding (deploy once, forget)
- Event selection via Keycloak UI (checkbox changes)
- All business logic in Go (your codebase, your language)
- Easy to add/remove event handling without Keycloak changes
- Simpler testing (just test Go handlers)

### Why Direct Privy API Instead of Sidecar?

- **Fewer moving parts**: No separate service to deploy/monitor
- **Simpler infrastructure**: One less container/process
- **Lower latency**: No extra network hop through sidecar
- **Easier debugging**: All logic in one codebase
- **Native Go**: Use standard HTTP client, no SDK wrapper needed

### Why Backchannel Logout?

- Users expect "logout" to mean "logged out everywhere"
- Without it: logout from App A, still logged in on App B
- Keycloak handles the coordination automatically

---

## Session Management

### Each App Has Its Own Session

- NextJS: Auth.js session (cookie)
- OpenWebUI: Its own session mechanism
- These are NOT shared directly

### Keycloak Provides SSO

- Keycloak maintains its own session (cookie on auth.example.com)
- When App B redirects to Keycloak, Keycloak sees existing session
- Keycloak issues tokens immediately, no login prompt
- User perceives this as "shared session" (instant login)

### Backchannel Provides Unified Logout

- Logout on any app → Keycloak notified
- Keycloak POSTs to all apps' backchannel URLs
- All apps delete their local sessions
- User is logged out everywhere

---

## Production Considerations

### SSL/TLS

- Keycloak at auth.example.com
- Apps at app.example.com, webui.example.com

### Webhook Security

- Shared secret between Keycloak and Go backend
- Verify X-Webhook-Secret header on every request (?)

### Failure Handling

- If webhook fails, Keycloak login still succeeds
- Go backend should be idempotent (handle duplicate events)
- Wallet creation can be retried if Privy API call fails
- Consider async wallet creation with retry queue for resilience

### Scaling

- Keycloak: Can cluster for HA
- Go backend: Stateless, scale horizontally
- Privy API: Managed service, scales automatically

---

## Checklist

1. [ ] Keycloak running with PostgreSQL
2. [ ] Generic Event Listener SPI deployed (one-time)
3. [ ] Enable desired events in Keycloak UI (REGISTER, LOGIN, etc.)
4. [ ] Add SPI to realm's event listeners
5. [ ] Realm created with Google/GitHub providers
6. [ ] Social-only login flow configured (no password form)
7. [ ] Go backend webhook endpoint implemented with event routing
8. [ ] Privy App ID and Secret configured in Go backend
9. [ ] Privy API client implemented in Go backend
10. [ ] NextJS configured with Keycloak OIDC
11. [ ] Backchannel logout URLs configured for all clients
12. [ ] OpenWebUI configured with same Keycloak realm
13. [ ] Test: New user → REGISTER event → user + wallet created
14. [ ] Test: Returning user → LOGIN event → last_login updated
15. [ ] Test: Login on App A → silent SSO on App B
16. [ ] Test: Logout on App A → logged out on App B
