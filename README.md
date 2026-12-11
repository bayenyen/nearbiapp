# Social App — nearbi

A real, working MERN app: **Auth, Users, Posts, Feed** on the backend, with a full React frontend wired to it — Phase 1 of the larger build. This is the base that Messaging, Stories, Notes, Calling, and the Admin Panel will plug into in later phases.

## Features

- **Accounts:** sign-up with a Google account, log in with password or Google, link/unlink Google, password recovery by Gmail
- **4-digit email codes:** at sign-up, every Google sign-in, password sign-in on a new device, linking Google, changing or recovering a password
- **Feed:** photo and video posts with filters, double-tap like, comments with replies and likes, save, repost, share to chat, hashtags and mentions
- **Stories, reels and notes:** story viewer with replies, likes and viewer list; full-screen reels
- **Profiles:** follow, follow requests for private accounts, posts / reels / reposts / tagged / saved / archive
- **Messages:** photos, files, voice messages, shared posts, reactions, unsend, requests, block and report
- **Nearby:** live map with off / approximate / precise sharing and a choice of who can see you
- **App:** push notifications, installable on phones (PWA), light and dark mode

## Google sign-in setup

1. Open <https://console.cloud.google.com/apis/credentials> and create an **OAuth client ID** of type **Web application**.
2. Under **Authorized JavaScript origins** add your frontend addresses, for example `https://nearbi.vercel.app` and `http://localhost:5173`.
3. Set `GOOGLE_CLIENT_ID` on the **backend** (`backend/.env`, or the Render environment) and restart it.

Until it is set, sign-up works with an email address and no Google button is shown.

Codes are emailed through Brevo (`BREVO_API_KEY`, `MAIL_FROM`; see [DEPLOY.md](DEPLOY.md)). On your computer without them, each code is printed in the backend terminal.

## Deploying

See [DEPLOY.md](DEPLOY.md) for Render and Vercel.

## Setup

### Backend
You only need to provide one thing:

```bash
cd backend
cp .env.example .env
# edit .env and set:
MONGODB_URI=your_connection_string
```

Everything else (JWT secrets, cookie secret) is auto-generated on first boot and saved back into `.env` so it stays stable across restarts.

```bash
npm install
npm run seed   # optional: creates sample users + posts
npm run dev    # starts on http://localhost:5000
```

Sample login after seeding: username `brayn`, password `Password123`.

### Optional backend config (not required to run)
- `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` — enables real cloud media storage. Without these, uploads are saved to `backend/uploads/` and served locally.
- `BREVO_API_KEY` / `MAIL_FROM` — sends real emails through Brevo. Without these, codes and verification links print to your terminal.

### Frontend

```bash
cd frontend
npm install
npm run dev    # starts on http://localhost:5173
```

The dev server proxies `/api` and `/uploads` to `http://localhost:5000`, so just run the backend alongside it — no frontend `.env` needed.

The full route list is in `backend/routes/`.
