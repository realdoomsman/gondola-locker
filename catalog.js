// catalog grids (memes, replies, comics, gifs, stickers, kit) with a click-to-open lightbox, plus the video post.
//   <div class="catalog" data-catalog="assets/memes/index.json" data-kind="image|comic|sticker|gif" ...>
//   data-tag="pfp"          only items with this tag
//   data-hide="#section"    hide that section when the list is empty (otherwise data-empty text shows)
//   <div data-video-post="assets/videos/index.json"> renders the first video as an OP post.
// lists come from copy-assets.py: items carry file, title/caption/alt/use, w/h/bytes and a webp thumb.
// #view=<list>/<file> in the url opens that picture.
(() => {
  const safe = (file) => typeof file === 'string' && /^[\w./-]+$/.test(file) && !file.split('/').includes('..');
  const isVideo = (file) => /\.(mp4|webm)$/i.test(file || '');
  const isGif = (file) => /\.gif$/i.test(file || '');
  const base = (path) => path.slice(0, path.lastIndexOf('/') + 1);
  const leaf = (file) => file.split('/').pop();
  const size = (bytes) => (window.Board ? window.Board.size(bytes) : '');
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  };
  const quoteMark = () => {
    const img = el('img', 'quote-mark');
    Object.assign(img, { src: 'assets/kit/empty-quote.png', alt: '” ”', width: 440, height: 150 });
    return img;
  };
  const text = (item) => item.caption || item.title || '';
  // the board speaks lowercase; alt text is written for screen readers, so it's trimmed and lowered here only
  const teaser = (item) => {
    const words = (item.use || item.alt || '').toLowerCase();
    return words.length > 96 ? `${words.slice(0, 94).trim()}…` : words;
  };
  // a caption that is only ” ” shows the drawn one
  const heading = (words) => {
    const bold = el('b');
    if (/^”\s?”$/.test(words.trim())) bold.append(quoteMark());
    else bold.textContent = words;
    return bold;
  };
  const download = (href, label) => {
    const link = el('a', 'btn', label);
    link.href = href;
    link.download = `gondola-${leaf(href)}`;
    return link;
  };

  // ---------------------------------------------------------------- lightbox
  const entries = []; // every item on the page, in order: {item, root, kind, key, card}
  let current = -1;
  const box = el('dialog', 'lightbox');
  box.setAttribute('aria-label', 'picture');
  const bar = el('div', 'lightbox-bar');
  const info = el('div', 'fileText');
  const close = el('button', null, 'close');
  close.type = 'button';
  bar.append(info, close);
  const stage = el('div', 'lightbox-stage');
  const words = el('div', 'lightbox-text');
  const actions = el('div', 'lightbox-actions');
  box.append(bar, stage, words, actions);
  document.body.append(box);

  function show(index) {
    const entry = entries[index];
    if (!entry) return;
    current = index;
    const { item, root, kind } = entry;
    const picture = kind === 'gif' ? [item.file, item.gif].find((f) => safe(f) && isGif(f)) || item.file : item.file;
    const href = root + picture;
    const name = el('a', null, leaf(picture));
    Object.assign(name, { href, target: '_blank', rel: 'noopener' });
    const dims = item.w && item.h ? `${item.w}x${item.h}` : '';
    info.replaceChildren('File: ', name, ` (${[size(item.bytes), dims].filter(Boolean).join(', ')})`);
    stage.className = `lightbox-stage${kind === 'sticker' || item.tag === 'sprite' || item.tag === 'prop' || item.tag === 'icon' ? ' checker' : ''}`;
    if (isVideo(picture)) {
      const video = el('video');
      Object.assign(video, { src: href, controls: true, playsInline: true, loop: true, muted: true, autoplay: true });
      stage.replaceChildren(video);
    } else {
      const img = el('img');
      Object.assign(img, { src: href, alt: item.alt || text(item) || 'gondola.' });
      if (item.w && item.h) { img.width = item.w; img.height = item.h; }
      if (/^(sprites|props|kit|scene)\//.test(item.file)) img.classList.add('pixel');
      stage.replaceChildren(img);
    }
    words.replaceChildren();
    if (text(item)) words.append(heading(text(item)));
    if (item.alt && item.alt !== text(item)) words.append(el('div', null, item.alt.toLowerCase()));
    if (item.use) words.append(el('div', 'use', `>${item.use.toLowerCase()}`));
    const buttons = [download(href, kind === 'gif' ? 'save gif' : 'save')];
    ['webp', 'mp4', 'webm', 'white'].forEach((key) => {
      if (safe(item[key])) buttons.push(download(root + item[key], key === 'white' ? 'white bg' : key));
    });
    const prev = el('button', null, '← prev');
    const next = el('button', null, 'next →');
    prev.type = next.type = 'button';
    prev.disabled = index === 0;
    next.disabled = index === entries.length - 1;
    prev.addEventListener('click', () => show(index - 1));
    next.addEventListener('click', () => show(index + 1));
    actions.replaceChildren(...buttons, el('span', 'spacer'), prev, next);
    history.replaceState(null, '', `#view=${encodeURIComponent(entry.key)}`);
    if (!box.open) box.showModal();
  }

  function hide() {
    if (box.open) box.close();
  }
  box.addEventListener('close', () => {
    stage.replaceChildren();
    current = -1;
    if (location.hash.startsWith('#view=')) history.replaceState(null, '', location.pathname + location.search);
  });
  close.addEventListener('click', hide);
  box.addEventListener('click', (event) => { if (event.target === box) hide(); });
  box.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' && current > 0) show(current - 1);
    if (event.key === 'ArrowRight' && current < entries.length - 1) show(current + 1);
  });

  // ---------------------------------------------------------------- catalog cards
  function card(entry, index) {
    const { item, root, kind } = entry;
    const thread = el('div', 'catalog-thread');
    thread.setAttribute('role', 'listitem');
    const thumb = el('button', `catalog-thumb${kind === 'sticker' || ['sprite', 'prop', 'icon'].includes(item.tag) ? ' checker' : ''}`);
    thumb.type = 'button';
    thumb.setAttribute('aria-label', `open ${text(item) || leaf(item.file)}`);
    const img = el('img');
    Object.assign(img, { src: root + (safe(item.thumb) ? item.thumb : item.file), alt: item.alt || text(item) || '', loading: 'lazy', decoding: 'async' });
    if (item.tw && item.th) { img.width = item.tw; img.height = item.th; }
    thumb.append(img);
    thumb.addEventListener('click', () => show(index));
    const meta = el('div', 'catalog-meta');
    meta.append('R: ', quoteMark(), ' / I: ', el('b', null, '1'));
    const teaserLine = el('div', 'catalog-teaser');
    if (text(item)) {
      const more = teaser(item);
      teaserLine.append(heading(text(item)), more ? `${/[.!?…]$/.test(text(item).trim()) ? '' : ':'} ${more}` : '');
    } else teaserLine.textContent = teaser(item);
    thread.append(thumb, meta, teaserLine);
    entry.card = thread;
    return thread;
  }

  function empty(container) {
    const hide = container.dataset.hide && document.querySelector(container.dataset.hide);
    if (hide) {
      hide.hidden = true;
      return;
    }
    const note = el('div', 'catalog-empty');
    const img = el('img');
    Object.assign(img, { src: 'assets/sprites/tiny.png', alt: '', width: 71, height: 74 });
    note.append(img, container.dataset.empty || 'nothing here yet. just watch.');
    container.replaceWith(note);
  }

  async function fill(container) {
    const path = container.dataset.catalog;
    const root = base(path);
    const kind = container.dataset.kind || 'image';
    let items = await G.loadItems(path);
    if (container.dataset.tag) items = items.filter((item) => item.tag === container.dataset.tag);
    items = items.filter((item) => safe(item.file));
    if (!items.length) return empty(container);
    container.setAttribute('role', 'list');
    return items.map((item) => ({ item, root, kind, key: `${root.replace(/^assets\//, '')}${item.file}`, container }));
  }

  async function video(container) {
    const path = container.dataset.videoPost;
    const root = base(path);
    const items = (await G.loadItems(path)).filter((item) => [item.file, item.wide].some((f) => safe(f) && isVideo(f)));
    const section = container.dataset.hide && document.querySelector(container.dataset.hide);
    if (!items.length) {
      if (section) section.hidden = true;
      return;
    }
    const item = items[0];
    const wide = safe(item.wide) && matchMedia('(min-width: 720px)').matches;
    const file = wide ? item.wide : item.file;
    const player = el('video');
    Object.assign(player, { src: root + file, controls: true, playsInline: true, preload: 'metadata' });
    player.style.width = '100%';
    player.style.maxWidth = '900px';
    player.style.display = 'block';
    player.style.background = '#000';
    if (safe(item.poster)) player.poster = root + item.poster;
    const fileText = el('div', 'fileText');
    const link = el('a', null, leaf(file));
    Object.assign(link, { href: root + file, target: '_blank', rel: 'noopener' });
    fileText.append('File: ', link);
    const actions = el('p', 'big-links');
    const saves = [[item.file, 'square'], [item.wide, 'wide']].filter(([f]) => safe(f));
    saves.forEach(([f, label]) => {
      const wrap = el('span', 'brackets');
      const a = el('a', null, `save the ${label} cut`);
      a.href = root + f;
      a.download = `gondola-${leaf(f)}`;
      wrap.append(a);
      actions.append(wrap);
    });
    container.replaceChildren(fileText, player, actions);
  }

  // ---------------------------------------------------------------- search / size / order
  function controls(lists) {
    const bar = document.querySelector('[data-catalog-controls]');
    if (!bar) return;
    const search = bar.querySelector('input[type="search"]');
    const order = bar.querySelector('[data-order]');
    const big = bar.querySelector('[data-size]');
    search?.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      lists.forEach(({ made }) => made.forEach((entry) => {
        const haystack = [text(entry.item), entry.item.alt, entry.item.use, (entry.item.tags || []).join(' ')].join(' ').toLowerCase();
        entry.card.hidden = Boolean(q) && !haystack.includes(q);
      }));
    });
    order?.addEventListener('change', () => lists.forEach(({ container, made }) => {
      const cards = [...made];
      if (order.value === 'random') cards.sort(() => Math.random() - 0.5);
      if (order.value === 'newest') cards.reverse();
      container.replaceChildren(...cards.map((entry) => entry.card));
    }));
    big?.addEventListener('change', () => lists.forEach(({ container }) => {
      container.classList.toggle('large', big.value === 'large' || container.dataset.size === 'large');
    }));
  }

  (async () => {
    document.querySelectorAll('[data-video-post]').forEach(video);
    const containers = [...document.querySelectorAll('[data-catalog]')];
    const filled = await Promise.all(containers.map(fill));
    const lists = [];
    filled.forEach((made, i) => {
      if (!made) return;
      const container = containers[i];
      const start = entries.length;
      entries.push(...made);
      container.replaceChildren(...made.map((entry, k) => card(entry, start + k)));
      if (container.dataset.size === 'large') container.classList.add('large');
      lists.push({ container, made });
    });
    controls(lists);
    const match = location.hash.match(/^#view=(.+)$/);
    if (match) {
      const key = decodeURIComponent(match[1]);
      const index = entries.findIndex((entry) => entry.key === key);
      if (index >= 0) show(index);
    }
  })();
})();
