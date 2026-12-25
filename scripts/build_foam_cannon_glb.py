#!/usr/bin/env python3
"""
Flagship Industrial-Design Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the boutique pressurized manual Foam Cannon Sprayer (warm satin-ivory HDPE bottle,
dual frosted liquid-level sight strips with embossed ml graduation ticks & translucent aqua
soap core, CNC-turned champagne-brass locking collar, matte charcoal-slate ergonomic pistol
grip & pump housing, side brass pressure-relief safety valve, top mushroom pump plunger,
serrated sage-teal thumb lock, articulated squeeze trigger, 24-rib knurled adjustment ring,
and hollow flared wide-fan duckbill foam diffuser shroud with internal foaming orifice).

Every mesh receives uniform world-scale Box-Projected UVs (1.8 UV units / world unit) so
procedural satin-HDPE, brushed-brass, soft-touch rubber, and matte sage-ABS PBR maps in
Three.js wrap cleanly with zero stretching or seams.

Canonical Upright Coordinate Convention (in Three.js after glTF Y-up export):
  +Y = Up (bottle base rests cleanly at Y = 0.0, top plunger cap at Y ≈ 1.56)
  +Z = Front nozzle direction (duckbill foam exit orifice at (0.0, 1.18, +0.62))
  -Z = Ergonomic pistol grip extending backward toward user
  X  = Bottle width (-0.34 .. +0.34)
Named animated sub-nodes preserved in GLB:
  - FoamTrigger  : pivot at (0.0, 1.13, -0.25) for live trigger squeeze while spraying
  - FoamPlunger  : top manual pump T-handle assembly for tactile prime-pump bounce
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, rgba, metallic=0.0, roughness=0.35, alpha=1.0, coat=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (rgba[0], rgba[1], rgba[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if alpha < 0.999:
        bsdf.inputs["Alpha"].default_value = alpha
        mat.blend_method = "BLEND"
        if hasattr(mat, "shadow_method"):
            mat.shadow_method = "NONE"
    return mat


def set_smooth(obj, angle_deg=35.0):
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle_deg)
    mesh.update()


def add_bevel(obj, width=0.012, segments=3):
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


def add_lathe_y(name, profile_rz, segs=64, loc=(0, 0, 0), mat=None, parent=None, cap_bottom=True, cap_top=True):
    """
    Build a precision revolved solid around local +Y (which maps to Three.js +Y after root +90X).
    Note: In Blender pre-rotation space, our build coordinates follow build_vacuum_glb.py:
      local X = Three.js X
      local Y = Three.js Y (up) -> wait: root.rotation_euler = (+pi/2, 0, 0) maps:
        local (x, y, z) -> Blender world (x, -z, y) -> glTF export_yup (+x, +y, +z) == (x, y, z)!
    Verified from build_vacuum_glb.py: local (X, Y, Z) maps 1:1 to Three.js (X, Y, Z)!
    """
    bm = bmesh.new()
    rings = []
    for (r, y) in profile_rz:
        ring = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            v = bm.verts.new((math.cos(a) * r, y, math.sin(a) * r))
            ring.append(v)
        rings.append(ring)

    for k in range(len(rings) - 1):
        r0 = rings[k]
        r1 = rings[k + 1]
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


def add_box(name, size, loc, rot=(0, 0, 0), mat=None, bevel=0.012, segs=3, parent=None):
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


def add_cyl_y(name, r1, r2, depth, loc, rot=(0, 0, 0), segs=48, mat=None, bevel=0.008, parent=None):
    """Cylinder aligned along local +Y by default (primitive_cone_add is along Z, so rotate +90 X)."""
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


def add_cyl_z(name, r1, r2, depth, loc, rot=(0, 0, 0), segs=48, mat=None, bevel=0.008, parent=None):
    """Cylinder aligned along local +Z."""
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot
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


def add_torus_y(name, major_r, minor_r, loc, mat=None, major_seg=48, minor_seg=16, parent=None):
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
    """Loft a smooth hard-surface solid through a sequence of equal-length 3D cross-section rings."""
    bm = bmesh.new()
    rings = []
    n_pts = len(ring_pts_list[0])
    for pts in ring_pts_list:
        rings.append([bm.verts.new(p) for p in pts])

    for k in range(len(rings) - 1):
        r0 = rings[k]
        r1 = rings[k + 1]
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


def rounded_rect_ring_xy(cx, cy, z, rx, ry, corner_pow=2.8, segs=32):
    """Superellipse cross-section in XY plane at given Z (perfect for duckbill nozzles & ergonomic grips!)."""
    pts = []
    for s in range(segs):
        a = (2.0 * math.pi * s) / segs
        ca, sa = math.cos(a), math.sin(a)
        x = cx + math.copysign(abs(ca) ** (2.0 / corner_pow), ca) * rx
        y = cy + math.copysign(abs(sa) ** (2.0 / corner_pow), sa) * ry
        pts.append((x, y, z))
    return pts


def build_foam_cannon(out_glb):
    clear_scene()

    # Materials (named cleanly so wash-tools-3d.js can upgrade them with micro-grain PBR maps!)
    m_bottle_ivory = make_pbr_mat("PearlIvory",       (0.90, 0.87, 0.81), metallic=0.02, roughness=0.36, coat=0.22)
    m_ivory_accent = make_pbr_mat("PearlIvoryAccent", (0.82, 0.78, 0.71), metallic=0.03, roughness=0.42)
    m_brass        = make_pbr_mat("ChampagneBrass",   (0.76, 0.64, 0.44), metallic=0.88, roughness=0.26, coat=0.22)
    m_alum         = make_pbr_mat("BrushedAluminum",  (0.79, 0.82, 0.85), metallic=0.90, roughness=0.28)
    m_charcoal     = make_pbr_mat("CharcoalRubber",   (0.22, 0.24, 0.26), metallic=0.05, roughness=0.62)
    m_cavity       = make_pbr_mat("DarkCavity",       (0.08, 0.09, 0.11), metallic=0.10, roughness=0.68)
    m_sage_nozzle  = make_pbr_mat("FoamSageNozzle",   (0.45, 0.59, 0.57), metallic=0.06, roughness=0.34, coat=0.28)
    m_sight_glass  = make_pbr_mat("FrostedSightGlass",(0.86, 0.90, 0.91), metallic=0.02, roughness=0.26, alpha=0.46, coat=0.65)
    m_soap_liquid  = make_pbr_mat("SoapLiquidFill",   (0.72, 0.90, 0.89), metallic=0.02, roughness=0.18, alpha=0.84, coat=0.50)

    root = bpy.data.objects.new("FoamCannonRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. PRESSURIZED SATIN-IVORY HDPE BOTTLE BODY (Y = 0.00 .. 0.92)
    # =========================================================
    # Precision smooth multi-station lathe profile matching tool_foam_cannon_ref!
    bottle_profile = [
        (0.240, 0.006),   # recessed pressure-rated base center
        (0.292, 0.014),
        (0.322, 0.034),
        (0.338, 0.068),   # rounded bottom heel
        (0.344, 0.115),
        (0.346, 0.280),
        (0.346, 0.540),   # main cylindrical barrel
        (0.342, 0.640),
        (0.330, 0.715),   # smooth ergonomic shoulder curve
        (0.304, 0.778),
        (0.262, 0.830),
        (0.214, 0.870),
        (0.184, 0.896),   # tapered bottle neck
        (0.182, 0.924),
    ]
    add_lathe_y("HDPEBottleBody", bottle_profile, segs=64, mat=m_bottle_ivory, parent=root)

    # Subtle recessed anti-slip dark rubber foot ring at base (grounds bottle cleanly)
    add_torus_y("BottleBaseFootRing", 0.285, 0.014, (0.0, 0.012, 0.0), mat=m_charcoal, parent=root)

    # Dual vertical frosted liquid-level sight strips (+X and -X sides so visible from any angle!)
    for side in (-1.0, 1.0):
        # Outer frosted translucent window following the bottle wall + curved shoulder!
        strip_profile = [
            (0.08, 0.345),
            (0.22, 0.349),
            (0.54, 0.349),
            (0.65, 0.344),
            (0.73, 0.328),
            (0.80, 0.294),
            (0.86, 0.236),
        ]
        # Build smooth curved sight window strip via lofted pill cross-sections
        sight_rings = []
        for (sy, sr) in strip_profile:
            ring = []
            half_w = 0.030
            thick = 0.014
            for s in range(16):
                a = (2.0 * math.pi * s) / 16
                # Cross-section in (Z, X) plane wrapped cleanly onto cylinder radius sr
                dz = math.cos(a) * half_w
                dx = math.sin(a) * thick
                px = side * (sr + dx - 0.004)
                ring.append((px, sy, dz))
            sight_rings.append(ring)
        add_lofted_rings(f"SightWindow_{'R' if side > 0 else 'L'}", sight_rings, mat=m_sight_glass, parent=root)

        # Visible translucent pale-aqua soap solution column behind the sight strip (~78% full!)
        liq_rings = []
        for (sy, sr) in [(0.10, 0.340), (0.22, 0.344), (0.54, 0.344), (0.64, 0.339)]:
            ring = []
            for s in range(12):
                a = (2.0 * math.pi * s) / 12
                dz = math.cos(a) * 0.022
                dx = math.sin(a) * 0.009
                ring.append((side * (sr + dx - 0.004), sy, dz))
            liq_rings.append(ring)
        add_lofted_rings(f"SoapLiquidCore_{'R' if side > 0 else 'L'}", liq_rings, mat=m_soap_liquid, parent=root)

        # Embossed ml graduation tick marks right beside the sight window (5 clean horizontal ribs)
        for t_idx in range(5):
            ty = 0.17 + t_idx * 0.115
            tick_len = 0.052 if (t_idx % 2 == 0) else 0.032
            add_box(
                f"GradTick_{'R' if side > 0 else 'L'}_{t_idx}",
                (0.012, 0.0085, tick_len),
                (side * 0.346, ty, 0.062 + tick_len * 0.4),
                mat=m_ivory_accent,
                bevel=0.0025,
                segs=2,
                parent=root,
            )

    # =========================================================
    # 2. CNC-TURNED CHAMPAGNE-BRASS LOCKING COLLAR (Y = 0.90 .. 1.04)
    # =========================================================
    collar_profile = [
        (0.186, 0.900),
        (0.204, 0.910),
        (0.212, 0.922),
        (0.212, 1.022),
        (0.204, 1.036),
        (0.182, 1.044),
    ]
    add_lathe_y("BrassLockCollar", collar_profile, segs=64, mat=m_brass, parent=root)
    # Fine machined lathe trim rings on the brass collar
    add_torus_y("BrassCollarGrooveBot", 0.211, 0.0045, (0.0, 0.928, 0.0), mat=m_ivory_accent, parent=root)
    add_torus_y("BrassCollarGrooveTop", 0.211, 0.0045, (0.0, 1.016, 0.0), mat=m_ivory_accent, parent=root)

    # =========================================================
    # 3. MATTE CHARCOAL-SLATE PUMP HEAD & ERGONOMIC PISTOL GRIP
    # =========================================================
    # Central vertical pressure cylinder housing (Y = 1.04 .. 1.32)
    head_profile = [
        (0.172, 1.038),
        (0.164, 1.052),
        (0.162, 1.292),
        (0.152, 1.314),
        (0.128, 1.326),
        (0.095, 1.328),
    ]
    add_lathe_y("PumpHeadCore", head_profile, segs=56, mat=m_charcoal, parent=root)
    # Upper brass gland nut around pump plunger shaft
    add_cyl_y("PlungerGlandNut", 0.088, 0.082, 0.036, (0.0, 1.338, 0.0), segs=36, mat=m_brass, bevel=0.006, parent=root)

    # Authentic side Brass Pressure-Relief Safety Valve on right flank (+X)
    add_cyl_z(
        "SafetyValveBody", 0.028, 0.026, 0.075,
        (0.175, 1.175, 0.0), rot=(0, math.pi / 2, 0),
        segs=24, mat=m_brass, bevel=0.004, parent=root
    )
    add_cyl_z(
        "SafetyValveCap", 0.034, 0.032, 0.022,
        (0.218, 1.175, 0.0), rot=(0, math.pi / 2, 0),
        segs=24, mat=m_sage_nozzle, bevel=0.005, parent=root
    )

    # Forward nozzle manifold boss connecting head core to knurled collar (+Z)
    add_cyl_z("NozzleManifoldBoss", 0.106, 0.098, 0.15, (0.0, 1.185, 0.145), segs=40, mat=m_charcoal, bevel=0.010, parent=root)
    # Structural reinforcement ribs flanking the nozzle manifold (matches reference!)
    for side in (-1.0, 1.0):
        add_box(
            f"ManifoldRib_{'R' if side > 0 else 'L'}",
            (0.028, 0.068, 0.14),
            (side * 0.095, 1.185, 0.140),
            mat=m_charcoal,
            bevel=0.008,
            segs=2,
            parent=root,
        )

    # --- Top Spine Bridge & Sculpted Ergonomic Pistol Grip extending along -Z ---
    # Horizontal top spine bridge (Z = -0.10 .. -0.46, Y = 1.24)
    add_box("GripTopBridge", (0.145, 0.142, 0.38), (0.0, 1.235, -0.28), mat=m_charcoal, bevel=0.028, segs=4, parent=root)

    # Multi-station smoothly lofted ergonomic pistol grip curving down with 3 finger contours!
    # Cross-section stations along the pistol grip from top spine (-0.42, 1.24) down to base (-0.56, 0.64)
    grip_stations = [
        # (center_y, center_z, half_x, half_depth, pitch_rad)
        (1.235, -0.420, 0.068, 0.078, 0.08),
        (1.160, -0.445, 0.068, 0.084, 0.22),
        (1.065, -0.470, 0.070, 0.088, 0.28),  # finger groove 1 ridge
        (0.985, -0.495, 0.068, 0.080, 0.26),  # finger groove 1 valley
        (0.905, -0.518, 0.070, 0.088, 0.25),  # finger groove 2 ridge
        (0.825, -0.540, 0.068, 0.080, 0.24),  # finger groove 2 valley
        (0.745, -0.562, 0.070, 0.088, 0.22),  # finger groove 3 ridge
        (0.675, -0.578, 0.072, 0.084, 0.18),  # flared ergonomic heel
        (0.635, -0.582, 0.056, 0.064, 0.14),  # rounded grip end cap
    ]
    grip_rings = []
    for (gy, gz, hx, hd, pitch) in grip_stations:
        ring = []
        cp, sp = math.cos(pitch), math.sin(pitch)
        for s in range(28):
            a = (2.0 * math.pi * s) / 28
            ca, sa = math.cos(a), math.sin(a)
            # Soft superellipse ergonomic grip cross-section (slightly wider palm back, contoured finger front)
            lx = math.copysign(abs(ca) ** 0.72, ca) * hx
            ld = math.copysign(abs(sa) ** 0.76, sa) * hd
            # Rotate depth axis by grip sweep pitch
            wy = gy + ld * sp
            wz = gz + ld * cp
            ring.append((lx, wy, wz))
        grip_rings.append(ring)
    add_lofted_rings("ErgonomicPistolGrip", grip_rings, mat=m_charcoal, parent=root)

    # Top Serrated Sage-Teal Thumb Safety Lock Slide (sits proudly atop the spine bridge!)
    add_box("ThumbLockSlide", (0.112, 0.048, 0.27), (0.0, 1.318, -0.30), rot=(-0.10, 0, 0), mat=m_sage_nozzle, bevel=0.014, segs=3, parent=root)
    for k in range(5):
        add_box(
            f"ThumbLockRib_{k}",
            (0.082, 0.012, 0.014),
            (0.0, 1.344 - k * 0.002, -0.22 - k * 0.036),
            mat=m_sage_nozzle,
            bevel=0.003,
            segs=2,
            parent=root,
        )

    # =========================================================
    # 4. ARTICULATED SAGE-TEAL SQUEEZE TRIGGER (Named Pivot Node: FoamTrigger!)
    # =========================================================
    trigger_pivot = bpy.data.objects.new("FoamTrigger", None)
    bpy.context.collection.objects.link(trigger_pivot)
    trigger_pivot.parent = root
    trigger_pivot.location = (0.0, 1.155, -0.275)

    # Curved finger-contour trigger lever hanging cleanly from pivot into the grip throat!
    trig_stations = [
        (0.000,  0.000, 0.036, 0.032),
        (-0.048, -0.010, 0.040, 0.038),
        (-0.105, -0.022, 0.042, 0.044),
        (-0.165, -0.028, 0.042, 0.042),
        (-0.215, -0.018, 0.036, 0.034),
        (-0.238, -0.008, 0.024, 0.020),
    ]
    trig_rings = []
    for (ty, tz, hx, hd) in trig_stations:
        ring = []
        for s in range(20):
            a = (2.0 * math.pi * s) / 20
            ca, sa = math.cos(a), math.sin(a)
            lx = math.copysign(abs(ca) ** 0.72, ca) * hx
            lz = tz + math.copysign(abs(sa) ** 0.78, sa) * hd
            ring.append((lx, ty, lz))
        trig_rings.append(ring)
    add_lofted_rings("TriggerBlade", trig_rings, mat=m_sage_nozzle, parent=trigger_pivot)

    # =========================================================
    # 5. TOP MANUAL PRESSURE PUMP T-PLUNGER (Named Node: FoamPlunger!)
    # =========================================================
    plunger_root = bpy.data.objects.new("FoamPlunger", None)
    bpy.context.collection.objects.link(plunger_root)
    plunger_root.parent = root
    plunger_root.location = (0.0, 1.34, 0.0)

    # Brushed-aluminum precision pump piston shaft
    add_cyl_y("PlungerShaft", 0.048, 0.048, 0.14, (0.0, 0.065, 0.0), segs=36, mat=m_alum, bevel=0.004, parent=plunger_root)

    # Sculpted ergonomic mushroom pump knob cap
    cap_profile = [
        (0.056, 0.118),
        (0.116, 0.132),
        (0.142, 0.152),
        (0.148, 0.178),
        (0.142, 0.204),
        (0.118, 0.220),
        (0.072, 0.228),
        (0.015, 0.230),
    ]
    add_lathe_y("PlungerMushroomCap", cap_profile, segs=52, mat=m_charcoal, parent=plunger_root)
    # Subtle inset sage-teal top accent disc
    add_cyl_y("PlungerTopMedallion", 0.052, 0.050, 0.008, (0.0, 0.229, 0.0), segs=36, mat=m_sage_nozzle, bevel=0.003, parent=plunger_root)

    # =========================================================
    # 6. FLARED WIDE-FAN FOAM CANNON NOZZLE ASSEMBLY (+Z = 0.21 .. 0.62, Y = 1.185)
    # =========================================================
    nozzle_y = 1.185

    # 24-rib Knurled Sage-Teal Adjustment Nut Collar (Z = 0.21 .. 0.34)
    add_cyl_z("NozzleKnurlBase", 0.128, 0.128, 0.128, (0.0, nozzle_y, 0.275), segs=48, mat=m_sage_nozzle, bevel=0.010, parent=root)
    # Precision machined grip ribs around the adjustment collar
    for k in range(24):
        ang = (2.0 * math.pi * k) / 24
        rx = math.cos(ang) * 0.130
        ry = nozzle_y + math.sin(ang) * 0.130
        add_box(
            f"NozzleKnurlRib_{k}",
            (0.016, 0.016, 0.104),
            (rx, ry, 0.275),
            rot=(0.0, 0.0, ang),
            mat=m_sage_nozzle,
            bevel=0.004,
            segs=2,
            parent=root,
        )
    # Fine brass compression ring behind the knurled nut
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.112, minor_radius=0.009, major_segments=44, minor_segments=14,
        location=(0.0, nozzle_y, 0.206), rotation=(0, 0, 0)
    )
    n_ring = bpy.context.active_object
    n_ring.name = "NozzleBrassSeal"
    n_ring.data.materials.append(m_brass)
    set_smooth(n_ring, 60.0)
    n_ring.parent = root

    # --- Sculpted Hollow Flared Wide-Fan Duckbill Foam Diffuser Shroud (Z = 0.33 .. 0.62) ---
    # Smoothly transitions from circular collar -> wide horizontal fan trumpet with hollow recessed mouth!
    # Outer shroud + rolled lip + inner recessed cavity wall in ONE seamless watertight manifold loft!
    shroud_stations = [
        # (z, rx, ry, corner_pow)
        (0.332, 0.102, 0.102, 2.0),  # circular rear seat inside knurled nut
        (0.375, 0.108, 0.100, 2.2),
        (0.435, 0.128, 0.106, 2.6),  # graceful neck flare
        (0.505, 0.156, 0.114, 3.2),
        (0.575, 0.174, 0.120, 3.8),  # wide fan lip shoulder
        (0.612, 0.178, 0.122, 4.0),  # front outer rim
        (0.622, 0.168, 0.113, 4.0),  # smooth rolled front lip
        (0.614, 0.154, 0.098, 3.8),  # inner lip return
        (0.545, 0.130, 0.080, 3.2),  # deep hollow diffuser chamber!
        (0.455, 0.088, 0.066, 2.4),  # recessed foaming baffle floor
    ]
    shroud_rings = [rounded_rect_ring_xy(0.0, nozzle_y, z, rx, ry, p, segs=40) for (z, rx, ry, p) in shroud_stations]
    add_lofted_rings("DuckbillFoamShroud", shroud_rings, mat=m_sage_nozzle, parent=root, cap_start=True, cap_end=True, smooth_angle=42.0)

    # Dark recessed interior diffuser backing plate + precision foaming orifice pin!
    add_cyl_z("NozzleCavityBack", 0.082, 0.082, 0.018, (0.0, nozzle_y, 0.466), segs=32, mat=m_cavity, bevel=0.002, parent=root)
    # Central foaming jet nozzle pin + brass aperture tip visibly gleaming inside the duckbill mouth!
    add_cyl_z("FoamingPinBase", 0.042, 0.032, 0.095, (0.0, nozzle_y, 0.508), segs=28, mat=m_sage_nozzle, bevel=0.006, parent=root)
    add_cyl_z("FoamingBrassTip", 0.024, 0.022, 0.028, (0.0, nozzle_y, 0.556), segs=24, mat=m_brass, bevel=0.004, parent=root)
    add_cyl_z("FoamingOrificeHole", 0.011, 0.011, 0.010, (0.0, nozzle_y, 0.569), segs=20, mat=m_cavity, bevel=0.0, parent=root)

    # Twin horizontal internal fan-diffuser guide fins flanking the central orifice pin
    for side in (-1.0, 1.0):
        add_box(
            f"DiffuserFin_{'R' if side > 0 else 'L'}",
            (0.068, 0.016, 0.072),
            (side * 0.074, nozzle_y, 0.520),
            mat=m_sage_nozzle,
            bevel=0.003,
            segs=2,
            parent=root,
        )

    # =========================================================
    # 7. APPLY +90 DEG X EXPORT ROTATION & WORLD-SCALE BOX UVs
    # =========================================================
    root.rotation_euler = (math.pi / 2, 0.0, 0.0)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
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
    print(f"EXPORTED FLAGSHIP FOAM CANNON CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/foam_cannon.glb"
    build_foam_cannon(out_path)
