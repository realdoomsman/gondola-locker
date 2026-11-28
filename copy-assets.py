"""Pull everything the site shows into site/assets. Rerun whenever brand/ or a content folder changes.

python copy-assets.py

- brand/paint -> assets/kit, sprites, props, scene (+ wide scenes, og.png, apple-touch-icon).
  Missing paint files fall back to brand/ref/gondola-original.png; a rerun swaps the real art in.
- content folders (memes, comics, replies, stickers, kit, gifs, videos) -> assets/<name>/ + assets/<name>/index.json
  ({"items": [...]}, manifest order; kit lands in assets/kit-pack). Uses <folder>/manifest.json or
  <folder>/<name>.json when present (bare array, or an object holding one list), copying every media file an
  item names; otherwise lists the folder's media files (videos: <x>-wide.mp4 pairs with <x>.mp4, posters are
  <x>.jpg/png or <x>-poster.jpg/png). Empty or missing folders give {"items": []}. Images dropped by hand into
  an assets folder (e.g. assets/memes/) are kept across reruns and listed after the pulled ones.
- article/article.md (+ its images) -> assets/article/; the public sections of x/cult-playbook.md (the words,
  the rituals, rules) -> assets/text/. assets/kit/empty-quote.png is drawn with brand/paint/make.py empty_quote.
- SITE_URL in config.js (when set): sitemap.xml, robots.txt Sitemap line, absolute og/twitter image urls.
"""
from pathlib import Path, PurePosixPath
from shutil import copy2, rmtree
from importlib.util import module_from_spec, spec_from_file_location
import json
import random
import re
from PIL import Image

SITE = Path(__file__).resolve().parent
ROOT = SITE.parent
PAINT = ROOT / 'brand' / 'paint'
REF = ROOT / 'brand' / 'ref' / 'gondola-original.png'
ASSETS = SITE / 'assets'

IMAGES = {'.png', '.jpg', '.jpeg', '.gif', '.webp'}
MOTION = {'.mp4', '.webm', '.gif'}
MEDIA = IMAGES | MOTION
SKIP = re.compile(r'^(contact[-_]sheet|manifest|sheet)', re.I)

KIT = ['pfp.png', 'pfp-blue.png', 'logo.png', 'banner-1500x500.png',
       'favicon-32.png', 'favicon-64.png', 'favicon.ico']
SPRITES = ['stand', 'walk', 'sit', 'sit-front', 'behind', 'tiny']
PROPS = ['padlock', 'phone-sell', 'campfire', 'chair', 'mug-table', 'penny-farthing', 'toilet']
BGS = ['sky-grass', 'sunset', 'night-campfire', 'chart-red', 'chart-green', 'white']
# content folder -> (assets folder, media types listed when there is no manifest)
CONTENT = {
    'memes': ('memes', IMAGES),
    'comics': ('comics', IMAGES),
    'replies': ('replies', IMAGES),
    'stickers': ('stickers', {'.png', '.webp'}),
    'kit': ('kit-pack', IMAGES),
    'gifs': ('gifs', MOTION),
    'videos': ('videos', {'.mp4', '.webm'}),
}
POSTERS = ('.png', '.jpg', '.jpeg', '.webp')


def place(source: Path, target: Path) -> str:
    target.parent.mkdir(parents=True, exist_ok=True)
    if source.exists():
        copy2(source, target)
        return 'paint'
    if target.suffix == '.png':
        Image.open(REF).save(target)
    else:
        Image.open(REF).convert('RGBA').resize((64, 64), Image.NEAREST).save(target)
    return 'placeholder'


def row_mode(image: Image.Image, y: int, xs: range) -> tuple:
    counts = {}
    for x in xs:
        pixel = image.getpixel((x, y))
        counts[pixel] = counts.get(pixel, 0) + 1
    return max(counts, key=counts.get)


def widen(name: str, width: int = 2000, stars: bool = False, mirror: bool = False, shift: int = 0) -> None:
    """Extend an 800x800 paint background sideways with each row's edge colour.
    shift moves the painting off centre (negative = left)."""
    source = PAINT / 'bg' / f'{name}.png'
    if not source.exists():
        return
    image = Image.open(source).convert('RGB')
    if mirror:
        image = image.transpose(Image.FLIP_LEFT_RIGHT)
    w, h = image.size
    wide = Image.new('RGB', (width, h))
    left = (width - w) // 2 + shift
    right = left + w
    for y in range(h):
        lc = row_mode(image, y, range(0, 24))
        rc = row_mode(image, y, range(w - 24, w))
        for x in range(0, left):
            wide.putpixel((x, y), lc)
        for x in range(right, width):
            wide.putpixel((x, y), rc)
    wide.paste(image, (left, 0))
    if stars:
        sky = image.getpixel((5, 5))
        rng = random.Random(name)
        for _ in range(140):
            x = rng.choice([rng.randrange(0, left), rng.randrange(right, width)])
            y = rng.randrange(0, int(h * 0.62))
            if wide.getpixel((x, y)) == sky:
                wide.putpixel((x, y), (255, 255, 255) if rng.random() < 0.7 else (255, 242, 0))
    wide.save(ASSETS / 'scene' / f'{name}-wide.png', optimize=True)


def og_image() -> None:
    bg = ASSETS / 'scene' / 'sky-grass-wide.png'
    stand = ASSETS / 'sprites' / 'stand.png'
    logo = ASSETS / 'kit' / 'logo.png'
    if not (bg.exists() and stand.exists() and logo.exists()):
        return
    scene = Image.open(bg).convert('RGB')
    crop_w = int(scene.height * 1200 / 630)
    left = (scene.width - crop_w) // 2
    canvas = scene.crop((left, 0, left + crop_w, scene.height)).resize((1200, 630), Image.NEAREST)
    figure = Image.open(stand).convert('RGBA')
    fh = 470
    figure = figure.resize((round(figure.width * fh / figure.height), fh), Image.NEAREST)
    canvas.paste(figure, (760, 630 - fh - 40), figure)
    mark = Image.open(logo).convert('RGBA')
    mw = 620
    mark = mark.resize((mw, round(mark.height * mw / mark.width)), Image.NEAREST)
    canvas.paste(mark, (70, 110), mark)
    canvas.save(ASSETS / 'og.png', optimize=True)


def empty_quote_mark() -> str:
    """Gondola's ” ” as a drawn mark (the site shows it as an image, never a font glyph).
    make.py is another agent's live file: if it can't run, keep the previous mark and say why."""
    make_py = PAINT / 'make.py'
    try:
        spec = spec_from_file_location('gondola_make', make_py)
        make = module_from_spec(spec)
        spec.loader.exec_module(make)
        m = make.Mouse((440, 150), seed=2015, transparent=True)
        make.empty_quote(m, 220, 75, 120)
        m.image.save(ASSETS / 'kit' / 'empty-quote.png', optimize=True)
        return 'drawn'
    except Exception as error:  # noqa: BLE001 - any failure in make.py must not stop the pull
        return f'kept previous ({type(error).__name__}: {error})'


def safe_relative(value: str) -> str:
    """A manifest path we are willing to copy: relative, no '..', a media file."""
    path = PurePosixPath(value.replace('\\', '/'))
    if path.is_absolute() or '..' in path.parts or path.suffix.lower() not in MEDIA | set(POSTERS):
        return ''
    return str(path)


def title_from(name: str) -> str:
    stem = PurePosixPath(name).stem
    return re.sub(r'^\d+[_-]', '', stem).replace('_', ' ').replace('-', ' ')


def read_manifest(folder: Path):
    """<folder>/manifest.json, else <folder>/<folder name>.json (memes/memes.json)."""
    path = next((p for p in (folder / 'manifest.json', folder / f'{folder.name}.json') if p.is_file()), None)
    if path is None:
        return None
    data = json.loads(path.read_text(encoding='utf-8'))
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for value in data.values():
            if isinstance(value, list):
                return value
    return []


def pull(name: str) -> int:
    """Mirror a content folder into assets. Files someone dropped straight into the assets folder (not pulled
    from the content folder) are kept and listed after the pulled ones, with any metadata written for them."""
    source = ROOT / name
    dest_name, types = CONTENT[name]
    dest = ASSETS / dest_name
    dest.mkdir(parents=True, exist_ok=True)
    index = dest / 'index.json'
    old = json.loads(index.read_text(encoding='utf-8')) if index.is_file() else {}
    old_items = old.get('items', []) if isinstance(old, dict) else []
    old_pulled = set(old.get('pulled', [])) if 'pulled' in old else {
        v for item in old_items for v in item.values() if isinstance(v, str) and safe_relative(v)}
    for rel in old_pulled:
        if (dest / rel).is_file():
            (dest / rel).unlink()
    hand = []
    for path in sorted(dest.rglob('*')):
        rel = path.relative_to(dest).as_posix()
        if path.is_file() and path.suffix.lower() in MEDIA:
            known = next((item for item in old_items if item.get('file') == rel), None)
            hand.append(known or {'file': rel, 'title': title_from(rel)})
    for folder in sorted((p for p in dest.rglob('*') if p.is_dir()), reverse=True):
        if not any(folder.iterdir()):
            folder.rmdir()
    items = []
    manifest = read_manifest(source) if source.is_dir() else None
    if manifest is not None:
        for raw in manifest:
            if not isinstance(raw, dict):
                continue
            item = {}
            for key, value in raw.items():
                if isinstance(value, str) and safe_relative(value):
                    rel = safe_relative(value)
                    if not (source / rel).is_file():
                        continue
                    (dest / rel).parent.mkdir(parents=True, exist_ok=True)
                    copy2(source / rel, dest / rel)
                    item[key] = rel
                elif isinstance(value, (str, int, float, bool)) or value is None:
                    item[key] = value
                elif isinstance(value, list) and all(isinstance(v, str) for v in value):
                    item[key] = value
            if any(isinstance(v, str) and safe_relative(v) and (dest / v).exists() for v in item.values()):
                items.append(item)
    elif source.is_dir():
        work = lambda p: any(part.startswith(('_', '.')) or part in ('src', 'tmp', 'work')
                             for part in p.relative_to(source).parts[:-1])
        files = sorted(p for p in source.rglob('*')
                       if p.is_file() and p.suffix.lower() in types and not SKIP.match(p.name) and not work(p))
        names = {p.relative_to(source).as_posix() for p in files}
        for path in files:
            rel = path.relative_to(source).as_posix()
            stem = PurePosixPath(rel).with_suffix('')
            if str(stem).endswith('-wide') and f'{str(stem)[:-5]}{path.suffix}' in names:
                continue  # paired with its square/default cut below
            if path.suffix.lower() == '.webp' and f'{stem}.png' in names:
                continue  # the webp twin of a png (stickers), attached below
            item = {'file': rel, 'title': title_from(rel)}
            wide = f'{stem}-wide{path.suffix}'
            if wide in names:
                item['wide'] = wide
            if path.suffix.lower() == '.png' and f'{stem}.webp' in names:
                item['webp'] = f'{stem}.webp'
            if path.suffix.lower() in MOTION:
                poster = next((source / f'{stem}{tail}{ext}' for tail in ('', '-poster') for ext in POSTERS
                               if (source / f'{stem}{tail}{ext}').is_file()), None)
                if poster:
                    item['poster'] = poster.relative_to(source).as_posix()
            for key in ('file', 'wide', 'poster', 'webp'):
                if key in item:
                    (dest / item[key]).parent.mkdir(parents=True, exist_ok=True)
                    copy2(source / item[key], dest / item[key])
            items.append(item)
    pulled = sorted({v for item in items for v in item.values() if isinstance(v, str) and safe_relative(v)})
    hand = [item for item in hand if item['file'] not in pulled]
    index.write_text(json.dumps({'items': items + hand, 'pulled': pulled}, indent=2, ensure_ascii=False) + '\n',
                     encoding='utf-8')
    return len(items) + len(hand)


def pull_texts() -> dict:
    found = {}
    article_src = ROOT / 'article'
    article_dest = ASSETS / 'article'
    if article_dest.exists():
        rmtree(article_dest)
    if (article_src / 'article.md').is_file():
        for path in article_src.rglob('*'):
            if path.is_file() and (path.name == 'article.md' or path.suffix.lower() in IMAGES):
                target = article_dest / path.relative_to(article_src)
                target.parent.mkdir(parents=True, exist_ok=True)
                copy2(path, target)
        found['article'] = True
    # only the public sections of the playbook; running notes and unposted ready copy stay private.
    playbook = ROOT / 'x' / 'cult-playbook.md'
    target = ASSETS / 'text' / 'cult-playbook.md'
    if playbook.is_file():
        parts = re.split(r'(?m)^(?=## )', playbook.read_text(encoding='utf-8'))
        public = [p.rstrip().rstrip('-').rstrip() for p in parts
                  if re.match(r'## (the words|the rituals|rules)\s*$', p.splitlines()[0].strip(), re.I)]
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text('\n\n'.join(public) + '\n', encoding='utf-8')
        found['cult-playbook'] = True
    elif target.exists():
        target.unlink()
    return found


def site_url() -> str:
    text = (SITE / 'config.js').read_text(encoding='utf-8')
    match = re.search(r"SITE_URL:\s*'([^']*)'", text)
    url = match.group(1).strip().rstrip('/') if match else ''
    return url if url.startswith('https://') else ''


def publish_meta() -> str:
    url = site_url()
    pages = sorted(p.name for p in SITE.glob('*.html') if p.name != '404.html')
    robots = 'User-agent: *\nAllow: /\n'
    image = f'{url}/assets/og.png' if url else 'assets/og.png'
    for path in SITE.glob('*.html'):
        html = path.read_text(encoding='utf-8')
        stamped = re.sub(r'content="(?:https://[^"]*/)?assets/og\.png"', f'content="{image}"', html)
        if stamped != html:
            path.write_text(stamped, encoding='utf-8')
    sitemap = SITE / 'sitemap.xml'
    if url:
        entries = '\n'.join(f'  <url><loc>{url}/{"" if p == "index.html" else p}</loc></url>' for p in pages)
        sitemap.write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
                           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                           f'{entries}\n</urlset>\n', encoding='utf-8')
        robots += f'Sitemap: {url}/sitemap.xml\n'
    elif sitemap.exists():
        sitemap.unlink()
    (SITE / 'robots.txt').write_text(robots, encoding='utf-8')
    return url


def main() -> None:
    report = {}
    for name in KIT:
        report[f'kit/{name}'] = place(PAINT / name, ASSETS / 'kit' / name)
    for name in SPRITES:
        report[f'sprites/{name}'] = place(PAINT / 'sprites' / f'{name}.png', ASSETS / 'sprites' / f'{name}.png')
        white = PAINT / 'sprites' / f'{name}-white.png'
        if white.exists():
            copy2(white, ASSETS / 'sprites' / f'{name}-white.png')
    for name in PROPS:
        source = PAINT / 'props' / f'{name}.png'
        if source.exists():
            (ASSETS / 'props').mkdir(parents=True, exist_ok=True)
            copy2(source, ASSETS / 'props' / f'{name}.png')
    (ASSETS / 'scene').mkdir(parents=True, exist_ok=True)
    for name in BGS:
        source = PAINT / 'bg' / f'{name}.png'
        if source.exists():
            copy2(source, ASSETS / 'scene' / f'{name}.png')
    widen('sky-grass')
    widen('night-campfire', stars=True, mirror=True, shift=-200)
    pfp = ASSETS / 'kit' / 'pfp.png'
    Image.open(pfp).convert('RGB').resize((180, 180), Image.NEAREST).save(ASSETS / 'kit' / 'apple-touch-icon.png')
    Image.open(pfp).convert('RGB').resize((512, 512), Image.NEAREST).save(ASSETS / 'kit' / 'icon-512.png')
    og_image()
    print('empty-quote.png:', empty_quote_mark())
    placeholders = [k for k, v in report.items() if v == 'placeholder']
    print('paint:', len(report) - len(placeholders), 'files; placeholders:', ', '.join(placeholders) or 'none')
    counts = {name: pull(name) for name in CONTENT}
    print('content:', ', '.join(f'{k} {v}' for k, v in counts.items()))
    print('empty:', ', '.join(k for k, v in counts.items() if not v) or 'none')
    texts = pull_texts()
    print('article.md:', 'yes' if texts.get('article') else 'missing',
          '; cult-playbook.md:', 'yes' if texts.get('cult-playbook') else 'missing')
    url = publish_meta()
    print('SITE_URL:', url or 'not set (no sitemap.xml; og image stays relative)')


if __name__ == '__main__':
    main()
