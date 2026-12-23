# SHAHINO SOCIAL HUB

Multi-tenant social-media management SaaS for Snapchat, TikTok, Instagram, Facebook, YouTube and other platforms.

## Approved product rules
- Each client has up to 5 account slots per platform (6 platforms, 30 total).
- Subscription lifecycle and payment confirmation are manual and controlled by platform admins.
- Each client can have custom logo, colors and display name.
- Platform admin has a central control panel.
- Client data is isolated by `clientId`.

## Stack
- React + TypeScript + Vite
- Firebase Authentication
- Cloud Firestore
- Firebase Storage
- Firebase Cloud Functions (to be added for OAuth callbacks, token refresh, publishing and scheduled jobs)

## Important integration boundaries
## Current working mode
The published app is cloud-backed by Firebase project `shahino-social-hub`:
email/password Authentication, an isolated Firestore workspace per client
(`clients/{uid}`, accounts in `clients/{uid}/socialAccounts/{platform}_{slot}`),
instant account activation on save (add/edit/delete/open), a platform-admin
panel for the owner account (activate/suspend/delete clients) and a public
visitor counter (`stats/visits`), an orders & scheduling section
(drafts / publish-now orders in `clients/{uid}/posts`, scheduled orders in
`clients/{uid}/scheduledPosts`, each targeting one of the client's activated
accounts, with edit/delete; a publish-now order is saved as
`pending_approval` = awaiting the platform's official connection and is
never claimed as published), and a TikTok Ads section
(`clients/{uid}/adAccounts` — ad-account name + advertiser id only, status
`awaiting_approval`, link out to TikTok Ads Manager; no spend or campaign
creation from the hub until the ad account is officially approved/linked).
Access is enforced by `firestore.rules`;
deploy rule changes with `firebase deploy --only firestore:rules` (project
config in `firebase.json` / `.firebaserc`). Official OAuth publishing per
platform stays disabled until that platform's app credentials are approved;
the app never claims otherwise.

This app does not claim that social accounts are connected or that publishing is enabled.
OAuth credentials and access tokens must be handled only by trusted server-side functions and stored in Secret Manager or another server-only secret store. Do not put access tokens in Firestore documents readable by browsers.
Each platform has its own API permissions, account-type requirements, review process and publishing restrictions. Build each adapter only after the relevant app credentials and permissions are approved.

## Setup
1. Create a Firebase project.
2. Enable Authentication (Email/Password initially).
3. Create a Firestore database and Firebase Storage bucket.
4. Install dependencies in the app directory and configure `.env` from `.env.example`.
5. Deploy `firestore.rules`, `firestore.indexes.json`, and `storage.rules`.
6. The platform admin is the owner account configured in `src/firebase.ts`
   (`ADMIN_EMAIL`) and matched in `firestore.rules`; that account registers
   normally in the app and gets the admin panel.
7. Client workspaces are self-provisioned on signup with the workspace id
   equal to the user's uid, enforced by `firestore.rules`.

## Suggested Firestore shape
- `users/{uid}` — display profile and membership metadata
- `clients/{clientId}` — tenant profile, brand identity and status
- `clients/{clientId}/members/{uid}` — client membership and role
- `clients/{clientId}/socialAccounts/{accountId}` — safe account metadata only
- `clients/{clientId}/posts/{postId}` — content drafts and publishing state
- `clients/{clientId}/scheduledPosts/{jobId}` — scheduling metadata
- `clients/{clientId}/media/{mediaId}` — media metadata
- `clients/{clientId}/activityLogs/{logId}` — audit events
- `subscriptions/{subscriptionId}` — manual billing records

## Account-slot policy
Use a trusted server function / transaction to enforce:
- platform is one of `snapchat`, `tiktok`, `instagram`, `facebook`, `youtube`, `other`
- slot number is an integer from 1 to 5
- a slot is unique within a client and platform
- no more than five active account records per platform per client

## Manual subscriptions
Allowed statuses: `trial`, `active`, `past_due`, `suspended`, `cancelled`.
Only a platform admin can create or update subscription/payment records.
Client users may read their own subscription summary, but cannot mark an invoice as paid or extend their own subscription.

## Before production
- Add App Check, rate limiting and server-side validation.
- Add an Admin SDK bootstrap script and callable functions.
- Add platform-specific OAuth adapters and token vault.
- Add scheduled publishing worker with retry/idempotency handling.
- Add consent screens, privacy policy, terms, data-retention and deletion workflows.
- Test rules with Firebase Emulator Suite.
