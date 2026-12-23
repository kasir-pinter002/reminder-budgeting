const { Resend } = require('resend');
const { formatRp } = require('./format');
const { buildRundownPDF } = require('./pdfBuilder');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildEmailHTML(rundown) {
  const rows = rundown.items.length
    ? rundown.items
        .map((item) => {
          const isIncome = item.type === 'income';
          const color = isIncome ? '#0F766E' : '#1E293B';
          return `
            <tr>
              <td style="padding:10px;border-bottom:1px solid #E2E8F0;color:#1E293B;font-size:14px;">
                ${escapeHtml(item.title)}<br>
                <span style="color:#64748B;font-size:12px;">${escapeHtml(item.category || 'Umum')}</span>
              </td>
              <td style="padding:10px;border-bottom:1px solid #E2E8F0;text-align:right;color:${color};font-weight:600;font-size:14px;white-space:nowrap;">
                ${isIncome ? '+' : '-'}${formatRp(item.amount)}
              </td>
            </tr>`;
        })
        .join('')
    : `<tr><td colspan="2" style="padding:14px;color:#64748B;font-size:14px;">Tidak ada agenda atau transaksi khusus hari ini.</td></tr>`;

  const notesBlock = rundown.notes
    ? `<div style="margin-top:16px;padding:12px;background:#F1F5F9;border-left:4px solid #008F97;font-size:13px;color:#334155;">
         <strong>Catatan:</strong> ${escapeHtml(rundown.notes)}
       </div>`
    : '';

  return `
    <div style="background:#F8FAFC;padding:20px;font-family:Arial,sans-serif;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;">
        <div style="background:#008F97;padding:18px 20px;color:#FFFFFF;">
          <div style="font-size:18px;font-weight:700;">Rundown & Budget Hari Ini</div>
          <div style="font-size:13px;margin-top:4px;">${escapeHtml(rundown.dateLabel)}</div>
        </div>
        <div style="padding:18px 20px;">
          <table style="width:100%;border-collapse:collapse;margin-bottom:14px;">
            <tr>
              <td style="padding:8px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:12px;color:#64748B;">
                Total Masuk<br><strong style="color:#0F766E;font-size:14px;">${formatRp(rundown.totalIncome)}</strong>
              </td>
              <td style="padding:8px;background:#F8FAFC;border:1px solid #E2E8F0;font-size:12px;color:#64748B;">
                Budget Keluar<br><strong style="color:#B91C1C;font-size:14px;">${formatRp(rundown.totalExpense)}</strong>
              </td>
            </tr>
          </table>
          <table style="width:100%;border-collapse:collapse;">
            ${rows}
          </table>
          ${notesBlock}
          <p style="margin-top:18px;font-size:12px;color:#64748B;">
            Dokumen PDF checklist harian terlampir pada email ini.
          </p>
        </div>
      </div>
    </div>
  `;
}

async function sendDailyReminder(rundown) {
  if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY belum diisi');
  if (!process.env.MAIL_FROM || !process.env.MAIL_TO) {
    throw new Error('MAIL_FROM atau MAIL_TO belum diisi');
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const pdfBuffer = await buildRundownPDF(rundown);

  const { data, error } = await resend.emails.send({
    from: process.env.MAIL_FROM,
    to: [process.env.MAIL_TO],
    subject: `Rundown ${rundown.dateLabel} — Budget ${formatRp(rundown.totalExpense)}`,
    html: buildEmailHTML(rundown),
    attachments: [
      {
        filename: `rundown-${rundown.date}.pdf`,
        content: pdfBuffer.toString('base64'),
      },
    ],
  });

  if (error) {
    throw new Error(`Resend gagal: ${error.message}`);
  }
  return data;
}

module.exports = { sendDailyReminder };