const KEY_STORAGE = 'rb_admin_key';

const state = {
  adminKey: localStorage.getItem(KEY_STORAGE) || '',
  today: '',
  dates: [],
  currentDate: '',
  items: [],
  editingIndex: -1,
  dirty: false,
};

const el = (id) => document.getElementById(id);

function formatRp(num) {
  const n = Math.round(Number(num) || 0);
  const s = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return n < 0 ? `-Rp ${s}` : `Rp ${s}`;
}

function setStatus(msg, isError = false) {
  const box = el('statusMsg');
  box.textContent = msg;
  box.classList.toggle('error', isError);
}

function setDirty(flag) {
  state.dirty = flag;
  el('dirtyBadge').classList.toggle('hidden', !flag);
}

function showLogin(msg = '') {
  el('loginCard').classList.remove('hidden');
  el('appWrap').classList.add('hidden');
  el('logoutBtn').classList.add('hidden');
  el('loginMsg').textContent = msg;
}

function showDashboard() {
  el('loginCard').classList.add('hidden');
  el('appWrap').classList.remove('hidden');
  el('logoutBtn').classList.remove('hidden');
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      'x-admin-key': state.adminKey,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  if (res.status === 401) {
    localStorage.removeItem(KEY_STORAGE);
    state.adminKey = '';
    showLogin('ADMIN_KEY salah atau sesi ditolak.');
    throw new Error('Unauthorized');
  }
  return res;
}

function renderSummaryAndList() {
  const totalIn = state.items
    .filter((i) => i.type === 'income')
    .reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const totalOut = state.items
    .filter((i) => i.type === 'expense')
    .reduce((s, i) => s + (Number(i.amount) || 0), 0);

  el('sumIncome').textContent = formatRp(totalIn);
  el('sumExpense').textContent = formatRp(totalOut);
  el('sumNet').textContent = formatRp(totalIn - totalOut);

  const list = el('itemList');
  list.innerHTML = '';

  if (state.items.length === 0) {
    const li = document.createElement('li');
    li.className = 'empty';
    li.textContent = 'Belum ada item di tanggal ini. Tambahkan lewat form di bawah.';
    list.appendChild(li);
    return;
  }

  state.items.forEach((item, idx) => {
    const li = document.createElement('li');
    li.className = 'item-row';

    const left = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'item-title';
    title.textContent = item.title;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = item.category || 'Umum';
    left.append(title, meta);

    const right = document.createElement('div');
    right.className = 'item-right';
    const amt = document.createElement('strong');
    const isIncome = item.type === 'income';
    amt.className = isIncome ? 'income' : 'expense';
    amt.textContent = `${isIncome ? '+' : '-'}${formatRp(item.amount)}`;

    const actions = document.createElement('div');
    actions.className = 'mini-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'mini-btn';
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => startEdit(idx));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'mini-btn danger';
    delBtn.textContent = 'Hapus';
    delBtn.addEventListener('click', () => {
      state.items.splice(idx, 1);
      if (state.editingIndex === idx) resetItemForm();
      else if (state.editingIndex > idx) state.editingIndex -= 1;
      setDirty(true);
      renderSummaryAndList();
      setStatus('Item dihapus dari daftar (jangan lupa klik Simpan ke Firestore).');
    });

    actions.append(editBtn, delBtn);
    right.append(amt, actions);
    li.append(left, right);
    list.appendChild(li);
  });
}

function renderChips() {
  const wrap = el('quickDates');
  wrap.innerHTML = '';
  state.dates.forEach((d) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip' + (d === state.currentDate ? ' active' : '');
    btn.textContent = d.slice(5);
    btn.title = d;
    btn.addEventListener('click', () => {
      if (state.dirty && !confirm('Ada perubahan belum disimpan. Tetap pindah tanggal?')) {
        return;
      }
      loadDate(d);
    });
    wrap.appendChild(btn);
  });
}

function resetItemForm() {
  state.editingIndex = -1;
  el('itemForm').reset();
  el('itemType').value = 'expense';
  el('formTitle').textContent = 'Tambah Item Baru';
  el('saveItemBtn').textContent = 'Tambahkan ke Daftar';
  el('cancelEditBtn').classList.add('hidden');
}

function startEdit(idx) {
  const item = state.items[idx];
  state.editingIndex = idx;
  el('itemTitle').value = item.title;
  el('itemAmount').value = item.amount;
  el('itemType').value = item.type;
  el('itemCategory').value = item.category || '';
  el('formTitle').textContent = 'Edit Item';
  el('saveItemBtn').textContent = 'Terapkan Edit';
  el('cancelEditBtn').classList.remove('hidden');
  el('itemTitle').focus();
}

async function loadDates() {
  const res = await apiFetch('/api/dates');
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memuat tanggal.');
  state.today = data.today;
  state.dates = data.dates || [];
  el('todayLabel').textContent = `Hari ini (WIB): ${state.today}`;
  renderChips();
}

async function loadDate(dateStr) {
  setStatus('Memuat data tanggal...');
  const res = await apiFetch(`/api/rundown/${dateStr}`);
  const data = await res.json();
  if (!res.ok) {
    setStatus(data.error || 'Gagal memuat data.', true);
    return;
  }
  state.currentDate = dateStr;
  state.items = Array.isArray(data.items) ? data.items.map((i) => ({ ...i })) : [];
  el('dateInput').value = dateStr;
  el('selectedLabel').textContent = data.dateLabel;
  el('notesInput').value = data.notes || '';
  resetItemForm();
  setDirty(false);
  renderSummaryAndList();
  renderChips();
  setStatus(data.exists ? 'Data dimuat dari Firestore.' : 'Tanggal baru — belum tersimpan di Firestore.');
}

async function boot() {
  if (!state.adminKey) {
    showLogin();
    return;
  }
  try {
    await loadDates();
    showDashboard();
    await loadDate(state.today);
  } catch (err) {
    if (err.message !== 'Unauthorized') {
      showLogin(err.message);
    }
  }
}

el('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  state.adminKey = el('loginKeyInput').value.trim();
  if (!state.adminKey) return;
  localStorage.setItem(KEY_STORAGE, state.adminKey);
  el('loginMsg').textContent = 'Memeriksa kode...';
  await boot();
});

el('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem(KEY_STORAGE);
  state.adminKey = '';
  el('loginKeyInput').value = '';
  showLogin();
});

el('dateInput').addEventListener('change', () => {
  const next = el('dateInput').value;
  if (!next) return;
  if (state.dirty && !confirm('Ada perubahan belum disimpan. Tetap pindah tanggal?')) {
    el('dateInput').value = state.currentDate;
    return;
  }
  loadDate(next);
});

el('notesInput').addEventListener('input', () => setDirty(true));
el('cancelEditBtn').addEventListener('click', resetItemForm);

el('itemForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const title = el('itemTitle').value.trim();
  const amount = Math.max(0, Math.round(Number(el('itemAmount').value) || 0));
  const type = el('itemType').value === 'income' ? 'income' : 'expense';
  const category = el('itemCategory').value.trim() || 'Umum';
  if (!title) return;

  const entry = { title, amount, type, category };
  if (state.editingIndex >= 0) {
    state.items[state.editingIndex] = entry;
    setStatus('Perubahan item diterapkan (klik Simpan Perubahan ke Firestore).');
  } else {
    state.items.push(entry);
    setStatus('Item ditambahkan (klik Simpan Perubahan ke Firestore).');
  }
  resetItemForm();
  setDirty(true);
  renderSummaryAndList();
});

el('saveCloudBtn').addEventListener('click', async () => {
  setStatus('Menyimpan ke Firestore...');
  const res = await apiFetch(`/api/rundown/${state.currentDate}`, {
    method: 'PUT',
    body: JSON.stringify({
      notes: el('notesInput').value.trim(),
      items: state.items,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    setStatus(`Gagal menyimpan: ${data.error}`, true);
    return;
  }
  if (!state.dates.includes(state.currentDate)) {
    state.dates.push(state.currentDate);
    state.dates.sort();
  }
  setDirty(false);
  renderChips();
  setStatus(`Berhasil disimpan ke Firestore untuk ${state.currentDate}!`);
});

el('pdfBtn').addEventListener('click', async () => {
  setStatus('Membuat PDF...');
  const res = await apiFetch(`/api/pdf/${state.currentDate}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    setStatus(`Gagal membuat PDF: ${err.error || res.statusText}`, true);
    return;
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rundown-${state.currentDate}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  setStatus(`PDF rundown-${state.currentDate}.pdf berhasil diunduh.`);
});

el('sendBtn').addEventListener('click', async () => {
  if (state.dirty && !confirm('Perubahan belum disimpan ke Firestore. Kirim versi tersimpan sekarang?')) {
    return;
  }
  setStatus('Mengirim email via Resend...');
  const res = await apiFetch('/api/send-test', {
    method: 'POST',
    body: JSON.stringify({ date: state.currentDate }),
  });
  const data = await res.json();
  if (!res.ok) {
    setStatus(`Gagal kirim email: ${data.error}`, true);
    return;
  }
  setStatus(`Email pengingat ${data.date} berhasil terkirim! Cek inbox/spam.`);
});

el('deleteDateBtn').addEventListener('click', async () => {
  if (!confirm(`Yakin hapus seluruh jadwal tanggal ${state.currentDate} dari Firestore?`)) return;
  setStatus('Menghapus tanggal...');
  const res = await apiFetch(`/api/rundown/${state.currentDate}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) {
    setStatus(`Gagal menghapus: ${data.error}`, true);
    return;
  }
  state.dates = state.dates.filter((d) => d !== state.currentDate);
  await loadDate(state.currentDate);
  setStatus(`Tanggal ${state.currentDate} telah dihapus dari Firestore.`);
});

boot();