"""Convert a SketchUp STL export into the files std-shelf.html loads.

Usage:
    pip install numpy numpy-stl scipy matplotlib
    python std-shelf/tools/stl_to_shelf.py "Indoor Rack.stl" std-shelf/indoor-rack

Writes <out_dir>/model.bin, <out_dir>/parts.json and <out_dir>/thumb.png (the picture on the
model's tab), then add an entry to std-shelf/shelves.json pointing at <out_dir>/.

Input: binary or ASCII STL exported from SketchUp in centimetres (SketchUp's default).
Parts are separated by connectivity and sorted into groups the viewer can toggle:
  roller : roller wheels (~40 x 40 x 25 mm), axles (~37 x 4 x 4 mm),
           roller rails (~515 x 40 x 5 mm)
  bin    : a plastic box (smallest side over 250 mm, largest up to 700 mm), plus every part inside a box
  panel  : flat plates such as a table top (<= 25 mm thick, both other sides >= 400 mm)
  frame  : everything else (aluminium profiles, brackets)
Adjust classify() if a new shelf uses different roller tracks.

model.bin  : little-endian float32 triangles (x, y, z per vertex), Y up, centred on the floor,
             sorted frame -> panel -> roller -> bin, each part contiguous.
parts.json : {"unit": "cm", "extent_mm": [depth, length, height], "tris": N,
              "parts": [{"c": group, "s": first triangle, "n": triangle count, "d": [x, y, z] size in mm}]}
"""
import json
import os
import sys

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from stl import mesh as stlmesh

GROUPS = ("frame", "panel", "roller", "bin")
COLORS = {"frame": (0.76, 0.78, 0.81), "panel": (0.89, 0.87, 0.83),
          "roller": (0.23, 0.25, 0.28), "bin": (0.18, 0.31, 0.85)}


def is_box(size):
    """A plastic crate: smallest side over 250 mm, largest side up to 700 mm.
    (A frame assembly can also be bulky, e.g. an 800 x 800 x 800 mm table frame, so cap the size.)"""
    s = np.sort(size)[::-1]
    return s[2] > 25 and s[0] <= 70


def classify(size, bbox, boxes):
    s = np.sort(size)[::-1]
    is_wheel = abs(s[0] - 4) < 0.3 and abs(s[2] - 2.5) < 0.3
    is_axle = abs(s[0] - 3.7) < 0.3 and s[1] < 0.6
    is_rail = abs(s[0] - 51.5) < 0.5 and s[1] > 3 and s[2] < 1
    if is_wheel or is_axle or is_rail:
        return "roller"
    if is_box(size):
        return "bin"
    lo, hi = bbox
    for blo, bhi in boxes:
        if np.all(lo >= blo - 1.5) and np.all(hi <= bhi + 1.5):
            return "bin"
    if s[2] <= 2.5 and s[1] >= 40:
        return "panel"
    return "frame"


def render_thumb(world, groups_per_tri, path, px=(320, 240)):
    """Small shaded picture of the model from the front-right, transparent background."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.collections import PolyCollection

    flat = world.reshape(-1, 3)
    center = (flat.min(0) + flat.max(0)) / 2
    radius = np.linalg.norm(flat.max(0) - flat.min(0)) / 2
    d = np.array([1, 0.85, 1.25]); d /= np.linalg.norm(d)          # same as the viewer's iso view (Y up)
    z = -d
    x = np.cross(z, [0, 1, 0]); x /= np.linalg.norm(x)
    y = np.cross(z, x)
    rel = world - (center + d * radius * 4)
    cx, cy, cz = rel @ x, rel @ y, rel @ z
    sx, sy = cx / cz, -cy / cz
    n = np.cross(world[:, 1] - world[:, 0], world[:, 2] - world[:, 0])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    light = -z - 0.6 * y + 0.3 * x; light /= np.linalg.norm(light)
    shade = 0.45 + 0.55 * np.abs(n @ light)
    base = np.array([COLORS[g] for g in groups_per_tri])
    cols = np.clip(base * shade[:, None], 0, 1)
    order = np.argsort(-cz.mean(1))
    fig = plt.figure(figsize=(px[0] / 100, px[1] / 100), dpi=100)
    ax = fig.add_axes([0, 0, 1, 1]); ax.axis("off")
    ax.add_collection(PolyCollection(np.stack([sx, sy], -1)[order], facecolors=cols[order],
                                     edgecolors=cols[order], linewidths=0.2))
    w, h = sx.max() - sx.min(), sy.max() - sy.min()
    pad = 0.06 * max(w, h)
    ax.set_xlim(sx.min() - pad, sx.max() + pad); ax.set_ylim(sy.min() - pad, sy.max() + pad)
    ax.set_aspect("equal")
    fig.savefig(path, transparent=True); plt.close(fig)


def main(stl_path, out_dir):
    tri = stlmesh.Mesh.from_file(stl_path).vectors.astype(np.float64)  # (n, 3, 3), cm, Z up
    flat = tri.reshape(-1, 3)
    _, vid = np.unique(np.round(flat * 1000).astype(np.int64), axis=0, return_inverse=True)
    vid = vid.reshape(-1, 3)
    n = vid.max() + 1
    rows = np.concatenate([vid[:, 0], vid[:, 1], vid[:, 2]])
    cols = np.concatenate([vid[:, 1], vid[:, 2], vid[:, 0]])
    k, label = connected_components(coo_matrix((np.ones(len(rows)), (rows, cols)), shape=(n, n)), directed=False)
    tri_comp = label[vid[:, 0]]

    bbox = [(tri[tri_comp == i].reshape(-1, 3).min(0), tri[tri_comp == i].reshape(-1, 3).max(0)) for i in range(k)]
    size = [b[1] - b[0] for b in bbox]
    boxes = [bbox[i] for i in range(k) if is_box(size[i])]
    group = {i: classify(size[i], bbox[i], boxes) for i in range(k)}

    lo, hi = flat.min(0), flat.max(0)
    ctr = (lo + hi) / 2
    world = tri - np.array([ctr[0], ctr[1], lo[2]])
    world = np.stack([world[..., 0], world[..., 2], -world[..., 1]], -1)  # Z up -> Y up

    order, parts, tri_group, start = [], [], [], 0
    for g in GROUPS:
        for i in range(k):
            if group[i] != g:
                continue
            idx = np.where(tri_comp == i)[0]
            order.append(idx)
            tri_group += [g] * len(idx)
            parts.append({"c": g, "s": start, "n": int(len(idx)), "d": [round(float(v) * 10, 1) for v in size[i]]})
            start += len(idx)
    order = np.concatenate(order)

    os.makedirs(out_dir, exist_ok=True)
    world[order].astype("<f4").tofile(os.path.join(out_dir, "model.bin"))
    with open(os.path.join(out_dir, "parts.json"), "w") as f:
        json.dump({"unit": "cm", "extent_mm": [round(float(e) * 10, 1) for e in (hi - lo)],
                   "tris": int(len(order)), "parts": parts}, f, separators=(",", ":"))
    render_thumb(world[order], tri_group, os.path.join(out_dir, "thumb.png"))
    counts = {g: sum(1 for p in parts if p["c"] == g) for g in GROUPS}
    print(f"{len(order)} triangles, {k} parts {counts}, size {np.round((hi - lo) * 10)} mm -> {out_dir}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
