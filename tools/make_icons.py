"""Make the tray icon and Windows .ico from his face (front-facing frame of the pet clip)."""
import os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'app', 'assets')
im = Image.open(os.path.join(A, 'frames', 'pet', '0000.webp')).convert('RGBA')
w, h = im.size
side = int(min(w, h) * 0.72)
x0 = min(w - side, int((w - side) / 2) + 28)
box = (x0, 0, x0 + side, side)
face = im.crop(box)
canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
canvas.alpha_composite(face)
canvas.resize((64, 64), Image.LANCZOS).save(os.path.join(A, 'tray.png'))
canvas.resize((256, 256), Image.LANCZOS).save(os.path.join(A, 'duggu.ico'), sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])
canvas.resize((256, 256), Image.LANCZOS).save(os.path.join(A, 'icon.png'))
print('icons ok', side)
