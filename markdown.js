// renders a markdown file into a container, replacing its fallback content only when the file loads.
//   <div data-md="assets/article/article.md">fallback</div>
//   data-md-only="the words|the rituals|rules"   keep only these "## " sections (case-insensitive)
//   data-md-drop-title                           drop the leading "# " title (the page has its own h1)
//   data-md-title                                use the first "# " heading as the document title
// small and strict: everything is escaped first; links/images allow https, relative paths and #anchors.
(() => {
  const escape = (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slug = (text) => text.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');

  function url(raw, base) {
    const value = raw.trim().replace(/&amp;/g, '&');
    if (/^https:\/\//i.test(value) || value.startsWith('#')) return value;
    if (/^[a-z][\w+.-]*:/i.test(value) || value.startsWith('//')) return '';
    return base + value.replace(/^\.\//, '');
  }

  // tags made here (code, images, link openers) are parked as tokens so later passes (bold, italics, the drawn
  // ” ”) never rewrite their attributes; alt text with ” ” stays text.
  function inline(text, base) {
    const kept = [];
    const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
    let html = escape(text).replace(/`([^`]+)`/g, (_, code) => keep(`<code>${code}</code>`));
    html = html.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (_, alt, src) => {
      const href = url(src, base);
      return href ? keep(`<img src="${href}" alt="${alt}" loading="lazy">`) : '';
    });
    html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
      const target = url(href, '');
      if (!target) return label;
      const external = /^https:/i.test(target) ? ' target="_blank" rel="noopener"' : '';
      return `${keep(`<a href="${target}"${external}>`)}${label}</a>`;
    });
    html = html.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^\w*])[*_]([^*_]+)[*_](?=[^\w*]|$)/g, '$1<i>$2</i>');
    html = html.replace(/”\s?”/g, '<img class="quote-mark" src="assets/kit/empty-quote.png" width="440" height="150" alt="” ”">');
    return html.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[i]);
  }

  function cells(row) {
    return row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
  }

  function render(markdown, base) {
    const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i += 1; continue; }
      if (line.startsWith('```')) {
        const code = [];
        i += 1;
        while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]);
        i += 1;
        out.push(`<pre><code>${escape(code.join('\n'))}</code></pre>`);
        continue;
      }
      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) {
        const level = heading[1].length;
        const text = inline(heading[2].replace(/#+\s*$/, ''), base);
        out.push(`<h${level} id="${slug(text)}">${text}</h${level}>`);
        i += 1;
        continue;
      }
      if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push('<hr>'); i += 1; continue; }
      if (line.trim().startsWith('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        const head = cells(line);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
        out.push(`<div class="md-table"><table><thead><tr>${head.map((c) => `<th>${inline(c, base)}</th>`).join('')}</tr></thead><tbody>${
          rows.map((r) => `<tr>${r.map((c, k) => `<td data-label="${escape(head[k] || '')}">${inline(c, base)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
        continue;
      }
      if (line.startsWith('>')) {
        const quote = [];
        while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^>\s?/, ''));
        out.push(`<blockquote>${render(quote.join('\n'), base)}</blockquote>`);
        continue;
      }
      const bullet = /^\s*([-*+]|\d+[.)])\s+/;
      if (bullet.test(line)) {
        const ordered = /^\s*\d/.test(line);
        const items = [];
        while (i < lines.length && (bullet.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
          if (bullet.test(lines[i])) items.push(lines[i].replace(bullet, ''));
          else items[items.length - 1] += ` ${lines[i].trim()}`;
          i += 1;
        }
        const tag = ordered ? 'ol' : 'ul';
        out.push(`<${tag}>${items.map((item) => `<li>${inline(item, base)}</li>`).join('')}</${tag}>`);
        continue;
      }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|>|\s*([-*+]|\d+[.)])\s|\|)/.test(lines[i])) para.push(lines[i++]);
      if (!para.length) para.push(lines[i++]);
      out.push(`<p>${para.map((p) => inline(p, base)).join('<br>')}</p>`);
    }
    return out.join('\n');
  }

  function sections(markdown, keep) {
    const wanted = keep.split('|').map((s) => s.trim().toLowerCase());
    const parts = markdown.replace(/\r\n?/g, '\n').split(/^(?=## )/m);
    return parts.filter((part) => {
      const title = (part.match(/^## (.*)$/m) || [])[1];
      return title && wanted.includes(title.trim().toLowerCase());
    }).join('\n');
  }

  // picture sizes from copy-assets.py, so lazy images keep their space before they load
  const sizes = fetch('assets/files.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));

  document.querySelectorAll('[data-md]').forEach(async (box) => {
    const path = box.dataset.md;
    try {
      const response = await fetch(path, { cache: 'no-cache' });
      if (!response.ok) return;
      let markdown = await response.text();
      if (box.dataset.mdOnly) markdown = sections(markdown, box.dataset.mdOnly);
      if ('mdDropTitle' in box.dataset) markdown = markdown.replace(/^\s*# .*\n/, '');
      if (!markdown.trim()) return;
      const known = await sizes;
      box.innerHTML = render(markdown, path.slice(0, path.lastIndexOf('/') + 1));
      box.querySelectorAll('img:not([width])').forEach((img) => {
        const size = known[img.getAttribute('src')];
        if (size) Object.assign(img, { width: size.w, height: size.h });
      });
      box.classList.add('md-loaded');
      const h1 = box.querySelector('h1');
      if (h1 && 'mdTitle' in box.dataset) document.title = `/gondola/ - ${h1.textContent}`;
    } catch {
      // keep the fallback
    }
  });
})();
