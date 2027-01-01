#!/usr/bin/env python3
"""
Flagship Industrial-Design Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the Scandinavian Ergonomic Walnut/Oak & Champagne-Brass Natural Boar-Bristle Carpet Brush:
  - Dense multi-row sculpted natural boar-bristle tufts (over 110 individually tapered tufts
    arranged in stadium rings + recessed warm bristle core) resting cleanly at Y = 0.000
  - Machined satin champagne-brass perimeter band collar with 6 flush micro brass pins
  - Ergonomically waisted honey-walnut / blonde-oak palm grip body with recessed thumb/finger
    contour groove, softly crowned satin back, and flush inlaid champagne-brass oval medallion

Canonical Coordinate Convention (1:1 in Three.js after +90 deg X root rotation & glTF Y-up export):
  Y = 0.000 : Exact bottom flat plane of the natural bristle tips touching the rug pile
  X         : Brush length (-0.95 .. +0.95, perpendicular to stroke direction)
  Z         : Brush width  (-0.46 .. +0.46)
"""
import math
import os
import sys
import bpy
import bmesh


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, rgba, metallic=0.0, roughness=0.35, coat=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (rgba[0], rgba[1], rgba[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    return mat


def set_smooth(obj, angle_deg=42.0):
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle_deg)
    mesh.update()


def apply_world_box_uv(obj, uv_scale=1.6):
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if ax >= ay and ax >= az:
                u, v = co.z * uv_scale, co.y * uv_scale
            elif ay >= ax and ay >= az:
                u, v = co.x * uv_scale, co.z * uv_scale
            else:
                u, v = co.x * uv_scale, co.y * uv_scale
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def finalize_mesh(name, bm, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth_angle=44.0):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    set_smooth(obj, smooth_angle)
    return obj


def stadium_ring_point(t, half_straight, radius, waist_pinch=0.0):
    """Parametric smooth rounded-stadium contour in XZ plane with optional ergonomic waist pinch."""
    # t in [0, 1) around perimeter; smooth rounded superellipse/peanut blend
    ang = t * 2.0 * math.pi
    ca = math.cos(ang)
    sa = math.sin(ang)
    # Stadium via smooth clamping + circular end caps
    x = ca * (half_straight + radius)
    # Flatten side curvature into clean stadium oval
    p = 2.6
    r_super = (abs(ca) ** p + abs(sa) ** p) ** (-1.0 / p)
    sx = ca * r_super * (half_straight + radius)
    sz = sa * r_super * radius
    # Gentle ergonomic peanut waist inward curve near x = 0
    waist = 1.0 - waist_pinch * math.exp(-((sx / (half_straight + radius)) ** 2) * 5.2)
    return sx, sz * waist


def build_lofted_stadium(name, stations, segs=64, mat=None, parent=None, cap_bottom=True, cap_top=True, smooth_angle=48.0):
    """
    Loft a smooth stadium solid along Y.
    stations: list of (y, half_straight, radius, waist_pinch, crown_y_boost)
    """
    bm = bmesh.new()
    rings = []
    for (y, hs, rad, pinch, dome) in stations:
        ring = []
        for s in range(segs):
            t = s / segs
            x, z = stadium_ring_point(t, hs, rad, pinch)
            # Subtle center arch across X for organic ergonomic palm fit
            arch = dome * (1.0 - 0.35 * min(1.0, (x / max(0.01, hs + rad)) ** 2))
            ring.append(bm.verts.new((x, y + arch, z)))
        rings.append(ring)

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r1[s], r1[sn], r0[sn]))

    if cap_bottom:
        y0 = stations[0][0]
        c0 = bm.verts.new((0.0, y0, 0.0))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[0][s], rings[0][sn], c0))

    if cap_top:
        y1 = stations[-1][0] + stations[-1][4]
        c1 = bm.verts.new((0.0, y1, 0.0))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[-1][sn], rings[-1][s], c1))

    return finalize_mesh(name, bm, mat=mat, parent=parent, smooth_angle=smooth_angle)


def build_groom_brush(out_glb):
    clear_scene()

    # Cohesive Scandinavian Craft palette (warm honey-oak/walnut + champagne brass + fine natural horsehair bristles)
    m_wood = make_pbr_mat("OakWoodGrip", (0.44, 0.25, 0.12), metallic=0.0, roughness=0.40, coat=0.24)
    m_brass = make_pbr_mat("ChampagneBrass", (0.76, 0.58, 0.30), metallic=0.88, roughness=0.22, coat=0.26)
    m_bristle_outer = make_pbr_mat("NaturalBristle", (0.19, 0.12, 0.07), metallic=0.0, roughness=0.86, coat=0.0)
    m_bristle_core = make_pbr_mat("DarkBristleCore", (0.10, 0.065, 0.038), metallic=0.0, roughness=0.92, coat=0.0)
    m_cavity = make_pbr_mat("DarkCavity", (0.06, 0.05, 0.04), metallic=0.08, roughness=0.68, coat=0.0)

    root = bpy.data.objects.new("GroomBrushRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. SOLID RECESSED INNER BRISTLE CORE (Y = 0.010 .. 0.315)
    #    Ensures zero see-through gaps behind the fine sculpted bristle tufts!
    # =========================================================
    build_lofted_stadium(
        "BristleInnerCore",
        [
            (0.010, 0.44, 0.35, 0.085, 0.0),
            (0.160, 0.43, 0.34, 0.090, 0.0),
            (0.315, 0.42, 0.33, 0.095, 0.0),
        ],
        segs=52,
        mat=m_bristle_core,
        parent=root,
        cap_bottom=True,
        cap_top=False,
        smooth_angle=48.0,
    )

    # =========================================================
    # 2. SCULPTED DENSE FINE NATURAL BRISTLE TUFTS (Y = 0.000 .. 0.322)
    #    144 fine slender tapered bristle tufts hugging the wooden collar for authentic horsehair texture
    # =========================================================
    bm_tufts = bmesh.new()

    def add_tuft(cx, cz, flare_x, flare_z, r_top=0.025, r_bot=0.031, segs=6):
        stations = [
            (0.000, cx + flare_x,        cz + flare_z,        r_bot),
            (0.090, cx + flare_x * 0.68, cz + flare_z * 0.68, r_bot * 0.94),
            (0.220, cx + flare_x * 0.22, cz + flare_z * 0.22, r_top * 1.04),
            (0.322, cx,                  cz,                  r_top),
        ]
        rings = []
        for (sy, sx, sz, sr) in stations:
            ring = []
            for s in range(segs):
                a = (2.0 * math.pi * s) / segs
                ring.append(bm_tufts.verts.new((sx + math.cos(a) * sr, sy, sz + math.sin(a) * sr)))
            rings.append(ring)
        for k in range(len(rings) - 1):
            r0, r1 = rings[k], rings[k + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                bm_tufts.faces.new((r0[s], r1[s], r1[sn], r0[sn]))
        c0 = bm_tufts.verts.new((cx + flare_x, 0.000, cz + flare_z))
        for s in range(segs):
            sn = (s + 1) % segs
            bm_tufts.faces.new((rings[0][s], rings[0][sn], c0))

    # Outer ring: 78 fine slightly outward-flared bristle tufts
    n_outer = 78
    for i in range(n_outer):
        t = i / n_outer
        x, z = stadium_ring_point(t, 0.445, 0.375, 0.088)
        nlen = max(0.01, math.hypot(x * 0.55, z))
        jitter = 0.008 * math.sin(i * 11.7)
        fx = (x * 0.55 / nlen) * (0.044 + jitter)
        fz = (z / nlen) * (0.044 + jitter)
        add_tuft(x, z, fx, fz, r_top=0.024, r_bot=0.029, segs=6)

    # Second ring: 52 dense fine tufts nestled right behind outer row
    n_mid = 52
    for i in range(n_mid):
        t = (i + 0.5) / n_mid
        x, z = stadium_ring_point(t, 0.405, 0.315, 0.085)
        nlen = max(0.01, math.hypot(x * 0.55, z))
        fx = (x * 0.55 / nlen) * 0.022
        fz = (z / nlen) * 0.022
        add_tuft(x, z, fx, fz, r_top=0.027, r_bot=0.032, segs=6)

    # Inner spine tufts: 14 tufts
    for i in range(14):
        x = -0.52 + (1.04 * i) / 13.0
        add_tuft(x, 0.0, 0.0, 0.0, r_top=0.036, r_bot=0.040, segs=6)

    finalize_mesh("NaturalBristleTufts", bm_tufts, mat=m_bristle_outer, parent=root, smooth_angle=52.0)

    # Recessed dark shadow seating seam between bristles and brass collar
    build_lofted_stadium(
        "BristleSeamGasket",
        [
            (0.305, 0.45, 0.39, 0.09, 0.0),
            (0.324, 0.46, 0.40, 0.09, 0.0),
        ],
        segs=64,
        mat=m_cavity,
        parent=root,
        cap_bottom=True,
        cap_top=False,
    )

    # =========================================================
    # 3. MACHINED SATIN CHAMPAGNE-BRASS COLLAR BAND (Y = 0.322 .. 0.408)
    # =========================================================
    build_lofted_stadium(
        "BrassCollarBand",
        [
            (0.322, 0.470, 0.415, 0.092, 0.0),
            (0.330, 0.480, 0.425, 0.092, 0.0),
            (0.398, 0.480, 0.425, 0.092, 0.0),
            (0.408, 0.472, 0.418, 0.092, 0.0),
        ],
        segs=68,
        mat=m_brass,
        parent=root,
        cap_bottom=True,
        cap_top=True,
        smooth_angle=38.0,
    )

    # 6 tiny flush brass pin rivets around the brass band
    for t_pin in (0.0, 0.16, 0.34, 0.5, 0.66, 0.84):
        px, pz = stadium_ring_point(t_pin, 0.482, 0.427, 0.092)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=0.014, location=(px, 0.365, pz))
        pin = bpy.context.active_object
        pin.name = f"CollarPin_{t_pin:.2f}"
        pin.parent = root
        pin.data.materials.append(m_brass)
        set_smooth(pin, 55.0)

    # =========================================================
    # 4. SCULPTED ERGONOMIC OAK/WALNUT PALM GRIP BODY (Y = 0.405 .. 0.725)
    #    Classic Scandinavian waist-contoured finger groove + silky convex top crown!
    # =========================================================
    wood_body = build_lofted_stadium(
        "SculptedWoodBody",
        [
            (0.405, 0.476, 0.420, 0.092, 0.000),
            (0.435, 0.486, 0.432, 0.096, 0.000),  # lower wooden lip overhang
            (0.495, 0.456, 0.398, 0.135, 0.000),  # ergonomic concave finger-grip waist!
            (0.555, 0.474, 0.418, 0.105, 0.004),  # upper thumb shoulder flare
            (0.618, 0.464, 0.406, 0.095, 0.014),
            (0.668, 0.424, 0.362, 0.082, 0.026),
            (0.702, 0.352, 0.285, 0.068, 0.036),
            (0.720, 0.240, 0.180, 0.050, 0.044),
            (0.726, 0.090, 0.065, 0.020, 0.048),
        ],
        segs=72,
        mat=m_wood,
        parent=root,
        cap_bottom=True,
        cap_top=True,
        smooth_angle=58.0,
    )

    # Flush Inlaid Champagne-Brass Maker Medallion on the wood top crown
    build_lofted_stadium(
        "BrassTopMedallion",
        [
            (0.758, 0.105, 0.062, 0.0, 0.006),
            (0.768, 0.102, 0.060, 0.0, 0.008),
            (0.774, 0.092, 0.052, 0.0, 0.010),
        ],
        segs=36,
        mat=m_brass,
        parent=root,
        cap_bottom=False,
        cap_top=True,
        smooth_angle=44.0,
    )

    # =========================================================
    # 5. APPLY +90 DEG X EXPORT ROTATION & CLEAN UVs
    # =========================================================
    root.rotation_euler = (math.pi / 2.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            apply_world_box_uv(obj, uv_scale=1.5)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
    )
    size = os.path.getsize(out_glb)
    print(f"EXPORTED FLAGSHIP GROOM BRUSH CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/groom_brush.glb"
    build_groom_brush(out_path)
