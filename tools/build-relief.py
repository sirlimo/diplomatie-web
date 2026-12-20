"""Construit shared/src/data/relief.json à partir des tuiles d'altitude Terrarium (AWS, domaine public).
Usage : python3 tools/build-relief.py <dossier des tuiles z5> <sortie.json>
Tuiles : https://s3.amazonaws.com/elevation-tiles-prod/terrarium/5/{x}/{y}.png (x 13..20, y 6..13)."""
import sys, math, json, base64
import numpy as np
from PIL import Image

Z = 5
tiles, out = sys.argv[1], sys.argv[2]
X0, X1, Y0, Y1 = 13, 20, 6, 13
mosaic = np.zeros(((Y1 - Y0 + 1) * 256, (X1 - X0 + 1) * 256), dtype=np.float32)
for x in range(X0, X1 + 1):
    for y in range(Y0, Y1 + 1):
        a = np.asarray(Image.open(f'{tiles}/{Z}_{x}_{y}.png').convert('RGB')).astype(np.float32)
        mosaic[(y - Y0) * 256:(y - Y0 + 1) * 256, (x - X0) * 256:(x - X0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

KX = math.cos(math.radians(50))
STEP = 0.15
XMIN, XMAX, YMIN, YMAX = -24.6, 25.2, -22.8, 23.7  # monde : x vers l'est, y = lat - 50
nx, ny = int((XMAX - XMIN) / STEP) + 1, int((YMAX - YMIN) / STEP) + 1
gx = XMIN + np.arange(nx) * STEP
gy = YMIN + np.arange(ny) * STEP
lon = gx / KX + 12
lat = gy + 50
px = (lon + 180) / 360 * 2 ** Z * 256 - X0 * 256
r = np.radians(lat)
py = (1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * 2 ** Z * 256 - Y0 * 256
PX, PY = np.meshgrid(px, py)
x0 = np.clip(np.floor(PX).astype(int), 0, mosaic.shape[1] - 2); fx = PX - x0
y0 = np.clip(np.floor(PY).astype(int), 0, mosaic.shape[0] - 2); fy = PY - y0
e = (mosaic[y0, x0] * (1 - fx) * (1 - fy) + mosaic[y0, x0 + 1] * fx * (1 - fy)
     + mosaic[y0 + 1, x0] * (1 - fx) * fy + mosaic[y0 + 1, x0 + 1] * fx * fy)
e = np.maximum(e, 0)
# léger flou pour un relief lisse
k = np.array([1, 2, 1], dtype=np.float32) / 4
for _ in range(2):
    e = np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), 0, e)
    e = np.apply_along_axis(lambda v: np.convolve(v, k, mode='same'), 1, e)
q = np.clip(np.round(np.sqrt(e / 4500) * 255), 0, 255).astype(np.uint8)  # ligne par ligne, y croissant (sud -> nord)
json.dump({'x0': XMIN, 'y0': YMIN, 'step': STEP, 'nx': nx, 'ny': ny, 'maxM': 4500,
           'data': base64.b64encode(q.tobytes()).decode()}, open(out, 'w'))
print(nx, ny, int(e.max()), q.mean())
Image.fromarray(q[::-1]).save('/tmp/relief.png')
