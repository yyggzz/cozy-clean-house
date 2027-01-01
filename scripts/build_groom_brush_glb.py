#!/usr/bin/env python3
"""
Flagship Industrial-Design Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the Scandinavian Sculpted Walnut & Champagne-Brass Natural Horsehair Carpet Brush:
  - Smooth tapered solid inner bristle core (BristleCore) + 4 concentric outward-flaring
    layered fibrous hair-card skirts (BristleSkirt) with seamless perimeter UVs so Three.js
    renders thousands of razor-fine, wispy natural horsehair strands with zero plastic pegs!
  - Machined satin champagne-brass perimeter collar band with 6 flush micro brass pins
  - Ergonomically waisted honey-walnut palm grip body with lengthwise woodgrain UVs,
    silky concave finger-grip waist, and flush inlaid champagne-brass oval maker medallion

Canonical Coordinate Convention (1:1 in Three.js after +90 deg X root rotation & glTF Y-up export):
  Y = 0.000 : Exact bottom tips of the feathered natural horsehair bristles touching the rug pile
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


def set_smooth(obj, angle_deg=48.0):
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle_deg)
    mesh.update()


def apply_lengthwise_wood_uv(obj):
    """Map woodgrain cleanly lengthwise along X (long axis of brush) with gentle Z wrap."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = co.x * 0.52 + 0.5
            v = co.z * 0.88 + (co.y - 0.55) * 0.28 + 0.5
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()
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


def finalize_mesh(name, bm, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth_angle=48.0):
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
    ang = t * 2.0 * math.pi
    ca = math.cos(ang)
    sa = math.sin(ang)
    p = 2.6
    r_super = (abs(ca) ** p + abs(sa) ** p) ** (-1.0 / p)
    sx = ca * r_super * (half_straight + radius)
    sz = sa * r_super * radius
    waist = 1.0 - waist_pinch * math.exp(-((sx / (half_straight + radius)) ** 2) * 5.2)
    return sx, sz * waist


def build_lofted_stadium(name, stations, segs=64, mat=None, parent=None, cap_bottom=True, cap_top=True, smooth_angle=48.0):
    bm = bmesh.new()
    rings = []
    for (y, hs, rad, pinch, dome) in stations:
        ring = []
        for s in range(segs):
            t = s / segs
            x, z = stadium_ring_point(t, hs, rad, pinch)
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


def build_bristle_skirt_shell(name, hs_top, rad_top, flare, y_bot, y_top, u_tiles, u_phase, segs=80, v_rings=6, mat=None, parent=None, cap_bottom=False, wavy_amp=0.0):
    """
    Build a continuous perimeter bristle shell with clean vertical strand UVs:
      u = wraps smoothly around the brush perimeter (tiled u_tiles times)
      v = 0.0 at bottom bristle tips -> 1.0 at brass collar root!
    """
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    rings = []
    # Precompute cumulative arc length around perimeter for stretch-free UVs
    pts0 = [stadium_ring_point(s / segs, hs_top, rad_top, 0.088) for s in range(segs + 1)]
    arc = [0.0]
    for s in range(1, segs + 1):
        arc.append(arc[-1] + math.hypot(pts0[s][0] - pts0[s - 1][0], pts0[s][1] - pts0[s - 1][1]))
    total_arc = max(0.001, arc[-1])

    for rv in range(v_rings + 1):
        v = rv / v_rings  # 0 = tips, 1 = collar root
        y = y_bot + (y_top - y_bot) * v
        # Gentle natural outward splay toward the soft bristle tips (v -> 0)
        splay = ((1.0 - v) ** 1.15) * flare
        ring = []
        for s in range(segs + 1):
            bx, bz = pts0[s]
            nlen = max(0.01, math.hypot(bx * 0.52, bz))
            nx = (bx * 0.52) / nlen
            nz = bz / nlen
            # Subtle organic tuft wave along perimeter so the bristle skirt never looks like a rigid cylinder
            wave = wavy_amp * (1.0 - v) * (
                math.sin(arc[s] * 14.0 + u_phase * 6.28) * 0.65
                + math.sin(arc[s] * 29.0 - u_phase * 12.5) * 0.35
            )
            px = bx + nx * (splay + wave)
            pz = bz + nz * (splay + wave)
            ring.append(bm.verts.new((px, y, pz)))
        rings.append(ring)

    for rv in range(v_rings):
        r0, r1 = rings[rv], rings[rv + 1]
        v0 = rv / v_rings
        v1 = (rv + 1) / v_rings
        for s in range(segs):
            u0 = (arc[s] / total_arc) * u_tiles + u_phase
            u1 = (arc[s + 1] / total_arc) * u_tiles + u_phase
            f = bm.faces.new((r0[s], r1[s], r1[s + 1], r0[s + 1]))
            f.loops[0][uv_layer].uv = (u0, v0)
            f.loops[1][uv_layer].uv = (u0, v1)
            f.loops[2][uv_layer].uv = (u1, v1)
            f.loops[3][uv_layer].uv = (u1, v0)

    if cap_bottom:
        c0 = bm.verts.new((0.0, y_bot, 0.0))
        for s in range(segs):
            f = bm.faces.new((rings[0][s], rings[0][s + 1], c0))
            f.loops[0][uv_layer].uv = (0.25, 0.05)
            f.loops[1][uv_layer].uv = (0.75, 0.05)
            f.loops[2][uv_layer].uv = (0.5, 0.15)

    return finalize_mesh(name, bm, mat=mat, parent=parent, smooth_angle=60.0)


def build_groom_brush(out_glb):
    clear_scene()

    # Material names upgraded 1:1 in groom-tools-3d.js with high-res cathedral walnut & fibrous horsehair maps!
    m_wood = make_pbr_mat("WalnutWoodGrip", (0.34, 0.19, 0.10), metallic=0.0, roughness=0.52, coat=0.14)
    m_brass = make_pbr_mat("ChampagneBrass", (0.76, 0.58, 0.30), metallic=0.88, roughness=0.22, coat=0.26)
    m_bristle_core = make_pbr_mat("HorsehairCore", (0.22, 0.15, 0.095), metallic=0.0, roughness=0.90, coat=0.0)
    m_bristle_skirt = make_pbr_mat("HorsehairSkirt", (0.28, 0.19, 0.12), metallic=0.0, roughness=0.88, coat=0.0)
    m_cavity = make_pbr_mat("DarkCavity", (0.05, 0.04, 0.03), metallic=0.08, roughness=0.72, coat=0.0)

    root = bpy.data.objects.new("GroomBrushRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. INNER SOLID FIBROUS HORSEHAIR BRISTLE CORE (Y = 0.016 .. 0.324)
    # =========================================================
    core_obj = build_bristle_skirt_shell(
        "HorsehairCoreMesh",
        hs_top=0.425, rad_top=0.355,
        flare=0.034, y_bot=0.016, y_top=0.324,
        u_tiles=5.0, u_phase=0.0,
        segs=76, v_rings=5,
        mat=m_bristle_core, parent=root,
        cap_bottom=True, wavy_amp=0.008,
    )

    # =========================================================
    # 2. 4 CONCENTRIC LAYERED ALPHA-FEATHERED HORSEHAIR SKIRTS (Y = 0.000 .. 0.326)
    #    Creates soft, dense, wispy multi-depth natural bristles with ZERO plastic cylinders!
    # =========================================================
    skirt_specs = [
        ("HorsehairSkirt_Inner", 0.436, 0.366, 0.044, 0.006, 5.5, 0.17, 0.010),
        ("HorsehairSkirt_Mid",   0.448, 0.378, 0.058, 0.002, 6.0, 0.41, 0.012),
        ("HorsehairSkirt_Outer", 0.458, 0.388, 0.072, 0.000, 6.5, 0.68, 0.015),
        ("HorsehairSkirt_Wisp",  0.465, 0.395, 0.086, 0.004, 7.0, 0.89, 0.018),
    ]
    skirt_objs = []
    for sname, hs, rad, fl, yb, ut, uph, wamp in skirt_specs:
        skirt_objs.append(
            build_bristle_skirt_shell(
                sname,
                hs_top=hs, rad_top=rad,
                flare=fl, y_bot=yb, y_top=0.326,
                u_tiles=ut, u_phase=uph,
                segs=84, v_rings=5,
                mat=m_bristle_skirt, parent=root,
                cap_bottom=False, wavy_amp=wamp,
            )
        )

    # Recessed dark shadow seating seam where bristles enter the brass collar
    gasket_obj = build_lofted_stadium(
        "BristleSeamGasket",
        [
            (0.308, 0.458, 0.394, 0.09, 0.0),
            (0.328, 0.468, 0.404, 0.09, 0.0),
        ],
        segs=68,
        mat=m_cavity,
        parent=root,
        cap_bottom=True,
        cap_top=False,
    )

    # =========================================================
    # 3. MACHINED SATIN CHAMPAGNE-BRASS COLLAR BAND (Y = 0.324 .. 0.408)
    # =========================================================
    collar_obj = build_lofted_stadium(
        "BrassCollarBand",
        [
            (0.324, 0.472, 0.416, 0.092, 0.0),
            (0.332, 0.482, 0.426, 0.092, 0.0),
            (0.398, 0.482, 0.426, 0.092, 0.0),
            (0.408, 0.474, 0.418, 0.092, 0.0),
        ],
        segs=72,
        mat=m_brass,
        parent=root,
        cap_bottom=True,
        cap_top=True,
        smooth_angle=38.0,
    )

    pin_objs = []
    for t_pin in (0.0, 0.16, 0.34, 0.5, 0.66, 0.84):
        px, pz = stadium_ring_point(t_pin, 0.484, 0.428, 0.092)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=8, radius=0.013, location=(px, 0.366, pz))
        pin = bpy.context.active_object
        pin.name = f"CollarPin_{t_pin:.2f}"
        pin.parent = root
        pin.data.materials.append(m_brass)
        set_smooth(pin, 55.0)
        pin_objs.append(pin)

    # =========================================================
    # 4. SCULPTED ERGONOMIC WALNUT PALM GRIP BODY (Y = 0.405 .. 0.726)
    # =========================================================
    wood_body = build_lofted_stadium(
        "SculptedWoodBody",
        [
            (0.405, 0.478, 0.422, 0.092, 0.000),
            (0.436, 0.488, 0.434, 0.096, 0.000),
            (0.496, 0.456, 0.398, 0.138, 0.000),  # ergonomic concave finger-grip waist
            (0.556, 0.474, 0.418, 0.105, 0.004),
            (0.618, 0.464, 0.406, 0.095, 0.014),
            (0.668, 0.424, 0.362, 0.082, 0.026),
            (0.702, 0.352, 0.285, 0.068, 0.036),
            (0.720, 0.240, 0.180, 0.050, 0.044),
            (0.726, 0.090, 0.065, 0.020, 0.048),
        ],
        segs=76,
        mat=m_wood,
        parent=root,
        cap_bottom=True,
        cap_top=True,
        smooth_angle=58.0,
    )

    medallion_obj = build_lofted_stadium(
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
    # 5. APPLY +90 DEG X EXPORT ROTATION & TAILORED UVs
    #    (Preserve custom perimeter bristle UVs on Core + Skirts!)
    # =========================================================
    root.rotation_euler = (math.pi / 2.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    keep_uv_objs = {core_obj, *skirt_objs}
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            if obj == wood_body:
                apply_lengthwise_wood_uv(obj)
            elif obj not in keep_uv_objs:
                apply_world_box_uv(obj, uv_scale=1.6)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
    )
    size = os.path.getsize(out_glb)
    print(f"EXPORTED LAYERED-HORSEHAIR GROOM BRUSH CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/groom_brush.glb"
    build_groom_brush(out_path)
