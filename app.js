// shared: config, links, contract address box. every page loads config.js then this.
(() => {
  const cfg = window.GONDOLA || {};
  const params = new URLSearchParams(location.search);
  const base58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  const https = (value) => {
    const text = String(value || '').trim();
    try { return new URL(text).protocol === 'https:' ? text : ''; } catch { return ''; }
  };
  const ca = String(cfg.CA || '').trim();

  const G = window.G = {
    base58,
    // ?mock=… (fake keeper data, dev/) only works on a local preview, never on the live site.
    mock: ['localhost', '127.0.0.1'].includes(location.hostname) ? params.get('mock') || '' : '',
    CA: base58.test(ca) ? ca : '',
    KEEPER_URL: https(cfg.KEEPER_URL).replace(/\/+$/, ''),
    X_URL: https(cfg.X_URL),
    TG_STICKERS_URL: https(cfg.TG_STICKERS_URL),
    PUMP_URL: '',
    applyCA,
    applyLinks,
    loadItems
  };

  // content lists written by copy-assets.py: {"items":[...]}, {"memes":[...]} or a bare array. never throws.
  async function loadItems(path) {
    try {
      const response = await fetch(path, { cache: 'no-cache' });
      if (!response.ok) return [];
      const data = await response.json();
      const list = Array.isArray(data) ? data : (data && (data.items || data.memes)) || [];
      return list.filter((item) => item && typeof item === 'object');
    } catch {
      return [];
    }
  }

  function applyCA(value) {
    G.CA = base58.test(value || '') ? value : '';
    G.PUMP_URL = G.CA ? `https://pump.fun/coin/${G.CA}` : '';
    document.querySelectorAll('[data-ca]').forEach((el) => { el.textContent = G.CA || 'soon.'; });
    document.querySelectorAll('[data-ca-box]').forEach((el) => el.classList.toggle('is-soon', !G.CA));
    document.querySelectorAll('[data-copy-ca]').forEach((button) => { button.disabled = !G.CA; });
    applyLinks();
  }

  function applyLinks() {
    const links = { pump: G.PUMP_URL, x: G.X_URL, tg: G.TG_STICKERS_URL };
    document.querySelectorAll('[data-link]').forEach((el) => {
      const url = links[el.dataset.link];
      if (url) {
        el.href = url;
        el.removeAttribute('aria-disabled');
        el.classList.remove('is-soon');
        if (el.dataset.label) el.textContent = el.dataset.label;
      } else {
        el.removeAttribute('href');
        el.setAttribute('aria-disabled', 'true');
        el.classList.add('is-soon');
        if (el.dataset.soon) el.textContent = el.dataset.soon;
      }
    });
    document.querySelectorAll('[data-link-hide]').forEach((el) => { el.hidden = !links[el.dataset.linkHide]; });
  }

  document.querySelectorAll('[data-copy-ca]').forEach((button) => {
    button.addEventListener('click', async () => {
      if (!G.CA) return;
      try {
        await navigator.clipboard.writeText(G.CA);
      } catch {
        const range = document.createRange();
        const code = document.querySelector('[data-ca]');
        range.selectNodeContents(code);
        const selection = getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        document.execCommand('copy');
      }
      const label = button.dataset.label ||= button.textContent;
      button.textContent = 'copied.';
      setTimeout(() => { button.textContent = label; }, 1400);
    });
  });

  if (G.mock) {
    const note = document.createElement('p');
    note.className = 'mock-note';
    note.textContent = `mock data (?mock=${G.mock}). nothing here is real.`;
    document.body.prepend(note);
  }

  applyCA(G.CA);
})();
