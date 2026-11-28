// the board: banner, file info, expanding thumbs, >>quote links (hover preview, backlinks, highlight),
// the post form that never posts, thread stats, and gondola's occasional walk. every page loads this.
(() => {
  const BANNERS = 6;
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const two = (n) => String(n).padStart(2, '0');

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  };

  // 11/27/26(Fri)21:00:00, in utc
  function stamp(date) {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return '';
    return `${two(d.getUTCMonth() + 1)}/${two(d.getUTCDate())}/${two(d.getUTCFullYear() % 100)}(${DAYS[d.getUTCDay()]})`
      + `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
  }

  function size(bytes) {
    if (typeof bytes !== 'number') return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
  }

  // "(12 KB, 800x800)" for [data-fileinfo="assets/…"], from assets/files.json (written by copy-assets.py)
  const files = fetch('assets/files.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  async function fileInfo(root = document) {
    const map = await files;
    root.querySelectorAll('[data-fileinfo]').forEach((node) => {
      const info = map[node.dataset.fileinfo];
      if (info) node.textContent = `(${size(info.bytes)}, ${info.w}x${info.h})`;
    });
  }

  // one reply post, the same markup as the static ones
  function post({ no, name = 'Anonymous', trip, subject, time, source, icons = [], file, quotes = [], body = [], className = '' }) {
    const container = el('div', 'postContainer replyContainer');
    container.id = `pc${no}`;
    container.append(el('div', 'sideArrows', '>>'));
    const box = el('div', `post reply ${className}`.trim());
    box.id = `p${no}`;
    const info = el('div', 'postInfo');
    const check = el('input');
    check.type = 'checkbox';
    check.setAttribute('aria-label', `select post ${no}`);
    info.append(check);
    if (subject) info.append(el('span', 'subject', subject));
    const nameBlock = el('span', 'nameBlock');
    nameBlock.append(el('span', 'name', name));
    if (trip) nameBlock.append(' ', el('span', 'trip', trip));
    info.append(nameBlock);
    if (source) info.append(el('span', 'source', source));
    if (time) info.append(el('span', 'dateTime', time));
    info.append(postNum(no));
    icons.forEach(([src, label]) => {
      const icon = el('img', 'postIcon');
      Object.assign(icon, { src, alt: label, title: label, width: 16, height: 16 });
      info.append(icon);
    });
    info.append(el('span', 'backlinks'));
    box.append(info);
    if (file) box.append(fileBlock(file));
    const message = el('blockquote', 'postMessage');
    quotes.forEach((n) => message.append(quotelink(n), el('br')));
    body.forEach((part) => message.append(typeof part === 'string' ? document.createTextNode(part) : part));
    box.append(message);
    container.append(box);
    return container;
  }

  function postNum(no) {
    const wrap = el('span', 'postNum');
    const link = el('a', null, 'No.');
    link.href = `#p${no}`;
    link.title = 'link to this post';
    const reply = el('a', 'reply-to', String(no));
    reply.href = '#postform';
    reply.dataset.reply = no;
    reply.title = 'reply to this post';
    wrap.append(link, reply);
    return wrap;
  }

  function quotelink(no) {
    const link = el('a', 'quotelink', `>>${no}`);
    link.href = `#p${no}`;
    return link;
  }

  function fileBlock({ href, name, thumb, w, h, alt, info, pixel }) {
    const block = el('div', 'file');
    const text = el('div', 'fileText');
    const link = el('a', null, name);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    const detail = el('span', null, info ? ` ${info}` : '');
    if (!info) detail.dataset.fileinfo = href;
    text.append('File: ', link, ' ', detail);
    const anchor = el('a', `fileThumb${pixel ? ' pixel' : ''}`);
    anchor.href = href;
    anchor.dataset.expand = '';
    const img = el('img');
    Object.assign(img, { src: thumb || href, alt: alt || '', loading: 'lazy', decoding: 'async' });
    if (w && h) { img.width = w; img.height = h; }
    anchor.append(img);
    block.append(text, anchor);
    if (!info) fileInfo(block);
    return block;
  }

  // >>backlinks, "(OP)" marks and the thread counter. rerun after posts are added.
  function refresh() {
    document.querySelectorAll('.backlinks').forEach((node) => node.replaceChildren());
    const op = document.querySelector('.post.op');
    document.querySelectorAll('.post').forEach((from) => {
      const fromNo = from.id.slice(1);
      from.querySelectorAll('.postMessage a.quotelink[href^="#p"]').forEach((link) => {
        const target = document.getElementById(link.getAttribute('href').slice(1));
        if (!target) {
          link.classList.add('deadlink');
          return;
        }
        if (op && target === op && !link.dataset.op) {
          link.dataset.op = '1';
          link.textContent += ' (OP)';
        }
        const back = target.querySelector('.backlinks');
        if (back && fromNo && !back.querySelector(`a[href="#p${fromNo}"]`)) back.append(quotelink(fromNo));
      });
    });
    const shown = (node) => !node.closest('[hidden]');
    const replies = [...document.querySelectorAll('.thread .post.reply')].filter(shown).length;
    const images = [...document.querySelectorAll('.thread .post .file')].filter(shown).length;
    document.querySelectorAll('[data-thread-stats]').forEach((node) => {
      node.textContent = `${replies} ${replies === 1 ? 'reply' : 'replies'} / ${images} ${images === 1 ? 'image' : 'images'}`;
    });
  }

  function highlight(target) {
    document.querySelectorAll('.post.highlight').forEach((p) => p.classList.remove('highlight'));
    target.classList.add('highlight');
  }

  // clicks: expand thumbs, follow quotes, reply to a number, toggle the form
  document.addEventListener('click', (event) => {
    const thumb = event.target.closest('.fileThumb[data-expand]');
    if (thumb && !event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) {
      event.preventDefault();
      // a small thumb (webp, a gif's still) swaps to the real file while expanded, and back after
      const open = thumb.closest('.file').classList.toggle('expanded');
      const img = thumb.querySelector('img');
      if (img && img.dataset.thumb === undefined && open && img.getAttribute('src') !== thumb.getAttribute('href')) {
        img.dataset.thumb = img.getAttribute('src');
        img.src = thumb.getAttribute('href');
      } else if (img && img.dataset.thumb !== undefined && !open) {
        img.src = img.dataset.thumb;
        delete img.dataset.thumb;
      }
      return;
    }
    const quote = event.target.closest('a.quotelink[href^="#p"]');
    if (quote) {
      const target = document.getElementById(quote.getAttribute('href').slice(1));
      if (!target) return;
      event.preventDefault();
      hidePreview();
      highlight(target);
      target.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' });
      history.replaceState(null, '', `#${target.id}`);
      return;
    }
    const reply = event.target.closest('a.reply-to');
    if (reply) {
      const text = document.querySelector('[data-postform] textarea');
      if (!text) return;
      event.preventDefault();
      openForm();
      text.value += `${text.value && !text.value.endsWith('\n') ? '\n' : ''}>>${reply.dataset.reply}\n`;
      text.focus();
      return;
    }
    if (event.target.closest('[data-postform-toggle]')) {
      event.preventDefault();
      const form = document.querySelector('[data-postform]');
      if (form && form.hidden) openForm();
      else if (form) form.hidden = true;
    }
  });

  function openForm() {
    const form = document.querySelector('[data-postform]');
    if (!form) return;
    form.hidden = false;
    form.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'center' });
  }

  const REFUSALS = [
    'error: gondola has no hands. nothing was posted.',
    'post rejected. he watched it instead.',
    'nothing was posted. no hands.',
    'error: you have hands. this board is for those without.',
  ];
  document.querySelectorAll('[data-postform]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const out = document.querySelector('[data-post-error]');
      if (!out) return;
      out.hidden = false;
      out.textContent = REFUSALS[Math.floor(Math.random() * REFUSALS.length)];
    });
  });

  // hover a >>quote: show the post it points at
  let preview = null;
  function hidePreview() {
    if (preview) preview.remove();
    preview = null;
  }
  document.addEventListener('mouseover', (event) => {
    if (!fine.matches) return;
    const quote = event.target.closest && event.target.closest('a.quotelink[href^="#p"]');
    if (!quote) return;
    const target = document.getElementById(quote.getAttribute('href').slice(1));
    if (!target) return;
    hidePreview();
    preview = el('div', 'quote-preview');
    const copy = target.cloneNode(true);
    copy.removeAttribute('id');
    copy.classList.remove('highlight');
    copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    preview.append(copy);
    document.body.append(preview);
    const rect = quote.getBoundingClientRect();
    const width = preview.offsetWidth;
    const left = Math.min(window.scrollX + rect.right + 8, window.scrollX + document.documentElement.clientWidth - width - 8);
    const above = rect.top > preview.offsetHeight + 16;
    preview.style.left = `${Math.max(window.scrollX + 8, left)}px`;
    preview.style.top = `${window.scrollY + (above ? rect.top - preview.offsetHeight - 6 : rect.bottom + 6)}px`;
  });
  document.addEventListener('mouseout', (event) => {
    if (event.target.closest && event.target.closest('a.quotelink')) hidePreview();
  });

  // the banner, picked at random like every board
  const banner = document.querySelector('[data-banner]');
  if (banner) banner.src = `assets/board/banners/${two(1 + Math.floor(Math.random() * BANNERS))}.png`;

  // [update] asks the page to reload its data (locks.js listens)
  document.querySelectorAll('[data-update]').forEach((button) => {
    button.addEventListener('click', () => document.dispatchEvent(new CustomEvent('board:update')));
  });

  // now and then, gondola walks across the bottom of the screen. never with reduced motion.
  function walk() {
    if (calm.matches || document.hidden || document.querySelector('.walker')) return;
    const walker = el('div', 'walker');
    walker.setAttribute('aria-hidden', 'true');
    walker.style.setProperty('--walk', `${38 + Math.round(Math.random() * 16)}s`);
    walker.addEventListener('animationend', (event) => {
      if (event.animationName === 'walk-across') walker.remove();
    });
    document.body.append(walker);
  }
  function schedule(first) {
    const wait = first ? 9000 + Math.random() * 14000 : 70000 + Math.random() * 80000;
    setTimeout(() => { walk(); schedule(false); }, wait);
  }
  schedule(true);

  const hash = location.hash && document.getElementById(location.hash.slice(1));
  if (hash && hash.classList.contains('post')) highlight(hash);

  window.Board = { post, stamp, size, refresh, fileInfo, quotelink };
  fileInfo();
  refresh();
})();
