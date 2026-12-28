#!/usr/bin/env python3
"""
Flagship Industrial-Design Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the Boutique Warm-Air Carpet Dryer (Dyson Supersonic x MUJI x Balmuda aesthetic):
  - Wide spun champagne-brass conical Air-Multiplier front nozzle funnel right at origin (0, 0, 0)
  - Recessed burnished rose-copper inner Venturi air barrel, 4 radial stator fins, deep dark turbine
    throat, and live glowing warm-amber ceramic heater core (`DryerHeaterGlow`)
  - Seamless cylindrical satin pearl-ivory polymer barrel with micro-chamfered nose & hairline parting seam
  - Rounded matte-charcoal precision micro-perforated rear air-intake dome (`DryerIntakeMesh`, cylindrical UVs)
  - CNC champagne-brass neck transition collar joining barrel to vertical anodized charcoal handle
  - Recessed upper switch track + tactile sage-teal thumb slider (`DryerPowerSwitch`, animated!)
  - Lower flush control pill panel with dual micro buttons + warm-amber pinhole LED (`DryerStatusLed`)
  - 7-rib tapered flexible strain-relief boot & braided power cord stub

Canonical Coordinate Convention (1:1 in Three.js after +90 deg X root rotation & glTF Y-up export):
  (0, 0, 0) = EXACT center of front Champagne-Brass Air-Multiplier nozzle exit face (pointing +Z)
  -Z        = Barrel body extending rearward from Z = 0.00 to Z = -0.71
  -Y        = Ergonomic vertical charcoal handle & strain-relief cord extending down to Y = -1.44
Named animated sub-nodes preserved in GLB:
  - DryerPowerSwitch : sage-teal tactile thumb slider (slides along +Y when warm air turns ON)
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_mat(name, rgba, metallic=0.0, roughness=0.35, coat=0.0, emissive=None, emissive_str=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (rgba[0], rgba[1], rgba[2], 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emissive is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (emissive[0], emissive[1], emissive[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emissive_str
    return mat


def set_smooth(obj, angle_deg=38.0):
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle_deg)
    mesh.update()


def add_bevel(obj, width=0.006, segments=3, angle_deg=28.0):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle_deg)
    mod.harden_normals = False
    return mod


def apply_world_box_uv(obj, uv_scale=2.0):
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


def apply_cylindrical_z_uv(obj, u_tiles=6.0, v_scale=3.2):
    """Cylindrical UV wrap around Z axis for crisp radial/perforated rear intake mesh holes."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            ang = math.atan2(co.y, co.x)
            u = (ang / (2.0 * math.pi) + 0.5) * u_tiles
            v = co.z * v_scale
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()


def finalize_mesh(name, bm, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth_angle=40.0, bevel=0.0, bevel_segs=3):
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


def add_lathe_z(name, profile_rz, segs=64, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None, cap_start=False, cap_end=False, smooth_angle=42.0):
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


def add_lathe_y(name, profile_ry, segs=56, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None, cap_bottom=True, cap_top=True, smooth_angle=42.0):
    """Build a revolved solid around local Y from [(r, y), ...] stations."""
    bm = bmesh.new()
    rings = []
    for (r, y) in profile_ry:
        ring = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            ring.append(bm.verts.new((math.cos(a) * r, y, math.sin(a) * r)))
        rings.append(ring)

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r1[s], r1[sn], r0[sn]))

    if cap_bottom and profile_ry[0][0] > 1e-4:
        c0 = bm.verts.new((0.0, profile_ry[0][1], 0.0))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[0][s], rings[0][sn], c0))
    if cap_top and profile_ry[-1][0] > 1e-4:
        c1 = bm.verts.new((0.0, profile_ry[-1][1], 0.0))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[-1][sn], rings[-1][s], c1))

    return finalize_mesh(name, bm, mat=mat, parent=parent, loc=loc, rot=rot, smooth_angle=smooth_angle)


def add_box(name, size, loc, rot=(0, 0, 0), mat=None, parent=None, bevel=0.004, segs=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    return finalize_mesh(name, bm, mat=mat, parent=parent, loc=loc, rot=rot, smooth_angle=34.0, bevel=bevel, bevel_segs=segs)


def add_pill_z(name, width, height, depth, loc, mat=None, parent=None, bevel=0.004, segs=3):
    """Build a vertical stadium/pill-shaped capsule facing +Z (for switch track & control panel)."""
    bm = bmesh.new()
    r = width * 0.5
    h_straight = max(0.002, height - width)
    arc_n = 12
    pts = []
    # Top semicircle
    for k in range(arc_n + 1):
        a = (math.pi * k) / arc_n
        pts.append((math.cos(a) * r, h_straight * 0.5 + math.sin(a) * r))
    # Bottom semicircle
    for k in range(arc_n + 1):
        a = math.pi + (math.pi * k) / arc_n
        pts.append((math.cos(a) * r, -h_straight * 0.5 + math.sin(a) * r))

    z0, z1 = -depth * 0.5, depth * 0.5
    vb = [bm.verts.new((x, y, z0)) for (x, y) in pts]
    vf = [bm.verts.new((x, y, z1)) for (x, y) in pts]
    n = len(pts)
    bm.faces.new(list(reversed(vb)))
    bm.faces.new(vf)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vb[i], vb[j], vf[j], vf[i]))
    return finalize_mesh(name, bm, mat=mat, parent=parent, loc=loc, smooth_angle=36.0, bevel=bevel, bevel_segs=segs)


def build_air_dryer(out_glb):
    clear_scene()

    # Exact flagship material names upgraded 1:1 in wash-tools-3d.js!
    m_ivory = make_pbr_mat("PearlIvory", (0.89, 0.86, 0.80), metallic=0.02, roughness=0.33, coat=0.42)
    m_brass = make_pbr_mat("ChampagneBrass", (0.83, 0.70, 0.47), metallic=0.86, roughness=0.25, coat=0.26)
    m_copper = make_pbr_mat("DryerCopperCore", (0.72, 0.45, 0.29), metallic=0.88, roughness=0.26, coat=0.22)
    m_heater = make_pbr_mat("DryerHeaterGlow", (0.34, 0.18, 0.10), metallic=0.25, roughness=0.38, emissive=(1.0, 0.48, 0.12), emissive_str=0.35)
    m_charcoal = make_pbr_mat("CharcoalRubber", (0.19, 0.21, 0.24), metallic=0.06, roughness=0.64, coat=0.08)
    m_intake = make_pbr_mat("DryerIntakeMesh", (0.17, 0.19, 0.22), metallic=0.35, roughness=0.46, coat=0.06)
    m_sage = make_pbr_mat("FoamSageNozzle", (0.44, 0.58, 0.56), metallic=0.06, roughness=0.34, coat=0.36)
    m_cavity = make_pbr_mat("DarkCavity", (0.08, 0.09, 0.11), metallic=0.14, roughness=0.68, coat=0.0)
    m_led = make_pbr_mat("DryerStatusLed", (1.0, 0.72, 0.34), metallic=0.0, roughness=0.20, emissive=(1.0, 0.64, 0.22), emissive_str=0.6)

    root = bpy.data.objects.new("AirDryerRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. CONICAL SPUN CHAMPAGNE-BRASS AIR-MULTIPLIER FRONT NOZZLE (Exit face at Z = 0.000!)
    # =========================================================
    # Closed cross-section profile forming the gleaming chamfered champagne-brass front funnel bezel
    brass_funnel_rz = [
        (0.248, -0.098),
        (0.256, -0.082),
        (0.254, -0.022),
        (0.242, -0.004),
        (0.228,  0.002),  # crisp leading champagne-brass rim right at Z = 0!
        (0.212, -0.002),
        (0.162, -0.048),  # smooth conical spun-brass inner funnel slope!
        (0.148, -0.072),
        (0.148, -0.145),
        (0.225, -0.145),
    ]
    add_lathe_z("BrassNozzleFunnel", brass_funnel_rz, segs=68, mat=m_brass, parent=root, smooth_angle=44.0)

    # =========================================================
    # 2. RECESSED ROSE-COPPER VENTURI CORE, 4 STATOR FINS & GLOWING AMBER HEATER RING
    # =========================================================
    # Inner coaxial burnished rose-copper Venturi air barrel (iconic feature of concept ref!)
    copper_venturi_rz = [
        (0.132, -0.155),
        (0.136, -0.056),
        (0.128, -0.036),  # gleaming rounded copper inner lip
        (0.114, -0.036),
        (0.102, -0.058),
        (0.086, -0.135),  # tapered Venturi inner bore
        (0.086, -0.178),
        (0.120, -0.178),
    ]
    add_lathe_z("CopperVenturiBarrel", copper_venturi_rz, segs=60, mat=m_copper, parent=root, smooth_angle=46.0)

    # Concentric thin copper outer diffuser ring nested inside the brass throat (matches concept art!)
    copper_ring_rz = [
        (0.143, -0.125),
        (0.145, -0.064),
        (0.140, -0.058),
        (0.135, -0.064),
        (0.135, -0.125),
    ]
    add_lathe_z("CopperDiffuserRing", copper_ring_rz, segs=56, mat=m_copper, parent=root, smooth_angle=42.0)

    # 4 crisp radial brass/copper stator struts centering the inner Venturi barrel inside the airflow annulus
    for k in range(4):
        ang = (math.pi * 0.5) * k
        add_box(
            f"NozzleStatorStrut_{k}",
            (0.042, 0.011, 0.062),
            (math.cos(ang) * 0.136, math.sin(ang) * 0.136, -0.082),
            rot=(0.0, 0.0, ang),
            mat=m_copper,
            parent=root,
            bevel=0.002,
            segs=2,
        )

    # Live Glowing Warm-Amber Ceramic Heater Ring tucked right inside the Venturi annulus!
    heater_ring_rz = [
        (0.128, -0.148),
        (0.132, -0.118),
        (0.116, -0.106),
        (0.098, -0.118),
        (0.102, -0.148),
    ]
    add_lathe_z("DryerHeaterCoil", heater_ring_rz, segs=48, mat=m_heater, parent=root, smooth_angle=48.0)

    # Deep shadowed turbine backplate inside the dark core bore
    add_lathe_z(
        "NozzleDeepCavity",
        [(0.148, -0.195), (0.148, -0.150), (0.003, -0.150)],
        segs=40,
        mat=m_cavity,
        parent=root,
        cap_start=True,
        cap_end=True,
    )

    # =========================================================
    # 3. SEAMLESS SATIN PEARL-IVORY CYLINDRICAL DRUM BARREL (Z = -0.055 .. -0.525)
    # =========================================================
    barrel_ivory_rz = [
        (0.244, -0.058),
        (0.258, -0.068),
        (0.268, -0.088),
        (0.274, -0.118),
        (0.276, -0.220),
        (0.276, -0.498),
        (0.272, -0.518),
        (0.258, -0.524),
    ]
    add_lathe_z("PearlDryerBarrel", barrel_ivory_rz, segs=72, mat=m_ivory, parent=root, cap_start=False, cap_end=False, smooth_angle=46.0)

    # Crisp dark hairline parting seam ring separating ivory barrel from rear perforated intake dome
    add_lathe_z(
        "BarrelIntakeSeam",
        [(0.264, -0.530), (0.273, -0.526), (0.273, -0.517), (0.264, -0.514)],
        segs=64,
        mat=m_cavity,
        parent=root,
    )

    # =========================================================
    # 4. PRECISION MICRO-PERFORATED MATTE-CHARCOAL REAR INTAKE DOME (Z = -0.522 .. -0.725)
    # =========================================================
    intake_dome_rz = [
        (0.268, -0.522),
        (0.275, -0.534),
        (0.275, -0.605),
        (0.268, -0.642),
        (0.250, -0.674),
        (0.220, -0.698),
        (0.175, -0.714),
        (0.115, -0.722),
        (0.045, -0.725),
    ]
    intake_dome_obj = add_lathe_z(
        "RearPerforatedIntakeDome",
        intake_dome_rz,
        segs=72,
        mat=m_intake,
        parent=root,
        cap_start=True,
        cap_end=True,
        smooth_angle=48.0,
    )
    # Subtle rear recessed dark center cap ring on the back face of the perforated dome
    add_lathe_z(
        "RearCenterCapRing",
        [(0.095, -0.721), (0.092, -0.728), (0.068, -0.728), (0.068, -0.722)],
        segs=44,
        mat=m_charcoal,
        parent=root,
        cap_end=True,
    )

    # =========================================================
    # 5. CHAMPAGNE-BRASS NECK COLLAR & SLEEK ANODIZED CHARCOAL HANDLE (Z = -0.355)
    # =========================================================
    handle_z = -0.355

    # Subtle curved pearl-ivory boss fillet blending cylinder barrel smoothly into the brass neck ring
    add_lathe_y(
        "BarrelNeckFillet",
        [(0.128, -0.225), (0.118, -0.252), (0.106, -0.268)],
        segs=48,
        loc=(0.0, 0.0, handle_z),
        mat=m_ivory,
        parent=root,
        cap_bottom=False,
        cap_top=False,
    )

    # Machined Champagne-Brass Neck Ring (signature warm luxury accent from concept art!)
    add_lathe_y(
        "BrassNeckCollar",
        [
            (0.098, -0.326),
            (0.105, -0.322),
            (0.105, -0.272),
            (0.100, -0.265),
        ],
        segs=56,
        loc=(0.0, 0.0, handle_z),
        mat=m_brass,
        parent=root,
    )

    # Crisp dark hairline seam under brass neck collar
    add_lathe_y(
        "NeckHandleSeam",
        [(0.099, -0.332), (0.099, -0.324)],
        segs=48,
        loc=(0.0, 0.0, handle_z),
        mat=m_cavity,
        parent=root,
    )

    # Sleek Cylindrical Matte-Charcoal Anodized Handle (Y = -0.328 .. -1.168)
    handle_profile_ry = [
        (0.065, -1.168),  # bottom chamfer into strain-relief boot
        (0.086, -1.158),
        (0.095, -1.142),
        (0.096, -1.032),  # lower magnetic filter cap sleeve
        (0.092, -1.028),  # hairline magnetic filter parting groove!
        (0.096, -1.024),
        (0.098, -0.680),
        (0.100, -0.334),
        (0.096, -0.328),
    ]
    add_lathe_y(
        "CharcoalDryerHandle",
        handle_profile_ry,
        segs=56,
        loc=(0.0, 0.0, handle_z),
        mat=m_charcoal,
        parent=root,
        cap_bottom=True,
        cap_top=True,
        smooth_angle=44.0,
    )

    # =========================================================
    # 6. TACTILE SAGE-TEAL SLIDE SWITCH (`DryerPowerSwitch`) & LOWER CONTROL PILL PANEL
    # =========================================================
    # Upper recessed pill slide-track on front face of handle (pointing +Z toward front!)
    add_pill_z(
        "SwitchRecessTrack",
        width=0.044,
        height=0.092,
        depth=0.018,
        loc=(0.0, -0.445, handle_z + 0.096),
        mat=m_cavity,
        parent=root,
        bevel=0.003,
        segs=2,
    )

    # Named animated sub-node `DryerPowerSwitch` — slides cleanly upward (+Y) when blowing warm air!
    switch_node = bpy.data.objects.new("DryerPowerSwitch", None)
    bpy.context.collection.objects.link(switch_node)
    switch_node.parent = root
    switch_node.location = (0.0, -0.456, handle_z + 0.102)

    # Sculpted circular matte sage-teal thumb slider button with subtle chamfered rim
    add_lathe_z(
        "SageThumbSliderCap",
        [
            (0.023, -0.008),
            (0.025,  0.006),
            (0.023,  0.014),
            (0.015,  0.017),
            (0.003,  0.018),
        ],
        segs=32,
        mat=m_sage,
        parent=switch_node,
        cap_start=False,
        cap_end=True,
        smooth_angle=45.0,
    )

    # Lower flush recessed pill control panel (dual micro temp/airflow buttons + glowing warm-amber LED!)
    add_pill_z(
        "LowerControlPillBase",
        width=0.042,
        height=0.165,
        depth=0.014,
        loc=(0.0, -0.895, handle_z + 0.095),
        mat=m_cavity,
        parent=root,
        bevel=0.003,
        segs=2,
    )
    add_pill_z(
        "LowerControlPillFace",
        width=0.034,
        height=0.155,
        depth=0.012,
        loc=(0.0, -0.895, handle_z + 0.098),
        mat=m_charcoal,
        parent=root,
        bevel=0.0025,
        segs=2,
    )
    # Dual micro round tactile buttons (top & bottom of lower pill)
    for tag, by in (("Temp", -0.842), ("Speed", -0.948)):
        add_lathe_z(
            f"ControlMicroBtn_{tag}",
            [(0.013, 0.0), (0.013, 0.005), (0.009, 0.007), (0.002, 0.0075)],
            segs=24,
            loc=(0.0, by, handle_z + 0.102),
            mat=m_charcoal,
            parent=root,
            cap_end=True,
        )
    # Warm-amber pinhole status LED right at center of lower pill panel!
    add_lathe_z(
        "DryerStatusLedDot",
        [(0.0065, 0.0), (0.0065, 0.004), (0.002, 0.005)],
        segs=18,
        loc=(0.0, -0.895, handle_z + 0.103),
        mat=m_led,
        parent=root,
        cap_end=True,
    )

    # =========================================================
    # 7. 7-RIB FLEXIBLE STRAIN-RELIEF BOOT & BRAIDED POWER CORD STUB
    # =========================================================
    # Core tapered rubber strain-relief cone
    add_lathe_y(
        "CordStrainReliefCore",
        [
            (0.024, -1.325),
            (0.036, -1.265),
            (0.056, -1.200),
            (0.068, -1.164),
        ],
        segs=36,
        loc=(0.0, 0.0, handle_z),
        mat=m_cavity,
        parent=root,
    )
    # 7 crisp flexible horizontal strain-relief ribs descending along the boot (matches concept art!)
    for k in range(7):
        t = k / 6.0
        ry = -1.174 - t * 0.132
        r_out = 0.068 - t * 0.036
        add_lathe_y(
            f"StrainReliefRib_{k}",
            [(r_out - 0.006, -0.007), (r_out, -0.004), (r_out, 0.004), (r_out - 0.006, 0.007)],
            segs=36,
            loc=(0.0, ry, handle_z),
            mat=m_charcoal,
            parent=root,
        )
    # Short braided charcoal fabric cord stub extending cleanly down from the strain-relief boot
    add_lathe_y(
        "BraidedCordStub",
        [
            (0.020, -1.460),
            (0.023, -1.454),
            (0.023, -1.320),
        ],
        segs=28,
        loc=(0.0, 0.0, handle_z),
        mat=m_charcoal,
        parent=root,
        cap_bottom=True,
        cap_top=False,
    )

    # =========================================================
    # 8. APPLY +90 DEG X EXPORT ROTATION & TAILORED UVs
    # =========================================================
    root.rotation_euler = (math.pi / 2.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
            if obj == intake_dome_obj:
                apply_cylindrical_z_uv(obj, u_tiles=6.0, v_scale=3.2)
            else:
                apply_world_box_uv(obj, uv_scale=2.0)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
    )
    size = os.path.getsize(out_glb)
    print(f"EXPORTED FLAGSHIP AIR DRYER CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/air_dryer.glb"
    build_air_dryer(out_path)
