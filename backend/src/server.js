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
