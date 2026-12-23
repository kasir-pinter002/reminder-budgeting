require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { saveRundownDoc } = require('./lib/firebaseRest');

function expandDatesUTC(startStr, endStr) {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const cur = new Date(Date.UTC(sy, sm - 1, sd));
  const end = new Date(Date.UTC(ey, em - 1, ed));
  const out = [];
  while (cur <= end) {
    out.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return out;
}

(async () => {
  const raw = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'data', 'seed-rundown.json'), 'utf8')
  );
  const docs = {};

  for (const [dateStr, entry] of Object.entries(raw.schedule || {})) {
    docs[dateStr] = {
      notes: entry.notes || '',
      items: Array.isArray(entry.items) ? entry.items.map((i) => ({ ...i })) : [],
    };
  }

  for (const rule of raw.recurringDaily || []) {
    for (const dateStr of expandDatesUTC(rule.start, rule.end)) {
      if (!docs[dateStr]) docs[dateStr] = { notes: '', items: [] };
      docs[dateStr].items.push({
        title: rule.title,
        amount: rule.amount,
        type: rule.type,
        category: rule.category,
      });
    }
  }

  const allDates = Object.keys(docs).sort();
  console.log(`Mengunggah ${allDates.length} tanggal ke Firestore...`);

  for (let i = 0; i < allDates.length; i++) {
    const d = allDates[i];
    await saveRundownDoc(d, docs[d]);
    console.log(`[${i + 1}/${allDates.length}] ${d} tersimpan (${docs[d].items.length} item)`);
  }

  console.log('SELESAI! Semua data awal sudah masuk ke Firestore.');
})().catch((err) => {
  console.error('Gagal seed Firestore:', err.message);
  process.exit(1);
});