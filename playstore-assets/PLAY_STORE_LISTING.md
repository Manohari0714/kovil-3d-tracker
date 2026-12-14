# Google Play Console Complete Submission Guide — 3D Kovil Tracker

## 1. Store Listing Details
- **App Name:** `3D Kovil Tracker`
- **Default Language:** `English (United States)` (or `English (India)`)
- **App or Game:** `App`
- **Free or Paid:** `Free`
- **Category:** `Tools` (or `Lifestyle`)
- **Tags (Optional):** `Temple`, `Queue Management`, `Crowd Tracker`
- **Short Description (77 / 80 chars):**
  ```text
  Live 3D Kovil crowd tracker with 500 limit, 30m timer, 10m alerts & penalties.
  ```
- **Full Description:**
  ```text
  3D Kovil Tracker is a smart temple crowd management and darshan timer app featuring an interactive 3D South Indian Kovil with animated 3D cartoon devotees.

  Key Features:
  • Interactive 3D Kovil View: Watch real-time IN and OUT gate entries, devotees circumambulating the Prakaram, and color-coded status rings around the Sanctum and Rajagopuram.
  • Capacity Control (500 Limit): Enforces a configurable maximum member limit inside the temple at the IN Gate.
  • Devotee Registration & Login: Pre-register with name, 10-digit mobile number, and member count to receive a unique Pass Code (KVL-XXXXX), or log in anytime with your registered 10-digit mobile number.
  • 30-Minute Darshan Timer & 10-Minute Pre-Exit Alert: Tracks each devotee's time inside in real time and sends a personalized alert 10 minutes before the 30-minute limit expires.
  • Automatic Overtime Penalty Calculation: Calculates slab-based overtime penalties at the OUT Gate if a devotee stays beyond the allowed duration.
  • Live Monitor & Gate Console: Manage IN/OUT gate check-ins, monitor live countdowns, view real-time alert logs, and configure capacity or penalty rules.
  ```
- **Developer Contact Email:** `manoharielangodurai@gmail.com`

---

## 2. Privacy Policy URL (For Play Console → App Content → Privacy Policy)
- **Live Privacy Policy URL:** `https://kovil-3d-tracker.onrender.com/privacy-policy`
- Local copy: `playstore-assets/PRIVACY_POLICY.md`

---

## 3. Store Graphics (`playstore-assets/`)
- **App Icon (`512 × 512 px` PNG):** `playstore-assets/playstore-icon-512x512.png`
- **Feature Graphic (`1024 × 500 px` PNG):** `playstore-assets/feature-graphic-1024x500.png`
- **Phone Screenshots (`1080 × 1920 px` PNG):**
  - `playstore-assets/screenshot-1-3d-kovil-1080x1920.png`
  - `playstore-assets/screenshot-2-alerts-pass-1080x1920.png`

---

## 4. Play Console App Content Form Answers
- **Ads:** `No, my app does not contain ads`
- **App Access:** `All functionality is available without special access` (or mention a sample 10-digit registration takes 5 seconds on the Register tab if reviewers want to test)
- **Content Rating:** Violence = No, Sexual = No, Profanity = No, Gambling = No → Rated **Everyone / 3+**
- **Target Audience:** `18 and over` (recommended so you don't trigger Google Play Families policy review)
- **News / COVID-19 / Financial / Government App:** `No`

### Data Safety Form Answers
- **Does your app collect or share any required user data types?** → **Yes**
- **Is all collected user data encrypted in transit?** → **Yes** (HTTPS via Render)
- **Do you provide a way for users to request that their data is deleted?** → **Yes** (via developer email listed in Privacy Policy)
- **Data Types Collected (App functionality only, NOT shared, NOT sold):**
  - **Personal info → Name**: Collected, Not shared, Required (`Devotee Full Name`)
  - **Personal info → Phone number**: Collected, Not shared, Required (`10-digit Mobile Number for Pass & Login`)
