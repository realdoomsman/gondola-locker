// make a gondola. one 800x800 ms paint canvas: a background, things you drag around, a caption. save as png.
(() => {
  const SIZE = 800;
  const BACKGROUNDS = ['sky-grass', 'sunset', 'night-campfire', 'chart-red', 'chart-green', 'white'];
  const THINGS = [
    ['sprites/stand', 'standing'], ['sprites/walk', 'walking'], ['sprites/sit', 'sitting'],
    ['sprites/sit-front', 'sitting, front'], ['sprites/behind', 'from behind'], ['sprites/tiny', 'tiny, far away'],
    ['props/padlock', 'padlock'], ['props/phone-sell', 'phone with a sell button'], ['props/campfire', 'campfire'],
    ['props/chair', 'chair'], ['props/mug-table', 'mug on a table'], ['props/penny-farthing', 'penny-farthing'],
    ['props/toilet', 'toilet']
  ];

  const canvas = document.querySelector('[data-maker-canvas]');
  const ctx = canvas.getContext('2d');
  const images = new Map();
  const state = { background: 'sky-grass', items: [], selected: null, drag: null };
  const top = document.querySelector('[data-caption="top"]');
  const bottom = document.querySelector('[data-caption="bottom"]');
  const ink = document.querySelector('[data-ink]');
  const tools = document.querySelectorAll('[data-tool]');

  const load = (path) => {
    if (!images.has(path)) {
      const img = new Image();
      img.src = `assets/${path}.png`;
      images.set(path, new Promise((resolve) => {
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
      }));
    }
    return images.get(path);
  };

  function wrap(text, maxWidth) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    words.forEach((word) => {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    });
    if (line) lines.push(line);
    return lines;
  }

  function caption(text, atTop) {
    if (!text.trim()) return;
    const size = 56;
    ctx.font = `bold ${size}px "Comic Sans MS", "Comic Neue", "Chalkboard SE", arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = ink.value;
    const lines = wrap(text, SIZE - 60).slice(0, 4);
    const lineHeight = size * 1.12;
    const y0 = atTop ? 24 : SIZE - 24 - lines.length * lineHeight;
    lines.forEach((line, i) => ctx.fillText(line, SIZE / 2, y0 + i * lineHeight));
  }

  // loads what the scene needs, then paints it in one synchronous pass (no interleaved half-frames).
  async function draw(withSelection = true) {
    const bgPath = `scene/${state.background}`;
    const loaded = new Map(await Promise.all([bgPath, ...state.items.map((item) => item.path)]
      .map(async (path) => [path, await load(path)])));
    ctx.imageSmoothingEnabled = false;
    const bg = loaded.get(bgPath);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (bg) ctx.drawImage(bg, 0, 0, SIZE, SIZE);
    for (const item of state.items) {
      const img = loaded.get(item.path);
      if (!img) continue;
      const w = img.width * item.scale;
      const h = img.height * item.scale;
      ctx.save();
      ctx.translate(item.x, item.y);
      if (item.flip) ctx.scale(-1, 1);
      ctx.drawImage(img, -w / 2, -h / 2, w, h);
      ctx.restore();
      item.w = w;
      item.h = h;
    }
    caption(top.value, true);
    caption(bottom.value, false);
    if (withSelection && state.selected) {
      const s = state.selected;
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ff00ff';
      ctx.strokeRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h);
      ctx.restore();
    }
    tools.forEach((button) => { button.disabled = !state.selected; });
  }

  async function add(path, x = SIZE / 2, y = SIZE / 2, height = path.startsWith('props/') ? 220 : 360) {
    const img = await load(path);
    if (!img) return;
    const scale = Math.min(height / img.height, (SIZE * 0.8) / img.width);
    const item = { path, x, y, scale, flip: false, w: img.width * scale, h: img.height * scale };
    state.items.push(item);
    state.selected = item;
    draw();
  }

  function point(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: ((event.clientX - rect.left) / rect.width) * SIZE, y: ((event.clientY - rect.top) / rect.height) * SIZE };
  }

  function hit(p) {
    for (let i = state.items.length - 1; i >= 0; i -= 1) {
      const it = state.items[i];
      if (Math.abs(p.x - it.x) <= it.w / 2 && Math.abs(p.y - it.y) <= it.h / 2) return it;
    }
    return null;
  }

  function resize(item, factor) {
    item.scale = Math.max(0.03, Math.min(4, item.scale * factor));
  }

  // pointers: one finger drags, two fingers pinch the selected thing.
  const pointers = new Map();
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    const p = point(event);
    pointers.set(event.pointerId, p);
    if (pointers.size === 1) {
      state.selected = hit(p);
      state.drag = state.selected ? { dx: p.x - state.selected.x, dy: p.y - state.selected.y } : null;
    } else if (pointers.size === 2 && state.selected) {
      const [a, b] = [...pointers.values()];
      state.drag = { pinch: Math.hypot(a.x - b.x, a.y - b.y), scale: state.selected.scale };
    }
    draw();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId) || !state.selected || !state.drag) return;
    const p = point(event);
    pointers.set(event.pointerId, p);
    if (state.drag.pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      state.selected.scale = Math.max(0.03, Math.min(4, state.drag.scale * (Math.hypot(a.x - b.x, a.y - b.y) / state.drag.pinch)));
    } else if (!state.drag.pinch) {
      state.selected.x = p.x - state.drag.dx;
      state.selected.y = p.y - state.drag.dy;
    }
    draw();
  });
  const release = (event) => {
    pointers.delete(event.pointerId);
    if (!pointers.size) state.drag = null;
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (event) => {
    if (!state.selected) return;
    event.preventDefault();
    resize(state.selected, event.deltaY < 0 ? 1.08 : 1 / 1.08);
    draw();
  }, { passive: false });

  const pick = (row, label, src, onClick) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'pick';
    button.title = label;
    const img = document.createElement('img');
    img.src = src;
    img.alt = label;
    img.loading = 'lazy';
    button.append(img);
    button.addEventListener('click', () => onClick(button));
    row.append(button);
    return button;
  };

  const bgRow = document.querySelector('[data-backgrounds]');
  BACKGROUNDS.forEach((name) => {
    const button = pick(bgRow, name.replace('-', ' '), `assets/scene/${name}.png`, (b) => {
      state.background = name;
      bgRow.querySelectorAll('.pick').forEach((other) => other.setAttribute('aria-pressed', String(other === b)));
      draw();
    });
    button.setAttribute('aria-pressed', String(name === state.background));
  });
  const thingRow = document.querySelector('[data-things]');
  THINGS.forEach(([path, label]) => pick(thingRow, label, `assets/${path}.png`, () => add(path)));

  const actions = {
    bigger: (s) => resize(s, 1.15),
    smaller: (s) => resize(s, 1 / 1.15),
    flip: (s) => { s.flip = !s.flip; },
    front: (s) => { state.items.splice(state.items.indexOf(s), 1); state.items.push(s); },
    back: (s) => { state.items.splice(state.items.indexOf(s), 1); state.items.unshift(s); },
    remove: (s) => { state.items.splice(state.items.indexOf(s), 1); state.selected = null; }
  };
  tools.forEach((button) => button.addEventListener('click', () => {
    if (!state.selected) return;
    actions[button.dataset.tool](state.selected);
    draw();
  }));

  [top, bottom].forEach((input) => input.addEventListener('input', () => draw()));
  ink.addEventListener('change', () => draw());

  document.querySelector('[data-clear]').addEventListener('click', () => {
    state.items = [];
    state.selected = null;
    top.value = '';
    bottom.value = '';
    draw();
  });

  async function save() {
    await draw(false);
    canvas.toBlob((blob) => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'gondola.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
      draw();
    }, 'image/png');
  }

  // the captcha asks one question. ticking it is the answer; the picture saves a moment later.
  const captcha = document.querySelector('[data-captcha]');
  const human = captcha && captcha.querySelector('input[type="checkbox"]');
  const status = captcha && captcha.querySelector('[data-captcha-status]');
  document.querySelector('[data-save]').addEventListener('click', () => {
    if (!captcha || typeof captcha.showModal !== 'function') return save();
    human.checked = false;
    status.textContent = '';
    captcha.showModal();
  });
  human?.addEventListener('change', () => {
    if (!human.checked) return;
    status.textContent = 'verified. no hands.';
    setTimeout(() => {
      captcha.close();
      save();
    }, 650);
  });
  captcha?.querySelector('[data-captcha-cancel]')?.addEventListener('click', () => captcha.close());

  add('sprites/stand', SIZE / 2, 470, 470).then(() => {
    state.selected = null;
    bottom.value = 'no hands.';
    draw();
  });
})();
