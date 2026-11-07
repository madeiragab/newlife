# Gera as fontes estáticas do console e console/fonts/metrics.json (larguras dos glifos para o layout em JS).
# Uso: python -I console/tools/fonts.py <Nunito[wght].ttf variável> <NotoEmoji[wght].ttf variável> <DejaVuSans.ttf>
# DejaVu Sans entra só com os símbolos que nem a Nunito nem a Noto Emoji têm (setas, ✓, ★, ●, ♪…).
# Fredoka sai do próprio src/fonts-inline.css (woff2 variável). Precisa de fontTools e brotli.
import sys, os, re, io, json, base64
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
out = os.path.join(root, 'console', 'fonts')
nunito, emoji, dejavu = sys.argv[1], sys.argv[2], sys.argv[3]
SYM = '←→↳⌫▲▼○●★♩♪♫♬✓✕＋'
css = open(os.path.join(root, 'src', 'fonts-inline.css'), encoding='utf8').read()
fred = None
for m in re.finditer(r"@font-face\s*{([^}]*)}", css):
    b = m.group(1)
    if "'Fredoka'" in b and 'U+0000-00FF' in b:
        fred = base64.b64decode(re.search(r"base64,([^)'\"]+)", b).group(1))
assert fred, 'Fredoka latin não achada'
def inst(src, w, name):
    f = TTFont(io.BytesIO(src) if isinstance(src, bytes) else src)
    if 'fvar' in f: f = instantiateVariableFont(f, {'wght': w}, updateFontNames=False)
    f.flavor = None
    p = os.path.join(out, name); f.save(p); return TTFont(p)
def symbols():
    from fontTools import subset
    f = TTFont(dejavu)
    opt = subset.Options(); opt.name_IDs = ['*']; opt.notdef_outline = True; opt.layout_features = []
    sub = subset.Subsetter(opt); sub.populate(unicodes=[ord(c) for c in SYM if c != '＋'] + [0x20, 0x2b]); sub.subset(f)
    for t in f['cmap'].tables:
        if t.isUnicode(): t.cmap[0xff0b] = t.cmap[0x2b]
    p = os.path.join(out, 'Symbols.ttf'); f.save(p); return TTFont(p)
fonts = {
    'n400': inst(nunito, 400, 'Nunito-400.ttf'), 'n600': inst(nunito, 600, 'Nunito-600.ttf'),
    'n700': inst(nunito, 700, 'Nunito-700.ttf'), 'n800': inst(nunito, 800, 'Nunito-800.ttf'),
    'f500': inst(fred, 500, 'Fredoka-500.ttf'), 'f600': inst(fred, 600, 'Fredoka-600.ttf'),
    'emo': inst(emoji, 500, 'NotoEmoji-Regular.ttf'),
    'sym': symbols(),
}
meta = {}
for k, f in fonts.items():
    upm = f['head'].unitsPerEm; hm = f['hmtx'].metrics; cm = f.getBestCmap(); hh = f['hhea']
    adv = {}
    for cp, g in cm.items():
        a = round(hm[g][0] / upm, 4)
        adv.setdefault(a, []).append(cp)
    # compacto: largura -> lista de faixas de codepoints
    groups = {}
    for a, cps in adv.items():
        cps.sort(); rs = []; s = p = cps[0]
        for c in cps[1:]:
            if c == p + 1: p = c; continue
            rs.append([s, p]); s = p = c
        rs.append([s, p]); groups[str(a)] = rs
    meta[k] = {'asc': round(hh.ascent / upm, 4), 'desc': round(-hh.descent / upm, 4), 'gap': round(hh.lineGap / upm, 4), 'adv': groups}
json.dump(meta, open(os.path.join(out, 'metrics.json'), 'w'), separators=(',', ':'))
for n in ('Nunito-Regular.ttf', 'Nunito-Bold.ttf'):
    p = os.path.join(out, n)
    if os.path.exists(p): os.remove(p)
print({k: len(f.getBestCmap()) for k, f in fonts.items()})
