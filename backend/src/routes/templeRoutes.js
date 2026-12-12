const express = require('express');
const VisitorPass = require('../models/VisitorPass');
const AlertLog = require('../models/AlertLog');
const {
  getOrCreateConfig,
  generatePassCode,
  computeVisitorTiming,
  serializeVisitor,
  getTempleSnapshot,
  processRealTimeAlerts,
} = require('../utils/templeLogic');

const AVATAR_COLORS = [
  '#FF7A00',
  '#E63946',
  '#2A9D8F',
  '#457B9D',
  '#9B5DE5',
  '#F4A261',
  '#00BBF9',
  '#E9C46A',
];

const ZONES = ['PRAKARAM', 'MANDAPAM', 'SANCTUM'];

function createTempleRouter(io) {
  const router = express.Router();

  const emitSnapshot = async (eventPayload = null) => {
    const snapshot = await getTempleSnapshot();
    io.emit('temple:update', { snapshot, event: eventPayload });
    return snapshot;
  };

  router.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'kovil-tracker-backend', time: new Date().toISOString() });
  });

  // Live temple occupancy, config, inside, waiting, exited & real-time alert logs
  router.get('/temple/status', async (_req, res, next) => {
    try {
      await processRealTimeAlerts(io);
      const snapshot = await getTempleSnapshot();
      res.json(snapshot);
    } catch (err) {
      next(err);
    }
  });

  // Update capacity (500), 30-min limit, 10-min alert window, or penalty rate
  router.patch('/temple/config', async (req, res, next) => {
    try {
      const config = await getOrCreateConfig();
      const {
        templeName,
        maxCapacity,
        allowedDurationMinutes,
        alertBeforeMinutes,
        penaltySlabMinutes,
        penaltyPerSlab,
      } = req.body;

      if (templeName !== undefined) config.templeName = String(templeName).trim() || config.templeName;
      if (maxCapacity !== undefined) config.maxCapacity = Math.max(1, Number(maxCapacity));
      if (allowedDurationMinutes !== undefined)
        config.allowedDurationMinutes = Math.max(1, Number(allowedDurationMinutes));
      if (alertBeforeMinutes !== undefined)
        config.alertBeforeMinutes = Math.max(1, Number(alertBeforeMinutes));
      if (penaltySlabMinutes !== undefined)
        config.penaltySlabMinutes = Math.max(1, Number(penaltySlabMinutes));
      if (penaltyPerSlab !== undefined)
        config.penaltyPerSlab = Math.max(0, Number(penaltyPerSlab));

      await config.save();
      const snapshot = await emitSnapshot({ type: 'CONFIG_UPDATED' });
      res.json({ message: 'Temple settings updated', snapshot });
    } catch (err) {
      next(err);
    }
  });

  // Reset all real-time passes & logs for a clean live session
  router.post('/temple/reset', async (_req, res, next) => {
    try {
      await Promise.all([VisitorPass.deleteMany({}), AlertLog.deleteMany({})]);
      const snapshot = await emitSnapshot({ type: 'TEMPLE_RESET' });
      res.json({ message: 'All visitor passes and logs cleared for live real-time tracking.', snapshot });
    } catch (err) {
      next(err);
    }
  });

  // Pre-register before entering the Kovil
  router.post('/visitors/register', async (req, res, next) => {
    try {
      const { fullName, phone, groupSize = 1, avatarColor } = req.body;
      if (!fullName || !String(fullName).trim()) {
        return res.status(400).json({ error: 'Devotee name is required' });
      }
      const cleanPhone = String(phone || '').replace(/\D/g, '');
      if (!/^\d{10}$/.test(cleanPhone)) {
        return res.status(400).json({ error: 'Please enter a valid 10-digit mobile number' });
      }

      const parsedGroupSize = Math.min(10, Math.max(1, Number(groupSize) || 1));
      const config = await getOrCreateConfig();

      let passCode = generatePassCode();
      while (await VisitorPass.exists({ passCode })) {
        passCode = generatePassCode();
      }

      const color =
        avatarColor || AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

      const created = await VisitorPass.create({
        passCode,
        fullName: String(fullName).trim(),
        phone: cleanPhone,
        groupSize: parsedGroupSize,
        avatarColor: color,
        status: 'REGISTERED',
        zone: 'IN_GATE',
        registeredAt: new Date(),
      });

      const snapshot = await emitSnapshot({
        type: 'VISITOR_REGISTERED',
        passCode: created.passCode,
      });

      res.status(201).json({
        message: 'Registration successful! Present this Pass Code at the Kovil IN Gate.',
        visitor: serializeVisitor(created, config),
        snapshot,
      });
    } catch (err) {
      next(err);
    }
  });

  // Devotee Login using registered 10-digit mobile number or Pass Code
  router.post('/visitors/login', async (req, res, next) => {
    try {
      const identifier = String(req.body.identifier || req.body.phone || '').trim();
      if (!identifier) {
        return res.status(400).json({ error: 'Enter your 10-digit Mobile Number or Pass Code to login' });
      }

      const upper = identifier.toUpperCase();
      const isPassCode = /^KVL-[A-Z0-9]+$/.test(upper);
      const digitsOnly = identifier.replace(/\D/g, '');
      if (!isPassCode && !/^\d{10}$/.test(digitsOnly)) {
        return res.status(400).json({
          error: 'Please enter a valid 10-digit mobile number or Pass Code (e.g. KVL-AB12C)',
        });
      }

      const visitor = await VisitorPass.findOne({
        $or: [{ passCode: upper }, { phone: digitsOnly }],
      }).sort({ createdAt: -1 });

      if (!visitor) {
        return res.status(404).json({
          error: 'No pass found for this Mobile Number or Pass Code. Please register first.',
        });
      }

      const config = await getOrCreateConfig();
      res.json({
        message: `Welcome back, ${visitor.fullName}!`,
        visitor: serializeVisitor(visitor, config),
      });
    } catch (err) {
      next(err);
    }
  });

  // List/filter passes
  router.get('/visitors', async (req, res, next) => {
    try {
      const { status, search } = req.query;
      const filter = {};
      if (status && status !== 'ALL') {
        filter.status = String(status).toUpperCase();
      }
      if (search && String(search).trim()) {
        const q = String(search).trim();
        filter.$or = [
          { passCode: new RegExp(q, 'i') },
          { fullName: new RegExp(q, 'i') },
          { phone: new RegExp(q, 'i') },
        ];
      }

      const config = await getOrCreateConfig();
      const now = new Date();
      const rows = await VisitorPass.find(filter).sort({ updatedAt: -1 }).limit(100);
      res.json({
        visitors: rows.map((v) => serializeVisitor(v, config, now)),
      });
    } catch (err) {
      next(err);
    }
  });

  // Lookup single pass by passCode
  router.get('/visitors/:passCode', async (req, res, next) => {
    try {
      const passCode = String(req.params.passCode).trim().toUpperCase();
      const visitor = await VisitorPass.findOne({ passCode });
      if (!visitor) {
        return res.status(404).json({ error: `Pass ${passCode} not found` });
      }
      const config = await getOrCreateConfig();
      res.json({ visitor: serializeVisitor(visitor, config) });
    } catch (err) {
      next(err);
    }
  });

  // IN GATE: Check in pre-registered devotee (enforces maxCapacity = 500)
  router.post('/visitors/check-in', async (req, res, next) => {
    try {
      const passCode = String(req.body.passCode || '').trim().toUpperCase();
      if (!passCode) {
        return res.status(400).json({ error: 'passCode is required' });
      }

      const visitor = await VisitorPass.findOne({ passCode });
      if (!visitor) {
        return res.status(404).json({ error: `Pass ${passCode} not found. Please register first.` });
      }
      if (visitor.status === 'INSIDE') {
        return res.status(400).json({ error: `${visitor.fullName} is already inside the Kovil.` });
      }
      if (visitor.status === 'EXITED') {
        return res.status(400).json({ error: `Pass ${passCode} has already completed its visit.` });
      }
      if (visitor.status === 'CANCELLED') {
        return res.status(400).json({ error: `Pass ${passCode} was cancelled.` });
      }

      const config = await getOrCreateConfig();
      const insideAgg = await VisitorPass.aggregate([
        { $match: { status: 'INSIDE' } },
        { $group: { _id: null, total: { $sum: '$groupSize' } } },
      ]);
      const currentInside = insideAgg[0]?.total || 0;

      if (currentInside + visitor.groupSize > config.maxCapacity) {
        return res.status(409).json({
          error: `Kovil is at full capacity (${currentInside}/${config.maxCapacity}). Cannot admit ${visitor.groupSize} member(s) right now.`,
          currentInside,
          maxCapacity: config.maxCapacity,
        });
      }

      const now = new Date();
      const expectedExitAt = new Date(
        now.getTime() + config.allowedDurationMinutes * 60 * 1000
      );

      visitor.status = 'INSIDE';
      visitor.zone = ZONES[Math.floor(Math.random() * ZONES.length)];
      visitor.enteredAt = now;
      visitor.expectedExitAt = expectedExitAt;
      visitor.alertSentAt = null;
      visitor.alertMessage = null;
      visitor.overtimeAlertSentAt = null;
      await visitor.save();

      await AlertLog.create({
        passCode: visitor.passCode,
        fullName: visitor.fullName,
        phone: visitor.phone,
        groupSize: visitor.groupSize,
        type: 'CHECK_IN',
        message: `${visitor.fullName} (${visitor.passCode}, ${visitor.groupSize}x) entered IN Gate. 30m timer started (${config.alertBeforeMinutes || 10}m pre-exit alert active).`,
        remainingMinutes: config.allowedDurationMinutes,
      });

      const serialized = serializeVisitor(visitor, config, now);
      const snapshot = await emitSnapshot({
        type: 'VISITOR_IN',
        passCode: visitor.passCode,
        visitor: serialized,
      });

      res.json({
        message: `Welcome ${visitor.fullName}! Allowed time: ${config.allowedDurationMinutes} mins (alert at ${config.alertBeforeMinutes || 10}m left).`,
        visitor: serialized,
        snapshot,
      });
    } catch (err) {
      next(err);
    }
  });

  // OUT GATE: Check out devotee & calculate 30-min overtime penalty
  router.post('/visitors/check-out', async (req, res, next) => {
    try {
      const passCode = String(req.body.passCode || '').trim().toUpperCase();
      const penaltyPaid = Boolean(req.body.penaltyPaid);
      if (!passCode) {
        return res.status(400).json({ error: 'passCode is required' });
      }

      const visitor = await VisitorPass.findOne({ passCode });
      if (!visitor) {
        return res.status(404).json({ error: `Pass ${passCode} not found` });
      }
      if (visitor.status !== 'INSIDE') {
        return res.status(400).json({
          error: `Pass ${passCode} is currently ${visitor.status}, not inside the Kovil.`,
        });
      }

      const config = await getOrCreateConfig();
      const now = new Date();
      const timing = computeVisitorTiming(visitor, config, now);

      visitor.status = 'EXITED';
      visitor.zone = 'OUT_GATE';
      visitor.exitedAt = now;
      visitor.durationMinutes = timing.elapsedMinutes;
      visitor.overtimeMinutes = timing.overtimeMinutes;
      visitor.penaltyAmount = timing.livePenalty;
      visitor.penaltyPaid = timing.livePenalty === 0 ? true : penaltyPaid;
      await visitor.save();

      await AlertLog.create({
        passCode: visitor.passCode,
        fullName: visitor.fullName,
        phone: visitor.phone,
        groupSize: visitor.groupSize,
        type: 'CHECK_OUT',
        message:
          timing.livePenalty > 0
            ? `${visitor.fullName} (${visitor.passCode}) exited OUT Gate after ${timing.elapsedMinutes}m (+${timing.overtimeMinutes}m overtime). Penalty: ${config.currencySymbol}${timing.livePenalty}.`
            : `${visitor.fullName} (${visitor.passCode}) exited OUT Gate on time (${timing.elapsedMinutes}m). No penalty.`,
        remainingMinutes: 0,
        penaltyAmount: timing.livePenalty,
      });

      const serialized = serializeVisitor(visitor, config, now);
      const snapshot = await emitSnapshot({
        type: 'VISITOR_OUT',
        passCode: visitor.passCode,
        visitor: serialized,
      });

      res.json({
        message:
          timing.livePenalty > 0
            ? `Checked out with ${timing.overtimeMinutes}m overtime. Penalty: ${config.currencySymbol}${timing.livePenalty}`
            : `Checked out on time (${timing.elapsedMinutes}m). No penalty!`,
        visitor: serialized,
        snapshot,
      });
    } catch (err) {
      next(err);
    }
  });

  // Mark exit penalty as paid
  router.post('/visitors/:passCode/pay-penalty', async (req, res, next) => {
    try {
      const passCode = String(req.params.passCode).trim().toUpperCase();
      const visitor = await VisitorPass.findOne({ passCode });
      if (!visitor) {
        return res.status(404).json({ error: `Pass ${passCode} not found` });
      }
      visitor.penaltyPaid = true;
      await visitor.save();
      const config = await getOrCreateConfig();
      const snapshot = await emitSnapshot({ type: 'PENALTY_PAID', passCode });
      res.json({
        message: 'Penalty marked as paid',
        visitor: serializeVisitor(visitor, config),
        snapshot,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = createTempleRouter;

