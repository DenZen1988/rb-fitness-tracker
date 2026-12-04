# Resistance Band & Workout Tracker

A lightweight, self-hosted, mobile-first Progressive Web App (PWA) built specifically for **resistance band training**, structured workout routines, automatic personal record (PR) detection, and daily meal tracking.

Designed with a high-contrast, flat **Orange & Black / Orange & White** aesthetic and crisp vector SVG icons—backed by FastAPI, SQLite, and vanilla modular JavaScript with zero heavy frontend frameworks.

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Quick Start (GHCR Docker Image)](#quick-start-ghcr-docker-image)
- [Configuration (`ft.conf`)](#configuration-ftconf)
- [Building Locally from Source](#building-locally-from-source)
- [Installing as a Mobile App (PWA)](#installing-as-a-mobile-app-pwa)
- [Automated Backups & Data Portability](#automated-backups--data-portability)
- [License](#license)

---

## Features

- **Resistance Band Kit & Stacking:** Define your personal band kit with custom colors and floating-point resistance values (e.g., `13,6 kg` or `lbs`), and combine multiple bands per exercise to calculate total resistance automatically.
- **Dashboard Analytics:** Instant overview of weekly training volume, active streaks, recent personal records, and quick-launch routine shortcuts.
- **Guided Live Workout Tracker:**
  - Step-by-step routine execution with custom anchor setup notes and form cues per exercise.
  - Optional **auto-rest countdown timer** with Web Audio completion chimes.
  - **Screen Wake Lock API** integration to keep your phone screen awake during active training sessions.
- **Automatic PR Detection:** Automatically detects new volume and resistance milestones and highlights them with a golden trophy badge across your tracker, history, library, and dashboard feeds.
- **Daily Meal Diary:** Log daily meals by category (`Breakfast`, `Lunch`, `Dinner`, `Snack`, `Workout Fuel`) with optional calorie and protein tracking—intentionally focused on nutrition and energy without body-weight metrics.
- **Self-Hosted & Multi-User Ready:** JWT authentication with configurable registration toggle (`ALLOW_REGISTRATION=false` for single-user private instances).
- **Automated Atomic Backups:** Built-in background SQLite snapshotting with configurable retention periods, plus one-click full `.json` export and restore.

---

## Tech Stack

- **Backend:** Python 3.12, FastAPI, SQLAlchemy, SQLite, Uvicorn
- **Frontend:** Vanilla ES6 Modules, CSS Custom Properties (Flat Dark & Light themes), Inline SVG Icon System
- **PWA & Offline Support:** Web App Manifest (`manifest.json`), Service Worker (`sw.js`), dynamic iOS `apple-touch-icon.png` generator
- **Deployment:** Multi-arch Docker images (`linux/amd64` & `linux/arm64`) published to GitHub Container Registry (`ghcr.io`)

---

## Project Structure

```text
.
├── app/
│   ├── core/
│   │   ├── auto_backup.py      # Atomic SQLite snapshot scheduler & retention pruning
│   │   ├── config.py           # Environment & ft.conf loader
│   │   ├── database.py         # SQLAlchemy engine & session setup
│   │   └── security.py         # Password hashing & JWT authentication
│   ├── models/
│   │   └── schemas.py          # SQLAlchemy ORM models & Pydantic schemas
│   ├── routers/
│   │   ├── auth.py             # Login, registration & public auth config
│   │   ├── backup.py           # JSON export/import & snapshot management
│   │   ├── bands.py            # Resistance band kit CRUD
│   │   ├── categories.py       # Muscle group / category CRUD
│   │   ├── exercises.py        # Exercise library & form cues
│   │   ├── meals.py            # Daily meal diary endpoints
│   │   ├── routines.py         # Multi-exercise workout routines
│   │   ├── stats.py            # Dashboard KPIs & analytics
│   │   └── workouts.py         # Workout logging & PR calculation
│   ├── static/
│   │   ├── css/                # Flat Orange & Black / Orange & White themes
│   │   ├── icons/              # Vector SVG app icon
│   │   ├── js/
│   │   │   ├── modules/        # Dashboard, Tracker, Routines, Stats, Manual, Meals, Library, Settings
│   │   │   ├── api.js          # Authenticated fetch wrapper
│   │   │   ├── app.js          # Client-side router & state store
│   │   │   ├── icons.js        # Flat SVG icon registry
│   │   │   ├── pwa.js          # Service Worker & Screen Wake Lock manager
│   │   │   └── theme.js        # Theme switcher
│   │   ├── index.html          # Main SPA entry point
│   │   ├── manifest.json       # PWA manifest & shortcuts
│   │   └── sw.js               # Service Worker
│   └── main.py                 # FastAPI app initialization
├── .github/workflows/
│   └── docker-publish.yml      # Automated multi-arch GHCR build pipeline
├── Dockerfile
├── docker-compose.yml
├── ft.conf.example
└── requirements.txt
```

---

## Quick Start (GHCR Docker Image)

1. **Create a project directory on your server:**
   ```bash
   mkdir -p fitness-tracker/data
   cd fitness-tracker
   ```

2. **Create your `ft.conf` file:**

   ```bash
   cat << 'EOF' > ft.conf
   APP_NAME=Fitness Tracker
   SECRET_KEY=replace-this-with-a-long-random-secret-key
   ACCESS_TOKEN_EXPIRE_MINUTES=10080
   DATABASE_URL=sqlite:///./data/fitness_tracker.db
   PORT=8000
   ALLOW_REGISTRATION=true
   EOF
   ```

3. **Create `docker-compose.yml`:**

   ```yaml
   services:
     fitness-tracker:
       image: ghcr.io/denzen1988/rb-fitness-tracker:latest
       container_name: fitness-tracker
       restart: unless-stopped
       env_file:
         - ft.conf
       ports:
         - "${PORT:-8000}:${PORT:-8000}"
       volumes:
         - ./data:/app/data
         - ./ft.conf:/app/ft.conf:ro
   ```

4. **Start the container:**

   ```bash
   docker compose --env-file ft.conf up -d
   ```

5. Open `http://<your-server-ip>:8000`, create your account, and optionally set `ALLOW_REGISTRATION=false` in `ft.conf` afterward to lock down new signups.

---

## Configuration (`ft.conf`)

All settings can be configured in `ft.conf` or overridden via environment variables:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `APP_NAME` | `Fitness Tracker` | Application title |
| `SECRET_KEY` | `fallback-secret-key` | Secret key used to sign JWT tokens (**change in production**) |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `10080` | Session token lifetime in minutes (`10080` = 7 days) |
| `DATABASE_URL` | `sqlite:///./data/fitness_tracker.db` | SQLite database connection path inside the container |
| `PORT` | `8000` | HTTP port Uvicorn listens on |
| `ALLOW_REGISTRATION` | `true` | Set to `false` to disable new account signups and hide the signup UI |

*(Tip: Create a symlink `ln -s ft.conf .env` so `docker compose up -d` picks up `${PORT}` automatically without needing `--env-file ft.conf`.)*

---

## Building Locally from Source

If you modify the code locally and want to build the container yourself:

```bash
git clone https://github.com/DenZen1988/rb-fitness-tracker.git
cd rb-fitness-tracker
cp ft.conf.example ft.conf
docker compose --env-file ft.conf up -d --build
```

---

## Installing as a Mobile App (PWA)

> **Note:** Mobile browsers require **HTTPS** (or `localhost`) for PWA installation and the Screen Wake Lock API. Putting a reverse proxy such as **Caddy**, **Nginx Proxy Manager**, or **Tailscale Serve** in front of the container is recommended for mobile access.

- **iOS (Safari):** Open the app URL → tap **Share** → **Add to Home Screen**.
- **Android / Desktop (Chrome / Edge):** Tap the **Install App** button in the top navigation bar or choose **Install App** from the browser menu.

---

## Automated Backups & Data Portability

- **Scheduled Snapshots:** Enable and configure daily SQLite backups and retention days directly under **Settings → Automated Backups**. Snapshots are stored safely in `./data/backups/`.
- **JSON Export / Restore:** Export your entire band kit, exercise library, routines, workout logs, PRs, and meal diary to a portable `.json` file—or restore from a previous export—at any time in **Settings**.

---

## License

This project is open-source and available under the [MIT License](LICENSE).
