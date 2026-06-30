# Deadline Rescue — Setup & Deploy

These are the steps that need YOUR Google account (interactive login). The app code
is already written; this wires up Google Cloud and ships it.

Prereqs: Node 20+, the `gcloud` CLI (`brew install --cask google-cloud-sdk`), and a
Google account with billing available (free trial credits are fine).

---

## 1. Create the Google Cloud project + enable APIs

```bash
gcloud auth login
PROJECT=deadline-rescue-$RANDOM
gcloud projects create $PROJECT --name="Deadline Rescue"
gcloud config set project $PROJECT
# Link a billing account (needed for Cloud Run + full Gmail scopes):
gcloud billing accounts list
gcloud billing projects link $PROJECT --billing-account=XXXXXX-XXXXXX-XXXXXX

gcloud services enable \
  run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  firestore.googleapis.com gmail.googleapis.com calendar-json.googleapis.com \
  docs.googleapis.com drive.googleapis.com tasks.googleapis.com \
  generativelanguage.googleapis.com cloudscheduler.googleapis.com pubsub.googleapis.com

# Firestore in Native mode:
gcloud firestore databases create --location=us-central1
```

## 2. OAuth consent screen (Testing mode — the verification bypass)

Console → APIs & Services → OAuth consent screen:
- User type: External. Publishing status: **Testing**.
- Add these scopes:
  `openid`, `email`, `profile`,
  `.../auth/gmail.readonly`, `.../auth/gmail.compose`,
  `.../auth/calendar.events`, `.../auth/documents`,
  `.../auth/drive.file`, `.../auth/tasks`
- Add **Test users**: your Google account + every judge's Google email
  (Testing mode lets up to 100 users authorize sensitive scopes via an
  "unverified app" → Advanced → Continue click-through).
- ⚠️ Test-user grants and refresh tokens expire **7 days** after consent.
  Re-authorize right before judging.

## 3. OAuth client (Web application)

Console → APIs & Services → Credentials → Create credentials → OAuth client ID → Web.
- Authorized redirect URIs (add both; the Cloud Run one after step 6):
  - `http://localhost:3000/api/auth/callback/google`
  - `https://YOUR-SERVICE.run.app/api/auth/callback/google`
- Save the **Client ID** and **Client secret**.

## 4. Gemini API key (project-linked)

aistudio.google.com/apikey → "Create API key in existing project" → pick `$PROJECT`.
Copy the key. (A project-linked key is required to deploy from this project.)

## 5. Run locally

```bash
cp .env.local.example .env.local
# Fill in: AUTH_SECRET (npx auth secret), AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET,
#          GEMINI_API_KEY, GOOGLE_CLOUD_PROJECT=$PROJECT, CRON_SECRET (any random string)
gcloud auth application-default login   # gives Firestore local credentials
npm run dev
```
Open http://localhost:3000 → Sign in with Google → Dashboard → Scan now.

## 6. Deploy to Cloud Run (the deploy-twice dance)

```bash
# First deploy to obtain the URL:
gcloud run deploy deadline-rescue --source . --region us-central1 --allow-unauthenticated
# Copy the printed https://...run.app URL, then set env + redirect URI:

URL=https://YOUR-SERVICE.run.app
gcloud run services update deadline-rescue --region us-central1 \
  --set-env-vars "AUTH_SECRET=YOUR_SECRET,AUTH_URL=$URL,AUTH_GOOGLE_ID=YOUR_ID,AUTH_GOOGLE_SECRET=YOUR_SECRET2,GEMINI_API_KEY=YOUR_KEY,GEMINI_MODEL=gemini-2.5-flash,GOOGLE_CLOUD_PROJECT=$PROJECT,CRON_SECRET=YOUR_CRON_SECRET"

# Add $URL/api/auth/callback/google to the OAuth client redirect URIs (step 3).

# Let the Cloud Run runtime service account use Firestore:
PROJECT_NUMBER=$(gcloud projects describe $PROJECT --format='value(projectNumber)')
gcloud projects add-iam-policy-binding $PROJECT \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role="roles/datastore.user"
```
Redeploy after any env change: `gcloud run deploy deadline-rescue --source . --region us-central1 --allow-unauthenticated`.

> Tip: for real secrets prefer Secret Manager (`--update-secrets`), but `--set-env-vars`
> is fine for the hackathon window.

## 7. Proactive sweep (Cloud Scheduler) — Phase 4

```bash
gcloud scheduler jobs create http rescue-scan \
  --schedule="*/5 * * * *" --uri="$URL/api/cron/scan" --http-method=GET \
  --headers="x-cron-secret=YOUR_CRON_SECRET" --location=us-central1
```
This scans signed-in users' inboxes every 5 minutes and auto-rescues high-risk items.

## 8. Demo checklist

- Pre-seed ONE realistic email to the demo account, e.g. subject "Q3 summary",
  body "Can you send me the Q3 summary by Friday?".
- Re-authorize the judge's account (sign out/in) right before judging (7-day expiry).
- Use Chrome for the voice feature (mic permission). Voice degrades gracefully if off.

## Troubleshooting

- **403 / "access blocked"** at sign-in: the account isn't a Test user, or a scope is
  missing on the consent screen. Add it and retry.
- **Firestore PERMISSION_DENIED**: missing `roles/datastore.user` on the runtime SA
  (step 6) or you skipped `gcloud auth application-default login` locally.
- **Gmail/Calendar 403**: API not enabled (step 1) or scope not granted — sign out/in.
- **Voice "unavailable"**: the Live model/key isn't enabled; the app falls back silently.
  Verify the model string in `.env.local` (`GEMINI_LIVE_MODEL`) against
  https://ai.google.dev/gemini-api/docs/models.
- **Multiple-lockfile warning** locally: harmless; caused by a stray `~/package-lock.json`.
