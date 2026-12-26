"""Build every icon and launch image from one transparent render of the logo.
Usage: python scripts/brand/icons.py mark.png      (needs Pillow; mark.png comes from mark.html)
"""
import pathlib, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[2]
RES = ROOT / 'android/app/src/main/res'
IOS = ROOT / 'ios/App/App/Assets.xcassets'
STORE = ROOT / 'playstore/logo'
mark = Image.open(sys.argv[1]).convert('RGBA')
mark = mark.crop(mark.getbbox())

def mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

def sky(w, h, sun=True):
    top, mid, low = (255, 150, 24), (255, 190, 58), (255, 226, 140)
    im = Image.new('RGB', (1, h))
    for y in range(h):
        t = y / (h - 1)
        im.putpixel((0, y), mix(top, mid, t * 2) if t < .5 else mix(mid, low, t * 2 - 1))
    im = im.resize((w, h))
    if sun:
        m = Image.new('L', (w * 2, h * 2), 0)
        ImageDraw.Draw(m).ellipse([w * .1, h * .1, w * .9, h * .9], fill=150)
        im.paste(Image.new('RGB', (w, h), (255, 242, 196)), (0, 0), m.resize((w, h), Image.LANCZOS))
    return im.convert('RGBA')

def place(base, share, dy=0.0, shadow=True):
    """Centre the mark so its longest side covers `share` of the canvas width."""
    w, h = base.size
    k = w * share / max(mark.size)
    m = mark.resize((round(mark.width * k), round(mark.height * k)), Image.LANCZOS)
    layer = Image.new('RGBA', base.size)
    layer.paste(m, ((w - m.width) // 2, round((h - m.height) / 2 + h * dy)))
    if shadow:
        s = Image.new('RGBA', base.size, (120, 40, 0, 0))
        s.putalpha(layer.split()[3].filter(ImageFilter.GaussianBlur(w * .026)).point(lambda v: int(v * .42)))
        base.alpha_composite(ImageChops.offset(s, 0, round(w * .034)))
    base.alpha_composite(layer)
    return base

def masked(im, r):
    n = im.width
    m = Image.new('L', (n * 2, n * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, n * 2 - 1, n * 2 - 1], n * 2 * r, fill=255)
    out = im.convert('RGBA')
    out.putalpha(m.resize((n, n), Image.LANCZOS))
    return out

def silhouette(n):
    """One-colour arrow for Android's themed icons."""
    k = 4
    im = Image.new('RGBA', (n * k, n * k))
    d = ImageDraw.Draw(im)
    u = n * k / 108
    pts = [(39, 70), (48, 70), (54, 64), (54, 58), (60, 52), (64, 52), (70, 46), (70, 42)]
    for a, b in zip(pts, pts[1:]):
        d.line([a[0] * u, a[1] * u, b[0] * u, b[1] * u], fill='white', width=round(11 * u))
    for x, y in pts:
        d.ellipse([(x - 5.5) * u, (y - 5.5) * u, (x + 5.5) * u, (y + 5.5) * u], fill='white')
    d.polygon([(58 * u, 44 * u), (82 * u, 44 * u), (70 * u, 27 * u)], fill='white')
    return im.resize((n, n), Image.LANCZOS)

STORE.mkdir(exist_ok=True)
icon = place(sky(1024, 1024), .86).convert('RGB')
icon.save(STORE / 'icon-1024.png')
icon.resize((512, 512), Image.LANCZOS).convert('RGBA').save(STORE / 'icon-512.png')  # Google Play asks for 32-bit
masked(icon, .2).save(STORE / 'logo-rounded-1024.png')
clear = Image.new('RGBA', (1024, 1024))
place(clear, .96, shadow=False).save(STORE / 'logo-transparent-1024.png')

fg = place(Image.new('RGBA', (864, 864)), .60)
bg = sky(864, 864)
full = place(sky(864, 864), .60).crop((144, 144, 720, 720))
for name, k in dict(mdpi=1, hdpi=1.5, xhdpi=2, xxhdpi=3, xxxhdpi=4).items():
    d = RES / f'mipmap-{name}'
    a, l = round(108 * k), round(48 * k)
    fg.resize((a, a), Image.LANCZOS).save(d / 'ic_launcher_foreground.png')
    bg.convert('RGB').resize((a, a), Image.LANCZOS).save(d / 'ic_launcher_background.png')
    silhouette(a).save(d / 'ic_launcher_monochrome.png')
    masked(icon.resize((l, l), Image.LANCZOS), .2).save(d / 'ic_launcher.png')
    masked(full.resize((l, l), Image.LANCZOS), .5).save(d / 'ic_launcher_round.png')
(RES / 'drawable-nodpi').mkdir(exist_ok=True)
place(Image.new('RGBA', (1152, 1152)), .56).save(RES / 'drawable-nodpi/splash_icon.png')

icon.save(IOS / 'AppIcon.appiconset/AppIcon-512@2x.png')
launch = place(sky(2732, 2732, sun=False), .17, shadow=False).convert('RGB')
for f in (IOS / 'Splash.imageset').glob('*.png'):
    launch.save(f)
