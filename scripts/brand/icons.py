"""Build every icon and launch image from the ray-traced logo.
Usage: python scripts/brand/icons.py <folder>      (needs Pillow)
The folder holds bite.png, bite_front.png, bite_wall.png and bite_free.png from scripts/brand/real/logos.py.
"""
import pathlib, sys
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[2]
RES = ROOT / 'android/app/src/main/res'
IOS = ROOT / 'ios/App/App/Assets.xcassets'
STORE = ROOT / 'playstore/logo'
DOCS = ROOT / 'docs'
load = lambda name: Image.open(pathlib.Path(sys.argv[1]) / f'{name}.png')

def fit(im, n):
    return im.resize((n, n), Image.LANCZOS)

def sky(n):
    """The plain sky the game opens with."""
    top, mid, low = (255, 157, 30), (255, 194, 71), (255, 233, 173)
    im = Image.new('RGB', (1, n))
    for y in range(n):
        t = y / (n - 1)
        a, b, k = (top, mid, t / .48) if t < .48 else (mid, low, (t - .48) / .52)
        im.putpixel((0, y), tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3)))
    return im.resize((n, n)).convert('RGBA')

def masked(im, r):
    n = im.width
    m = Image.new('L', (n * 2, n * 2), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, n * 2 - 1, n * 2 - 1], n * 2 * r, fill=255)
    out = im.convert('RGBA')
    out.putalpha(m.resize((n, n), Image.LANCZOS))
    return out

def centred(base, im, size):
    im = fit(im, size)
    o = (base.width - size) // 2
    layer = Image.new('RGBA', base.size)
    layer.paste(im, (o, o))
    base.alpha_composite(layer)
    return base

def silhouette(n):
    """One-colour icon for Android's themed icons: an arrow with a snake's eye, and fangs for barbs."""
    k = 8
    im = Image.new('L', (n * k, n * k), 0)
    d = ImageDraw.Draw(im)
    u = n * k / 108
    at = lambda pts: [(x * u, y * u) for x, y in pts]
    d.polygon(at([(54, 27), (80, 51), (60.5, 52), (60.5, 79), (47.5, 79), (47.5, 52), (28, 51)]), fill=255)
    for a, b in (((54, 27), (80, 51)), ((54, 27), (28, 51)), ((28, 51), (80, 51)), ((47.5, 79), (60.5, 79)), ((47.5, 79), (47.5, 52)), ((60.5, 79), (60.5, 52))):
        d.line(at([a, b]), fill=255, width=round(4 * u))
        for x, y in (a, b):
            d.ellipse(at([(x - 2, y - 2), (x + 2, y + 2)]), fill=255)
    for s in (-1, 1):
        d.polygon(at([(54 + s * 27.5, 51), (54 + s * 16.5, 51), (54 + s * 20, 64), (54 + s * 23.5, 72), (54 + s * 26, 64)]), fill=255)
    d.ellipse(at([(47, 38), (61, 52)]), fill=0)
    d.ellipse(at([(52.2, 39.2), (55.8, 50.8)]), fill=255)
    out = Image.new('RGBA', (n, n), 'white')
    out.putalpha(im.resize((n, n), Image.LANCZOS))
    return out

icon = load('bite').convert('RGB')
front, wall, free = load('bite_front').convert('RGBA'), load('bite_wall').convert('RGB'), load('bite_free').convert('RGBA')
STORE.mkdir(exist_ok=True)
icon.save(STORE / 'icon-1024.png')
fit(icon, 512).convert('RGBA').save(STORE / 'icon-512.png')  # Google Play asks for 32-bit
rounded = masked(icon, .2)
rounded.save(STORE / 'logo-rounded-1024.png')
free.save(STORE / 'logo-transparent-1024.png')

# Android shows the middle 72 of 108 parts of the two layers.
both = wall.convert('RGBA')
both.alpha_composite(front)
e = both.width // 6
full = both.crop((e, e, both.width - e, both.height - e))
for name, k in dict(mdpi=1, hdpi=1.5, xhdpi=2, xxhdpi=3, xxxhdpi=4).items():
    d = RES / f'mipmap-{name}'
    a, l = round(108 * k), round(48 * k)
    fit(front, a).save(d / 'ic_launcher_foreground.png')
    fit(wall, a).save(d / 'ic_launcher_background.png')
    silhouette(a).save(d / 'ic_launcher_monochrome.png')
    masked(fit(icon, l), .2).save(d / 'ic_launcher.png')
    masked(fit(full, l), .5).save(d / 'ic_launcher_round.png')
# The launch screen shows a circle two thirds as wide as the picture.
centred(Image.new('RGBA', (1152, 1152)), masked(full, .5), 752).save(RES / 'drawable-nodpi/splash_icon.png')

icon.save(IOS / 'AppIcon.appiconset/AppIcon-512@2x.png')
launch = centred(sky(2732), masked(icon, .225), 560).convert('RGB')
for f in (IOS / 'Splash.imageset').glob('*.png'):
    launch.save(f)

(ROOT / 'src/assets').mkdir(exist_ok=True)
fit(icon, 512).save(ROOT / 'src/assets/logo.webp', quality=86, method=6)
box = free.getbbox()
side = max(box[2] - box[0], box[3] - box[1])
x, y = (box[0] + box[2] - side) // 2, (box[1] + box[3] - side) // 2
fit(free.crop((x, y, x + side, y + side)), 360).save(DOCS / 'logo.png', optimize=True)
fit(rounded, 96).save(DOCS / 'favicon.png', optimize=True)
