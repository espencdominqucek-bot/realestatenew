/* EstateReach cloud sync: history JSON + media in Vercel Blob via /api/state and /api/upload.
   Loaded after the page script; falls back to local-only mode if the API is not configured. */
(() => {
  if (typeof read !== 'function' || typeof store !== 'function') return;
  const PWK = 'estate-reach-cloud-pw', DIRTY = 'estate-reach-dirty';
  let remote = false, timer = null, busy = false, again = false, updated = 0;
  const _store = store, _list = mediaList, _put = mediaPut, _del = mediaDel, _all = mediaAll;

  const badge = document.createElement('span');
  badge.id = 'cloud'; badge.className = 'note'; badge.style.marginLeft = '10px';
  const cnt = document.querySelector('#count'); if (cnt) cnt.after(badge);
  const say = t => { badge.textContent = t; };
  const pw = () => localStorage.getItem(PWK) || '';

  async function api(method, body) {
    const r = await fetch('/api/state', { method, headers: { 'content-type': 'application/json', 'x-app-password': pw() }, body: body ? JSON.stringify(body) : undefined });
    if (!r.ok) { const e = Error('http ' + r.status); e.code = r.status; throw e; }
    return r.json();
  }
  async function getUpload() {
    if (window.__blobUpload) return window.__blobUpload;
    return (await import('https://esm.sh/@vercel/blob@1/client')).upload;
  }
  async function uploadBlob(file, name) {
    const up = await getUpload();
    const safe = String(name || file.name || 'file').replace(/[^\w.\-]+/g, '_');
    const r = await up('estatereach/' + safe, file, { access: 'public', handleUploadUrl: '/api/upload', clientPayload: pw(), multipart: file.size > 8e6, contentType: file.type || undefined });
    return r.url;
  }

  const cache = new Map();
  async function offload(h) {
    let changed = false;
    for (const run of h) for (const list of [run.properties, run.sample]) for (const it of list || []) {
      if (!Array.isArray(it.photos)) continue;
      for (let i = 0; i < it.photos.length; i++) {
        const v = it.photos[i];
        if (typeof v === 'string' && /^data:image\//i.test(v)) {
          if (!cache.has(v)) { const b = await (await fetch(v)).blob(); cache.set(v, await uploadBlob(b, 'photo.' + ((b.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')))); }
          it.photos[i] = cache.get(v); changed = true;
        }
      }
    }
    return changed;
  }

  function findItem(h, pid) { for (const r of h) { const it = (r.properties || []).find(p => p.id === pid); if (it) return it; } return null; }

  function merge(server, local) {
    const key = r => r.date + '|' + (r.region || '');
    const out = server.map(normalize), m = new Map(out.map(r => [key(r), r]));
    for (const l of local) {
      const s = m.get(key(l));
      if (!s) { out.push(normalize(l)); continue; }
      const ids = new Set(s.properties.map(p => p.id));
      normalize(l).properties.forEach(p => { if (!ids.has(p.id)) s.properties.push(p); });
    }
    return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  }

  function schedulePush(now) { if (!remote) return; clearTimeout(timer); timer = setTimeout(push, now ? 0 : 700); say('☁ Синхронизация…'); }
  async function push() {
    timer = null;
    if (busy) { again = true; return; }
    busy = true;
    try {
      const h = read();
      const ch = await offload(h);
      if (ch) _store(h);
      const r = await api('PUT', { data: h });
      updated = r.updated; localStorage.removeItem(DIRTY);
      say('☁ Сохранено в облаке · ' + new Date().toLocaleTimeString('ru-RU'));
      if (ch) render();
    } catch (e) { say(e.code === 401 ? '☁ Неверный пароль' : '☁ Ошибка синхронизации — данные пока только на этом устройстве'); }
    finally { busy = false; if (again) { again = false; schedulePush(); } }
  }

  store = function (d) { const ok = _store(d); if (ok) { localStorage.setItem(DIRTY, '1'); schedulePush(); } return ok; };

  mediaList = async pid => {
    const local = await _list(pid).catch(() => []);
    if (!remote) return local;
    const it = findItem(read().map(normalize), pid);
    return [...((it && it.media) || []).map(m => ({ ...m })), ...local];
  };
  mediaPut = async rec => {
    if (!remote) return _put(rec);
    const url = await uploadBlob(rec.blob, rec.name);
    const h = read().map(normalize), it = findItem(h, rec.propId);
    if (!it) throw Error('no item');
    it.media = [...(it.media || []), { id: rec.id, type: rec.type, name: rec.name, added: rec.added, url }];
    store(h);
  };
  mediaDel = async id => {
    if (remote) {
      const h = read().map(normalize);
      for (const r of h) for (const it of r.properties) {
        const m = (it.media || []).find(x => x.id === id);
        if (m) { it.media = it.media.filter(x => x.id !== id); store(h); api('DELETE', { url: m.url }).catch(() => {}); return; }
      }
    }
    return _del(id);
  };

  async function migrateLocalMedia() {
    let all = []; try { all = await _all(); } catch { return; }
    if (!all.length) return;
    const h = read().map(normalize); let n = 0;
    for (const m of all) {
      const it = findItem(h, m.propId); if (!it) continue;
      try {
        const url = await uploadBlob(m.blob, m.name);
        it.media = [...(it.media || []), { id: m.id, type: m.type, name: m.name, added: m.added, url }];
        await _del(m.id); n++;
      } catch { /* keep local copy, retry next load */ }
    }
    if (n) { store(h); render(); }
  }

  async function init() {
    if (!pw()) { const v = prompt('Пароль облака (APP_PASSWORD), чтобы история была на всех устройствах. Отмена — локальный режим:'); if (!v) { say('☁ Локальный режим (без пароля)'); return; } localStorage.setItem(PWK, v.trim()); }
    let srv;
    try { srv = await api('GET'); }
    catch (e) {
      if (e.code === 401) { localStorage.removeItem(PWK); say('☁ Неверный пароль — обновите страницу'); }
      else say(e.code === 404 || e.code === 500 ? '☁ Облако не настроено — данные только в этом браузере' : '☁ Нет связи с облаком');
      return;
    }
    remote = true; updated = srv.updated || 0;
    const dirty = localStorage.getItem(DIRTY) === '1';
    if (!srv.updated) _store(read());
    else _store(dirty ? merge(srv.data || [], read()) : (srv.data || []));
    render();
    await migrateLocalMedia();
    if (dirty || !srv.updated) schedulePush(true); else say('☁ Загружено из облака');
  }

  async function pull() {
    if (!remote || busy || timer) return;
    try { const s = await api('GET'); if ((s.updated || 0) > updated) { updated = s.updated; _store(s.data || []); render(); say('☁ Обновлено из облака'); } } catch { /* ignore */ }
  }
  window.addEventListener('focus', pull);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(); });
  const clr = document.querySelector('#clear');
  if (clr) clr.addEventListener('click', () => setTimeout(() => { if (!read().length) { localStorage.setItem(DIRTY, '1'); schedulePush(true); } }, 50));
  init();
})();
