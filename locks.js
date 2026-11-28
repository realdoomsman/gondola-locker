// the "no hands" section: reads the keeper's GET /log and lists every streamflow lock.
// ?mock=1 reads dev/mock-log.json, ?mock=no_mint reads dev/mock-log-no_mint.json, ?mock=offline fails on purpose (localhost only, see app.js).
(() => {
  const G = window.G;
  const SUPPLY = 1e9;
  const STREAMFLOW = 'https://app.streamflow.finance/contract/solana/';
  let cluster = 'mainnet';
  const REFRESH_MS = 60_000;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);
  let loaded = false;

  const source = () => {
    if (G.mock) {
      const name = G.mock === '1' ? 'mock-log' : `mock-log-${G.mock.replace(/[^a-z_-]/gi, '')}`;
      return `dev/${name}.json`;
    }
    return G.KEEPER_URL ? `${G.KEEPER_URL}/log` : '';
  };

  const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
  const tokens = (value) => {
    const n = num(value);
    if (n === null) return '?';
    return n.toLocaleString('en-US', { maximumFractionDigits: n >= 1000 ? 0 : 2 });
  };
  const sol = (value) => {
    const n = num(value);
    return n === null ? '?' : n.toLocaleString('en-US', { maximumFractionDigits: 3 });
  };
  const pct = (value) => {
    if (value === 0) return '0%';
    const digits = value < 0.01 ? 4 : value < 1 ? 3 : 2;
    return `${value.toLocaleString('en-US', { maximumFractionDigits: digits })}%`;
  };
  const day = (seconds) => {
    const n = num(seconds);
    if (n === null) return '?';
    return new Date(n * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).toLowerCase();
  };
  const moment = (seconds) => {
    const n = num(seconds);
    if (n === null) return '?';
    return `${day(n)}, ${new Date(n * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} utc`;
  };
  const ago = (seconds) => {
    const n = num(seconds);
    if (n === null) return '';
    const s = Math.max(0, Math.round(Date.now() / 1000 - n));
    if (s < 90) return 'just now';
    if (s < 5400) return `${Math.round(s / 60)} min ago`;
    if (s < 172800) return `${Math.round(s / 3600)} h ago`;
    return `${Math.round(s / 86400)} days ago`;
  };
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const short = (address) => `${address.slice(0, 4)}…${address.slice(-4)}`;
  const lockUrl = (lock) => {
    const match = String(lock.url || '').match(/^https:\/\/app\.streamflow\.finance\/contract\/solana\/(mainnet|devnet)\/([1-9A-HJ-NP-Za-km-z]{32,44})$/);
    if (match) return match[0];
    return G.base58.test(lock.id || '') ? `${STREAMFLOW}${cluster}/${lock.id}` : '';
  };
  const safeHttps = (url) => {
    try { return new URL(url).protocol === 'https:' ? url : ''; } catch { return ''; }
  };

  function setStat(name, value) {
    $$(`[data-stat="${name}"]`).forEach((node) => { node.textContent = value; });
  }

  function note(text) {
    $('[data-keeper-note]').textContent = text;
  }

  function soon(message) {
    ['locks', 'locked', 'pct', 'pending'].forEach((name) => setStat(name, 'soon'));
    setStat('pending-label', 'next lock');
    setStat('cult-count', 'soon');
    note(message);
    ['[data-dev-locks]', '[data-bot-locks]'].forEach((sel) => $(sel).replaceChildren(el('p', 'empty', 'soon.')));
    $('[data-wallets]').hidden = true;
    $('[data-recent]').hidden = true;
    $('[data-other]').hidden = true;
  }

  function lockItem(lock, label) {
    const url = lockUrl(lock);
    const item = el(url ? 'a' : 'div', 'lock');
    if (url) {
      item.href = url;
      item.target = '_blank';
      item.rel = 'noopener';
    }
    const icon = el('img', 'lock-icon');
    icon.src = 'assets/props/padlock.png';
    icon.alt = '';
    icon.width = 215;
    icon.height = 270;
    icon.loading = 'lazy';
    const body = el('span', 'lock-body');
    const head = el('span', 'lock-head');
    head.append(el('span', 'lock-no', label), el('span', 'lock-amount', `${tokens(lock.amount)} $gondola`));
    body.append(head, el('span', 'lock-dates', `locked ${day(lock.createdAt)} · unlocks ${day(lock.unlockAt)}`));
    if (num(lock.withdrawn) > 0) body.append(el('span', 'lock-dates', `withdrawn so far: ${tokens(lock.withdrawn)}`));
    const emptied = lock.closed || (num(lock.withdrawn) ?? 0) >= (num(lock.amount) ?? Infinity);
    if (!emptied && G.base58.test(lock.recipient || '')) {
      body.append(el('span', 'lock-dates', lock.recipient === lock.sender
        ? `after unlock: back to the ${lock.source === 'dev' ? 'dev' : 'bot'} wallet (${short(lock.recipient)})`
        : `recipient: ${short(lock.recipient)}`));
    }
    const badges = el('span', 'badges');
    badges.append(lock.cancelable === false ? el('span', 'badge', "can't be canceled") : el('span', 'badge badge-warn', 'cancelable'));
    badges.append(lock.transferable === false ? el('span', 'badge', "can't be transferred") : el('span', 'badge badge-warn', 'transferable'));
    if (lock.canceledAt) badges.append(el('span', 'badge badge-warn', 'canceled'));
    else if (lock.closed) badges.append(el('span', 'badge badge-warn', 'closed'));
    if (lock.canTopup) badges.append(el('span', 'badge badge-warn', 'can be topped up'));
    body.append(badges);
    if (url) body.append(el('span', 'lock-go', 'open on streamflow ↗'));
    item.append(icon, body);
    return item;
  }

  function renderLocks(log) {
    const locks = Array.isArray(log.locks) ? log.locks.filter((lock) => lock && typeof lock === 'object') : [];
    const dev = locks.filter((lock) => lock.source === 'dev');
    const bot = locks.filter((lock) => lock.source !== 'dev');
    // one numbering for every lock, oldest first, so the dev lock is bag #1 (matches the receipts and the art).
    const all = [...locks].sort((a, b) => (num(a.createdAt) ?? 0) - (num(b.createdAt) ?? 0));
    const no = (lock) => `bag #${all.indexOf(lock) + 1}`;
    const devBox = $('[data-dev-locks]');
    const botBox = $('[data-bot-locks]');
    devBox.replaceChildren(...(dev.length
      ? dev.map((lock) => lockItem(lock, `${no(lock)} · the dev bag`))
      : [el('p', 'empty', 'the dev lock isn\'t listed yet.')]));
    botBox.replaceChildren(...(bot.length
      ? [...bot].sort((a, b) => (num(b.createdAt) ?? 0) - (num(a.createdAt) ?? 0)).map((lock) => lockItem(lock, no(lock)))
      : [el('p', 'empty', 'no bags yet. the first one gets locked after the first buy.')]));
    // streams the keeper left out of every number (closed, cancelable, transferable or top-up). normally none.
    const others = Array.isArray(log.other_streams) ? log.other_streams.filter((s) => s && typeof s === 'object') : [];
    $('[data-other]').hidden = !others.length;
    $('[data-other-locks]').replaceChildren(...others.map((s) => lockItem(s,
      `not counted${Array.isArray(s.excluded) && s.excluded.length ? ` (${s.excluded.map((r) => (r === 'topup' ? 'top-up' : String(r))).join(', ')})` : ''}`)));
  }

  function renderWallets(log) {
    const box = $('[data-wallets]');
    const parts = [];
    [['bot wallet', log.wallet], ['dev wallet', log.dev_wallet]].forEach(([name, address]) => {
      if (!G.base58.test(address || '')) return;
      const link = el('a', null, short(address));
      link.href = `https://solscan.io/account/${address}${cluster === 'devnet' ? '?cluster=devnet' : ''}`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.title = address;
      parts.push(document.createTextNode(`${parts.length ? ' · ' : ''}${name}: `), link);
    });
    box.replaceChildren(...parts);
    box.hidden = !parts.length;
  }

  function renderRecent(log) {
    const buys = Array.isArray(log.recent_buys) ? log.recent_buys.slice(0, 10) : [];
    const list = $('[data-recent-list]');
    list.replaceChildren(...buys.map((buy) => {
      const li = el('li');
      const text = `${moment(buy.timestamp)}: ${sol(buy.sol)} sol → ${tokens(buy.gondola)} $gondola${buy.venue ? ` (${buy.venue})` : ''}`;
      const url = safeHttps(buy.url);
      if (url) {
        const link = el('a', null, text);
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener';
        li.append(link);
      } else {
        li.textContent = text;
      }
      return li;
    }));
    $('[data-recent]').hidden = !buys.length;
  }

  function renderPending(log) {
    const next = log.next_lock;
    const pending = num(next && next.pendingGondola) ?? num(log.totals && log.totals.gondolaPending);
    if (pending === null) {
      setStat('pending', 'none');
      setStat('pending-label', 'waiting for the next lock');
      return;
    }
    setStat('pending', tokens(pending));
    const parts = ['bought, not locked yet. in the bot wallet until the next lock'];
    if (next && num(next.pendingSolValue) !== null && num(next.minSolValue) !== null) {
      parts.push(`≈ ${sol(next.pendingSolValue)} of ${sol(next.minSolValue)} sol`);
    }
    if (next && num(next.dueAt) !== null && pending > 0) {
      parts.push(next.dueAt * 1000 > Date.now()
        ? `or after ${moment(next.dueAt)} if worth ${sol(next.afterWaitSolValue)}+ sol`
        : `waited ${next.waitHours} h, locks once worth ${sol(next.afterWaitSolValue)}+ sol`);
    }
    setStat('pending-label', parts.join(' · '));
  }

  function render(log) {
    cluster = log.cluster === 'devnet' ? 'devnet' : 'mainnet';
    if (G.mock && !G.CA && log.mint) G.applyCA(log.mint);
    if (!G.mock && G.CA && log.mint && log.mint !== G.CA) {
      soon('the bot is set to a different coin than this page. soon.');
      return;
    }
    if (log.state === 'no_mint' || !log.mint) {
      soon('no coin yet. just watch.');
      return;
    }
    if ((log.locks_error || log.locks_read_at === null) && !(Array.isArray(log.locks) && log.locks.length)) {
      // the keeper couldn't (or hasn't yet) read streamflow: an empty list here is not "0 locks".
      if (loaded) note("couldn't read the locks this time. these numbers are from the last read.");
      else soon("couldn't read the locks from the chain right now. soon.");
      return;
    }
    // counters come from the keeper's totals.*, which count only the streams in `locks` (never other_streams).
    const totals = log.totals || {};
    const locks = Array.isArray(log.locks) ? log.locks : [];
    const count = num(totals.locks) ?? locks.length;
    const locked = num(totals.gondolaLocked) ?? locks.reduce((sum, lock) => sum + (num(lock.amount) ?? 0), 0);
    const supply = num(log.supply) > 0 ? log.supply : SUPPLY;
    setStat('locks', count.toLocaleString('en-US'));
    setStat('cult-count', count.toLocaleString('en-US'));
    setStat('locked', tokens(locked));
    setStat('pct', pct(num(totals.lockedPct) ?? (locked / supply) * 100));
    renderPending(log);
    renderLocks(log);
    renderWallets(log);
    renderRecent(log);
    const read = num(log.locks_read_at) ?? num(log.updated);
    note([
      cluster !== 'mainnet' ? `${cluster} test data.` : '',
      log.locks_error ? "couldn't read the locks this time. trying again." : '',
      read !== null ? `read from the chain ${ago(read)}.` : ''
    ].filter(Boolean).join(' '));
    loaded = true;
  }

  async function load() {
    const url = source();
    if (!url) {
      soon("the bot isn't running yet. soon.");
      return;
    }
    try {
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`keeper answered ${response.status}`);
      const log = await response.json();
      if (!log || typeof log !== 'object') throw new Error('bad log');
      render(log);
    } catch {
      if (loaded) note("the bot isn't answering right now. these numbers are from the last time it did.");
      else soon("the bot isn't answering right now. the locks are on streamflow either way. soon.");
    }
  }

  load();
  if (source()) {
    setInterval(() => { if (!document.hidden) load(); }, REFRESH_MS);
  }
})();
