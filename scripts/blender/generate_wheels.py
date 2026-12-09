"""
Procedural wheel generator (Blender 5.x, bpy).

Run headless:
  blender --background --python scripts/blender/generate_wheels.py -- --only chiron --out <project root>

For each model:
  public/models/<id>.glb   glTF binary, Draco, modifiers applied, with materials
  public/wheels/<id>.jpg   2048x2048 front render, black background, same light for all

Axes: wheel axis = Y, face looks toward -Y (camera at -Y). Units: metres.
Depth "y" grows from the face toward the back of the wheel.
"""

import argparse
import math
import os
import sys

import bmesh
import bpy
from mathutils import Euler, Vector

# --------------------------------------------------------------------------------------
# Models (keep in sync with src/data/models.ts: ids and order)
# spokes: builder key; color: base RGB of the painted parts
# --------------------------------------------------------------------------------------
MODELS = {
    "chiron": {"spokes": "y6", "color": (0.02, 0.02, 0.022), "lip": (0.12, 0.12, 0.125)},
    "veyron": {"spokes": "straight6", "color": (0.55, 0.56, 0.58), "lip": (0.8, 0.8, 0.82)},
    "divo": {"spokes": "straight10", "color": (0.02, 0.02, 0.022), "lip": (0.75, 0.75, 0.77)},
    "bolide": {"spokes": "double7", "color": (0.03, 0.03, 0.035), "lip": (0.7, 0.7, 0.72)},
    "mistral": {"spokes": "y5", "color": (0.35, 0.36, 0.38), "lip": (0.8, 0.8, 0.82)},
    "tourbillon": {"spokes": "straight14", "color": (0.06, 0.06, 0.065), "lip": (0.8, 0.8, 0.82)},
}

# --------------------------------------------------------------------------------------
# Geometry constants (20" wheel, ~0.508 m)
# --------------------------------------------------------------------------------------
R_OUT = 0.256  # outer lip radius
R_SPOKE_START = 0.065  # inside the hub
R_SPOKE_END = 0.238  # buried in the rim's inner surface
HUB_R = 0.072
HUB_FRONT = 0.028
SPOKE_THICK = 0.024
SCREW_STEPS = 128
LIGHT_POWER = 55  # W per light (6 lights)


def log(*a):
    print("[wheels]", *a, flush=True)


# --------------------------------------------------------------------------------------
# Args
# --------------------------------------------------------------------------------------
def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--only", default=None, help="model id; all models if omitted")
    p.add_argument("--out", required=True, help="project root")
    return p.parse_args(argv)


# --------------------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------------------
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mesh_object(name, verts, edges=(), faces=()):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], list(edges), list(faces))
    me.update()
    return link(bpy.data.objects.new(name, me))


def apply_all(obj):
    """Bake the modifier stack into the mesh (works in background mode)."""
    dg = bpy.context.evaluated_depsgraph_get()
    new = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    old = obj.data
    obj.modifiers.clear()
    obj.data = new
    bpy.data.meshes.remove(old)


def recalc_normals(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()


def finish(obj, triangulate=False):
    """
    Clean shading: Merge by Distance -> (optional beauty triangulation) ->
    Smooth by Angle 30deg (edges sharper than that marked sharp, faces smooth) ->
    Weighted Normal (keep sharp; kept as modifier, applied on export).
    """
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if triangulate:
        bmesh.ops.triangulate(bm, faces=bm.faces, quad_method="BEAUTY", ngon_method="BEAUTY")
    limit = math.radians(30.0)
    for e in bm.edges:
        e.smooth = e.is_manifold and e.calc_face_angle(0.0) <= limit
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(obj.data)
    bm.free()
    wn = obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    wn.mode = "FACE_AREA"
    wn.keep_sharp = True


def bevel(obj, width, segments, angle_deg=30.0):
    m = obj.modifiers.new("Bevel", "BEVEL")
    m.width = width
    m.segments = segments
    m.limit_method = "ANGLE"
    m.angle_limit = math.radians(angle_deg)
    return m


def material(name, color, metallic, roughness):
    mat = bpy.data.materials.new(name)
    if hasattr(mat, "use_nodes"):
        mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


# --------------------------------------------------------------------------------------
# Rim: closed profile (r, depth) spun around Y
# --------------------------------------------------------------------------------------
RIM_PROFILE = [
    # front lip (face side)
    (0.236, -0.012),
    (0.250, -0.012),
    (0.2545, -0.010),
    (0.256, -0.005),
    (0.256, 0.010),
    # front flange -> bead seat -> drop into drum
    (0.247, 0.020),
    (0.241, 0.030),
    (0.237, 0.050),
    (0.216, 0.070),
    (0.210, 0.090),
    # drum
    (0.210, 0.180),
    # rear bead seat + flange
    (0.222, 0.195),
    (0.237, 0.200),
    (0.246, 0.205),
    (0.250, 0.214),
    (0.246, 0.222),
    # back along the inside
    (0.233, 0.213),
    (0.226, 0.200),
    (0.202, 0.186),
    (0.200, 0.090),
    (0.205, 0.065),
    (0.222, 0.040),
    (0.226, 0.020),
    (0.228, 0.002),
    (0.231, -0.008),
]


def build_rim(paint, polished):
    verts = [Vector((r, y, 0.0)) for r, y in RIM_PROFILE]
    n = len(verts)
    edges = [(i, (i + 1) % n) for i in range(n)]
    rim = mesh_object("rim", verts, edges)

    screw = rim.modifiers.new("Spin", "SCREW")
    screw.axis = "Y"
    screw.angle = math.tau
    screw.steps = SCREW_STEPS
    screw.render_steps = SCREW_STEPS
    screw.screw_offset = 0.0
    screw.use_merge_vertices = True
    screw.use_normal_calculate = True
    bevel(rim, 0.0012, 2, 35.0)  # rounded profile corners
    apply_all(rim)
    recalc_normals(rim)

    # polished front lip: faces at the very front, outer part
    rim.data.materials.clear()  # boolean/primitives can leave empty slots
    rim.data.materials.append(paint)
    rim.data.materials.append(polished)
    for p in rim.data.polygons:
        c = p.center
        if c.y < 0.004 and math.hypot(c.x, c.z) > 0.2335:
            p.material_index = 1
    finish(rim)
    return rim


# --------------------------------------------------------------------------------------
# Spokes
# --------------------------------------------------------------------------------------
def spoke_depth(r):
    """Concave face: spokes sit deeper toward the hub."""
    s = min(max((r - R_SPOKE_START) / (R_SPOKE_END - R_SPOKE_START), 0.0), 1.0)
    return 0.002 + 0.028 * (1.0 - s) ** 1.5


def polar(r, th):
    return Vector((r * math.sin(th), 0.0, r * math.cos(th)))


def lerp(a, b, t):
    return a + (b - a) * t


def find_root(f, lo, hi, it=60):
    """First r in [lo, hi] where f(r) >= 0 (f increasing there). Bisection."""
    for _ in range(it):
        mid = (lo + hi) / 2
        if f(mid) >= 0:
            hi = mid
        else:
            lo = mid
    return hi


def fill_contours(bm, loops):
    """
    loops = [outer, hole, ...], each a list of (r, theta). Builds one flat 2D polygon
    (with holes) by triangle fill, then pushes vertices back by spoke_depth (concavity).
    """
    edges = []
    for loop in loops:
        vs = [bm.verts.new(polar(r, th)) for r, th in loop]
        edges += [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges)
    # break up long thin fill triangles so the concave surface shades smoothly
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    bmesh.ops.beautify_fill(bm, faces=bm.faces[:], edges=bm.edges[:])
    for v in bm.verts:
        v.co.y = spoke_depth(math.hypot(v.co.x, v.co.z))
    bm.normal_update()
    for f in bm.faces:
        if f.normal.y > 0:  # front must face the camera (-Y)
            f.normal_flip()


def spoke_y(bm, count):
    """
    One Y spoke on the +Z axis as ONE closed 2D contour: trunk from the hub splits into
    two branches that run to the rim, with a thin bridge between the branches.
    The region trunk-crotch / branches / bridge is a hole in the same polygon.
    Edges are described as angles theta(r) (angular half-widths), so the union is exact.
    """
    r0, r1 = R_SPOKE_START, R_SPOKE_END
    half = math.pi / count
    spread = half * 0.36  # branch end angle from the spoke axis
    x_end = r1 * math.sin(spread)
    r_split = 0.12  # branches start leaving the axis here
    r_bridge, bridge_w = 0.200, 0.007

    def theta_b(r):
        """Branch centreline (+ side). Lateral offset eases in gently: x ~ t^1.25."""
        t = max((r - r_split) / (r1 - r_split), 0.0)
        return math.asin(min(x_end * t**1.25 / r, 1.0))

    def hb(r):  # branch angular half-width
        return lerp(0.022, 0.017, (r - r0) / (r1 - r0)) / 2 / r

    def ht(r):  # trunk angular half-width
        return lerp(0.036, 0.030, (r - r0) / (r1 - r0)) / 2 / r

    def outer(r):  # outer edge on the + side: union of trunk and branch
        return max(ht(r), theta_b(r) + hb(r))

    def inner(r):  # inner edge of the + branch (gap between branches is |theta| < inner)
        return theta_b(r) - hb(r)

    r_crotch = find_root(inner, r_split, r1)
    rb_lo, rb_hi = r_bridge - bridge_w / 2, r_bridge + bridge_w / 2

    def rs(lo, hi, step=0.002):
        n = max(int((hi - lo) / step), 1)
        return [lerp(lo, hi, i / n) for i in range(n + 1)]

    def arc(r, th_from, th_to, n=8):
        return [(r, lerp(th_from, th_to, i / n)) for i in range(n + 1)]

    # outer contour (counter-clockwise from the hub end, - side first)
    up = rs(r0, r1)
    loop = [(r, -outer(r)) for r in up]
    loop += arc(r1, -outer(r1), -inner(r1))[1:-1]
    loop += [(r, -inner(r)) for r in reversed(rs(rb_hi, r1))]
    loop += arc(rb_hi, -inner(rb_hi), inner(rb_hi))[1:-1]
    loop += [(r, inner(r)) for r in rs(rb_hi, r1)]
    loop += arc(r1, inner(r1), outer(r1))[1:-1]
    loop += [(r, outer(r)) for r in reversed(up)]
    loop += arc(r0, outer(r0), -outer(r0))[1:-1]

    # hole: crotch -> up the + inner edge -> under the bridge -> down the - inner edge
    hole = [(r_crotch, 0.0)]
    hole += [(r, inner(r)) for r in rs(r_crotch, rb_lo)[1:]]
    hole += arc(rb_lo, inner(rb_lo), -inner(rb_lo))[1:-1]
    hole += [(r, -inner(r)) for r in reversed(rs(r_crotch, rb_lo)[1:])]

    fill_contours(bm, [loop, hole])


SPOKE_BUILDERS = {"y6": (spoke_y, 6)}


def build_spokes(kind, paint):
    if kind not in SPOKE_BUILDERS:
        raise NotImplementedError(f"spoke type '{kind}' is not implemented yet")
    builder, count = SPOKE_BUILDERS[kind]

    me = bpy.data.meshes.new("spokes")
    bm = bmesh.new()
    builder(bm, count)
    bm.to_mesh(me)
    bm.free()
    spokes = link(bpy.data.objects.new("spokes", me))

    sol = spokes.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = SPOKE_THICK
    sol.offset = -1.0  # grow away from the face, toward +Y
    sol.use_even_offset = True
    bevel(spokes, 0.0025, 3, 30.0)

    pivot = link(bpy.data.objects.new("spoke_pivot", None))
    pivot.rotation_euler = Euler((0.0, math.tau / count, 0.0))
    arr = spokes.modifiers.new("Array", "ARRAY")
    arr.count = count
    arr.use_relative_offset = False
    arr.use_object_offset = True
    arr.offset_object = pivot

    apply_all(spokes)
    bpy.data.objects.remove(pivot)
    recalc_normals(spokes)
    spokes.data.materials.clear()  # boolean/primitives can leave empty slots
    spokes.data.materials.append(paint)
    finish(spokes)
    return spokes


# --------------------------------------------------------------------------------------
# Hub + centre cap
# --------------------------------------------------------------------------------------
def cylinder_y(name, radius, depth, y_center, verts=64):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=radius, depth=depth, location=(0, y_center, 0), rotation=(math.pi / 2, 0, 0)
    )
    o = bpy.context.active_object
    o.name = name
    return o


def build_hub(paint):
    depth = 0.05
    hub = cylinder_y("hub", HUB_R, depth, HUB_FRONT + depth / 2, verts=96)
    bevel(hub, 0.004, 3, 40.0)

    cutters = []
    for k in range(5):
        th = k * math.tau / 5
        c = cylinder_y(f"bolt_{k}", 0.0075, 0.2, HUB_FRONT, verts=32)
        c.location.x = 0.05 * math.sin(th)
        c.location.z = 0.05 * math.cos(th)
        b = hub.modifiers.new(f"Bolt{k}", "BOOLEAN")
        b.operation = "DIFFERENCE"
        b.solver = "EXACT"
        b.object = c
        cutters.append(c)

    apply_all(hub)
    for c in cutters:
        bpy.data.objects.remove(c)
    recalc_normals(hub)
    hub.data.materials.clear()  # boolean/primitives can leave empty slots
    hub.data.materials.append(paint)
    finish(hub)

    cap = cylinder_y("cap", 0.031, 0.012, HUB_FRONT - 0.004, verts=64)
    bevel(cap, 0.004, 4, 40.0)
    apply_all(cap)
    recalc_normals(cap)
    cap.data.materials.clear()  # boolean/primitives can leave empty slots
    cap.data.materials.append(paint)
    finish(cap)
    return [hub, cap]


# --------------------------------------------------------------------------------------
# Scene: world, lights, camera, render
# --------------------------------------------------------------------------------------
def setup_scene():
    scene = bpy.context.scene
    try:
        scene.render.engine = "BLENDER_EEVEE"
    except TypeError:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    if hasattr(scene, "eevee"):
        if hasattr(scene.eevee, "taa_render_samples"):
            scene.eevee.taa_render_samples = 64
        if hasattr(scene.eevee, "use_raytracing"):
            scene.eevee.use_raytracing = True

    r = scene.render
    r.resolution_x = r.resolution_y = 2048
    r.resolution_percentage = 100
    r.film_transparent = False
    r.image_settings.file_format = "JPEG"
    r.image_settings.color_mode = "RGB"
    r.image_settings.quality = 90

    # black world
    world = bpy.data.worlds.new("World")
    scene.world = world
    if hasattr(world, "use_nodes"):
        world.use_nodes = True
    bg = next((n for n in world.node_tree.nodes if n.type == "BACKGROUND"), None)
    if bg:
        bg.inputs["Color"].default_value = (0, 0, 0, 1)
        bg.inputs["Strength"].default_value = 0.0
    world.color = (0, 0, 0)

    # orthographic camera, straight on; disc ~90% of the frame
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = (2 * R_OUT) / 0.9
    cam = link(bpy.data.objects.new("cam", cam_data))
    cam.location = (0, -2.0, 0)
    cam.rotation_euler = Euler((math.pi / 2, 0, 0))
    scene.camera = cam

    # no lamp straight into the face planes: flat faces stay near-black,
    # only edges / bevels / the lip catch soft highlights
    def area(name, loc, size, power):
        d = bpy.data.lights.new(name, "AREA")
        d.size = size
        d.energy = power
        o = link(bpy.data.objects.new(name, d))
        o.location = loc
        o.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        return o

    # axisymmetric: 6 identical lights every 60deg, all ~50deg off the wheel axis,
    # so highlights look the same from every side and in-plane rotation is invisible
    dist, tilt = 1.4, math.radians(50)
    for k in range(6):
        phi = k * math.tau / 6
        rr = dist * math.sin(tilt)
        area(f"ring_{k}", (rr * math.cos(phi), -dist * math.cos(tilt), rr * math.sin(phi)), 0.9, LIGHT_POWER)

    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = -0.5


def triangle_count(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    total = 0
    for o in objs:
        me = o.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        total += len(me.loop_triangles)
        o.evaluated_get(dg).to_mesh_clear()
    return total


def export_glb(path, objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_cameras=False,
        export_lights=False,
    )


# --------------------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------------------
def generate(model_id, cfg, root):
    log(f"--- {model_id}")
    reset_scene()

    paint = material(f"{model_id}_paint", cfg["color"], 1.0, 0.3)
    polished = material(f"{model_id}_lip", cfg["lip"], 1.0, 0.1)

    parts = [build_rim(paint, polished), build_spokes(cfg["spokes"], paint), *build_hub(paint)]
    log("triangles:", triangle_count(parts))

    setup_scene()

    models_dir = os.path.join(root, "public", "models")
    wheels_dir = os.path.join(root, "public", "wheels")
    os.makedirs(models_dir, exist_ok=True)
    os.makedirs(wheels_dir, exist_ok=True)

    img = os.path.join(wheels_dir, f"{model_id}.jpg")
    bpy.context.scene.render.filepath = img
    bpy.ops.render.render(write_still=True)
    log("render:", img)

    glb = os.path.join(models_dir, f"{model_id}.glb")
    export_glb(glb, parts)
    log("glb:", glb)

    blend_dir = os.path.join(root, "design", "blend")
    os.makedirs(blend_dir, exist_ok=True)
    blend = os.path.join(blend_dir, f"{model_id}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend)
    log("blend:", blend)


def main():
    args = parse_args()
    root = os.path.abspath(args.out)
    ids = [args.only] if args.only else list(MODELS)
    for i in ids:
        if i not in MODELS:
            raise SystemExit(f"unknown model id: {i}")
        generate(i, MODELS[i], root)
    log("done")


if __name__ == "__main__":
    main()
