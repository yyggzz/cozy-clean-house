#!/usr/bin/env python3
"""
Flagship Industrial-Design Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the boutique short-body High-Pressure Washer Gun (MUJI x Dyson x Braun aesthetic):
  - Dual-hex CNC machined champagne-brass flat-fan nozzle head with recessed circular face,
    stainless micro-insert ring, and precision horizontal fan-jet slit right at origin (0, 0, 0)
  - Brushed stainless-steel high-pressure lance barrel with quick-connect ball-bearing throat
  - Sculpted 8-rib sage-teal ergonomic quick-disconnect locking collar
  - Faceted satin pearl-ivory polymer receiver body with recessed chamfered architectural side panels
  - Sweeping matte charcoal-slate overmold rear hood & contoured 17-deg ergonomic pistol grip
    with recessed side contour trim and flared heel pommel
  - Articulated matte sage-teal squeeze trigger (named node `PressureTrigger` for live pull animation)
  - Precision CNC brass swivel quick-connect hose inlet with hex nut & 24-flute knurled coupler sleeve

Canonical Coordinate Convention (1:1 in Three.js after +90 deg X root rotation & glTF Y-up export):
  (0, 0, 0) = EXACT center of the machined brass flat-fan nozzle orifice slit facing +Z!
  +Z        = Forward spray axis (lance & gun body extend along -Z from Z=0.0 to Z=-1.60)
  +Y        = Up (pistol grip & brass hose inlet extend down-back to Y ≈ -0.92)
  X         = Width (-0.13 .. +0.13)
Named animated sub-node preserved in GLB:
  - PressureTrigger : pivot at (0.0, -0.08, -1.14) for tactile trigger squeeze while spraying
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler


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


def add_bevel(obj, width=0.008, segments=3, angle_deg=28.0):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle_deg)
    mod.harden_normals = False
    return mod


def apply_world_box_uv(obj, uv_scale=2.2):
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


def finalize_mesh(name, bm, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth_angle=36.0, bevel=0.0, bevel_segs=3):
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
    if bevel > 0.0:
        add_bevel(obj, width=bevel, segments=bevel_segs)
    return obj


def add_lathe_z(name, profile_rz, segs=48, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None, cap_start=True, cap_end=True, smooth_angle=35.0):
    """Build a revolved solid around local Z from [(r, z), ...] stations."""
    bm = bmesh.new()
    rings = []
    for (r, z) in profile_rz:
        ring = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rings.append(ring)

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_start and profile_rz[0][0] > 1e-4:
        c0 = bm.verts.new((0.0, 0.0, profile_rz[0][1]))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[0][sn], rings[0][s], c0))
    if cap_end and profile_rz[-1][0] > 1e-4:
        c1 = bm.verts.new((0.0, 0.0, profile_rz[-1][1]))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[-1][s], rings[-1][sn], c1))

    return finalize_mesh(name, bm, mat=mat, parent=parent, loc=loc, rot=rot, smooth_angle=smooth_angle)


def add_hex_nut_z(name, r_outer, z0, z1, chamfer=0.010, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), rot_z=0.0):
    """Build a CNC-turned 6-sided hexagonal brass nut with smooth chamfered end collars."""
    bm = bmesh.new()
    segs = 6
    z_stations = [
        (z0, r_outer - chamfer),
        (z0 + chamfer, r_outer),
        (z1 - chamfer, r_outer),
        (z1, r_outer - chamfer),
    ]
    rings = []
    for (z, r) in z_stations:
        ring = []
        for s in range(segs):
            a = rot_z + (2.0 * math.pi * s) / segs
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        rings.append(ring)

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    c0 = bm.verts.new((0.0, 0.0, z0))
    c1 = bm.verts.new((0.0, 0.0, z1))
    for s in range(segs):
        sn = (s + 1) % segs
        bm.faces.new((rings[0][sn], rings[0][s], c0))
        bm.faces.new((rings[-1][s], rings[-1][sn], c1))

    return finalize_mesh(name, bm, mat=mat, parent=parent, loc=loc, rot=rot, smooth_angle=24.0, bevel=0.0035, bevel_segs=2)


def add_lofted_rings(name, ring_pts_list, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), cap_start=True, cap_end=True, smooth_angle=38.0):
    bm = bmesh.new()
    rings = []
    for pts in ring_pts_list:
        rings.append([bm.verts.new(p) for p in pts])

    n = len(rings[0])
    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(n):
            sn = (s + 1) % n
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_start:
        avg0 = sum((v.co for v in rings[0]), Vector((0, 0, 0))) / n
        c0 = bm.verts.new(avg0)
        for s in range(n):
            sn = (s + 1) % n
            bm.faces.new((rings[0][sn], rings[0][s], c0))
    if cap_end:
        avg1 = sum((v.co for v in rings[-1]), Vector((0, 0, 0))) / n
        c1 = bm.verts.new(avg1)
        for s in range(n):
            sn = (s + 1) % n
            bm.faces.new((rings[-1][s], rings[-1][sn], c1))

    return finalize_mesh(name, bm, mat=mat, parent=parent, loc=loc, rot=rot, smooth_angle=smooth_angle)


def superellipse_ring_xy(cx, cy, z, rx, ry, p=3.0, segs=48, top_pinch=1.0, bot_pinch=1.0):
    """Architectural chamfered cross-section in XY at station Z."""
    pts = []
    for s in range(segs):
        a = (2.0 * math.pi * s) / segs
        ca, sa = math.cos(a), math.sin(a)
        px = math.copysign(abs(ca) ** (2.0 / p), ca) * rx
        py = math.copysign(abs(sa) ** (2.0 / p), sa) * ry
        if py > 0:
            px *= 1.0 - (1.0 - top_pinch) * (py / max(1e-4, ry))
        else:
            px *= 1.0 - (1.0 - bot_pinch) * (-py / max(1e-4, ry))
        pts.append((cx + px, cy + py, z))
    return pts


def add_box(name, size, loc, rot=(0, 0, 0), mat=None, parent=None, bevel=0.005, segs=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    return finalize_mesh(name, bm, mat=mat, parent=parent, loc=loc, rot=rot, smooth_angle=32.0, bevel=bevel, bevel_segs=segs)


def add_extruded_poly_x(name, pts_zy, x0, x1, mat=None, parent=None, bevel=0.006, segs=3, smooth_angle=34.0):
    """Extrude a 2D polygon defined in (z, y) along X from x0 to x1."""
    bm = bmesh.new()
    v_left = [bm.verts.new((x0, y, z)) for (z, y) in pts_zy]
    v_right = [bm.verts.new((x1, y, z)) for (z, y) in pts_zy]
    n = len(pts_zy)
    bm.faces.new(list(reversed(v_left)))
    bm.faces.new(v_right)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v_left[i], v_left[j], v_right[j], v_right[i]))
    return finalize_mesh(name, bm, mat=mat, parent=parent, smooth_angle=smooth_angle, bevel=bevel, bevel_segs=segs)


def build_pressure_gun(out_glb):
    clear_scene()

    # Flagship studio material palette (exact 1:1 match with upgradedVacMats in wash-tools-3d.js!)
    m_ivory = make_pbr_mat("PearlIvory", (0.89, 0.86, 0.80), metallic=0.02, roughness=0.34, coat=0.40)
    m_ivory_acc = make_pbr_mat("PearlIvoryAccent", (0.83, 0.79, 0.72), metallic=0.04, roughness=0.38, coat=0.22)
    m_charcoal = make_pbr_mat("CharcoalRubber", (0.17, 0.19, 0.22), metallic=0.04, roughness=0.72, coat=0.05)
    m_sage = make_pbr_mat("FoamSageNozzle", (0.44, 0.58, 0.56), metallic=0.04, roughness=0.36, coat=0.32)
    m_steel = make_pbr_mat("BrushedAluminum", (0.80, 0.82, 0.84), metallic=0.88, roughness=0.28, coat=0.14)
    m_brass = make_pbr_mat("ChampagneBrass", (0.83, 0.70, 0.47), metallic=0.86, roughness=0.25, coat=0.24)
    m_cavity = make_pbr_mat("DarkCavity", (0.09, 0.10, 0.12), metallic=0.12, roughness=0.66, coat=0.0)

    root = bpy.data.objects.new("PressureGunRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. CNC MACHINED BRASS FLAT-FAN NOZZLE HEAD (Orifice slit at EXACT origin Z = 0.000!)
    # =========================================================
    # Front chamfered hex nut + stepped machined waist + rear hex lock nut
    add_hex_nut_z("NozzleFrontHex", r_outer=0.088, z0=-0.092, z1=-0.008, chamfer=0.014, mat=m_brass, parent=root, rot_z=math.pi / 6)
    add_lathe_z(
        "NozzleMachinedWaist",
        [
            (0.064, -0.118),
            (0.072, -0.114),
            (0.072, -0.098),
            (0.066, -0.095),
            (0.072, -0.090),
        ],
        segs=40,
        mat=m_brass,
        parent=root,
        cap_start=False,
        cap_end=False,
    )
    add_hex_nut_z("NozzleRearHex", r_outer=0.090, z0=-0.176, z1=-0.114, chamfer=0.013, mat=m_brass, parent=root, rot_z=math.pi / 6)

    # Front nose face ring + machined circular recess + stainless micro-orifice collar + flat-fan slit!
    add_lathe_z(
        "NozzleFrontCollar",
        [
            (0.066, -0.010),
            (0.060, -0.002),
            (0.044, -0.002),
            (0.040, -0.010),
            (0.032, -0.010),
            (0.032, -0.004),
            (0.022, -0.004),
        ],
        segs=48,
        mat=m_brass,
        parent=root,
        cap_start=False,
        cap_end=True,
    )
    add_lathe_z(
        "NozzleStainlessInsert",
        [
            (0.026, -0.006),
            (0.026, -0.001),
            (0.017, -0.001),
            (0.017, -0.007),
        ],
        segs=36,
        mat=m_steel,
        parent=root,
        cap_start=False,
        cap_end=False,
    )
    # Razor-crisp dark flat-fan spray slit centered at exact (0, 0, 0)!
    add_box("NozzleFlatFanSlit", (0.032, 0.0085, 0.008), (0.0, 0.0, -0.001), mat=m_cavity, parent=root, bevel=0.0012, segs=2)

    # =========================================================
    # 2. BRUSHED STAINLESS-STEEL HIGH-PRESSURE LANCE BARREL (Z = -0.62 .. -0.172)
    # =========================================================
    add_lathe_z(
        "StainlessLanceBarrel",
        [
            (0.056, -0.640),
            (0.056, -0.585),
            (0.046, -0.578),
            (0.045, -0.200),
            (0.052, -0.194),
            (0.052, -0.172),
        ],
        segs=48,
        mat=m_steel,
        parent=root,
    )
    # Machined dark quick-connect throat cavity + 8 gleaming stainless ball-bearing retainers visible inside collar!
    add_lathe_z(
        "CouplerInnerRace",
        [
            (0.074, -0.640),
            (0.074, -0.576),
            (0.062, -0.576),
            (0.062, -0.625),
        ],
        segs=40,
        mat=m_cavity,
        parent=root,
        cap_start=False,
        cap_end=False,
    )
    for k in range(8):
        ang = (2.0 * math.pi * k) / 8.0
        bm_ball = bmesh.new()
        bmesh.ops.create_uvsphere(bm_ball, u_segments=14, v_segments=10, radius=0.0125)
        finalize_mesh(
            f"QuickConnectBall_{k}",
            bm_ball,
            mat=m_steel,
            parent=root,
            loc=(math.cos(ang) * 0.064, math.sin(ang) * 0.064, -0.585),
            smooth_angle=60.0,
        )

    # =========================================================
    # 3. SCULPTED 8-RIB SAGE-TEAL QUICK-DISCONNECT COLLAR (Z = -0.775 .. -0.575)
    # =========================================================
    add_lathe_z(
        "SageCouplerSleeve",
        [
            (0.094, -0.774),
            (0.104, -0.764),
            (0.105, -0.594),
            (0.095, -0.576),
            (0.076, -0.576),
            (0.074, -0.588),
        ],
        segs=48,
        mat=m_sage,
        parent=root,
        cap_start=True,
        cap_end=False,
    )
    # 8 rounded ergonomic axial twist-lock flutes around the sage collar (matching concept ref!)
    for k in range(8):
        ang = (2.0 * math.pi * k) / 8.0 + math.pi / 8.0
        r_rib = 0.104
        add_box(
            f"SageCouplerRib_{k}",
            (0.028, 0.022, 0.146),
            (math.cos(ang) * r_rib, math.sin(ang) * r_rib, -0.678),
            rot=(0.0, 0.0, ang),
            mat=m_sage,
            parent=root,
            bevel=0.007,
            segs=3,
        )
    # Hairline precision parting seam between sage coupler and satin-ivory receiver nose
    add_lathe_z(
        "ReceiverNoseGasket",
        [
            (0.088, -0.784),
            (0.092, -0.780),
            (0.092, -0.774),
            (0.088, -0.772),
        ],
        segs=44,
        mat=m_cavity,
        parent=root,
    )

    # =========================================================
    # 4. FACETED SATIN PEARL-IVORY POLYMER RECEIVER BODY (Z = -1.46 .. -0.784)
    # =========================================================
    # Sculpted chamfered architectural octagon/superellipse body tapering gracefully into the front collar
    body_stations = [
        # (z,      cy,     rx,     ry,    p,  top_p, bot_p)
        (-0.784,  0.000,  0.092,  0.096, 2.5, 0.96, 0.96),
        (-0.820,  0.004,  0.108,  0.114, 2.8, 0.94, 0.94),
        (-0.885,  0.010,  0.122,  0.132, 3.2, 0.92, 0.90),
        (-0.980,  0.016,  0.125,  0.142, 3.4, 0.90, 0.88),
        (-1.140,  0.022,  0.122,  0.146, 3.5, 0.90, 0.88),
        (-1.310,  0.026,  0.116,  0.140, 3.4, 0.90, 0.90),
        (-1.425,  0.028,  0.106,  0.128, 3.2, 0.92, 0.92),
        (-1.465,  0.028,  0.092,  0.112, 2.8, 0.95, 0.95),
    ]
    body_rings = [
        superellipse_ring_xy(0.0, cy, z, rx, ry, p=p, segs=48, top_pinch=tp, bot_pinch=bp)
        for (z, cy, rx, ry, p, tp, bp) in body_stations
    ]
    add_lofted_rings("PearlReceiverShell", body_rings, mat=m_ivory, parent=root, cap_start=True, cap_end=True, smooth_angle=34.0)

    # Signature recessed architectural side panels on BOTH left & right flanks (exact MUJI/Braun motif in ref!)
    panel_outer_zy = [
        (-0.915,  0.088),
        (-1.365,  0.096),
        (-1.425,  0.062),
        (-1.410, -0.012),
        (-1.210, -0.052),
        (-0.935, -0.048),
        (-0.890,  0.005),
    ]
    panel_inner_zy = [
        (-0.938,  0.072),
        (-1.352,  0.080),
        (-1.402,  0.052),
        (-1.390, -0.002),
        (-1.205, -0.036),
        (-0.952, -0.032),
        (-0.914,  0.008),
    ]
    for side_sign, tag in ((-1.0, "L"), (1.0, "R")):
        # Crisp recessed shadow bevel border
        x_in = side_sign * 0.114
        x_mid = side_sign * 0.1255
        add_extruded_poly_x(
            f"ReceiverSideFrame_{tag}",
            panel_outer_zy,
            min(x_in, x_mid),
            max(x_in, x_mid),
            mat=m_ivory_acc,
            parent=root,
            bevel=0.005,
            segs=2,
            smooth_angle=30.0,
        )
        # Subtle recessed inner architectural inlay plate
        x_pl0 = side_sign * 0.122
        x_pl1 = side_sign * 0.130
        add_extruded_poly_x(
            f"ReceiverSidePlate_{tag}",
            panel_inner_zy,
            min(x_pl0, x_pl1),
            max(x_pl0, x_pl1),
            mat=m_ivory,
            parent=root,
            bevel=0.0045,
            segs=2,
            smooth_angle=30.0,
        )

    # Subtle top-spine architectural relief plate on ivory receiver
    add_box(
        "ReceiverTopSpineInlay",
        (0.086, 0.018, 0.34),
        (0.0, 0.160, -1.08),
        rot=(-0.045, 0.0, 0.0),
        mat=m_ivory_acc,
        parent=root,
        bevel=0.006,
        segs=3,
    )

    # =========================================================
    # 5. SWEEPING MATTE CHARCOAL OVERMOLD BACKSTRAP & CONTOURED PISTOL GRIP
    # =========================================================
    # Upper rear charcoal hood wrapping cleanly over the rear ivory shoulder (ref silhouette!)
    hood_stations = [
        # (z,      cy,     rx,     ry,    p,  top_p, bot_p)
        (-1.170,  0.082,  0.088,  0.084, 3.0, 0.90, 0.95),
        (-1.260,  0.072,  0.104,  0.098, 3.2, 0.88, 0.94),
        (-1.380,  0.048,  0.112,  0.116, 3.3, 0.88, 0.92),
        (-1.485,  0.020,  0.112,  0.124, 3.2, 0.88, 0.90),
        (-1.555, -0.010,  0.102,  0.110, 2.9, 0.90, 0.92),
        (-1.590, -0.032,  0.078,  0.082, 2.5, 0.94, 0.94),
    ]
    hood_rings = [
        superellipse_ring_xy(0.0, cy, z, rx, ry, p=p, segs=44, top_pinch=tp, bot_pinch=bp)
        for (z, cy, rx, ry, p, tp, bp) in hood_stations
    ]
    add_lofted_rings("CharcoalRearHood", hood_rings, mat=m_charcoal, parent=root, cap_start=True, cap_end=True, smooth_angle=36.0)

    # Sweeping ergonomic contoured pistol grip (raked backward at ~17 deg, with palm swell & flared heel pommel!)
    # Lofted along vertical grip axis Y from upper receiver junction (Y = -0.02) down to heel base (Y = -0.66)
    grip_stations = [
        # (y,      cz,      rx,     rz,    p)
        (-0.015, -1.355,  0.096,  0.168, 2.8),
        (-0.085, -1.372,  0.088,  0.156, 2.7),
        (-0.155, -1.392,  0.078,  0.122, 2.6),  # ergonomic thumb-web neck indentation
        (-0.245, -1.418,  0.084,  0.132, 2.7),  # upper palm swell
        (-0.355, -1.452,  0.088,  0.140, 2.8),  # full mid-palm ergonomic swell
        (-0.475, -1.488,  0.086,  0.134, 2.8),
        (-0.575, -1.518,  0.084,  0.128, 2.8),
        (-0.625, -1.534,  0.094,  0.142, 3.0),  # flared bottom heel pommel lip!
        (-0.662, -1.544,  0.088,  0.134, 2.9),
        (-0.674, -1.548,  0.072,  0.112, 2.6),
    ]
    grip_rings = []
    for (y, cz, rx, rz, p) in grip_stations:
        ring = []
        segs = 44
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            ca, sa = math.cos(a), math.sin(a)
            px = math.copysign(abs(ca) ** (2.0 / p), ca) * rx
            pz = math.copysign(abs(sa) ** (2.0 / p), sa) * rz
            # Slight rear-palm tapering for authentic sculpted hand feel
            if pz < 0:
                px *= 0.92
            ring.append((px, y, cz + pz))
        grip_rings.append(ring)
    add_lofted_rings("CharcoalPistolGrip", grip_rings, mat=m_charcoal, parent=root, cap_start=True, cap_end=True, smooth_angle=38.0)

    # Sculpted side contour molding ridges along both flanks of the charcoal pistol grip (matches ref!)
    grip_trim_zy = [
        (-1.320, -0.075),
        (-1.425, -0.145),
        (-1.490, -0.350),
        (-1.552, -0.590),
        (-1.492, -0.595),
        (-1.425, -0.345),
        (-1.360, -0.155),
        (-1.280, -0.095),
    ]
    for side_sign, tag in ((-1.0, "L"), (1.0, "R")):
        x0 = side_sign * 0.083
        x1 = side_sign * 0.0945
        add_extruded_poly_x(
            f"GripSideContour_{tag}",
            grip_trim_zy,
            min(x0, x1),
            max(x0, x1),
            mat=m_cavity,
            parent=root,
            bevel=0.0035,
            segs=2,
            smooth_angle=32.0,
        )

    # Flush recessed under-receiver trigger pocket cutout (tucked cleanly inside shell)
    add_box("TriggerPocketHousing", (0.072, 0.058, 0.19), (0.0, -0.092, -1.19), mat=m_cavity, parent=root, bevel=0.006, segs=2)

    # =========================================================
    # 6. ARTICULATED SAGE-TEAL SQUEEZE TRIGGER (`PressureTrigger` named node!)
    # =========================================================
    # Pivot cleanly tucked inside the upper trigger pocket so rotating +X pulls trigger smoothly inward!
    trig_pivot = bpy.data.objects.new("PressureTrigger", None)
    bpy.context.collection.objects.link(trig_pivot)
    trig_pivot.parent = root
    trig_pivot.location = (0.0, -0.075, -1.165)

    # Concave ergonomic finger-curved trigger blade defined in pivot-local (z, y) coordinates!
    trig_profile_zy = [
        ( 0.020,  0.008),
        (-0.068,  0.008),
        (-0.095, -0.195),
        (-0.042, -0.222),
        ( 0.022, -0.205),
        ( 0.004, -0.140),
        ( 0.000, -0.068),
    ]
    add_extruded_poly_x(
        "SageTriggerBlade",
        trig_profile_zy,
        -0.036,
        0.036,
        mat=m_sage,
        parent=trig_pivot,
        bevel=0.009,
        segs=3,
        smooth_angle=36.0,
    )
    # Subtle rear safety-stop tab under trigger
    add_box("TriggerSafetyStop", (0.042, 0.026, 0.044), (0.0, -0.195, -0.082), mat=m_cavity, parent=trig_pivot, bevel=0.004, segs=2)

    # =========================================================
    # 7. PRECISION CNC BRASS SWIVEL QUICK-CONNECT HOSE INLET (Bottom of pistol grip!)
    # =========================================================
    # Align cleanly with the 17-deg grip rake axis at heel base (0, -0.665, -1.545)
    inlet_pivot = bpy.data.objects.new("HoseInletRig", None)
    bpy.context.collection.objects.link(inlet_pivot)
    inlet_pivot.parent = root
    inlet_pivot.location = (0.0, -0.662, -1.545)
    # Rotate local +Z axis to point straight downward-backward along the 17 deg pistol grip centerline!
    # Local +Z -> (0, -cos(17°), -sin(17°)) => rotation_euler.x = +(pi/2 + 17°)
    inlet_pivot.rotation_euler = (math.pi * 0.5 + math.radians(17.0), 0.0, 0.0)

    # Dark rubber compression washer seated flush into grip base
    add_lathe_z("InletBaseWasher", [(0.068, -0.008), (0.068, 0.012), (0.056, 0.016)], segs=36, mat=m_cavity, parent=inlet_pivot)
    # Upper 6-sided CNC brass hex nut
    add_hex_nut_z("InletHexNut", r_outer=0.072, z0=0.012, z1=0.064, chamfer=0.009, mat=m_brass, parent=inlet_pivot, rot_z=math.pi / 6)
    # Turned stainless/brass swivel waist neck
    add_lathe_z(
        "InletSwivelWaist",
        [
            (0.052, 0.062),
            (0.052, 0.096),
            (0.064, 0.102),
            (0.076, 0.112),
            (0.076, 0.214),
            (0.068, 0.224),
            (0.044, 0.224),
            (0.042, 0.190),
        ],
        segs=44,
        mat=m_brass,
        parent=inlet_pivot,
        cap_start=False,
        cap_end=False,
    )
    # Dark hollow water-inlet bore at bottom of brass quick-connect coupler
    add_lathe_z("InletHollowPort", [(0.043, 0.185), (0.043, 0.222)], segs=32, mat=m_cavity, parent=inlet_pivot, cap_start=True, cap_end=False)
    # 24-flute crisp tactile diamond-knurl ribs around the brass quick-connect sleeve!
    for k in range(24):
        ang = (2.0 * math.pi * k) / 24.0
        r_kn = 0.0755
        add_box(
            f"InletKnurl_{k}",
            (0.0075, 0.0075, 0.088),
            (math.cos(ang) * r_kn, math.sin(ang) * r_kn, 0.163),
            rot=(0.0, 0.0, ang + math.pi / 4.0),
            mat=m_brass,
            parent=inlet_pivot,
            bevel=0.0012,
            segs=1,
        )

    # =========================================================
    # 8. APPLY +90 DEG X EXPORT ROTATION & WORLD-SCALE BOX UVs
    # =========================================================
    root.rotation_euler = (math.pi / 2.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
            apply_world_box_uv(obj, uv_scale=2.2)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
    )
    size = os.path.getsize(out_glb)
    print(f"EXPORTED FLAGSHIP PRESSURE GUN CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/pressure_gun.glb"
    build_pressure_gun(out_path)
