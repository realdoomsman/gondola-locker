// every content grid on the site. a container declares what it shows:
//   data-gallery="assets/comics/index.json"  the list (see copy-assets.py)
//   data-kind="image|comic|sticker|reply|gif|video"
//   data-order="reverse"        newest first (memes)
//   data-tag="pfp"              only items with this tag (kit pack)
//   data-hide="#section-id"     hide that section when the list is empty; otherwise show data-empty text.
(() => {
  const safe = (file) => typeof file === 'string' && /^[\w./-]+$/.test(file) && !file.split('/').includes('..');
  const isVideo = (file) => /\.(mp4|webm)$/i.test(file);

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  };
  const save = (href, name, label = 'save') => {
    const link = el('a', 'btn', label);
    link.href = href;
    link.download = name;
    return link;
  };
  const image = (src, alt, lazy = true) => {
    const img = el('img');
    img.src = src;
    img.alt = alt || '';
    if (lazy) img.loading = 'lazy';
    img.decoding = 'async';
    return img;
  };
  // looping clips only load and play while on screen; the trailer loads metadata and waits for a tap.
  const looper = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) {
        if (!target.src) target.src = target.dataset.src;
        target.play().catch(() => {});
      } else {
        target.pause();
      }
    });
  }, { rootMargin: '200px' }) : null;
  const video = (src, poster, controls) => {
    const node = el('video');
    node.muted = !controls;
    node.loop = !controls;
    node.controls = !!controls;
    node.playsInline = true;
    node.preload = controls ? 'metadata' : 'none';
    if (poster) node.poster = poster;
    if (controls || !looper) {
      node.src = src;
      node.autoplay = !controls;
    } else {
      node.dataset.src = src;
      looper.observe(node);
    }
    return node;
  };

  const cards = {
    image(item, base) {
      const src = base + item.file;
      const figure = el('figure', 'card');
      const thumb = el('a', 'card-thumb');
      thumb.href = src;
      thumb.target = '_blank';
      thumb.rel = 'noopener';
      thumb.append(image(src, item.alt || item.caption || item.title || 'gondola.'));
      figure.append(thumb);
      const text = item.caption || item.title;
      if (text) figure.append(el('figcaption', null, text));
      if (item.use) figure.append(el('span', 'meta', item.use));
      figure.append(save(src, `gondola-${item.file.split('/').pop()}`));
      return figure;
    },
    reply(item, base) { return cards.image(item, base); },
    sticker(item, base) {
      const figure = cards.image({ ...item, caption: item.title }, base);
      figure.querySelector('.card-thumb').classList.add('checker');
      if (safe(item.webp)) figure.append(save(base + item.webp, `gondola-${item.webp.split('/').pop()}`, 'webp'));
      return figure;
    },
    comic(item, base) {
      const src = base + item.file;
      const figure = el('figure', 'comic');
      if (item.title) figure.append(el('figcaption', null, item.title));
      const link = el('a');
      link.href = src;
      link.target = '_blank';
      link.rel = 'noopener';
      link.append(image(src, item.alt || item.title || 'a gondola comic.'));
      figure.append(link, save(src, `gondola-${item.file.split('/').pop()}`));
      return figure;
    },
    gif(item, base) {
      // the .gif shows (lazy img, usually lighter than the mp4); a clip without a gif plays as a muted loop.
      const gif = [item.gif, item.file].find((f) => safe(f) && /\.gif$/i.test(f));
      const clip = [item.mp4, item.webm, item.file].find((f) => safe(f) && isVideo(f));
      const figure = el('figure', 'card');
      const thumb = el('div', 'card-thumb');
      const poster = safe(item.poster) ? base + item.poster : '';
      thumb.append(gif ? image(base + gif, item.alt || item.title || 'gondola, moving.') : video(base + clip, poster, false));
      figure.append(thumb);
      const text = item.caption || item.title;
      if (text) figure.append(el('figcaption', null, text));
      if (item.use) figure.append(el('span', 'meta', item.use));
      const row = el('span', 'card-saves');
      if (gif) row.append(save(base + gif, `gondola-${gif.split('/').pop()}`, 'gif'));
      if (clip) row.append(save(base + clip, `gondola-${clip.split('/').pop()}`, 'mp4'));
      figure.append(row);
      return figure;
    },
    video(item, base) {
      const main = [item.file, item.mp4, item.webm].find((f) => safe(f) && isVideo(f));
      const wide = safe(item.wide) && isVideo(item.wide) && matchMedia('(min-width: 720px)').matches;
      const file = wide ? item.wide : main;
      const figure = el('figure', 'film');
      figure.append(video(base + file, safe(item.poster) ? base + item.poster : '', true));
      if (item.title) figure.append(el('figcaption', null, item.title));
      figure.append(save(base + file, `gondola-${file.split('/').pop()}`, 'download'));
      return figure;
    }
  };

  const empty = (container) => {
    const hide = container.dataset.hide && document.querySelector(container.dataset.hide);
    if (hide) {
      hide.hidden = true;
      return;
    }
    const box = el('div', 'empty-memes');
    const img = image('assets/sprites/tiny.png', '', false);
    img.width = 71;
    img.height = 74;
    box.append(img, el('p', null, container.dataset.empty || 'nothing here yet. just watch.'));
    container.replaceChildren(box);
    container.classList.add('is-empty');
  };

  document.querySelectorAll('[data-gallery]').forEach(async (container) => {
    const path = container.dataset.gallery;
    const base = path.slice(0, path.lastIndexOf('/') + 1);
    const kind = cards[container.dataset.kind] ? container.dataset.kind : 'image';
    let items = await G.loadItems(path);
    if (container.dataset.tag) items = items.filter((item) => item.tag === container.dataset.tag);
    items = items.filter((item) => [item.file, item.mp4, item.webm, item.gif].some(safe));
    if (kind === 'video') items = items.filter((item) => [item.file, item.mp4, item.webm].some((f) => safe(f) && isVideo(f)));
    if (container.dataset.order === 'reverse') items.reverse();
    if (!items.length) return empty(container);
    container.replaceChildren(...items.map((item) => cards[kind](item, base)));
    const count = document.querySelector(`[data-count-for="${container.id}"]`);
    if (count) count.textContent = String(items.length);
  });
})();
