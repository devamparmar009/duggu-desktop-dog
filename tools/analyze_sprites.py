"""Find loops, hold segments and stride lengths in the built sprite frames.

Run after build_sprites.py:
    uv run --with pillow --with numpy python tools/analyze_sprites.py
Writes loop / hold / stride into app/assets/clips.json.
"""
import json, os
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = os.path.join(ROOT, 'app', 'assets')
M = json.load(open(os.path.join(A, 'clips.json')))
SCALE = 0.3


def load(name):
    n = M[name]['frames']
    return [np.array(Image.open(os.path.join(A, 'frames', name, f'{i:04d}.webp')).convert('RGBA'))
            for i in range(n)]


def feet_band(fr, frac=0.16):
    al = fr[..., 3]
    ys = np.where(al.max(1) > 128)[0]
    bottom = ys.max()
    height = bottom - ys.min()
    return al[int(bottom - height * frac):bottom + 1].astype(float)


def ground_speed(frames, lo, hi):
    """Pixels the stance paws slide backwards per frame (what the ground would do)."""
    shifts = []
    for i in range(lo, hi):
        p = feet_band(frames[i]).sum(0)
        q = feet_band(frames[i + 1]).sum(0)
        best = max(((np.dot(np.roll(p, s), q), s) for s in range(-40, 12)))
        shifts.append(best[1])
    sh = np.array(shifts)
    neg = -sh[sh < 0]
    return float(np.median(neg)) if len(neg) else 0.0, shifts


def best_loop(frames, pmin, pmax, smin):
    def vec(fr):
        a = fr[::4, ::4].astype(float)
        return a[..., :3] * (a[..., 3:4] / 255.0)
    V = [vec(f) for f in frames]
    best = None
    for p in range(pmin, pmax + 1):
        for s in range(smin, len(frames) - p - 2):
            d = np.mean([np.abs(V[s + k] - V[s + p + k]).mean() for k in range(3)])
            if best is None or d < best[0]:
                best = (d, s, p)
    return best


out = {}
walk = load('walk')
sw, shw = ground_speed(walk, 0, len(walk) - 1)
M['walk']['loop'] = [0, len(walk) - 1]
M['walk']['stride'] = sw / SCALE
print('walk stride (canonical px/frame):', round(sw / SCALE, 1), shw)

run = load('run')
d, s, p = best_loop(run, 5, 30, 4)
M['run']['loop'] = [s, s + p - 1]
sr, shr = ground_speed(run, s, s + p - 1)
M['run']['stride'] = sr / SCALE
print('run loop', s, s + p - 1, 'diff', round(d, 2), 'stride', round(sr / SCALE, 1), shr)

M['idle']['loop'] = [0, M['idle']['frames'] - 1]
M['sit']['hold'] = [48, 95]
M['lie']['hold'] = [60, 95]
M['turn']['hold'] = [78, 119]
M['sleep']['hold'] = [68, 119]
M['bark']['end'] = 100
json.dump(M, open(os.path.join(A, 'clips.json'), 'w'), indent=1)
print('ok')
