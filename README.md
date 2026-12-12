# 3D Kovil Tracker (React Native + Node.js + Express + MongoDB Atlas)

An interactive 3D Temple (Kovil) crowd management and darshan timer app built with **Expo React Native**, **Three.js**, **Node.js**, **Express**, **Socket.IO**, and **MongoDB**.

## Features

- **Interactive 3D Kovil & Cartoon Devotees**:
  - Multi-tiered **Rajagopuram IN Gate** with animated entry barrier and waiting queue.
  - **OUT Gate Mandapam** with animated exit barrier and penalty counter booth.
  - Central **Sanctum Vimana**, **Mandapam**, **Dwajasthambam**, **Nandi**, and flickering lamps.
  - Shows **only logged-in / registered devotees** walking IN, circumambulating the **Prakaram**, and exiting OUT with color-coded halos (Green = OK, Amber = 10-min pre-exit alert, Red pulsing = Overtime Penalty).
- **Devotee Login & 10-Digit Mobile Validation**:
  - Register with Full Name, 10-digit Mobile Number, member count (1–5), and cartoon outfit color, or log in using your registered 10-digit mobile number / Pass Code (`KVL-XXXXX`).
- **Capacity Limit (Default 500) & 30-Min Timer + 10-Min Pre-Exit Alert**:
  - Enforces `maxCapacity: 500` at IN Gate (`409` when full).
  - Sends real-time personalized alert messages **10 minutes before** the 30-minute limit ends and computes slab-based overtime penalties (`₹20` per `5` extra minutes per member).

---

## Cloud Deployment (MongoDB Atlas + Render + Android APK)

### 1. MongoDB Atlas Setup
1. Create a free M0 cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Database Access**, create a database user & password.
3. Under **Network Access**, add `0.0.0.0/0` (Allow access from anywhere, required for Render).
4. Copy the connection string (`mongodb+srv://<user>:<password>@<cluster>/kovil_tracker?retryWrites=true&w=majority`).

### 2. Deploy Backend on Render
1. Push this repository to GitHub (`.gitignore` excludes `.env`, `node_modules`, and local DB files).
2. In [Render](https://render.com), click **New → Blueprint** (uses `render.yaml`) or **New → Web Service**:
   - **Root Directory**: `backend`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Add Environment Variable:
   - `MONGODB_URI` = your MongoDB Atlas `mongodb+srv://...` connection string.
4. Copy your deployed Render URL (e.g. `https://kovil-tracker-backend.onrender.com`).

### 3. Build Android APK (`mobile/`)
1. Update `EXPO_PUBLIC_API_URL` in `mobile/eas.json` (`build.preview.env.EXPO_PUBLIC_API_URL`) to your Render URL.
2. Log in to Expo and build the APK:
   ```powershell
   cd mobile
   npx eas-cli login
   npx eas-cli build -p android --profile preview
   ```
3. Download and install the generated `.apk` file on your Android phone.
