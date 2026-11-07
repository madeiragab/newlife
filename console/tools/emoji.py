# Monta o atlas de emoji colorido do console: console/fonts/emoji.png + emoji.json ({sequência: [x, y]}).
# Imagens da Noto Color Emoji (Apache 2.0; bandeiras em domínio público), só das sequências que o jogo usa.
# Uso: python -I console/tools/emoji.py <pasta de cache para os downloads>
import os, sys, json, math, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from emoji_scan import scan, root
CELL = 48
cache = sys.argv[1]; os.makedirs(cache, exist_ok=True)
URL = 'https://raw.githubusercontent.com/googlefonts/noto-emoji/v2.047/png/72/emoji_u%s.png'
def get(k):
    p = os.path.join(cache, k + '.png')
    if os.path.exists(p): return k, p
    for kk in (k, k.replace('_200d_2642', '').replace('_200d_2640', '')):
        try:
            data = urllib.request.urlopen(URL % kk, timeout=30).read()
            open(p, 'wb').write(data); return k, p
        except Exception: pass
    return k, None
keys = sorted(scan())
with ThreadPoolExecutor(16) as ex: got = list(ex.map(get, keys))
ok = [(k, p) for k, p in got if p]
miss = [k for k, p in got if not p]
cols = 32; rows = math.ceil(len(ok) / cols)
atlas = Image.new('RGBA', (cols * CELL, rows * CELL), (0, 0, 0, 0)); idx = {}
for i, (k, p) in enumerate(ok):
    im = Image.open(p).convert('RGBA'); s = CELL / max(im.size)
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    x, y = (i % cols) * CELL, (i // cols) * CELL
    atlas.paste(im, (x + (CELL - im.width) // 2, y + (CELL - im.height) // 2)); idx[k] = [x, y]
out = os.path.join(root, 'console', 'fonts')
atlas.save(os.path.join(out, 'emoji.png'), optimize=True)
json.dump({'cell': CELL, 'map': idx}, open(os.path.join(out, 'emoji.json'), 'w'), separators=(',', ':'))
print(len(ok), 'emoji,', len(miss), 'sem imagem:', ' '.join(miss[:40]))
