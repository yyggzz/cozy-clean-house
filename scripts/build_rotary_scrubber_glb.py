#!/usr/bin/env python3
"""
Flagship Industrial-Design Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the boutique MUJI x Braun Electric Rotary Carpet Scrubber:
  - Spinning dual-row bristle assembly (72 tapered natural-cream outer nylon tufts + 48 recessed
    sage-teal agitation tufts on a dark drive plate) inside named node `ScrubberSpinHead`
  - Soft-touch molded charcoal rubber furniture-guard splash bumper ring
  - Spun radial-brushed stainless-steel low-profile conical splash deck
  - Recessed charcoal cooling base collar with 12 motor intake vent slots
  - Sculpted satin pearl-ivory bell motor housing with flush CNC champagne-brass mid-band trim
  - Recessed top rotary exhaust louver crown (12 radial fins + chamfered charcoal center cap)
  - Rear cast-charcoal clevis fork yoke with brushed-aluminum pivot pins & curved power cable
  - Brushed stainless tubular shaft + sculpted blonde oak-wood ergonomic handle grip with flush
    recessed pill-shaped thumb power button & subtle status LED bezel

Canonical 1:1 Three.js Coordinates after +90X root & glTF Y-up export:
  +Y = Up (bristle tips flush at Y = 0.00, top wood grip pommel at Y ≈ 1.64)
  +Z = Front of scrubber deck
  -Z = Rear articulated handle leaning back toward user
  Named animated sub-node:
    - ScrubberSpinHead : rotates cleanly around its vertical spin axis while scrubbing!
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector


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


def set_smooth(obj, angle_deg=35.0):
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle_deg)
    mesh.update()


def add_bevel(obj, width=0.010, segments=3):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30.0)
    mod.harden_normals = False
    return mod


def apply_world_box_uv(obj, uv_scale=1.8):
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


def apply_planar_top_uv(obj, radius=0.92):
    """Centered planar XZ UVs [0..1] for radial spun-steel brushed deck texture!"""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            u = co.x / (2.0 * radius) + 0.5
            v = co.z / (2.0 * radius) + 0.5
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def add_lathe_y(name, profile_rz, segs=64, loc=(0, 0, 0), mat=None, parent=None, cap_bottom=True, cap_top=True):
    bm = bmesh.new()
    rings = []
    for (r, y) in profile_rz:
        ring = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            ring.append(bm.verts.new((math.cos(a) * r, y, math.sin(a) * r)))
        rings.append(ring)

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_bottom and profile_rz[0][0] > 1e-4:
        c_bot = bm.verts.new((0.0, profile_rz[0][1], 0.0))
        r0 = rings[0]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((c_bot, r0[sn], r0[s]))

    if cap_top and profile_rz[-1][0] > 1e-4:
        c_top = bm.verts.new((0.0, profile_rz[-1][1], 0.0))
        rt = rings[-1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((c_top, rt[s], rt[sn]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj, 42.0)
    if parent:
        obj.parent = parent
    return obj


def add_box(name, size, loc, rot=(0, 0, 0), mat=None, bevel=0.010, segs=3, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=segs)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cyl_y(name, r1, r2, depth, loc, rot=(0, 0, 0), segs=48, mat=None, bevel=0.006, parent=None):
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs, radius1=r1, radius2=r2, depth=depth, location=loc,
        rotation=(math.pi / 2 + rot[0], rot[1], rot[2])
    )
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=3)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cyl_x(name, r1, r2, depth, loc, segs=32, mat=None, bevel=0.004, parent=None):
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs, radius1=r1, radius2=r2, depth=depth, location=loc,
        rotation=(0.0, math.pi / 2, 0.0)
    )
    obj = bpy.context.active_object
    obj.name = name
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj)
    if parent:
        obj.parent = parent
    return obj


def add_torus_y(name, major_r, minor_r, loc, mat=None, major_seg=56, minor_seg=18, parent=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=loc,
        rotation=(math.pi / 2, 0, 0),
    )
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj, 60.0)
    if parent:
        obj.parent = parent
    return obj


def add_lofted_rings(name, ring_pts_list, mat=None, parent=None, cap_start=True, cap_end=True, smooth_angle=45.0):
    bm = bmesh.new()
    rings = []
    n_pts = len(ring_pts_list[0])
    for pts in ring_pts_list:
        rings.append([bm.verts.new(p) for p in pts])

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(n_pts):
            sn = (s + 1) % n_pts
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_start:
        c0 = sum((Vector(p) for p in ring_pts_list[0]), Vector((0, 0, 0))) / n_pts
        cv = bm.verts.new(c0)
        r0 = rings[0]
        for s in range(n_pts):
            sn = (s + 1) % n_pts
            bm.faces.new((cv, r0[sn], r0[s]))

    if cap_end:
        c1 = sum((Vector(p) for p in ring_pts_list[-1]), Vector((0, 0, 0))) / n_pts
        cv = bm.verts.new(c1)
        rt = rings[-1]
        for s in range(n_pts):
            sn = (s + 1) % n_pts
            bm.faces.new((cv, rt[s], rt[sn]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj, smooth_angle)
    if parent:
        obj.parent = parent
    return obj


def build_bristle_ring_mesh(
    name, count, ring_r, y_bot, y_top, r_root, r_tip, flare_out, segs, mat, parent, phase=0.0, seed=1.0
):
    """Build a dense curved multi-tuft bristle ring with root-to-tip cylindrical UVs for micro-filament PBR!"""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    y_mid = y_bot + (y_top - y_bot) * 0.46
    r_mid = r_tip + (r_root - r_tip) * 0.56

    for i in range(count):
        ang = (2.0 * math.pi * (i + phase)) / count
        ca, sa = math.cos(ang), math.sin(ang)
        ta, tb = -sa, ca  # tangent unit vector around ring

        # Organic per-tuft radial splay, subtle tangential lean, and tiny natural tip-height variation
        h1 = math.sin(i * 3.71 + seed * 11.3)
        h2 = math.cos(i * 7.13 + seed * 5.7)
        h3 = math.sin(i * 13.37 + seed * 2.9)

        rad_jit = 0.011 * h1
        tan_lean = 0.014 * h2
        tip_y = y_bot + 0.007 * abs(h3)
        mid_y = tip_y + (y_top - tip_y) * 0.48

        # Gentle curved splay: roots sit vertically inside drive plate, lower half flexes softly outward
        cx_top = ca * (ring_r + rad_jit * 0.35)
        cz_top = sa * (ring_r + rad_jit * 0.35)

        cx_mid = ca * (ring_r + flare_out * 0.34 + rad_jit * 0.65) + ta * (tan_lean * 0.45)
        cz_mid = sa * (ring_r + flare_out * 0.34 + rad_jit * 0.65) + tb * (tan_lean * 0.45)

        cx_bot = ca * (ring_r + flare_out + rad_jit) + ta * tan_lean
        cz_bot = sa * (ring_r + flare_out + rad_jit) + tb * tan_lean

        top_v = []
        mid_v = []
        bot_v = []
        u_shift = ((i * 0.37 + seed * 0.19) % 1.0)

        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            ox, oz = math.cos(a), math.sin(a)
            top_v.append(bm.verts.new((cx_top + ox * r_root, y_top, cz_top + oz * r_root)))
            mid_v.append(bm.verts.new((cx_mid + ox * r_mid,  mid_y, cz_mid + oz * r_mid)))
            bot_v.append(bm.verts.new((cx_bot + ox * r_tip,  tip_y, cz_bot + oz * r_tip)))

        for s in range(segs):
            sn = (s + 1) % segs
            u0 = u_shift + s / segs
            u1 = u_shift + (s + 1) / segs

            # Upper shaft quad (root v=1.0 -> mid v=0.48)
            f_up = bm.faces.new((mid_v[s], mid_v[sn], top_v[sn], top_v[s]))
            f_up.loops[0][uv_layer].uv = (u0, 0.48)
            f_up.loops[1][uv_layer].uv = (u1, 0.48)
            f_up.loops[2][uv_layer].uv = (u1, 1.00)
            f_up.loops[3][uv_layer].uv = (u0, 1.00)

            # Lower flexed quad (tip v=0.0 -> mid v=0.48)
            f_lo = bm.faces.new((bot_v[s], bot_v[sn], mid_v[sn], mid_v[s]))
            f_lo.loops[0][uv_layer].uv = (u0, 0.00)
            f_lo.loops[1][uv_layer].uv = (u1, 0.00)
            f_lo.loops[2][uv_layer].uv = (u1, 0.48)
            f_lo.loops[3][uv_layer].uv = (u0, 0.48)

        # Cap bristle tip
        cb = bm.verts.new((cx_bot, tip_y, cz_bot))
        for s in range(segs):
            sn = (s + 1) % segs
            u0 = u_shift + s / segs
            u1 = u_shift + (s + 1) / segs
            f_cap = bm.faces.new((cb, bot_v[sn], bot_v[s]))
            f_cap.loops[0][uv_layer].uv = ((u0 + u1) * 0.5, 0.0)
            f_cap.loops[1][uv_layer].uv = (u1, 0.0)
            f_cap.loops[2][uv_layer].uv = (u0, 0.0)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj, 42.0)
    obj.parent = parent
    return obj


def build_rotary_scrubber(out_glb):
    clear_scene()

    # Vertical lift for upper deck/motor/handle to showcase a taller, plush multi-row bristle skirt!
    DY = 0.092

    # Cohesive Studio Hardware Material Library (upgraded with procedural PBR maps in wash-tools-3d.js!)
    m_pearl        = make_pbr_mat("PearlIvory",          (0.90, 0.87, 0.81), metallic=0.02, roughness=0.34, coat=0.32)
    m_brass        = make_pbr_mat("ChampagneBrass",      (0.76, 0.64, 0.44), metallic=0.88, roughness=0.25, coat=0.24)
    m_radial_steel = make_pbr_mat("RadialBrushedSteel",  (0.78, 0.80, 0.82), metallic=0.88, roughness=0.26, coat=0.18)
    m_alum         = make_pbr_mat("BrushedAluminum",     (0.80, 0.82, 0.85), metallic=0.90, roughness=0.26)
    m_charcoal     = make_pbr_mat("CharcoalRubber",      (0.20, 0.21, 0.23), metallic=0.05, roughness=0.66)
    m_cavity       = make_pbr_mat("DarkCavity",          (0.08, 0.09, 0.10), metallic=0.08, roughness=0.72)
    m_bristle_crm  = make_pbr_mat("BristleCreamNylon",   (0.88, 0.84, 0.74), metallic=0.0,  roughness=0.74)
    m_bristle_teal = make_pbr_mat("BristleTealNylon",    (0.16, 0.45, 0.44), metallic=0.02, roughness=0.66)
    m_oak_wood     = make_pbr_mat("OakWoodGrip",         (0.74, 0.59, 0.42), metallic=0.0,  roughness=0.52, coat=0.16)
    m_led_dot      = make_pbr_mat("ScrubStatusLed",      (0.24, 0.86, 0.78), metallic=0.0,  roughness=0.20)

    root = bpy.data.objects.new("RotaryScrubberRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. TALL, ULTRA-DENSE 4-ROW NYLON BRISTLE SKIRT (Named Animated Node: ScrubberSpinHead!)
    # =========================================================
    spin_head = bpy.data.objects.new("ScrubberSpinHead", None)
    bpy.context.collection.objects.link(spin_head)
    spin_head.parent = root
    spin_head.location = (0.0, 0.0, 0.0)

    # Dark rotary drive backing disc tucked cleanly inside the bristle crown
    add_cyl_y("BrushDrivePlate", 0.85, 0.86, 0.050, (0.0, 0.145 + DY, 0.0), segs=48, mat=m_cavity, bevel=0.005, parent=spin_head)
    # Recessed dark-teal inner agitation core pad so no hollow gaps ever show through at low angles
    add_cyl_y("InnerBrushCore", 0.71, 0.69, 0.195, (0.0, 0.118, 0.0), segs=40, mat=m_bristle_teal, bevel=0.010, parent=spin_head)

    bristle_objs = []
    # Ring 1 (Outer Rim): 148 tightly-packed curved cream nylon bristle tufts (zero comb-tooth gaps!)
    bristle_objs.append(build_bristle_ring_mesh(
        "OuterCreamBristles", count=148, ring_r=0.854,
        y_bot=0.000, y_top=0.150 + DY, r_root=0.0215, r_tip=0.0125, flare_out=0.056,
        segs=6, mat=m_bristle_crm, parent=spin_head, phase=0.0, seed=1.1
    ))
    # Ring 2 (Mid-Outer Staggered Fill): 124 half-phase warm-ivory tufts backing Ring 1 for plush depth!
    bristle_objs.append(build_bristle_ring_mesh(
        "MidCreamBristles", count=124, ring_r=0.816,
        y_bot=0.002, y_top=0.148 + DY, r_root=0.0235, r_tip=0.0140, flare_out=0.042,
        segs=6, mat=m_bristle_crm, parent=spin_head, phase=0.5, seed=2.3
    ))
    # Ring 3 (Inner Sage-Teal Agitation): 104 rich teal nylon tufts visibly peeking through between cream tufts!
    bristle_objs.append(build_bristle_ring_mesh(
        "InnerTealBristles", count=104, ring_r=0.764,
        y_bot=0.005, y_top=0.146 + DY, r_root=0.0250, r_tip=0.0148, flare_out=0.028,
        segs=6, mat=m_bristle_teal, parent=spin_head, phase=0.25, seed=3.7
    ))
    # Ring 4 (Core Support): 76 inner cream tufts anchoring visual density at every camera angle
    bristle_objs.append(build_bristle_ring_mesh(
        "CoreCreamBristles", count=76, ring_r=0.706,
        y_bot=0.008, y_top=0.145 + DY, r_root=0.0260, r_tip=0.0160, flare_out=0.018,
        segs=6, mat=m_bristle_crm, parent=spin_head, phase=0.5, seed=5.1
    ))

    # =========================================================
    # 2. SOFT-TOUCH CHARCOAL RUBBER SPLASH BUMPER & SPUN STAINLESS DECK
    # =========================================================
    bumper_profile = [
        (0.842, 0.132 + DY),
        (0.896, 0.132 + DY),
        (0.946, 0.148 + DY),
        (0.968, 0.180 + DY),
        (0.968, 0.214 + DY),
        (0.942, 0.244 + DY),
        (0.892, 0.258 + DY),
        (0.856, 0.254 + DY),
        (0.842, 0.236 + DY),
    ]
    add_lathe_y("RubberSplashBumper", bumper_profile, segs=72, mat=m_charcoal, parent=root, cap_bottom=False, cap_top=False)

    deck_profile = [
        (0.868, 0.238 + DY),
        (0.858, 0.254 + DY),
        (0.815, 0.270 + DY),
        (0.720, 0.298 + DY),
        (0.610, 0.326 + DY),
        (0.545, 0.342 + DY),
        (0.495, 0.344 + DY),
    ]
    deck_obj = add_lathe_y("RadialStainlessDeck", deck_profile, segs=72, mat=m_radial_steel, parent=root, cap_bottom=False, cap_top=True)

    # =========================================================
    # 3. RECESSED CHARCOAL MOTOR BASE COLLAR + 12 FLUSH COOLING INTAKE SLOTS
    # =========================================================
    base_collar_profile = [
        (0.556, 0.326 + DY),
        (0.548, 0.346 + DY),
        (0.530, 0.366 + DY),
        (0.496, 0.376 + DY),
    ]
    add_lathe_y("MotorBaseSkirt", base_collar_profile, segs=64, mat=m_charcoal, parent=root, cap_bottom=False)
    for k in range(12):
        ang = (2.0 * math.pi * k) / 12
        rx = math.cos(ang) * 0.524
        rz = math.sin(ang) * 0.524
        add_box(
            f"BaseCoolingVent_{k}",
            (0.026, 0.020, 0.068),
            (rx, 0.355 + DY, rz),
            rot=(0.0, -ang, 0.0),
            mat=m_cavity,
            bevel=0.003,
            segs=2,
            parent=root,
        )

    # =========================================================
    # 4. SCULPTED SATIN PEARL-IVORY BELL MOTOR HOUSING + FLUSH BRASS TRIM + TOP VENT CROWN
    # =========================================================
    bell_lower = [
        (0.506, 0.368 + DY),
        (0.514, 0.388 + DY),
        (0.508, 0.412 + DY),
        (0.478, 0.436 + DY),
        (0.456, 0.468 + DY),
        (0.440, 0.515 + DY),
        (0.422, 0.556 + DY),
        (0.412, 0.562 + DY),
    ]
    add_lathe_y("MotorBellLower", bell_lower, segs=64, mat=m_pearl, parent=root, cap_bottom=False)

    brass_band = [
        (0.414, 0.558 + DY),
        (0.426, 0.563 + DY),
        (0.424, 0.579 + DY),
        (0.410, 0.585 + DY),
    ]
    add_lathe_y("MotorBrassBand", brass_band, segs=64, mat=m_brass, parent=root, cap_bottom=False, cap_top=False)

    bell_upper = [
        (0.410, 0.582 + DY),
        (0.416, 0.592 + DY),
        (0.402, 0.632 + DY),
        (0.376, 0.670 + DY),
        (0.336, 0.702 + DY),
        (0.285, 0.722 + DY),
        (0.244, 0.728 + DY),
        (0.232, 0.718 + DY),
        (0.230, 0.692 + DY),
    ]
    add_lathe_y("MotorBellUpper", bell_upper, segs=64, mat=m_pearl, parent=root, cap_bottom=False, cap_top=True)

    add_cyl_y("TopVentCavityFloor", 0.230, 0.230, 0.018, (0.0, 0.698 + DY, 0.0), segs=44, mat=m_cavity, bevel=0.0, parent=root)
    for k in range(12):
        ang = (2.0 * math.pi * k) / 12
        rx = math.cos(ang) * 0.192
        rz = math.sin(ang) * 0.192
        add_box(
            f"TopVentFin_{k}",
            (0.082, 0.030, 0.016),
            (rx, 0.718 + DY, rz),
            rot=(0.0, -ang, 0.0),
            mat=m_charcoal,
            bevel=0.003,
            segs=2,
            parent=root,
        )
    add_torus_y("TopVentOuterRing", 0.228, 0.011, (0.0, 0.726 + DY, 0.0), mat=m_charcoal, parent=root)
    cap_profile = [
        (0.168, 0.706 + DY),
        (0.168, 0.726 + DY),
        (0.156, 0.738 + DY),
        (0.110, 0.742 + DY),
        (0.015, 0.743 + DY),
    ]
    add_lathe_y("TopVentCenterCap", cap_profile, segs=48, mat=m_charcoal, parent=root, cap_bottom=False)

    # =========================================================
    # 5. REAR CAST-CHARCOAL CLEVIS HINGE YOKE, ALUMINUM PIVOT PIN & POWER CABLE
    # =========================================================
    add_box("YokeBasePlinth", (0.31, 0.115, 0.30), (0.0, 0.345 + DY, -0.60), rot=(0.14, 0, 0), mat=m_charcoal, bevel=0.022, segs=3, parent=root)

    for side in (-1.0, 1.0):
        add_box(
            f"ClevisEar_{'R' if side > 0 else 'L'}",
            (0.056, 0.24, 0.17),
            (side * 0.118, 0.455 + DY, -0.62),
            mat=m_charcoal,
            bevel=0.020,
            segs=3,
            parent=root,
        )
        add_cyl_x(
            f"HingePinCap_{'R' if side > 0 else 'L'}",
            0.032, 0.030, 0.024,
            (side * 0.148, 0.505 + DY, -0.62),
            segs=28, mat=m_alum, bevel=0.004, parent=root
        )

    cable_pts = []
    for k in range(12):
        t = k / 11.0
        cy = 0.38 + DY + t * 0.30
        cz = -0.72 - math.sin(t * math.pi) * 0.09 - t * 0.08
        ring = []
        for s in range(12):
            a = (2.0 * math.pi * s) / 12
            ring.append((math.cos(a) * 0.018, cy + math.sin(a) * 0.012, cz + math.sin(a) * 0.014))
        cable_pts.append(ring)
    add_lofted_rings("RearPowerConduit", cable_pts, mat=m_cavity, parent=root)

    # =========================================================
    # 6. ELONGATED ARTICULATED HANDLE RIG (+60% Graceful Reach, Tilted -31 deg!)
    # =========================================================
    handle_rig = bpy.data.objects.new("ScrubberHandleRig", None)
    bpy.context.collection.objects.link(handle_rig)
    handle_rig.parent = root
    handle_rig.location = (0.0, 0.505 + DY, -0.62)
    handle_rig.rotation_euler = (-0.54, 0.0, 0.0)

    add_cyl_x("HandleKnuckleDrum", 0.088, 0.088, 0.172, (0.0, 0.0, 0.0), segs=36, mat=m_charcoal, bevel=0.012, parent=handle_rig)
    socket_profile = [
        (0.098, 0.00),
        (0.102, 0.09),
        (0.092, 0.22),
        (0.076, 0.34),
        (0.066, 0.38),
    ]
    add_lathe_y("HandleSocketSleeve", socket_profile, segs=44, mat=m_charcoal, parent=handle_rig, cap_bottom=False)

    # Long sleek brushed-stainless tubular handle shaft (Y = 0.34 .. 1.62, length 1.28!)
    add_cyl_y("HandleSteelShaft", 0.056, 0.056, 1.28, (0.0, 0.98, 0.0), segs=44, mat=m_alum, bevel=0.005, parent=handle_rig)
    # Refined chamfered champagne-brass collar ferrule joining steel shaft & blonde oak grip
    add_torus_y("GripBrassFerrule", 0.060, 0.010, (0.0, 1.615, 0.0), mat=m_brass, parent=handle_rig)

    # --- Sculpted Natural Blonde Oak-Wood Ergonomic Handle Grip (Y = 1.615 .. 2.28, length 0.665!) ---
    wood_stations = [
        # (y, rx, rz, corner_pow)
        (1.615, 0.062, 0.062, 2.2),
        (1.680, 0.073, 0.077, 2.5),
        (1.830, 0.080, 0.088, 2.8),
        (2.020, 0.086, 0.096, 3.0),
        (2.175, 0.088, 0.098, 3.0),
        (2.248, 0.074, 0.082, 2.8),
        (2.280, 0.042, 0.046, 2.4),
    ]
    wood_rings = []
    for (wy, rx, rz, p) in wood_stations:
        ring = []
        for s in range(36):
            a = (2.0 * math.pi * s) / 36
            ca, sa = math.cos(a), math.sin(a)
            px = math.copysign(abs(ca) ** (2.0 / p), ca) * rx
            pz = math.copysign(abs(sa) ** (2.0 / p), sa) * rz
            ring.append((px, wy, pz))
        wood_rings.append(ring)
    add_lofted_rings("OakWoodHandleGrip", wood_rings, mat=m_oak_wood, parent=handle_rig, cap_start=True, cap_end=True, smooth_angle=48.0)

    # Flush recessed pill-shaped wooden thumb power switch button on the front (+Z) face of the oak grip
    add_box("PowerBtnBezel", (0.046, 0.155, 0.018), (0.0, 2.04, 0.094), mat=m_cavity, bevel=0.006, segs=2, parent=handle_rig)
    add_box("PowerBtnCap",   (0.036, 0.140, 0.022), (0.0, 2.04, 0.099), mat=m_oak_wood, bevel=0.009, segs=3, parent=handle_rig)
    # Subtle glowing emerald-teal LED power dot right below the thumb switch
    add_cyl_y("PowerStatusLed", 0.010, 0.010, 0.012, (0.0, 1.925, 0.093), rot=(math.pi / 2, 0, 0), segs=20, mat=m_led_dot, bevel=0.002, parent=handle_rig)

    # =========================================================
    # 7. APPLY +90 DEG X EXPORT ROTATION & CLEAN UVs
    # =========================================================
    root.rotation_euler = (math.pi / 2, 0.0, 0.0)
    bpy.context.view_layer.update()

    bristle_set = set(bristle_objs)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
            if obj == deck_obj:
                apply_planar_top_uv(obj, radius=0.90)
            elif obj in bristle_set:
                # Preserve custom cylindrical root-to-tip UVs for vertical nylon multi-filament PBR!
                pass
            else:
                apply_world_box_uv(obj, uv_scale=1.8)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
    )
    size = os.path.getsize(out_glb)
    print(f"EXPORTED FLAGSHIP ROTARY SCRUBBER CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/rotary_scrubber.glb"
    build_rotary_scrubber(out_path)
