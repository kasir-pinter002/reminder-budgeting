require('dotenv').config();
const { getTodayWIB, buildRundownSummary } = require('./lib/format');
const { getRundownDoc } = require('./lib/firebaseRest');
const { sendDailyReminder } = require('./lib/emailService');

(async () => {
  const today = getTodayWIB();
  const doc = await getRundownDoc(today);
  const rundown = buildRundownSummary(today, doc);
  if (rundown.items.length === 0 && !rundown.notes) {
    console.log(`[SKIP] Tidak ada agenda untuk ${today}`);
    return;
  }
  const result = await sendDailyReminder(rundown);
  console.log(`[OK] Email terkirim (${today}):`, result?.id);
})().catch((err) => {
  console.error('[FAIL]', err.message);
  process.exit(1);
});