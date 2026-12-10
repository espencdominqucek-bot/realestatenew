/* "Скопировать пост" button on each property card */
(() => {
  if (typeof read !== 'function' || typeof render !== 'function') return;
  function build(card) {
    const h = read().map(normalize), run = h[Number(card.dataset.run)];
    const item = run && run.properties.find(x => x.id === card.dataset.id);
    if (!item) return '';
    const val = sel => (card.querySelector(sel) || {}).value;
    const title = (val('[data-label]') || item.label || item.location || '').trim();
    const desc = (val('[data-description]') ?? val('[data-desc]') ?? item.description ?? '').trim();
    const photos = (item.photos || []).filter(p => /^https?:\/\//i.test(p));
    const media = (item.media || []).filter(m => m.url);
    const links = [...photos, ...media.map(m => m.url)];
    return [title && `🏠 ${title}`, item.location && item.location !== title ? `📍 ${item.location}` : '', desc, links.length ? 'Фото / видео:\n' + links.join('\n') : ''].filter(Boolean).join('\n\n');
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; }
    catch { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} t.remove(); return ok; }
  }
  function addButtons() {
    document.querySelectorAll('.property-card').forEach(card => {
      const bar = card.querySelector('.card-actions');
      if (!bar || bar.querySelector('[data-copy-post]')) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn'; b.dataset.copyPost = '1'; b.textContent = '📋 Скопировать пост';
      b.onclick = async () => {
        const text = build(card);
        if (!text) return;
        const ok = await copy(text);
        b.textContent = ok ? '✓ Скопировано' : 'Не удалось скопировать';
        setTimeout(() => { b.textContent = '📋 Скопировать пост'; }, 1800);
      };
      bar.prepend(b);
    });
  }
  const _render = render;
  render = function () { _render(); addButtons(); };
  addButtons();
})();
