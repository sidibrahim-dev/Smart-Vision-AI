"""Synthetic test images (not real patients). Usage: python tests/make_fixtures.py <portrait.jpg> <camera.mjpeg>"""
import io, math, random, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
random.seed(4)
F = lambda n, s: ImageFont.truetype(f"C:/Windows/Fonts/{n}.ttf", s)

def page(lines, font, size, name, photo=False):
    im = Image.new("RGB", (1400, 1000), "#fdfcf8"); d = ImageDraw.Draw(im); y = 90
    for l in lines:
        d.text((110, y), l, font=F(font, size), fill="#1c2030"); y += int(size * 1.75)
    if photo:  # tilt, side shadow, blur and noise, like a phone picture
        im = im.rotate(1.6, expand=False, fillcolor="#8a8175", resample=Image.BICUBIC)
        sh = Image.new("L", im.size)
        sh.putdata([int(255 - 120 * x / 1400 - 30 * y / 1000) for y in range(1000) for x in range(1400)])
        im = Image.composite(im, Image.new("RGB", im.size, "#000"), sh).filter(ImageFilter.GaussianBlur(1.1))
        im = Image.blend(im, Image.effect_noise(im.size, 60).convert("RGB"), 0.06)
    im.save(f"tests/fixtures/{name}.jpg", quality=82)

page(["CABINET D'OPHTALMOLOGIE", "Ordonnance de lunettes (EXEMPLE)", "", "OD : -2,25 (-0,75) 90°", "OG : -1,50 (-0,50) 85°", "Add : +2,00 ODG"], "arial", 48, "fr")
page(["OPTICAL PRESCRIPTION (SAMPLE)", "", "        SPH      CYL     AXIS    ADD", "OD    -2.00    -1.25    180    +1.50", "OS    -1.75    -0.75    175    +1.50"], "consola", 44, "table")
page(["Ordonnance (EXEMPLE)", "", "OD : +1,25 (-0,50 à 100°) Add +2,25", "OG : +1,50 (-0,75 à 80°) Add +2,25"], "times", 54, "photo", True)
page(["Liste (EXEMPLE)", "", "Pain, lait, sucre", "Riz et huile"], "arial", 48, "other")

if len(sys.argv) > 2:
    src = Image.open(sys.argv[1]).convert("RGB"); src = src.crop((170, 0, 650, 460)).resize((750, 719))
    with open(sys.argv[2], "wb") as f:
        for i in range(60):
            im = Image.new("RGB", (1280, 720), "#777"); a = 2 * math.pi * i / 60
            im.paste(src, (265 + int(30 * math.sin(a)), 0 + int(10 * math.cos(a))))
            b = io.BytesIO(); im.save(b, "JPEG", quality=85); f.write(b.getvalue())
