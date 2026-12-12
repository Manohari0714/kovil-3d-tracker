const TempleConfig = require('../models/TempleConfig');
const VisitorPass = require('../models/VisitorPass');
const AlertLog = require('../models/AlertLog');

async function getOrCreateConfig() {
  let config = await TempleConfig.findOne({ key: 'MAIN_KOVIL' });
  if (!config) {
    config = await TempleConfig.create({
      key: 'MAIN_KOVIL',
      templeName: 'Sri Arulmigu 3D Kovil',
      maxCapacity: Number(process.env.DEFAULT_MAX_CAPACITY || 500),
      allowedDurationMinutes: Number(process.env.DEFAULT_ALLOWED_MINUTES || 30),
      alertBeforeMinutes: Number(process.env.DEFAULT_ALERT_BEFORE_MINUTES || 10),
      penaltySlabMinutes: Number(process.env.DEFAULT_PENALTY_SLAB_MINUTES || 5),
      penaltyPerSlab: Number(process.env.DEFAULT_PENALTY_PER_SLAB || 20),
      currencySymbol: '₹',
    });
  } else if (!config.alertBeforeMinutes) {
    config.alertBeforeMinutes = Number(process.env.DEFAULT_ALERT_BEFORE_MINUTES || 10);
    await config.save();
  }
  return config;
}

function generatePassCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 5; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `KVL-${suffix}`;
}

function computeVisitorTiming(visitor, config, now = new Date()) {
  const allowedSeconds = config.allowedDurationMinutes * 60;
  const alertThresholdSeconds = (config.alertBeforeMinutes || 10) * 60;
  const slabSeconds = config.penaltySlabMinutes * 60;
  const groupSize = visitor.groupSize || 1;

  if (visitor.status === 'INSIDE' && visitor.enteredAt) {
    const elapsedSeconds = Math.max(
      0,
      Math.floor((now.getTime() - new Date(visitor.enteredAt).getTime()) / 1000)
    );
    const remainingSeconds = Math.max(0, allowedSeconds - elapsedSeconds);
    const overtimeSeconds = Math.max(0, elapsedSeconds - allowedSeconds);
    const overtimeMinutes = overtimeSeconds > 0 ? Math.ceil(overtimeSeconds / 60) : 0;
    const slabs = overtimeSeconds > 0 ? Math.ceil(overtimeSeconds / slabSeconds) : 0;
    const livePenalty = slabs * config.penaltyPerSlab * groupSize;

    let timerState = 'OK';
    if (overtimeSeconds > 0) {
      timerState = 'OVERTIME';
    } else if (remainingSeconds <= alertThresholdSeconds) {
      timerState = 'WARNING';
    }

    return {
      elapsedSeconds,
      elapsedMinutes: Math.floor(elapsedSeconds / 60),
      remainingSeconds,
      overtimeSeconds,
      overtimeMinutes,
      livePenalty,
      timerState,
    };
  }

  if (visitor.status === 'EXITED') {
    return {
      elapsedSeconds: (visitor.durationMinutes || 0) * 60,
      elapsedMinutes: visitor.durationMinutes || 0,
      remainingSeconds: 0,
      overtimeSeconds: (visitor.overtimeMinutes || 0) * 60,
      overtimeMinutes: visitor.overtimeMinutes || 0,
      livePenalty: visitor.penaltyAmount || 0,
      timerState: (visitor.overtimeMinutes || 0) > 0 ? 'OVERTIME' : 'OK',
    };
  }

  return {
    elapsedSeconds: 0,
    elapsedMinutes: 0,
    remainingSeconds: allowedSeconds,
    overtimeSeconds: 0,
    overtimeMinutes: 0,
    livePenalty: 0,
    timerState: 'WAITING',
  };
}

function serializeVisitor(visitor, config, now = new Date()) {
  const obj = typeof visitor.toObject === 'function' ? visitor.toObject() : { ...visitor };
  const timing = computeVisitorTiming(obj, config, now);
  return {
    ...obj,
    ...timing,
  };
}

async function getTempleSnapshot() {
  const config = await getOrCreateConfig();
  const now = new Date();

  const [insideVisitorsRaw, registeredVisitorsRaw, recentExitedRaw, recentAlertsRaw, exitedCount] =
    await Promise.all([
      VisitorPass.find({ status: 'INSIDE' }).sort({ enteredAt: 1 }),
      VisitorPass.find({ status: 'REGISTERED' }).sort({ registeredAt: -1 }).limit(50),
      VisitorPass.find({ status: 'EXITED' }).sort({ exitedAt: -1 }).limit(20),
      AlertLog.find({}).sort({ createdAt: -1 }).limit(30),
      VisitorPass.countDocuments({ status: 'EXITED' }),
    ]);

  const insideVisitors = insideVisitorsRaw.map((v) => serializeVisitor(v, config, now));
  const registeredVisitors = registeredVisitorsRaw.map((v) => serializeVisitor(v, config, now));
  const recentExitedVisitors = recentExitedRaw.map((v) => serializeVisitor(v, config, now));

  const currentInside = insideVisitors.reduce((sum, v) => sum + (v.groupSize || 1), 0);
  const availableSlots = Math.max(0, config.maxCapacity - currentInside);
  const warningVisitors = insideVisitors.filter((v) => v.timerState === 'WARNING');
  const overtimeVisitors = insideVisitors.filter((v) => v.timerState === 'OVERTIME');
  const overtimeMembers = overtimeVisitors.reduce((sum, v) => sum + (v.groupSize || 1), 0);

  return {
    timestamp: now.toISOString(),
    config: {
      templeName: config.templeName,
      maxCapacity: config.maxCapacity,
      allowedDurationMinutes: config.allowedDurationMinutes,
      alertBeforeMinutes: config.alertBeforeMinutes || 10,
      penaltySlabMinutes: config.penaltySlabMinutes,
      penaltyPerSlab: config.penaltyPerSlab,
      currencySymbol: config.currencySymbol,
    },
    stats: {
      currentInside,
      maxCapacity: config.maxCapacity,
      availableSlots,
      occupancyPercent: Math.min(100, Math.round((currentInside / config.maxCapacity) * 100)),
      insidePassesCount: insideVisitors.length,
      registeredWaitingCount: registeredVisitors.length,
      warningCount: warningVisitors.length,
      overtimeCount: overtimeVisitors.length,
      overtimeMembers,
      totalExitedToday: exitedCount,
    },
    insideVisitors,
    registeredVisitors,
    recentExitedVisitors,
    recentAlerts: recentAlertsRaw,
  };
}

/**
 * Checks all INSIDE devotees in real time and sends a personalized alert
 * 10 minutes before their 30-min darshan limit expires (and when overtime starts).
 */
async function processRealTimeAlerts(io) {
  const config = await getOrCreateConfig();
  const now = new Date();
  const alertThresholdSec = (config.alertBeforeMinutes || 10) * 60;
  const insideList = await VisitorPass.find({ status: 'INSIDE' });
  const newlyEmitted = [];

  for (const visitor of insideList) {
    const timing = computeVisitorTiming(visitor, config, now);

    // 1. 10-minute-before-exit alert (once per visit when remaining <= 10 mins)
    if (
      timing.remainingSeconds > 0 &&
      timing.remainingSeconds <= alertThresholdSec &&
      !visitor.alertSentAt
    ) {
      const remMins = Math.max(1, Math.ceil(timing.remainingSeconds / 60));
      const msg = `Alert for ${visitor.fullName} (${visitor.passCode}): ${remMins} min(s) left before ${config.allowedDurationMinutes}m Kovil limit! Proceed toward OUT Gate.`;

      visitor.alertSentAt = now;
      visitor.alertMessage = msg;
      await visitor.save();

      const log = await AlertLog.create({
        passCode: visitor.passCode,
        fullName: visitor.fullName,
        phone: visitor.phone,
        groupSize: visitor.groupSize,
        type: 'TEN_MIN_WARNING',
        message: msg,
        remainingMinutes: remMins,
        penaltyAmount: 0,
      });

      newlyEmitted.push(log);
      if (io) {
        io.emit('visitor:alert', log);
      }
    }

    // 2. Overtime penalty alert (once per visit when > 30 mins)
    if (timing.overtimeSeconds > 0 && !visitor.overtimeAlertSentAt) {
      const msg = `Overtime Penalty Alert for ${visitor.fullName} (${visitor.passCode}): Time exceeded ${config.allowedDurationMinutes}m! Penalty ${config.currencySymbol}${timing.livePenalty} active.`;

      visitor.overtimeAlertSentAt = now;
      visitor.alertMessage = msg;
      await visitor.save();

      const log = await AlertLog.create({
        passCode: visitor.passCode,
        fullName: visitor.fullName,
        phone: visitor.phone,
        groupSize: visitor.groupSize,
        type: 'OVERTIME_ALERT',
        message: msg,
        remainingMinutes: 0,
        penaltyAmount: timing.livePenalty,
      });

      newlyEmitted.push(log);
      if (io) {
        io.emit('visitor:alert', log);
      }
    }
  }

  if (newlyEmitted.length > 0 && io) {
    const snapshot = await getTempleSnapshot();
    io.emit('temple:update', {
      snapshot,
      event: { type: 'ALERT_TRIGGERED', passCode: newlyEmitted[0].passCode },
    });
  }

  return newlyEmitted;
}

module.exports = {
  getOrCreateConfig,
  generatePassCode,
  computeVisitorTiming,
  serializeVisitor,
  getTempleSnapshot,
  processRealTimeAlerts,
};
