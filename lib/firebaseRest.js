let tokenCache = { idToken: null, expiresAt: 0 };

function getFirebaseEnv() {
  const apiKey = process.env.FIREBASE_API_KEY;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const email = process.env.FIREBASE_ADMIN_EMAIL;
  const password = process.env.FIREBASE_ADMIN_PASSWORD;

  if (!apiKey || !projectId || !email || !password) {
    throw new Error(
      'Variabel Firebase di .env belum lengkap (API_KEY, PROJECT_ID, ADMIN_EMAIL, ADMIN_PASSWORD).'
    );
  }
  return { apiKey, projectId, email, password };
}

async function getIdToken(forceRefresh = false) {
  if (!forceRefresh && tokenCache.idToken && Date.now() < tokenCache.expiresAt) {
    return tokenCache.idToken;
  }

  const { apiKey, email, password } = getFirebaseEnv();
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Login Firebase gagal: ${data?.error?.message || res.statusText}`);
  }

  const expiresInSec = Number(data.expiresIn || 3600);
  tokenCache = {
    idToken: data.idToken,
    expiresAt: Date.now() + Math.max(expiresInSec - 120, 60) * 1000,
  };
  return tokenCache.idToken;
}

function encodeValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'number' && Number.isFinite(val)) {
    return Number.isInteger(val)
      ? { integerValue: String(val) }
      : { doubleValue: val };
  }
  if (typeof val === 'boolean') return { booleanValue: val };
  if (Array.isArray(val)) {
    return val.length > 0
      ? { arrayValue: { values: val.map(encodeValue) } }
      : { arrayValue: {} };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      fields[k] = encodeValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function decodeValue(fv) {
  if (!fv || 'nullValue' in fv) return null;
  if ('stringValue' in fv) return fv.stringValue;
  if ('integerValue' in fv) return Number(fv.integerValue);
  if ('doubleValue' in fv) return Number(fv.doubleValue);
  if ('booleanValue' in fv) return Boolean(fv.booleanValue);
  if ('arrayValue' in fv) {
    return (fv.arrayValue.values || []).map(decodeValue);
  }
  if ('mapValue' in fv) {
    const out = {};
    for (const [k, v] of Object.entries(fv.mapValue.fields || {})) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return null;
}

async function firestoreFetch(subPath, options = {}, retried = false) {
  const { projectId } = getFirebaseEnv();
  const token = await getIdToken(retried);
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents${subPath}`;

  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  if ((res.status === 401 || res.status === 403) && !retried) {
    return firestoreFetch(subPath, options, true);
  }
  return res;
}

async function getRundownDoc(dateStr) {
  const res = await firestoreFetch(`/rundowns/${encodeURIComponent(dateStr)}`);
  if (res.status === 404) {
    return { notes: '', items: [], exists: false };
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Baca Firestore gagal: ${data?.error?.message || res.statusText}`);
  }
  const fields = data.fields || {};
  return {
    notes: decodeValue(fields.notes) || '',
    items: decodeValue(fields.items) || [],
    exists: true,
  };
}

async function saveRundownDoc(dateStr, payload) {
  const body = {
    fields: {
      notes: encodeValue(String(payload.notes || '')),
      items: encodeValue(payload.items || []),
      updatedAt: encodeValue(new Date().toISOString()),
    },
  };
  const res = await firestoreFetch(`/rundowns/${encodeURIComponent(dateStr)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Simpan Firestore gagal: ${data?.error?.message || res.statusText}`);
  }
  return true;
}

async function deleteRundownDoc(dateStr) {
  const res = await firestoreFetch(`/rundowns/${encodeURIComponent(dateStr)}`, {
    method: 'DELETE',
  });
  if (res.status === 404) return true;
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Hapus Firestore gagal: ${data?.error?.message || res.statusText}`);
  }
  return true;
}

async function listRundownDates() {
  const dates = [];
  let pageToken = '';

  do {
    const qs = new URLSearchParams({
      pageSize: '300',
      'mask.fieldPaths': 'updatedAt',
    });
    if (pageToken) qs.set('pageToken', pageToken);

    const res = await firestoreFetch(`/rundowns?${qs.toString()}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(`Daftar tanggal gagal: ${data?.error?.message || res.statusText}`);
    }
    for (const doc of data.documents || []) {
      dates.push(doc.name.split('/').pop());
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);

  return dates.sort();
}

module.exports = {
  getRundownDoc,
  saveRundownDoc,
  deleteRundownDoc,
  listRundownDates,
};