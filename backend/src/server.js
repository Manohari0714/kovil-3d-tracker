require('dotenv').config();
const fs = require('fs');
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { Server } = require('socket.io');
const createTempleRouter = require('./routes/templeRoutes');
const {
  getOrCreateConfig,
  getTempleSnapshot,
  processRealTimeAlerts,
} = require('./utils/templeLogic');

const PORT = Number(process.env.PORT || 5000);
const MONGODB_URI =
  process.env.MONGODB_URI ||
  process.env.MONGO_URI ||
  'mongodb://127.0.0.1:27017/kovil_tracker';

const app = express();
app.use(cors());
app.use(express.json());

// Serve Three.js build locally from backend dependencies (works on Render & standalone deploys)
const localThreeBuild = path.resolve(__dirname, '../node_modules/three/build');
const mobileThreeBuild = path.resolve(__dirname, '../../mobile/node_modules/three/build');
const threeBuildDir = fs.existsSync(localThreeBuild) ? localThreeBuild : mobileThreeBuild;
app.use('/vendor/three', express.static(threeBuildDir));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PATCH'],
  },
});

const PRIVACY_POLICY_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Privacy Policy - DarshanFlow</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 32px auto; padding: 0 20px; line-height: 1.65; color: #1f2937; background: #fffbf4; }
    h1, h2 { color: #7c2d12; }
    .card { background: #ffffff; border: 1px solid #fed7aa; border-radius: 12px; padding: 24px; }
    .meta { color: #6b7280; font-size: 14px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Privacy Policy — DarshanFlow</h1>
    <p class="meta">Effective Date: December 14, 2026 • Package ID: <code>com.Dharshanflow.tracker</code></p>

    <p><strong>DarshanFlow</strong> respects your privacy. This Privacy Policy explains how information is collected, used, and protected when you use our mobile application.</p>

    <h2>1. Information We Collect</h2>
    <ul>
      <li><strong>Devotee Registration Details:</strong> Full name, 10-digit mobile number, and member count entered during temple pre-entry registration or pass lookup.</li>
      <li><strong>Entry &amp; Exit Timestamps:</strong> IN Gate check-in time, OUT Gate check-out time, duration inside the temple, and any applicable overtime penalty record.</li>
    </ul>

    <h2>2. How We Use Information</h2>
    <ul>
      <li>To manage temple crowd capacity (e.g., enforcing maximum occupancy limits).</li>
      <li>To generate your digital entry Pass Code (<code>KVL-XXXXX</code>) and allow login/pass lookup via your 10-digit mobile number.</li>
      <li>To track the 30-minute darshan timer and deliver real-time 10-minute pre-exit alerts and overtime fee calculations at the OUT Gate.</li>
    </ul>

    <h2>3. Permissions Used</h2>
    <ul>
      <li><strong>INTERNET:</strong> Used to connect securely over HTTPS to our backend API for real-time temple capacity, registration, and timer alerts.</li>
      <li><strong>VIBRATE:</strong> Used to alert devotees when their 10-minute pre-exit warning or overtime notification triggers.</li>
    </ul>

    <h2>4. Data Storage, Security &amp; Sharing</h2>
    <p>Data is transmitted over encrypted HTTPS connections and stored in MongoDB Atlas solely for operating temple entry/exit tracking. We do <strong>not</strong> sell, rent, or share your personal information with third-party advertisers or data brokers.</p>

    <h2>5. Data Retention &amp; Deletion</h2>
    <p>Temple pass records are retained only for operational crowd tracking and audit history (up to 90 days unless earlier deletion is requested). For full deletion steps, visit our <a href="/delete-data">Data Deletion Page</a>.</p>

    <h2>6. Children's Privacy</h2>
    <p>This app is intended for general temple management and adult devotees/gate staff and does not knowingly collect data directly from children under 13.</p>

    <h2>7. Contact Us</h2>
    <p>If you have questions or data deletion requests, contact:<br />
    <strong>Developer:</strong> Manohari<br />
    <strong>Email:</strong> manoharielangodurai@gmail.com</p>
  </div>
</body>
</html>`;

const DELETE_DATA_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Delete Your Data - DarshanFlow</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 780px; margin: 32px auto; padding: 0 20px; line-height: 1.65; color: #1f2937; background: #fffbf4; }
    h1, h2 { color: #7c2d12; }
    .card { background: #ffffff; border: 1px solid #fed7aa; border-radius: 12px; padding: 24px; }
    .meta { color: #6b7280; font-size: 14px; }
    .box { background: #fff7ed; border: 1px solid #fdba74; border-radius: 8px; padding: 14px 18px; margin: 16px 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Data Deletion Request — DarshanFlow</h1>
    <p class="meta">App Name: <strong>DarshanFlow</strong> • Developer: <strong>Manohari</strong> • Package ID: <code>com.Dharshanflow.tracker</code></p>

    <p>You can request deletion of your personal data stored by <strong>DarshanFlow</strong> at any time by following the steps below.</p>

    <div class="box">
      <h2>Steps to Request Data Deletion</h2>
      <ol>
        <li>Send an email to <strong>manoharielangodurai@gmail.com</strong> with the subject line: <code>DarshanFlow Data Deletion Request</code>.</li>
        <li>Include your registered <strong>10-digit mobile number</strong> and/or <strong>Pass Code</strong> (e.g. <code>KVL-XXXXX</code>) so we can locate your record.</li>
        <li>We will verify your request and permanently delete your personal data within <strong>7 business days</strong>, then send a confirmation email.</li>
      </ol>
    </div>

    <h2>Data Types Deleted</h2>
    <ul>
      <li>Devotee full name</li>
      <li>10-digit mobile number</li>
      <li>Pass registration record and alert notification logs tied to your mobile number</li>
    </ul>

    <h2>Data Types Kept &amp; Retention Period</h2>
    <ul>
      <li>Anonymized, non-personal aggregate crowd counts (e.g. total visitors count) may be retained for temple capacity statistics without any name or phone number.</li>
      <li>Active un-deleted pass logs are retained for up to <strong>90 days</strong> for operational temple audit purposes, or removed immediately upon your deletion request.</li>
    </ul>

    <p>Return to <a href="/privacy-policy">DarshanFlow Privacy Policy</a>.</p>
  </div>
</body>
</html>`;

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    app: 'DarshanFlow API',
    privacyPolicy: '/privacy-policy',
    deleteData: '/delete-data',
    health: '/api/health',
  });
});

app.get('/privacy-policy', (_req, res) => {
  res.type('html').send(PRIVACY_POLICY_HTML);
});

app.get('/delete-data', (_req, res) => {
  res.type('html').send(DELETE_DATA_HTML);
});

app.use('/api', createTempleRouter(io));

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

io.on('connection', async (socket) => {
  try {
    const snapshot = await getTempleSnapshot();
    socket.emit('temple:update', { snapshot, event: { type: 'CONNECTED' } });
  } catch (err) {
    console.error('[Socket Error]', err);
  }
});

async function start() {
  try {
    await mongoose.connect(MONGODB_URI);
    console.log(`Connected to MongoDB at ${MONGODB_URI}`);
    await getOrCreateConfig();

    // Real-time background monitor: checks every 5s for 10-min pre-exit alerts & overtime alerts
    setInterval(() => {
      processRealTimeAlerts(io).catch((err) => {
        console.error('[Alert Monitor Error]', err);
      });
    }, 5000);

    server.keepAliveTimeout = 120000;
    server.headersTimeout = 120000;
    server.listen(PORT, '0.0.0.0', () => {
      console.log(`3D Kovil Tracker API running on port ${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
