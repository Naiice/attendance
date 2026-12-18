"""Convert a SketchUp STL export into the files std-shelf.html loads.

Usage:
    pip install numpy numpy-stl scipy matplotlib
    python std-shelf/tools/stl_to_shelf.py "Indoor Rack.stl" std-shelf/indoor-rack

Writes <out_dir>/model.bin, <out_dir>/parts.json and <out_dir>/thumb.png (the picture on the
model's tab), then add an entry to std-shelf/shelves.json pointing at <out_dir>/.

Input: binary or ASCII STL exported from SketchUp in centimetres (SketchUp's default).

How parts are found
  1. The mesh is split by connectivity.
  2. SketchUp merges profiles that touch into one mesh, so every frame mesh is split again into
     straight bars: axis-aligned triangle edges are joined into full-length lines, lines with the
     same start/end that fit in a 43 x 43 mm square form one bar, and whatever is left (brackets,
     clips) becomes separate pieces.
  3. Each piece is sorted into a group the viewer can toggle:
       roller : roller wheels (~40 x 40 x 25 mm), axles (~37 x 4 x 4 mm), and any channel that
                holds the centres of 5 or more wheels (the track body)
       bin    : a plastic box (smallest side over 250 mm, largest up to 700 mm) and every part inside it
       panel  : flat plates such as a table top, side plate or trolley deck (<= 25 mm thick, or
                <= 60 mm and under 5% of its width; other sides >= 400 mm). Walls merged into one
                mesh (a trolley's back and sides) are split into one plate each.
       load   : goods sitting on the rack that are not a box, e.g. a stack of foam or cabinet
                panels on a trolley (a non-bar piece whose smallest side is over 250 mm or whose
                longest side is 600 mm or more), plus hairline marks drawn on them.
                All load pieces move together when the viewer explodes the model.
       frame  : everything else (aluminium profiles, brackets)
  4. Pieces that belong together move together when the viewer explodes the model:
     a box with its parts, a roller track with its wheels and axles. Every other piece moves alone.
  5. Each piece is measured with the tightest box: axis-aligned, or turned along the piece
     when that is smaller (a sloped roller track), so lengths are true lengths.

model.bin  : little-endian float32 triangles (x, y, z per vertex), Y up, centred on the floor,
             sorted by group (frame, panel, roller, bin, load) then by explode unit; each piece contiguous.
parts.json : {"unit": "cm", "extent_mm": [depth, length, height], "tris": N, "parts": [part, ...]}
  part = {"c": group, "s": first triangle, "n": triangle count,
          "d": [length, width, height] in mm (largest first),
          "u": index of the first part of its explode unit,
          "o": [cx, cy, cz, ax, ay, az, bx, by, bz, wx, wy, wz, ha, hb, hw]}
          o = measuring box in viewer space (cm): centre, three unit axes (a = length), half sizes.
"""
import collections
import json
import os
import sys

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from stl import mesh as stlmesh

GROUPS = ("frame", "panel", "roller", "bin", "load")
COLORS = {"frame": (0.76, 0.78, 0.81), "panel": (0.89, 0.87, 0.83),
          "roller": (0.23, 0.25, 0.28), "bin": (0.18, 0.31, 0.85), "load": (0.94, 0.89, 0.71)}


# ---------------------------------------------------------------- mesh helpers
def components(tri):
    """Connected components of a triangle soup (n, 3, 3). Returns (count, label per triangle)."""
    flat = tri.reshape(-1, 3)
    _, vid = np.unique(np.round(flat * 1000).astype(np.int64), axis=0, return_inverse=True)
    vid = vid.reshape(-1, 3)
    n = vid.max() + 1
    rows = np.concatenate([vid[:, 0], vid[:, 1], vid[:, 2]])
    cols = np.concatenate([vid[:, 1], vid[:, 2], vid[:, 0]])
    k, label = connected_components(coo_matrix((np.ones(len(rows)), (rows, cols)), shape=(n, n)), directed=False)
    return k, label[vid[:, 0]]


def aabb(tri):
    p = tri.reshape(-1, 3)
    return p.min(0), p.max(0)


def is_box(size):
    """A plastic crate: smallest side over 250 mm, largest side up to 700 mm.
    (A frame assembly can also be bulky, e.g. an 800 x 800 x 800 mm table frame, so cap the size.)"""
    s = np.sort(size)[::-1]
    return s[2] > 25 and s[0] <= 70


def small_kind(size):
    s = np.sort(size)[::-1]
    if abs(s[0] - 4) < 0.3 and abs(s[2] - 2.5) < 0.3:
        return "wheel"
    if abs(s[0] - 3.7) < 0.3 and s[1] < 0.6:
        return "axle"
    return None


def inside(lo, hi, blo, bhi, tol):
    return bool(np.all(lo >= blo - tol) and np.all(hi <= bhi + tol))


# ---------------------------------------------------------------- frame splitting
def split_frame(tri, min_len=8.0, max_cross=4.3, min_cross=1.5, tol=0.05):
    """Split one merged frame mesh into straight bars plus leftover pieces (lists of triangle indices)."""
    lines = collections.defaultdict(list)
    for a0, a1 in ((0, 1), (1, 2), (2, 0)):
        v = tri[:, a1] - tri[:, a0]
        length = np.linalg.norm(v, axis=1)
        ax = np.abs(v).argmax(1)
        straight = np.abs(v)[np.arange(len(tri)), ax] / np.maximum(length, 1e-9) > 0.9999
        for i in np.where((length >= min_len) & straight)[0]:
            a, p, q = ax[i], tri[i, a0], tri[i, a1]
            lines[(a, round(p[(a + 1) % 3], 2), round(p[(a + 2) % 3], 2))].append((min(p[a], q[a]), max(p[a], q[a])))
    groups = collections.defaultdict(list)
    for (a, c1, c2), iv in lines.items():          # join touching collinear segments
        iv.sort()
        cs, ce = iv[0]
        for s, e in iv[1:] + [(np.inf, np.inf)]:
            if s <= ce + tol:
                ce = max(ce, e)
                continue
            if ce - cs >= min_len:
                groups[(a, round(cs, 1), round(ce, 1))].append((c1, c2))
            cs, ce = s, e
    bars = []
    for (a, s, e), cc in groups.items():           # same span + fits in a profile square -> one bar
        clusters = []
        for c1, c2 in sorted(cc):
            for cl in clusters:
                if max(cl[1], c1) - min(cl[0], c1) <= max_cross and max(cl[3], c2) - min(cl[2], c2) <= max_cross:
                    cl[:] = [min(cl[0], c1), max(cl[1], c1), min(cl[2], c2), max(cl[3], c2)]
                    break
            else:
                clusters.append([c1, c1, c2, c2])
        for c1lo, c1hi, c2lo, c2hi in clusters:
            if c1hi - c1lo >= min_cross and c2hi - c2lo >= min_cross:
                lo, hi = np.zeros(3), np.zeros(3)
                lo[a], hi[a] = s, e
                lo[(a + 1) % 3], hi[(a + 1) % 3] = c1lo, c1hi
                lo[(a + 2) % 3], hi[(a + 2) % 3] = c2lo, c2hi
                bars.append((lo, hi))
    tlo, thi = tri.min(1), tri.max(1)
    owner = np.full(len(tri), -1)
    best = np.full(len(tri), np.inf)
    for b, (lo, hi) in enumerate(bars):            # each triangle -> smallest bar box holding it
        hit = np.all(tlo >= lo - tol, 1) & np.all(thi <= hi + tol, 1)
        vol = np.prod(hi - lo)
        upd = hit & (vol < best)
        owner[upd], best[upd] = b, vol
    pieces = [np.where(owner == b)[0] for b in range(len(bars)) if (owner == b).any()]
    n_bars = len(pieces)
    rest = np.where(owner == -1)[0]
    if len(rest):
        k, lab = components(tri[rest])
        pieces += [rest[lab == i] for i in range(k)]
    return pieces, n_bars


def true_size(tri):
    """Side lengths of the tightest measuring box (a diagonal wire is thin even if its
    axis-aligned box is not)."""
    return 2 * measure(tri)[2]


def leftover_group(size):
    """Group for a piece of a frame mesh that is not a straight bar (size = true_size)."""
    s = np.sort(size)
    if s[1] < 0.2:
        return "frame"                              # hair-thin wire (e.g. a net), however long
    if s[1] >= 40 and (s[0] <= 2.5 or (s[0] <= 6 and s[0] <= 0.05 * s[1])):
        return "panel"                              # a plate or a thin deck fixed to the frame
    if s[1] <= 6 and s[1] <= 1.3 * s[0] and s[2] >= 10 * s[1]:
        return "frame"                              # a long profile at an angle (a sloped bar)
    if s[0] > 25 or s[2] >= 60:
        return "load"                               # goods resting on it: a foam stack, cabinet panels
    return "frame"                                  # brackets, clips, hooks, handles, casters


def split_plates(tri, max_thick=6.0, min_side=40.0, tol=0.05):
    """Split a mesh made of flat plates merged at their edges (e.g. the back and side walls of a
    trolley) into one piece per plate. Returns (plates, rest) or None when it is not that:
    it must give 2+ plates facing different ways that cover 90% of the triangles, so a stack of
    parallel sheets (foam) stays whole."""
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    slabs = []
    for a in range(3):
        o = [d for d in range(3) if d != a]
        face = np.where(np.abs(n[:, a]) > 0.999)[0]
        planes = collections.defaultdict(list)
        for i in face:
            planes[round(float(tri[i, 0, a]) / tol) * tol].append(i)
        coords = sorted(planes)
        used = set()
        for ia, c1 in enumerate(coords):           # pair each plane with the next one a plate's thickness away
            if c1 in used:
                continue
            p1 = tri[planes[c1]].reshape(-1, 3)
            paired = False
            for c2 in coords[ia + 1:]:
                if c2 - c1 > max_thick:
                    break
                if c2 in used:
                    continue
                p2 = tri[planes[c2]].reshape(-1, 3)
                lo = np.maximum(p1.min(0), p2.min(0))[o]
                hi = np.minimum(p1.max(0), p2.max(0))[o]
                span = np.maximum(p1.max(0), p2.max(0))[o] - np.minimum(p1.min(0), p2.min(0))[o]
                if np.all(hi - lo >= 0.8 * span) and np.all(span >= min_side):
                    blo = np.minimum(p1.min(0), p2.min(0)); bhi = np.maximum(p1.max(0), p2.max(0))
                    slabs.append((a, blo, bhi))
                    used.update((c1, c2))
                    paired = True
                    break
            if not paired and np.all(p1.max(0)[o] - p1.min(0)[o] >= min_side):
                slabs.append((a, p1.min(0), p1.max(0)))    # a sheet with no thickness (one surface)
                used.add(c1)
    if len(slabs) < 2 or len({a for a, _, _ in slabs}) < 2:
        return None
    # sheets on all six sides of the bounding box make a closed box (a packing case): keep it whole
    blo, bhi = tri.reshape(-1, 3).min(0), tri.reshape(-1, 3).max(0)
    closed = all(any(a == ax and lo[ax] <= blo[ax] + 0.5 for a, lo, _ in slabs) and
                 any(a == ax and hi[ax] >= bhi[ax] - 0.5 for a, _, hi in slabs) for ax in range(3))
    if closed:
        return None
    tlo, thi = tri.min(1), tri.max(1)
    owner = np.full(len(tri), -1)
    best = np.full(len(tri), np.inf)
    for b, (_, lo, hi) in enumerate(slabs):
        hit = np.all(tlo >= lo - tol, 1) & np.all(thi <= hi + tol, 1)
        vol = np.prod(np.maximum(hi - lo, 1e-6))
        upd = hit & (vol < best)
        owner[upd], best[upd] = b, vol
    if (owner >= 0).mean() < 0.9:
        return None
    plates = [np.where(owner == b)[0] for b in range(len(slabs)) if (owner == b).any()]
    return plates, np.where(owner == -1)[0]


# ---------------------------------------------------------------- measuring box
def measure(tri):
    """Tightest of the axis-aligned box and a box turned along the piece (PCA).
    Returns centre, axes (3x3 rows, length axis first), half sizes."""
    p = np.unique(np.round(tri.reshape(-1, 3), 4), axis=0)
    candidates = [np.eye(3)]
    if len(p) >= 4:
        w, v = np.linalg.eigh(np.cov((p - p.mean(0)).T))
        candidates.append(v[:, ::-1].T)
    best = None
    for axes in candidates:
        q = p @ axes.T
        lo, hi = q.min(0), q.max(0)
        vol = np.prod(np.maximum(hi - lo, 1e-6))
        if best is None or vol < best[0] - 1e-6:
            best = (vol, axes, lo, hi)
    _, axes, lo, hi = best
    half = (hi - lo) / 2
    centre = ((lo + hi) / 2) @ axes
    order = np.argsort(-half)
    return centre, axes[order], half[order]


# ---------------------------------------------------------------- thumbnail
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


# ---------------------------------------------------------------- main
def main(stl_path, out_dir):
    tri = stlmesh.Mesh.from_file(stl_path).vectors.astype(np.float64)  # (n, 3, 3), cm, Z up
    # Export in cm is expected. A shelf over 10 m means the STL was exported in mm: convert it.
    if np.ptp(tri.reshape(-1, 3), axis=0).max() > 1000:
        tri = tri / 10.0
        print("STL looks like it is in mm (over 10 m in cm) - converted to cm")
    k, tri_comp = components(tri)
    comp_idx = [np.where(tri_comp == i)[0] for i in range(k)]
    box = [aabb(tri[ix]) for ix in comp_idx]
    size = [hi - lo for lo, hi in box]
    kind = [small_kind(s) for s in size]
    centre = [(lo + hi) / 2 for lo, hi in box]

    def nearest(i, holders):                        # boxes side by side overlap: take the closest one
        return min(holders, key=lambda j: np.linalg.norm(centre[i] - centre[j]), default=None)

    # 1. group per connected mesh
    bins = [i for i in range(k) if is_box(size[i])]
    wheels = [i for i in range(k) if kind[i] == "wheel"]

    def holds(j, i, tol=0.5):                       # centre of mesh i lies inside the box of mesh j
        return bool(np.all(centre[i] >= box[j][0] - tol) and np.all(centre[i] <= box[j][1] + tol))

    group, parent = {}, {}
    for i in range(k):
        if kind[i]:
            group[i] = "roller"
        elif i in bins:
            group[i] = "bin"
        else:
            holder = nearest(i, [j for j in bins if inside(*box[i], *box[j], 1.5)])
            if holder is not None:
                group[i], parent[i] = "bin", holder
            elif np.sort(size[i])[0] <= 2.5 and np.sort(size[i])[1] >= 40:
                group[i] = "panel"
            elif sum(holds(i, w) for w in wheels) >= 5:
                group[i] = "roller"                # track body holding the wheels (wheels may stick out)
            else:
                group[i] = "frame"
    tracks = [i for i in range(k) if group[i] == "roller" and not kind[i]]
    for i in range(k):                              # wheels and axles -> their track body
        if kind[i]:
            holder = nearest(i, [j for j in tracks if holds(j, i)])
            if holder is not None:
                parent[i] = holder

    # 2. pieces (frame meshes are split into single bars; what is left is grouped by its shape)
    pieces = []                                     # (group, unit head comp, triangle indices)
    def add_leftover(i, ix):                        # a non-bar piece of frame mesh i (ix = triangle indices)
        size = np.subtract(*aabb(tri[ix])[::-1])
        if np.sort(size)[0] > 25:                   # bulky: merged walls are split into plates
            split = split_plates(tri[ix])
            if split is not None:
                plates, rest = split
                for p in plates:
                    pieces.append(("panel", ("piece", i, int(ix[p[0]])), ix[p]))
                if len(rest):
                    k2, lab2 = components(tri[ix[rest]])
                    for j in range(k2):
                        sub = ix[rest[lab2 == j]]
                        pieces.append((leftover_group(true_size(tri[sub])), ("piece", i, int(sub[0])), sub))
                return
        pieces.append((leftover_group(true_size(tri[ix])), ("piece", i, int(ix[0])), ix))

    for i in range(k):
        if group[i] == "frame":
            subs, n_bars = split_frame(tri[comp_idx[i]])
            for n, sub in enumerate(subs):
                if n < n_bars:
                    pieces.append(("frame", ("piece", i, int(sub[0])), comp_idx[i][sub]))
                else:
                    add_leftover(i, comp_idx[i][sub])
        else:
            pieces.append((group[i], ("comp", parent.get(i, i)), comp_idx[i]))

    # goods on the rack: hairline bits drawn on them (straps, markings) belong to them, and all goods
    # move as one block when exploding (a trolley can carry 1,000+ parts)
    loads = [aabb(tri[ix]) for g, _, ix in pieces if g == "load"]
    for n, (g, u, ix) in enumerate(pieces):
        if g == "frame" and np.sort(true_size(tri[ix]))[1] < 0.2 \
                and any(inside(*aabb(tri[ix]), lo, hi, 1.0) for lo, hi in loads):
            pieces[n] = ("load", u, ix)
    def unit_of(g, u, ix):
        if g == "load":
            return ("load",)
        if g == "frame" and np.sort(true_size(tri[ix]))[1] < 0.2:
            return ("wire",)                        # hair-thin wires (a net) move together
        return u
    pieces = [(g, unit_of(g, u, ix), ix) for g, u, ix in pieces]

    # 3. order: group, then explode unit, so each unit is contiguous
    unit_keys = {}
    for g, u, _ in pieces:
        unit_keys.setdefault(u, len(unit_keys))
    pieces.sort(key=lambda p: (GROUPS.index(p[0]), unit_keys[p[1]]))

    lo, hi = aabb(tri)
    ctr = (lo + hi) / 2
    shift = np.array([ctr[0], ctr[1], lo[2]])

    def to_view(v):                                 # Z up -> Y up, centred on the floor
        v = v - shift
        return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)

    world = to_view(tri)
    order, parts, tri_group, start, unit_first = [], [], [], 0, {}
    for g, u, ix in pieces:
        c, axes, half = measure(world[ix])
        unit_first.setdefault(u, len(parts))
        parts.append({
            "c": g, "s": start, "n": int(len(ix)),
            "d": [round(float(h) * 20, 1) for h in half],
            "u": unit_first[u],
            "o": [round(float(v), 3) for v in (*c, *axes.reshape(-1), *half)],
        })
        order.append(ix)
        tri_group += [g] * len(ix)
        start += len(ix)
    order = np.concatenate(order)

    os.makedirs(out_dir, exist_ok=True)
    world[order].astype("<f4").tofile(os.path.join(out_dir, "model.bin"))
    with open(os.path.join(out_dir, "parts.json"), "w") as f:
        json.dump({"unit": "cm", "extent_mm": [round(float(e) * 10, 1) for e in (hi - lo)],
                   "tris": int(len(order)), "parts": parts}, f, separators=(",", ":"))
    render_thumb(world[order], tri_group, os.path.join(out_dir, "thumb.png"))
    counts = {g: sum(1 for p in parts if p["c"] == g) for g in GROUPS}
    units = len(set(p["u"] for p in parts))
    print(f"{len(order)} triangles, {len(parts)} pieces {counts}, {units} explode units, "
          f"size {np.round((hi - lo) * 10)} mm -> {out_dir}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
