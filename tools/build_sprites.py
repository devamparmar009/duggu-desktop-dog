"""Turn the Gemini green-screen videos into transparent WebP frame sequences.

Run from projects/desktop-dog:
    uv run --with opencv-python-headless --with pillow --with numpy python tools/build_sprites.py

Output: app/assets/frames/<clip>/0000.webp ... and app/assets/clips.json
All clips share one canonical 1920x1080 coordinate space (the framing of the idle clip),
so switching clips keeps the dog in the same place. Clips that were framed differently
(walk, sleep, pet) are scaled and shifted into that space first.
"""
import glob, json, os, subprocess, sys
import numpy as np
import cv2
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VID = os.path.join(ROOT, 'reference', 'videos')
OUT = os.path.join(ROOT, 'app', 'assets')
W, H = 1920, 1080
SCALE = 0.3          # stored frames are 30% of the 1080p source
FPS = 24


def vpath(pattern):
    m = glob.glob(os.path.join(VID, pattern))
    if not m:
        sys.exit(f'missing video: {pattern}')
    return m[0]


CLIPS = {
    'idle':  dict(src='Dog_standing*.mp4'),
    'run':   dict(src='Dog_running*.mp4'),
    'sit':   dict(src='Dog_sitting*.mp4'),
    'lie':   dict(src='Dog_lying*.mp4', lock=True),
    'sleep': dict(src='Dog_sleeping*.mp4', lock=True),
    'bark':  dict(src='Dog_barking*.mp4'),
    'turn':  dict(src='Dog_turning*.mp4'),
    'pet':   dict(src='Dog_reacting*.mp4'),
    'walk':  dict(src='Walk.mp4', sel=(83, 104)),   # one clean 22-frame stride loop
}


def read(path, sel=None):
    vf = 'null' if sel is None else f"select='between(n,{sel[0]},{sel[1]})'"
    cmd = ['ffmpeg', '-v', 'error', '-i', path, '-vf', vf, '-vsync', '0',
           '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    n = W * H * 3
    try:
        while True:
            b = p.stdout.read(n)
            if len(b) < n:
                break
            yield np.frombuffer(b, np.uint8).reshape(H, W, 3).copy()
    finally:
        p.kill()
        p.wait()


def greenness(rgb):
    a = rgb.astype(np.int16)
    return a[..., 1] - np.maximum(a[..., 0], a[..., 2])


def find_watermark(rgb):
    """The Gemini sparkle sits alone on the green in the lower right of the first frame."""
    box = (slice(760, 1040), slice(1560, 1900))
    sub = greenness(rgb[box]) < 70
    mask = np.zeros((H, W), np.uint8)
    if sub.sum() < 80:
        return mask
    full = np.zeros((H, W), np.uint8)
    full[box] = sub
    # keep only small blobs (the dog is a huge blob, never this small)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(full)
    for i in range(1, n):
        if 80 < stats[i, cv2.CC_STAT_AREA] < 9000:
            mask[lab == i] = 255
    return cv2.dilate(mask, np.ones((9, 9), np.uint8))


def clean_and_key(rgb, wm, hand=False):
    """Return (rgb float32 despilled, alpha float32 0..1)."""
    if wm is not None and wm.any():
        bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
        bgr = cv2.inpaint(bgr, wm, 6, cv2.INPAINT_TELEA)
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    a = rgb.astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = np.maximum(r, b)
    al = np.clip((55 - (g - m)) / 45, 0, 1)
    a[..., 1] = np.minimum(g, m + 6)
    if hand:
        # a hand strokes his head from above; skin is far more orange than cream fur
        skin = ((r - b) > 45) & (r > 160) & (g > 70) & (g < 210)
        skin[175:, :] = False
        sk8 = cv2.dilate(skin.astype(np.uint8), np.ones((5, 5), np.uint8))
        n, lab = cv2.connectedComponents(sk8)
        keep = np.zeros_like(sk8)
        for i in np.unique(lab[0, :]):            # only blobs that touch the top edge: the hand
            if i:
                keep[lab == i] = 1
        sk = cv2.dilate(keep, np.ones((11, 11), np.uint8))
        al = al * (1 - sk)
    al = cv2.erode(al, np.ones((3, 3), np.uint8))
    # drop loose specks (leftover hand pixels, stray fur) that are not part of the dog
    n, lab, stats, _ = cv2.connectedComponentsWithStats((al > 0.3).astype(np.uint8))
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] < 2500:
            al[lab == i] = 0
    al = cv2.GaussianBlur(al, (0, 0), 1.0)
    return a, al


def bbox(al, thr=0.5):
    ys, xs = np.where(al > thr)
    if len(xs) == 0:
        return None
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def frames_of(name):
    c = CLIPS[name]
    return read(vpath(c['src']), c.get('sel'))


def first_watermark(name):
    for f in frames_of(name):
        return find_watermark(f)


def measure():
    """Reference measurements used to line the differently-framed clips up with idle."""
    ref = {}
    wms = {n: first_watermark(n) for n in CLIPS}
    ref['wms'] = wms
    for n in ('idle', 'lie', 'turn', 'pet', 'sleep', 'walk'):
        boxes = []
        last = None
        for i, f in enumerate(frames_of(n)):
            last = f
            keep = (n == 'walk') or (n == 'sleep' and i % 8 == 0) or i == 0
            if n in ('idle', 'pet') and i > 0:
                break
            if not keep:
                continue
            a, al = clean_and_key(f, wms[n], hand=(n == 'pet'))
            bb = bbox(al)
            if bb:
                boxes.append(bb)
        if n in ('lie', 'turn'):
            a, al = clean_and_key(last, wms[n])
            boxes.append(bbox(al))
        ref[n] = boxes
        print(n, 'frames', len(boxes), 'first', boxes[0], 'last', boxes[-1])
    return ref


def transforms(ref):
    T = {n: (1.0, 0.0, 0.0) for n in CLIPS}
    i0 = ref['idle'][0]
    # walk: same dog, filmed further away. Match median body width, left edge and ground.
    wb = np.array(ref['walk'])
    ww = np.median(wb[:, 2] - wb[:, 0])
    iw = i0[2] - i0[0]
    s = iw / ww
    bottom = np.median(wb[:, 3])
    T['walk'] = (s, i0[0] - np.median(wb[:, 0]) * s, i0[3] - bottom * s)
    # sleep: keep size, sit on the same ground and centre as the end of the lie clip
    lb = ref['lie'][-1]
    sb = np.array(ref['sleep'])
    sc = (np.median(sb[:, 0]) + np.median(sb[:, 2])) / 2
    T['sleep'] = (1.0, (lb[0] + lb[2]) / 2 - sc, 0.0)
    # pet: front view; line up with the final front pose of the turn clip
    tb = ref['turn'][-1]
    pb = ref['pet'][0]
    sp = (tb[3] - tb[1]) / (pb[3] - pb[1])
    T['pet'] = (sp, (tb[0] + tb[2]) / 2 - (pb[0] + pb[2]) / 2 * sp, tb[3] - pb[3] * sp)
    for n, t in T.items():
        print('transform', n, [round(float(v), 3) for v in t])
    return T


def tbox(bb, t):
    s, dx, dy = t
    return bb[0] * s + dx, bb[1] * s + dy, bb[2] * s + dx, bb[3] * s + dy


def render(name, wm, t, ref, manifest):
    s, dx, dy = t
    hand = name == 'pet'
    lock = CLIPS[name].get('lock', False)
    # pass 1: per-frame box, then (for lying poses) a per-frame lift that keeps the
    # lowest point of the dog on the same ground line as the standing dog (y = 1080)
    boxes = []
    for f in frames_of(name):
        a, al = clean_and_key(f, wm, hand)
        boxes.append(bbox(al, 0.08) or (0, 0, 1, 1))
    n = len(boxes)
    bottoms = np.array([b[3] for b in boxes], float)
    lift = np.zeros(n)
    if lock:
        k5 = np.ones(5) / 5
        sm = np.convolve(np.pad(bottoms, 2, mode='edge'), k5, mode='valid')
        lift = np.maximum(0, 1080 - sm)
    X0 = Y0 = 1e9
    X1 = Y1 = -1e9
    for i, bb in enumerate(boxes):
        b = tbox(bb, (s, dx, dy + lift[i]))
        X0, Y0, X1, Y1 = min(X0, b[0]), min(Y0, b[1]), max(X1, b[2]), max(Y1, b[3])
    pad = 6
    X0, Y0, X1, Y1 = int(X0) - pad, int(Y0) - pad, int(X1) + pad, int(Y1) + pad
    ow, oh = int(round((X1 - X0) * SCALE)), int(round((Y1 - Y0) * SCALE))
    d = os.path.join(OUT, 'frames', name)
    os.makedirs(d, exist_ok=True)
    for old in glob.glob(os.path.join(d, '*.webp')):
        os.remove(old)
    ox = int(round((dx - X0) * SCALE))
    k = SCALE * s
    for i, f in enumerate(frames_of(name)):
        a, al = clean_and_key(f, wm, hand)
        pm = np.dstack([a * al[..., None], al * 255.0]).astype(np.float32)
        sm = cv2.resize(pm, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        oy = int(round((dy + lift[i] - Y0) * SCALE))
        canvas = np.zeros((oh, ow, 4), np.float32)
        sh, sw = sm.shape[:2]
        x0, y0 = max(ox, 0), max(oy, 0)
        x1, y1 = min(ox + sw, ow), min(oy + sh, oh)
        canvas[y0:y1, x0:x1] = sm[y0 - oy:y1 - oy, x0 - ox:x1 - ox]
        alpha = canvas[..., 3:4]
        rgb = np.where(alpha > 0.5, canvas[..., :3] / np.maximum(alpha / 255.0, 1e-3), 0)
        out = np.dstack([np.clip(rgb, 0, 255), np.clip(alpha, 0, 255)]).astype(np.uint8)
        Image.fromarray(out, 'RGBA').save(os.path.join(d, f'{i:04d}.webp'), 'WEBP',
                                          quality=84, alpha_quality=92, method=5)
    manifest[name] = dict(frames=n, fps=FPS, x=X0, y=Y0, w=X1 - X0, h=Y1 - Y0, scale=SCALE,
                          pw=ow, ph=oh)
    print(f'{name}: {n} frames, {ow}x{oh}px')


def main():
    only = sys.argv[1:] or list(CLIPS)
    os.makedirs(OUT, exist_ok=True)
    ref = measure()
    T = transforms(ref)
    mpath = os.path.join(OUT, 'clips.json')
    manifest = json.load(open(mpath)) if os.path.exists(mpath) else {}
    i0 = ref['idle'][0]
    manifest['_canon'] = dict(width=W, height=H, anchorX=float((i0[0] + i0[2]) / 2),
                              ground=float(i0[3]), standW=float(i0[2] - i0[0]),
                              standH=float(i0[3] - i0[1]))
    for n in only:
        render(n, ref['wms'][n], T[n], ref, manifest)
    json.dump(manifest, open(mpath, 'w'), indent=1)

    # bark sound: the two barks sit around 1.2 s and 2.6 s of the bark clip
    wav = os.path.join(OUT, 'bark.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '1.0', '-t', '2.2',
                    '-i', vpath(CLIPS['bark']['src']), '-ac', '1', '-ar', '24000',
                    '-af', 'afade=t=in:d=0.02,afade=t=out:st=2.1:d=0.1', wav])
    print('done')


if __name__ == '__main__':
    main()
