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


def build_bristle_ring_mesh(name, count, ring_r, y_bot, y_top, r_root, r_tip, flare_out, segs, mat, parent):
    """Build a single merged multi-tuft bristle ring mesh for blazing-fast GPU rendering & crisp rotation!"""
    bm = bmesh.new()
    for i in range(count):
        ang = (2.0 * math.pi * i) / count
        ca, sa = math.cos(ang), math.sin(ang)
        # Subtle organic alternating tuft flare & pitch so spinning bristles read unmistakably alive!
        jitter = 0.008 * math.sin(i * 3.7)
        cx_top = ca * (ring_r + jitter * 0.4)
        cz_top = sa * (ring_r + jitter * 0.4)
        cx_bot = ca * (ring_r + flare_out + jitter)
        cz_bot = sa * (ring_r + flare_out + jitter)

        top_v = []
        bot_v = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            ox, oz = math.cos(a), math.sin(a)
            top_v.append(bm.verts.new((cx_top + ox * r_root, y_top, cz_top + oz * r_root)))
            bot_v.append(bm.verts.new((cx_bot + ox * r_tip,  y_bot, cz_bot + oz * r_tip)))

        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((bot_v[s], bot_v[sn], top_v[sn], top_v[s]))
        # Cap bristle tip
        cb = bm.verts.new((cx_bot, y_bot, cz_bot))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((cb, bot_v[sn], bot_v[s]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj, 38.0)
    obj.parent = parent
    return obj


def build_rotary_scrubber(out_glb):
    clear_scene()

    # Cohesive Studio Hardware Material Library (upgraded with procedural PBR maps in wash-tools-3d.js!)
    m_pearl        = make_pbr_mat("PearlIvory",          (0.90, 0.87, 0.81), metallic=0.02, roughness=0.34, coat=0.32)
    m_brass        = make_pbr_mat("ChampagneBrass",      (0.76, 0.64, 0.44), metallic=0.88, roughness=0.25, coat=0.24)
    m_radial_steel = make_pbr_mat("RadialBrushedSteel",  (0.78, 0.80, 0.82), metallic=0.88, roughness=0.26, coat=0.18)
    m_alum         = make_pbr_mat("BrushedAluminum",     (0.80, 0.82, 0.85), metallic=0.90, roughness=0.26)
    m_charcoal     = make_pbr_mat("CharcoalRubber",      (0.20, 0.21, 0.23), metallic=0.05, roughness=0.66)
    m_cavity       = make_pbr_mat("DarkCavity",          (0.08, 0.09, 0.10), metallic=0.08, roughness=0.72)
    m_bristle_crm  = make_pbr_mat("BristleCreamNylon",   (0.88, 0.84, 0.74), metallic=0.0,  roughness=0.76)
    m_bristle_teal = make_pbr_mat("BristleTealNylon",    (0.16, 0.45, 0.44), metallic=0.02, roughness=0.68)
    m_oak_wood     = make_pbr_mat("OakWoodGrip",         (0.74, 0.59, 0.42), metallic=0.0,  roughness=0.52, coat=0.16)
    m_led_dot      = make_pbr_mat("ScrubStatusLed",      (0.24, 0.86, 0.78), metallic=0.0,  roughness=0.20)

    root = bpy.data.objects.new("RotaryScrubberRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. SPINNING DUAL-ROW NYLON BRISTLE SKIRT (Named Animated Node: ScrubberSpinHead!)
    # =========================================================
    spin_head = bpy.data.objects.new("ScrubberSpinHead", None)
    bpy.context.collection.objects.link(spin_head)
    spin_head.parent = root
    spin_head.location = (0.0, 0.0, 0.0)

    # Dark rotary drive backing disc tucked cleanly inside the bristle crown
    add_cyl_y("BrushDrivePlate", 0.84, 0.85, 0.045, (0.0, 0.145, 0.0), segs=48, mat=m_cavity, bevel=0.005, parent=spin_head)
    # Recessed inner carpet-agitation bristle core pad
    add_cyl_y("InnerBrushCore", 0.74, 0.72, 0.125, (0.0, 0.072, 0.0), segs=40, mat=m_bristle_teal, bevel=0.008, parent=spin_head)

    # 72 Individually sculpted tapered natural-cream outer nylon bristle tufts (matches reference 1:1!)
    build_bristle_ring_mesh(
        "OuterCreamBristles", count=72, ring_r=0.835,
        y_bot=0.000, y_top=0.148, r_root=0.028, r_tip=0.017, flare_out=0.042,
        segs=7, mat=m_bristle_crm, parent=spin_head
    )
    # 48 Deep sage-teal agitation bristle tufts visibly nested right behind the cream outer tufts!
    build_bristle_ring_mesh(
        "InnerTealBristles", count=48, ring_r=0.775,
        y_bot=0.004, y_top=0.146, r_root=0.032, r_tip=0.020, flare_out=0.024,
        segs=7, mat=m_bristle_teal, parent=spin_head
    )

    # =========================================================
    # 2. SOFT-TOUCH CHARCOAL RUBBER SPLASH BUMPER & SPUN STAINLESS DECK
    # =========================================================
    # Thick rounded matte-charcoal rubber bumper ring wrapping the outer perimeter (Y = 0.125 .. 0.258)
    bumper_profile = [
        (0.842, 0.132),
        (0.896, 0.132),
        (0.946, 0.148),
        (0.968, 0.180),
        (0.968, 0.214),
        (0.942, 0.244),
        (0.892, 0.258),
        (0.856, 0.254),
        (0.842, 0.236),
    ]
    add_lathe_y("RubberSplashBumper", bumper_profile, segs=72, mat=m_charcoal, parent=root, cap_bottom=False, cap_top=False)

    # Spun radial-brushed stainless-steel low-profile conical deck (Y = 0.238 .. 0.348)
    deck_profile = [
        (0.868, 0.238),
        (0.858, 0.254),
        (0.815, 0.270),
        (0.720, 0.298),
        (0.610, 0.326),
        (0.545, 0.342),
        (0.495, 0.344),
    ]
    deck_obj = add_lathe_y("RadialStainlessDeck", deck_profile, segs=72, mat=m_radial_steel, parent=root, cap_bottom=False, cap_top=True)

    # =========================================================
    # 3. RECESSED CHARCOAL MOTOR BASE COLLAR + 12 COOLING INTAKE SLOTS
    # =========================================================
    base_collar_profile = [
        (0.556, 0.326),
        (0.548, 0.346),
        (0.530, 0.366),
        (0.496, 0.376),
    ]
    add_lathe_y("MotorBaseSkirt", base_collar_profile, segs=64, mat=m_charcoal, parent=root, cap_bottom=False)
    # 12 Crisp flush horizontal cooling intake slots inset along the beveled dark base skirt
    for k in range(12):
        ang = (2.0 * math.pi * k) / 12
        rx = math.cos(ang) * 0.524
        rz = math.sin(ang) * 0.524
        add_box(
            f"BaseCoolingVent_{k}",
            (0.026, 0.020, 0.068),
            (rx, 0.355, rz),
            rot=(0.0, -ang, 0.0),
            mat=m_cavity,
            bevel=0.003,
            segs=2,
            parent=root,
        )

    # =========================================================
    # 4. SCULPTED SATIN PEARL-IVORY BELL MOTOR HOUSING + FLUSH BRASS TRIM + TOP VENT CROWN
    # =========================================================
    # Lower bell body (below champagne-brass trim ring, Y = 0.365 .. 0.562)
    bell_lower = [
        (0.506, 0.368),
        (0.514, 0.388),
        (0.508, 0.412),
        (0.478, 0.436),
        (0.456, 0.468),
        (0.440, 0.515),
        (0.422, 0.556),
        (0.412, 0.562),
    ]
    add_lathe_y("MotorBellLower", bell_lower, segs=64, mat=m_pearl, parent=root, cap_bottom=False)

    # Flush CNC Champagne-Brass Mid-Band Accent Ring (Y = 0.558 .. 0.584)
    brass_band = [
        (0.414, 0.558),
        (0.426, 0.563),
        (0.424, 0.579),
        (0.410, 0.585),
    ]
    add_lathe_y("MotorBrassBand", brass_band, segs=64, mat=m_brass, parent=root, cap_bottom=False, cap_top=False)

    # Upper rounded bell dome crown (above brass trim ring, Y = 0.580 .. 0.728)
    bell_upper = [
        (0.410, 0.582),
        (0.416, 0.592),
        (0.402, 0.632),
        (0.376, 0.670),
        (0.336, 0.702),
        (0.285, 0.722),
        (0.244, 0.728),
        (0.232, 0.718),
        (0.230, 0.692),  # recessed top exhaust vent cavity wall!
    ]
    add_lathe_y("MotorBellUpper", bell_upper, segs=64, mat=m_pearl, parent=root, cap_bottom=False, cap_top=True)

    # Top Recessed Rotary Exhaust Vent Crown (Y = 0.695 .. 0.738)
    add_cyl_y("TopVentCavityFloor", 0.230, 0.230, 0.018, (0.0, 0.698, 0.0), segs=44, mat=m_cavity, bevel=0.0, parent=root)
    # 12 Radial matte-charcoal exhaust louver fins
    for k in range(12):
        ang = (2.0 * math.pi * k) / 12
        rx = math.cos(ang) * 0.192
        rz = math.sin(ang) * 0.192
        add_box(
            f"TopVentFin_{k}",
            (0.082, 0.030, 0.016),
            (rx, 0.718, rz),
            rot=(0.0, -ang, 0.0),
            mat=m_charcoal,
            bevel=0.003,
            segs=2,
            parent=root,
        )
    # Outer thin charcoal bezel ring + solid chamfered charcoal center cap
    add_torus_y("TopVentOuterRing", 0.228, 0.011, (0.0, 0.726, 0.0), mat=m_charcoal, parent=root)
    cap_profile = [
        (0.168, 0.706),
        (0.168, 0.726),
        (0.156, 0.738),
        (0.110, 0.742),
        (0.015, 0.743),
    ]
    add_lathe_y("TopVentCenterCap", cap_profile, segs=48, mat=m_charcoal, parent=root, cap_bottom=False)

    # =========================================================
    # 5. REAR CAST-CHARCOAL CLEVIS HINGE YOKE, ALUMINUM PIVOT PIN & POWER CABLE
    # =========================================================
    # Contoured rear mounting plinth hugging the curved stainless deck (Z = -0.48 .. -0.76)
    add_box("YokeBasePlinth", (0.31, 0.115, 0.30), (0.0, 0.345, -0.60), rot=(0.14, 0, 0), mat=m_charcoal, bevel=0.022, segs=3, parent=root)

    # Twin sculpted clevis fork ears flanking the pivot knuckle (X = ±0.118)
    for side in (-1.0, 1.0):
        add_box(
            f"ClevisEar_{'R' if side > 0 else 'L'}",
            (0.056, 0.24, 0.17),
            (side * 0.118, 0.455, -0.62),
            mat=m_charcoal,
            bevel=0.020,
            segs=3,
            parent=root,
        )
        # Machined brushed-aluminum hinge pivot pin cap gleaming on outer face!
        add_cyl_x(
            f"HingePinCap_{'R' if side > 0 else 'L'}",
            0.032, 0.030, 0.024,
            (side * 0.148, 0.505, -0.62),
            segs=28, mat=m_alum, bevel=0.004, parent=root
        )

    # Curved black flexible motor power conduit cable tucked naturally behind the hinge
    cable_pts = []
    for k in range(12):
        t = k / 11.0
        cy = 0.38 + t * 0.30
        cz = -0.72 - math.sin(t * math.pi) * 0.09 - t * 0.08
        ring = []
        for s in range(12):
            a = (2.0 * math.pi * s) / 12
            ring.append((math.cos(a) * 0.018, cy + math.sin(a) * 0.012, cz + math.sin(a) * 0.014))
        cable_pts.append(ring)
    add_lofted_rings("RearPowerConduit", cable_pts, mat=m_cavity, parent=root)

    # =========================================================
    # 6. ARTICULATED HANDLE RIG (Tilted cleanly back at -31 deg toward user!)
    # =========================================================
    handle_rig = bpy.data.objects.new("ScrubberHandleRig", None)
    bpy.context.collection.objects.link(handle_rig)
    handle_rig.parent = root
    handle_rig.location = (0.0, 0.505, -0.62)
    handle_rig.rotation_euler = (-0.54, 0.0, 0.0)  # leans backward (-Z) at sleek 31 deg angle!

    # Sculpted charcoal clevis knuckle barrel & tapered shaft socket collar
    add_cyl_x("HandleKnuckleDrum", 0.088, 0.088, 0.172, (0.0, 0.0, 0.0), segs=36, mat=m_charcoal, bevel=0.012, parent=handle_rig)
    socket_profile = [
        (0.098, 0.00),
        (0.102, 0.09),
        (0.094, 0.22),
        (0.082, 0.32),
        (0.072, 0.35),
    ]
    add_lathe_y("HandleSocketSleeve", socket_profile, segs=44, mat=m_charcoal, parent=handle_rig, cap_bottom=False)

    # Brushed stainless tubular handle shaft (Y = 0.32 .. 0.88)
    add_cyl_y("HandleSteelShaft", 0.064, 0.064, 0.58, (0.0, 0.60, 0.0), segs=44, mat=m_alum, bevel=0.005, parent=handle_rig)
    # Subtle brass ferrule ring right where the steel shaft meets the natural oak wood grip!
    add_torus_y("GripBrassFerrule", 0.067, 0.008, (0.0, 0.885, 0.0), mat=m_brass, parent=handle_rig)

    # --- Sculpted Natural Blonde Oak-Wood Ergonomic Handle Grip (Y = 0.885 .. 1.42) ---
    # Softly-squared rounded ergonomic profile thickening gracefully toward the top pommel!
    wood_stations = [
        # (y, rx, rz, corner_pow)
        (0.885, 0.068, 0.068, 2.2),
        (0.935, 0.078, 0.082, 2.5),
        (1.060, 0.084, 0.092, 2.8),
        (1.220, 0.090, 0.100, 3.0),
        (1.340, 0.092, 0.102, 3.0),
        (1.395, 0.078, 0.086, 2.8),
        (1.422, 0.044, 0.048, 2.4),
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
    wood_grip_obj = add_lofted_rings("OakWoodHandleGrip", wood_rings, mat=m_oak_wood, parent=handle_rig, cap_start=True, cap_end=True, smooth_angle=48.0)

    # Flush recessed pill-shaped wooden thumb power switch button on the front (+Z) face of the oak grip!
    add_box("PowerBtnBezel", (0.048, 0.145, 0.018), (0.0, 1.24, 0.098), mat=m_cavity, bevel=0.006, segs=2, parent=handle_rig)
    add_box("PowerBtnCap",   (0.038, 0.130, 0.022), (0.0, 1.24, 0.103), mat=m_oak_wood, bevel=0.009, segs=3, parent=handle_rig)
    # Subtle glowing sage-teal LED power dot right below the thumb switch!
    add_cyl_y("PowerStatusLed", 0.010, 0.010, 0.012, (0.0, 1.135, 0.097), rot=(math.pi / 2, 0, 0), segs=20, mat=m_led_dot, bevel=0.002, parent=handle_rig)

    # =========================================================
    # 7. APPLY +90 DEG X EXPORT ROTATION & CLEAN UVs
    # =========================================================
    root.rotation_euler = (math.pi / 2, 0.0, 0.0)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
            if obj == deck_obj:
                apply_planar_top_uv(obj, radius=0.90)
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
