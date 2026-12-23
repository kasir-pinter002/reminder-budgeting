const PDFDocument = require('pdfkit');
const { formatRp } = require('./format');

function drawTableHeader(doc, y, pageWidth, textDark) {
  doc.rect(40, y, pageWidth, 24).fill('#E6F4F5');
  doc.fillColor(textDark).fontSize(9).font('Helvetica-Bold');
  doc.text('Cek', 48, y + 8, { width: 26 });
  doc.text('Agenda / Transaksi', 80, y + 8, { width: 256 });
  doc.text('Kategori', 342, y + 8, { width: 76 });
  doc.text('Nominal', 424, y + 8, { width: 121, align: 'right' });
  return y + 24;
}

function buildRundownPDF(rundown) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const primary = '#008F97';
    const textDark = '#1E293B';
    const textMuted = '#64748B';
    const border = '#CBD5E1';
    const pageWidth = doc.page.width - 80;

    // Header solid putih/cyan (non-gradien)
    doc.rect(40, 40, pageWidth, 64).fill(primary);
    doc.fillColor('#FFFFFF').fontSize(16).font('Helvetica-Bold')
      .text('RUNDOWN & BUDGET HARIAN', 56, 54);
    doc.fontSize(10).font('Helvetica')
      .text(rundown.dateLabel, 56, 78);

    let y = 122;

    // Ringkasan 3 kolom
    const boxW = (pageWidth - 20) / 3;
    const cards = [
      { label: 'Total Masuk', val: formatRp(rundown.totalIncome), color: '#0F766E' },
      { label: 'Budget Keluar', val: formatRp(rundown.totalExpense), color: '#B91C1C' },
      { label: 'Selisih Bersih', val: formatRp(rundown.net), color: textDark },
    ];
    cards.forEach((c, idx) => {
      const x = 40 + idx * (boxW + 10);
      doc.rect(x, y, boxW, 50).fillAndStroke('#F8FAFC', border);
      doc.fillColor(textMuted).fontSize(9).font('Helvetica').text(c.label, x + 10, y + 10);
      doc.fillColor(c.color).fontSize(11.5).font('Helvetica-Bold').text(c.val, x + 10, y + 26);
    });

    y = drawTableHeader(doc, y + 70, pageWidth, textDark);

    if (rundown.items.length === 0) {
      doc.rect(40, y, pageWidth, 34).stroke(border);
      doc.fillColor(textMuted).fontSize(10).font('Helvetica')
        .text('Tidak ada agenda atau anggaran khusus tercatat hari ini.', 50, y + 12);
      y += 34;
    } else {
      rundown.items.forEach((item, i) => {
        doc.fontSize(9.5).font('Helvetica');
        const titleH = doc.heightOfString(item.title, { width: 256 });
        const rowH = Math.max(26, titleH + 12);

        if (y + rowH > doc.page.height - 90) {
          doc.addPage();
          y = drawTableHeader(doc, 40, pageWidth, textDark);
        }

        if (i % 2 === 1) doc.rect(40, y, pageWidth, rowH).fill('#F8FAFC');
        doc.rect(40, y, pageWidth, rowH).stroke(border);

        // Kotak checklist
        doc.rect(50, y + 8, 10, 10).stroke('#64748B');

        doc.fillColor(textDark).fontSize(9.5).font('Helvetica')
          .text(item.title, 80, y + 7, { width: 256 });
        doc.fillColor(textMuted).fontSize(8.5)
          .text(item.category || 'Umum', 342, y + 8, { width: 76 });

        const isIncome = item.type === 'income';
        doc.fillColor(isIncome ? '#0F766E' : textDark).fontSize(9.5).font('Helvetica-Bold')
          .text(`${isIncome ? '+' : '-'}${formatRp(item.amount)}`, 424, y + 7, {
            width: 121,
            align: 'right',
          });

        y += rowH;
      });
    }

    if (rundown.notes) {
      y += 18;
      if (y > doc.page.height - 90) {
        doc.addPage();
        y = 40;
      }
      doc.fillColor(primary).fontSize(10).font('Helvetica-Bold').text('Catatan Penting', 40, y);
      y += 15;
      doc.fillColor(textDark).fontSize(9.5).font('Helvetica')
        .text(rundown.notes, 40, y, { width: pageWidth });
    }

    doc.fillColor(textMuted).fontSize(8).font('Helvetica')
      .text('Dibuat otomatis oleh Reminder Budgeting (WIB)', 40, doc.page.height - 45, {
        width: pageWidth,
        align: 'center',
      });

    doc.end();
  });
}

module.exports = { buildRundownPDF };