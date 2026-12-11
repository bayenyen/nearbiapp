# Deploying nearbi

The frontend runs on **Vercel** and the backend on **Render**. Vercel forwards `/api/*` to Render, so the browser only talks to your site's own address (iPhones need this to stay logged in). Photo and video uploads go straight to Render.

## Before you start

**Change these passwords and keys.** They were committed to git earlier and are still in its history:

- MongoDB Atlas database user password
- Cloudinary API secret
- Gmail app password

Put the new values in your local `backend/.env`. Git no longer tracks that file.

In MongoDB Atlas, under **Network Access**, allow `0.0.0.0/0` (Render's free servers have no fixed address).

## 1. Push the code

Commit and push to `main`. Vercel redeploys by itself; the site can't log in until step 2 is done.

## 2. Backend on Render

1. In Render, choose **New +** then **Blueprint**, and pick this repository. It reads `render.yaml`.
2. Fill in the values it asks for (copy them from your local `backend/.env`):

| Variable | Needed? |
|---|---|
| `MONGODB_URI` | Required |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Required (the server won't start without them) |
| `GOOGLE_CLIENT_ID` | Needed for Google sign-up and password recovery (step 4) |
| `BREVO_API_KEY`, `MAIL_FROM` | Needed for sign-in codes and password recovery (step 5) |

3. When it has deployed, open <https://nearbiapp.onrender.com/api/health>. You should see `"API is running"`.

**If Render gives you a different address**, replace `nearbiapp.onrender.com` in these two files and push again:

- `frontend/vercel.json`
- `frontend/.env.production`

Then delete the `VITE_API_URL` variable in the Vercel project settings, or set it to the new address.

## 3. Frontend on Vercel

In the project's settings, **Root Directory** must be `frontend`. Nothing else needs changing: `vercel.json` sets the build.

Check <https://nearbi.vercel.app/api/health>. It should show the same message as step 2.

If your site has a different address, set `CLIENT_URL` on Render to it.

## 4. Google sign-in

1. Open <https://console.cloud.google.com/apis/credentials> and create an **OAuth client ID** of type **Web application**.
2. Under **Authorized JavaScript origins**, add `https://nearbi.vercel.app`, `http://localhost` and `http://localhost:5173`.
3. On the **OAuth consent screen**, publish the app so people other than you can sign in.
4. Set `GOOGLE_CLIENT_ID` on Render.

## 5. Brevo (sends the 4-digit codes)

Render's free plan blocks normal email sending, so nearbi uses Brevo's web API.

1. Sign in at <https://www.brevo.com>.
2. **Senders, Domains & Dedicated IPs**, then **Senders**, then **Add a sender**: enter the address the codes come from and confirm it from its inbox.
3. **SMTP & API**, then **API Keys**, then **Generate a new API key**. Copy it; it starts with `xkeysib-`. An SMTP key will not work.
4. On Render, set `BREVO_API_KEY` to that key and `MAIL_FROM` to the confirmed sender.

Without these two, the live site asks for no codes and "Forgot password" does not work.

## Good to know

- Render's free plan puts the server to sleep after 15 minutes without visitors. The next visit takes about a minute.
- Codes sent from a Gmail address often land in Spam. Check there the first time.
- On iPhone, add nearbi to the Home Screen before turning on notifications.
