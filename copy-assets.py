"""Pull everything the site shows into site/assets. Rerun whenever brand/ or a content folder changes.

python copy-assets.py

- brand/paint -> assets/kit, sprites, props, scene (+ apple-touch-icon, icon-512).
  Missing paint files fall back to brand/ref/gondola-original.png; a rerun swaps the real art in.
- board art drawn with brand/paint/make.py (seeded, so reruns are identical): assets/board/banners/*.png
  (600x200, shown at 300x100 like an imageboard banner), the thread's post images (assets/board/*.png),
  assets/og.png and assets/kit/empty-quote.png. If make.py can't run, the previous files stay.
- content folders (memes, comics, replies, stickers, kit, gifs, videos) -> assets/<name>/ + assets/<name>/index.json
  ({"items": [...]}, manifest order; kit lands in assets/kit-pack). Uses <folder>/manifest.json or
  <folder>/<name>.json when present (bare array, or an object holding one list), copying every media file an
  item names; otherwise lists the folder's media files (videos: <x>-wide.mp4 pairs with <x>.mp4, posters are
  <x>.jpg/png or <x>-poster.jpg/png). Empty or missing folders give {"items": []}. Images dropped by hand into
  an assets folder (e.g. assets/memes/) are kept across reruns and listed after the pulled ones.
  Every item gets w/h/bytes of its picture and a webp thumbnail (<folder>/thumbs/) for the catalog.
- the brand kit (pfps, banner, logo, sprites, props, backgrounds, icons) -> assets/brand.json, same shape.
- assets/files.json: w/h/bytes for the images posts show, so "File: x.png (12 KB, 800x800)" lines are true.
- article/article.md (+ its images) -> assets/article/; the public sections of x/cult-playbook.md (the words,
  the rituals, rules) -> assets/text/.
- SITE_URL in config.js (when set): sitemap.xml, robots.txt Sitemap line, absolute og/twitter image urls.
"""
from pathlib import Path, PurePosixPath
from shutil import copy2, rmtree
from importlib.util import module_from_spec, spec_from_file_location
import json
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
THUMB = 300  # px, longest side; the catalog shows them at 150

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

# the brand kit, in page order: (file under assets/, tag, title, alt, white-background twin or '')
BRAND = [
    ('kit/pfp.png', 'pfp', 'the pfp.', 'gondola standing on white. the pfp.', ''),
    ('kit/pfp-blue.png', 'pfp', 'the pfp, blue.', 'gondola standing on ms paint blue.', ''),
    ('kit/banner-1500x500.png', 'banner', 'x banner.', 'gondola on a hill at sunset, watching the sea.', ''),
    ('kit/logo.png', 'banner', 'the logo.', 'the word gondola, drawn in brown with a mouse.', ''),
    ('sprites/stand.png', 'sprite', 'standing.', 'gondola standing there.', 'sprites/stand-white.png'),
    ('sprites/walk.png', 'sprite', 'walking.', 'gondola walking into the scene.', 'sprites/walk-white.png'),
    ('sprites/sit.png', 'sprite', 'sitting.', 'gondola sitting, side view.', 'sprites/sit-white.png'),
    ('sprites/sit-front.png', 'sprite', 'sitting, front.', 'gondola sitting, facing you.', 'sprites/sit-front-white.png'),
    ('sprites/behind.png', 'sprite', 'from behind.', 'gondola from behind, watching something.', 'sprites/behind-white.png'),
    ('sprites/tiny.png', 'sprite', 'tiny, far away.', 'a tiny gondola in the distance.', 'sprites/tiny-white.png'),
    ('props/padlock.png', 'prop', 'padlock.', 'a yellow padlock.', ''),
    ('props/phone-sell.png', 'prop', 'phone with a sell button.', 'a phone, red chart, big red sell button.', ''),
    ('props/campfire.png', 'prop', 'campfire.', 'a small campfire.', ''),
    ('props/chair.png', 'prop', 'chair.', 'a wooden chair.', ''),
    ('props/mug-table.png', 'prop', 'mug on a table.', 'a steaming mug on a little table.', ''),
    ('props/penny-farthing.png', 'prop', 'penny-farthing.', 'an old penny-farthing bicycle.', ''),
    ('props/toilet.png', 'prop', 'toilet.', 'a toilet and a roll of paper.', ''),
    ('scene/sky-grass.png', 'scene', 'sky and grass.', 'blue sky, sun, clouds, green grass.', ''),
    ('scene/sunset.png', 'scene', 'sunset.', 'striped ms paint sunset over the sea.', ''),
    ('scene/night-campfire.png', 'scene', 'night.', 'night sky, moon, a campfire.', ''),
    ('scene/chart-red.png', 'scene', 'red chart.', 'a red chart going down, on a wall.', ''),
    ('scene/chart-green.png', 'scene', 'green chart.', 'a green chart going up, on a wall.', ''),
    ('scene/white.png', 'scene', 'blank.', 'a blank white canvas.', ''),
    ('kit/empty-quote.png', 'icon', 'his only quote.', 'the empty quote, drawn.', ''),
    ('kit/favicon-64.png', 'icon', 'favicon 64.', "gondola's face, pixel icon.", ''),
    ('kit/favicon-32.png', 'icon', 'favicon 32.', "gondola's face, tiny pixel icon.", ''),
]

# 16x16 board icons: K ink, R red, W white, G grey, Y gold, D dark grey, . clear
ICONS = {
    'sticky': [
        '................', '......KKKK......', '.....KRRRRK.....', '....KRWRRRRK....',
        '....KRRRRRRK....', '....KRRRRRRK....', '.....KRRRRK.....', '......KKKK......',
        '.......KK.......', '.......GD.......', '.......GD.......', '.......GD.......',
        '.......GD.......', '........D.......', '........D.......', '................'],
    'closed': [
        '................', '.....KKKKKK.....', '....KGGGGGGK....', '...KGK....KGK...',
        '...KGK....KGK...', '...KGK....KGK...', '..KKKKKKKKKKKK..', '..KYYYYYYYYYYK..',
        '..KYYYYKKYYYYK..', '..KYYYYKKYYYYK..', '..KYYYYYKYYYYK..', '..KYYYYYKYYYYK..',
        '..KYYYYYYYYYYK..', '..KYYYYYYYYYYK..', '..KKKKKKKKKKKK..', '................'],
}
PIXEL = {'K': (0, 0, 0, 255), 'R': (237, 28, 36, 255), 'W': (255, 255, 255, 255), 'G': (195, 195, 195, 255),
         'Y': (255, 201, 14, 255), 'D': (127, 127, 127, 255), '.': (0, 0, 0, 0)}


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


def load_make():
    spec = spec_from_file_location('gondola_make', PAINT / 'make.py')
    make = module_from_spec(spec)
    spec.loader.exec_module(make)
    return make


def board_art() -> str:
    """Banners, post pictures, og image and the drawn ” ”, all painted by make.py at their real size.
    make.py is another agent's live file: if it can't run, keep the previous files and say why."""
    try:
        mk = load_make()
        board = ASSETS / 'board'
        (board / 'banners').mkdir(parents=True, exist_ok=True)
        stand, behind = mk.POSES['stand'], mk.POSES['behind']

        def scene(size, seed, bg, draw, path):
            m = mk.Mouse(size, seed)
            ground = mk.BACKGROUNDS[bg](m)
            draw(m, ground)
            m.image.save(path, optimize=True)

        banners = [
            ('sky-grass', lambda m, g: (mk.gondola(m, 470, 186, 0.25, **stand),
                                        mk.scrawl(m, '/gondola/', 34, 84, 26, halo=(mk.WHITE, 3)))),
            ('sunset', lambda m, g: (mk.gondola(m, 440, 196, 0.24, **behind),
                                     mk.scrawl(m, 'no hands.', 40, 30, 26, fill=mk.WHITE, halo=(mk.INK, 3)))),
            ('night-campfire', lambda m, g: (mk.gondola(m, 300, 190, 0.22, **behind),
                                             mk.scrawl(m, 'just watch.', 30, 36, 22, fill=mk.WHITE))),
            ('chart-red', lambda m, g: (mk.gondola(m, 520, 198, 0.2, **stand),)),
            ('chart-green', lambda m, g: (mk.gondola(m, 520, 198, 0.2, **stand),)),
            ('white', lambda m, g: (mk.empty_quote(m, 230, 100, 70), mk.gondola(m, 470, 188, 0.24, **stand))),
        ]
        for i, (bg, draw) in enumerate(banners, 1):
            scene((600, 200), 900 + i, bg, draw, board / 'banners' / f'{i:02d}.png')

        posts = {
            'op': ('sky-grass', lambda m, g: mk.gondola(m, 400, g + 20, 0.8, **stand)),
            'chart': ('chart-red', lambda m, g: mk.gondola(m, 560, g + 4, 0.62, **stand)),
            'locks': ('night-campfire', lambda m, g: (mk.gondola(m, 370, g + 30, 0.66, **behind),
                                                     mk.padlock(m, 110, g + 70, 0.4))),
            'sunset': ('sunset', lambda m, g: mk.gondola(m, 590, g + 40, 0.5, **behind)),
        }
        for i, (name, (bg, draw)) in enumerate(posts.items()):
            scene((800, 800), 950 + i, bg, draw, board / f'{name}.png')

        og = mk.Mouse((1200, 630), 990)
        ground = mk.BACKGROUNDS['sky-grass'](og)
        mk.gondola(og, 930, ground - 6, 0.72, **stand)
        logo = Image.open(ASSETS / 'kit' / 'logo.png').convert('RGBA')
        logo = logo.resize((600, round(logo.height * 600 / logo.width)), Image.NEAREST)
        og.image.paste(logo, (70, 110), logo)
        mk.scrawl(og, "he has no hands. he can't sell.", 80, 110 + logo.height + 20, 22, halo=(mk.WHITE, 3))
        og.image.save(ASSETS / 'og.png', optimize=True)

        quote = mk.Mouse((440, 150), seed=2015, transparent=True)
        mk.empty_quote(quote, 220, 75, 120)
        quote.image.save(ASSETS / 'kit' / 'empty-quote.png', optimize=True)

        for name, rows in ICONS.items():
            icon = Image.new('RGBA', (16, 16))
            for y, row in enumerate(rows):
                for x, ch in enumerate(row):
                    icon.putpixel((x, y), PIXEL[ch])
            icon.save(board / f'{name}.png')
        return 'drawn'
    except Exception as error:  # noqa: BLE001 - any failure in make.py must not stop the pull
        return f'kept previous ({type(error).__name__}: {error})'


def describe(path: Path) -> dict:
    with Image.open(path) as image:
        return {'w': image.width, 'h': image.height, 'bytes': path.stat().st_size}


def thumbnail(source: Path, target: Path) -> dict:
    """A small webp of the first frame, longest side THUMB px; keeps transparency."""
    with Image.open(source) as image:
        frame = image.convert('RGBA')
    frame.thumbnail((THUMB, THUMB), Image.LANCZOS)
    target.parent.mkdir(parents=True, exist_ok=True)
    if frame.getextrema()[3][0] == 255:
        frame = frame.convert('RGB')
    frame.save(target, 'WEBP', quality=82, method=6)
    return {'tw': frame.width, 'th': frame.height}


def annotate(item: dict, folder: Path, thumbs: Path, prefix: str = '') -> dict:
    """Add the picture's size and a thumbnail. The picture is the file itself, or a video's poster."""
    picture = next((item[k] for k in ('file', 'poster') if isinstance(item.get(k), str)
                    and PurePosixPath(item[k]).suffix.lower() in IMAGES and (folder / item[k]).is_file()), None)
    if not picture:
        return item
    item.update(describe(folder / picture))
    name = re.sub(r'[^\w.-]+', '-', str(PurePosixPath(picture).with_suffix(''))) + '.webp'
    item.update(thumbnail(folder / picture, thumbs / name), thumb=f'{prefix}{name}')
    return item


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
    thumbs = dest / 'thumbs'
    if thumbs.exists():
        rmtree(thumbs)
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
    meta = ('thumb', 'tw', 'th', 'w', 'h', 'bytes')
    pulled = sorted({v for item in items for k, v in item.items()
                     if k not in meta and isinstance(v, str) and safe_relative(v)})
    hand = [{k: v for k, v in item.items() if k not in meta} for item in hand if item['file'] not in pulled]
    listed = [annotate(item, dest, thumbs, 'thumbs/') for item in items + hand]
    index.write_text(json.dumps({'items': listed, 'pulled': pulled}, indent=2, ensure_ascii=False) + '\n',
                     encoding='utf-8')
    return len(listed)


def brand_index() -> int:
    thumbs = ASSETS / 'thumbs' / 'brand'
    if thumbs.exists():
        rmtree(thumbs)
    items = []
    for file, tag, title, alt, white in BRAND:
        if not (ASSETS / file).is_file():
            continue
        item = {'file': file, 'tag': tag, 'title': title, 'alt': alt}
        if white and (ASSETS / white).is_file():
            item['white'] = white
        items.append(annotate(item, ASSETS, thumbs, 'thumbs/brand/'))
    (ASSETS / 'brand.json').write_text(json.dumps({'items': items}, indent=2, ensure_ascii=False) + '\n',
                                       encoding='utf-8')
    return len(items)


def files_index() -> int:
    """Sizes of the pictures posts show (board art, kit, props, sprites, article figures, and the memes,
    comics and gifs the home thread posts). Catalog thumbnails are left out."""
    files = {}
    for folder in ('board', 'kit', 'props', 'sprites', 'scene', 'article', 'memes', 'comics', 'gifs'):
        for path in sorted((ASSETS / folder).rglob('*')):
            if path.is_file() and path.suffix.lower() in IMAGES and 'thumbs' not in path.relative_to(ASSETS).parts:
                files[path.relative_to(SITE).as_posix()] = describe(path)
    (ASSETS / 'files.json').write_text(json.dumps(files, indent=1) + '\n', encoding='utf-8')
    return len(files)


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
    pfp = ASSETS / 'kit' / 'pfp.png'
    Image.open(pfp).convert('RGB').resize((180, 180), Image.NEAREST).save(ASSETS / 'kit' / 'apple-touch-icon.png')
    Image.open(pfp).convert('RGB').resize((512, 512), Image.NEAREST).save(ASSETS / 'kit' / 'icon-512.png')
    print('board art:', board_art())
    placeholders = [k for k, v in report.items() if v == 'placeholder']
    print('paint:', len(report) - len(placeholders), 'files; placeholders:', ', '.join(placeholders) or 'none')
    counts = {name: pull(name) for name in CONTENT}
    print('content:', ', '.join(f'{k} {v}' for k, v in counts.items()))
    print('empty:', ', '.join(k for k, v in counts.items() if not v) or 'none')
    print('brand kit:', brand_index())
    texts = pull_texts()
    print('article.md:', 'yes' if texts.get('article') else 'missing',
          '; cult-playbook.md:', 'yes' if texts.get('cult-playbook') else 'missing')
    print('files.json:', files_index())
    url = publish_meta()
    print('SITE_URL:', url or 'not set (no sitemap.xml; og image stays relative)')


if __name__ == '__main__':
    main()
