require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const path = require('path');
const cron = require('node-cron');
const { isValidDate, getTodayWIB, buildRundownSummary } = require('./lib/format');
const {
  getRundownDoc,
  saveRundownDoc,
  deleteRundownDoc,
  listRundownDates,
} = require('./lib/firebaseRest');
const { buildRundownPDF } = require('./lib/pdfBuilder');
const { sendDailyReminder } = require('./lib/emailService');

const app = express();
app.use(express.json({ limit: '256kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest();
}

function requireAdmin(req, res, next) {
  const expected = process.env.ADMIN_KEY;
  if (!expected) {
    return res.status(500).json({ error: 'ADMIN_KEY belum diatur di server.' });
  }
  const supplied = req.headers['x-admin-key'] || '';
  if (!crypto.timingSafeEqual(sha256(supplied), sha256(expected))) {
    return res.status(401).json({ error: 'ADMIN_KEY salah atau belum diisi.' });
  }
  next();
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, todayWIB: getTodayWIB() });
});

app.get('/api/dates', requireAdmin, async (_req, res) => {
  try {
    const dates = await listRundownDates();
    res.json({ today: getTodayWIB(), dates });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/rundown/:date', requireAdmin, async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) {
    return res.status(400).json({ error: 'Format tanggal harus YYYY-MM-DD yang valid.' });
  }
  try {
    const doc = await getRundownDoc(date);
    res.json({ ...buildRundownSummary(date, doc), exists: doc.exists });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/rundown/:date', requireAdmin, async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) {
    return res.status(400).json({ error: 'Format tanggal harus YYYY-MM-DD yang valid.' });
  }
  try {
    const notes = String(req.body?.notes || '').trim();
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const items = rawItems
      .map((item) => ({
        title: String(item?.title || '').trim(),
        amount: Math.max(0, Math.round(Number(item?.amount) || 0)),
        type: item?.type === 'income' ? 'income' : 'expense',
        category: String(item?.category || '').trim() || 'Umum',
      }))
      .filter((item) => item.title.length > 0);

    await saveRundownDoc(date, { notes, items });
    res.json({ ok: true, ...buildRundownSummary(date, { notes, items }), exists: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/rundown/:date', requireAdmin, async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) {
    return res.status(400).json({ error: 'Format tanggal harus YYYY-MM-DD yang valid.' });
  }
  try {
    await deleteRundownDoc(date);
    res.json({ ok: true, date });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/pdf/:date', requireAdmin, async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) {
    return res.status(400).json({ error: 'Format tanggal tidak valid.' });
  }
  try {
    const doc = await getRundownDoc(date);
    const pdfBuffer = await buildRundownPDF(buildRundownSummary(date, doc));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="rundown-${date}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/send-test', requireAdmin, async (req, res) => {
  const targetDate = req.body?.date || getTodayWIB();
  if (!isValidDate(targetDate)) {
    return res.status(400).json({ error: 'Format tanggal tidak valid.' });
  }
  try {
    const doc = await getRundownDoc(targetDate);
    const result = await sendDailyReminder(buildRundownSummary(targetDate, doc));
    res.json({ ok: true, date: targetDate, resendId: result?.id || null });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cron bawaan jam 06:00 WIB (dimatikan jika ENABLE_INTERNAL_CRON=false)
if (process.env.ENABLE_INTERNAL_CRON !== 'false') {
  cron.schedule(
    '0 6 * * *',
    async () => {
      const today = getTodayWIB();
      try {
        const doc = await getRundownDoc(today);
        const rundown = buildRundownSummary(today, doc);
        if (rundown.items.length === 0 && !rundown.notes) {
          console.log(`[SKIP] Tidak ada agenda pada ${today}`);
          return;
        }
        const sent = await sendDailyReminder(rundown);
        console.log(`[OK] Reminder terkirim untuk ${today} (id: ${sent?.id || '-'})`);
      } catch (err) {
        console.error(`[FAIL] Reminder ${today}:`, err.message);
      }
    },
    { timezone: 'Asia/Jakarta' }
  );
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server reminder-budgeting aktif di port ${PORT} (WIB: ${getTodayWIB()})`);
});