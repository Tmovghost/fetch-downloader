# Deploy Fetch online

No installs. Just click buttons on 3 websites. 3 free accounts, ~15 minutes, $0.

```
  GitHub  →  Railway  →  Vercel
  (code)    (backend)   (website)
```

---

## ✅ STEP 1 — Put the code on GitHub (5 min)

### 1a) Create a GitHub account
1. Go to **https://github.com/signup**
2. Sign up with your email. (Free.)

### 1b) Create a new empty repository
1. Click the **`+`** icon in the top-right of GitHub → **"New repository"**
2. **Repository name:** `fetch-downloader`
3. Make sure **Public** is selected
4. Leave everything else as-is
5. Click the green **"Create repository"** button at the bottom

### 1c) Upload the files — pick ONE of two ways

#### Option A — Upload through GitHub's web UI ⭐ recommended

After creating the repo, GitHub shows a "quick setup" page. Find the link that says **"uploading an existing file"** (it's in the middle of the page, in the gray box). Click it.

(Or just visit this URL directly, replacing `YOUR-USERNAME`:
`https://github.com/YOUR-USERNAME/fetch-downloader/upload/main`)

You'll land on an upload page that says **"Drag files here to add them to your repository"**.

Two ways to add files from here:

- **Click "choose your files"** (the blue link in the middle) — a file picker opens, navigate to your `downloader` folder and **select everything inside it with Ctrl+A**, then click Open.
- **OR drag from your file manager.** Open your file manager next to the browser, go inside the `downloader` folder, select everything (Ctrl+A), and drag onto the GitHub page.

> ⚠️ **Important:** Some browsers don't accept dragging folders. If folders won't drag, use Option B below.

After files appear in the list:
1. Scroll to the bottom
2. In the "Commit changes" box, type: `first commit`
3. Click the green **"Commit changes"** button

#### Option B — Use the zip file (works on any browser, no folder-drag issues)

I made you a ready-made zip: **`downloader/fetch-downloader.zip`** (66 KB).

But GitHub's web uploader won't unzip it for you. So instead, use **GitHub Desktop**:

1. Download **GitHub Desktop** from https://desktop.github.com (it's the official, well-trusted GitHub app — counts as "installing", but only if you choose this option)
2. Open it → sign in with the GitHub account you just made
3. **File → Clone repository** → pick `fetch-downloader` → choose a folder on your PC → Clone
4. Now extract the contents of `fetch-downloader.zip` into that cloned folder (so files like `README.md`, `frontend/`, `backend/` sit directly inside it)
5. Back in GitHub Desktop, you'll see all the changed files
6. Bottom-left: type "first commit" → click **"Commit to main"** → top: click **"Push origin"**

#### Option C — Use GitHub's web editor (no install at all)

If you really want zero installs and Option A drag failed:

1. On the empty repo page, click **"creating a new file"** link
2. In the filename box, type `README.md`, put any text, click "Commit"
3. Now your repo isn't empty — click the **`.`** key on your keyboard while viewing the repo. GitHub opens a free in-browser code editor (github.dev).
4. Right-click in the file tree → **Upload...** → here you can pick the whole `downloader` folder. It uploads everything.
5. Open the Source Control panel (left sidebar) → type commit message → ✓ commit → sync.

> Pick whichever option works. Option A is fastest if your browser cooperates. Option B is bulletproof. Option C is purely browser-based.

✅ When you can refresh `https://github.com/YOUR-USERNAME/fetch-downloader` and see folders like `backend`, `frontend`, plus the README files — Step 1 is done.

---

## ✅ STEP 2 — Deploy the backend on Railway (5 min)

The "backend" actually fetches the videos.

### 2a) Sign up
1. Go to **https://railway.com/login**
2. Click **"Login with GitHub"** → Authorize.

Railway gives you free monthly credits — enough for personal use.

### 2b) Create the project
1. On the Railway dashboard, click the purple **"+ New Project"** (top-right)
2. Choose **"Deploy from GitHub repo"**
3. First time: click **"Configure GitHub App"** → choose **"Only select repositories"** → pick `fetch-downloader` → Save
4. Back in Railway, click `fetch-downloader` from the list
5. Click **"Deploy Now"**

It will start, but the next step tells it WHICH folder to deploy.

### 2c) Point it at the backend folder
1. Click the service tile that appeared (it'll have a random name)
2. Click the **"Settings"** tab at the top
3. Scroll down to **"Source"** section
4. Find **"Root Directory"** → click it → type exactly: `backend` → press Enter
5. Still on Settings, scroll to **"Networking"** section → click **"Generate Domain"**
6. A URL appears, like `fetch-downloader-production-abcd.up.railway.app`
7. **📋 COPY THAT URL into a notes app.** You'll need it in Step 3.
   - The full thing you'll paste later: `https://fetch-downloader-production-abcd.up.railway.app` (add `https://` in front, no trailing `/`)

Railway redeploys automatically (~2 min). Wait for the deployment dot to turn **green** ✅.

### 2d) Test it
Open this in your browser (with YOUR url):
```
https://YOUR-RAILWAY-URL/health
```
You should see: `{"status":"healthy"}` ✅

If yes — move on. If no, scroll to **Troubleshooting** at the bottom.

---

## ✅ STEP 3 — Deploy the frontend on Vercel (5 min)

### 3a) Sign up
1. Go to **https://vercel.com/signup**
2. Click **"Continue with GitHub"** → Authorize
3. If asked about a plan, pick **Hobby** (free)

### 3b) Import the project
1. On the Vercel dashboard, click **"Add New..."** (top-right) → **"Project"**
2. Find `fetch-downloader` → click **"Import"**
   - If you don't see it: click **"Adjust GitHub App Permissions"** → grant access → come back

### 3c) Configure it
On the configuration page that opens:

1. Find **"Root Directory"** → click **"Edit"** → in the folder picker, click `frontend` → click **Continue**

2. Expand **"Environment Variables"**. Add ONE variable:
   - **Key:** `NEXT_PUBLIC_API_URL`
   - **Value:** the Railway URL you copied (with `https://` in front, no `/` at end)
   - Click **"Add"**

3. Click the big **"Deploy"** button

Wait ~1 minute. You get a URL like:
```
https://fetch-downloader.vercel.app
```

Open it, paste a link, hit Fetch, hit Download. Done.

---

## 🎯 Bookmark these

| | |
|---|---|
| 🌐 **Your website** | `https://fetch-downloader.vercel.app` |
| 📁 Code | `https://github.com/YOU/fetch-downloader` |
| 🚂 Backend | https://railway.com/dashboard |
| ▲ Frontend | https://vercel.com/dashboard |

## 🔄 Updating later

Edit files **directly on GitHub** (no install):
1. Go to your repo
2. Open any file → click the pencil icon (top-right of the file view) → edit → scroll down → "Commit changes"
3. Vercel and Railway **auto-redeploy in ~1 min**. Done.

---

## 🆘 Troubleshooting

| Problem | Fix |
|---|---|
| **Site loads but says "Backend offline"** | Vercel project → **Settings** → **Environment Variables** → check `NEXT_PUBLIC_API_URL` is your Railway URL exactly. Then **Deployments** tab → latest deploy → ⋯ menu → **Redeploy**. |
| **Railway `/health` returns error** | Railway → service → **Deployments** tab → click latest → **View Logs**. Click **"Redeploy"** if needed. |
| **Railway shows "Application failed to respond"** | Settings → check Root Directory is set to `backend` (lowercase). Redeploy. |
| **Can't drag folders to GitHub** | Use Option B (GitHub Desktop) or Option C (github.dev) in Step 1c. |
| **YouTube errors like "Sign in to confirm you're not a bot"** | YouTube blocks some cloud IPs. Common with all public downloaders. Local install (see `LOCAL.md`) avoids this. |
| **I lost my Railway URL** | Railway → project → service → Settings → Networking section. |
| **Vercel build failed** | Vercel dashboard → Deployments → latest → click to see the log. Usually a typo in the env variable. Re-import or fix and redeploy. |

---

## ⚠️ Legal

Personal use only. Don't pirate copyrighted material. You're responsible for what you download.
