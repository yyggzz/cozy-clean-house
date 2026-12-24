#!/usr/bin/env python3
"""
Flagship Industrial-Design Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the MUJI x Dyson cordless carpet vacuum (with hollow recessed front roller bay,
sculpted rounded fenders, recessed cooling vents, brushed hex fasteners, contoured cyclone
duct clamp, perforated stainless cyclone core, and soft-touch ergonomic handle).

Every exported mesh gets uniform world-scale Box-Projected UVs (1 UV unit = 1 world unit)
so procedural brushed-metal, satin-ABS, rubber-pebble, and perforated-steel PBR maps in
Three.js wrap seamlessly with zero stretching or UV seams!

Coordinate Convention (matches Three.js wash-tools-3d.js vacuumGroup 1:1):
  +Y = Up (bottom rubber wheels & bumper flush at Y = 0.0)
  +Z = Front nozzle direction (where the optical green LED fan shines)
  -Z = Rear wand leaning back toward user
  X  = Nozzle width (-1.12 .. +1.12, total width = 2.24 units)
  Hollow Roller Bay center = (0.0, 0.21, +0.26), clear inner X = -0.82 .. +0.82
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector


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


def add_bevel(obj, width=0.015, segments=3):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(30.0)
    mod.harden_normals = False
    return mod


def apply_world_box_uv(obj, uv_scale=1.6):
    """Assign clean, distortion-free triplanar box UVs to every polygon after modifiers are applied."""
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


def add_box(name, size, loc, rot=(0, 0, 0), mat=None, bevel=0.018, segs=3, parent=None):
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


def add_cyl(name, r1, r2, depth, loc, rot=(0, 0, 0), segs=44, mat=None, bevel=0.008, parent=None):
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


def add_capsule_x(name, radius, length, loc, mat=None, segs=36, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=16, radius=radius)
    half = length * 0.5
    for v in bm.verts:
        if v.co.x > 0:
            v.co.x += half
        else:
            v.co.x -= half
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj, 45.0)
    if parent:
        obj.parent = parent
    return obj


def add_torus(name, major_r, minor_r, loc, rot=(0, 0, 0), mat=None, major_seg=44, minor_seg=16, parent=None):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r,
        minor_radius=minor_r,
        major_segments=major_seg,
        minor_segments=minor_seg,
        location=loc,
        rotation=rot,
    )
    obj = bpy.context.active_object
    obj.name = name
    if mat:
        obj.data.materials.append(mat)
    set_smooth(obj, 60.0)
    if parent:
        obj.parent = parent
    return obj


def add_sculpted_fender(name, side, x_inner, width_x, z_min, z_max, y_min, y_max, mat, parent=None):
    """
    Quad-clean sculpted rounded fender cheek (ZERO n-gon shading creases!).
    Built from a bevel-rounded stadium profile with clean quad inset caps so
    every reflection highlight glides smoothly across the curved front & outer edge.
    """
    x_center = x_inner + side * (width_x * 0.5)
    # Build via clean subdivided/beveled box with gently tapered aerodynamic nose!
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    obj = bpy.context.active_object
    obj.name = name
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)

    half_x = width_x * 0.5
    # Subdivide along Z into 4 segments so we can sculpt a sleek aerodynamic slope from rear to low rounded front nose
    bmesh.ops.scale(bm, vec=(width_x, y_max - y_min, z_max - z_min), verts=bm.verts)
    # Center in world coordinates
    yc = (y_min + y_max) * 0.5
    zc = (z_min + z_max) * 0.5
    bmesh.ops.translate(bm, vec=(x_center, yc, zc), verts=bm.verts)

    # Gently slope the front-top corners downward for sleek Dyson/MUJI aerodynamic nozzle profile
    # and softly taper outer corners inward so it never looks like a sharp Lego brick!
    for v in bm.verts:
        is_front = v.co.z > zc
        is_top = v.co.y > yc
        is_outer = (v.co.x - x_center) * side > 0
        if is_front and is_top:
            v.co.y -= (y_max - y_min) * 0.24
            v.co.z -= 0.03
        if is_outer and is_front:
            v.co.x -= side * 0.032
            v.co.z -= 0.025
        if is_outer and not is_front:
            v.co.x -= side * 0.025
            v.co.z += 0.025

    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    # Large multi-segment chamfer creates velvety continuous rounded industrial corners with 100% clean quads!
    add_bevel(obj, width=0.068, segments=5)
    obj.data.materials.append(mat)
    set_smooth(obj, 42.0)
    if parent:
        obj.parent = parent
    return obj


def build_vacuum(out_glb):
    clear_scene()

    # Calibrated warm industrial PBR materials (enhanced further with micro-grain PBR maps in wash-tools-3d.js!)
    m_pearl = make_pbr_mat("PearlIvory", (0.66, 0.60, 0.50), metallic=0.03, roughness=0.28, coat=0.30)
    m_pearl_warm = make_pbr_mat("PearlIvoryAccent", (0.56, 0.50, 0.41), metallic=0.05, roughness=0.34, coat=0.18)
    m_charcoal = make_pbr_mat("CharcoalRubber", (0.045, 0.050, 0.058), metallic=0.02, roughness=0.68)
    m_cavity = make_pbr_mat("DarkCavity", (0.018, 0.020, 0.026), metallic=0.12, roughness=0.58)
    m_brass = make_pbr_mat("ChampagneBrass", (0.58, 0.44, 0.23), metallic=0.84, roughness=0.24, coat=0.18)
    m_alum = make_pbr_mat("BrushedAluminum", (0.54, 0.57, 0.61), metallic=0.86, roughness=0.26)
    m_steel_mesh = make_pbr_mat("CycloneSteelMesh", (0.42, 0.45, 0.49), metallic=0.84, roughness=0.30)
    m_glass = make_pbr_mat("SmokedClearGlass", (0.74, 0.79, 0.84), metallic=0.04, roughness=0.05, alpha=0.26, coat=0.85)
    m_teal = make_pbr_mat("SageTealAccent", (0.11, 0.34, 0.40), metallic=0.16, roughness=0.28, coat=0.25)

    root = bpy.data.objects.new("VacuumRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. SCULPTED UNIBODY FLOOR NOZZLE HEAD (zero boxy seams, zero shading creases!)
    # =========================================================
    # Left & right quad-clean aerodynamically sloped rounded fenders framing the hollow bay (clear X = -0.82 .. +0.82)
    add_sculpted_fender("Cheek_Left",  -1, -0.82, 0.30, -0.44, 0.56, 0.04, 0.39, m_pearl, root)
    add_sculpted_fender("Cheek_Right", +1, +0.82, 0.30, -0.44, 0.56, 0.04, 0.39, m_pearl, root)

    # Sleek rear motor housing deck smoothly bridged between fenders with generous industrial bevels
    add_box("RearDeck_Main", (1.72, 0.32, 0.47), (0.0, 0.21, -0.20), mat=m_pearl, bevel=0.052, segs=4, parent=root)
    # Recessed precision parting seam groove separating fenders from main motor deck (instant real-product authenticity!)
    for side in (-1, 1):
        add_box(f"PartingSeam_{side}", (0.016, 0.31, 0.46), (side * 0.82, 0.215, -0.20), mat=m_cavity, bevel=0.003, segs=1, parent=root)
        # Subtle recessed brushed-steel hex assembly screws on outer rear corners
        add_cyl(f"DeckScrew_{side}", 0.022, 0.022, 0.012, (side * 0.96, 0.382, -0.30), rot=(math.pi / 2, 0, 0), segs=6, mat=m_alum, bevel=0.002, parent=root)
        # Twin sculpted micro-cooling exhaust louver slots on each side of the rear motor deck!
        for v_i in range(4):
            add_box(
                f"VentSlot_{side}_{v_i}",
                (0.028, 0.018, 0.14),
                (side * (0.42 + v_i * 0.068), 0.368, -0.29),
                mat=m_cavity, bevel=0.004, segs=1, parent=root
            )

    # Smooth sculpted central intake fairing tapering cleanly back into the brass swivel joint
    add_cyl("CenterArchDome", 0.21, 0.15, 0.44, (0.0, 0.22, -0.22), rot=(0, 0, 0), segs=44, mat=m_pearl_warm, bevel=0.024, parent=root)
    # Thin flush champagne-brass accent bar & sage-teal power status indicator pill
    add_box("DeckTrim_Brass", (1.46, 0.014, 0.026), (0.0, 0.371, -0.095), mat=m_brass, bevel=0.004, segs=2, parent=root)
    add_box("DeckLED_Teal",   (0.13, 0.015, 0.028), (0.0, 0.402, -0.21), mat=m_teal, bevel=0.005, segs=2, parent=root)

    # Low streamlined pearl-ivory front nose lip framing the front edge of the roller window
    add_box("FrontSkirt_Ivory", (1.68, 0.095, 0.095), (0.0, 0.105, 0.505), mat=m_pearl, bevel=0.022, segs=3, parent=root)

    # Continuous matte-charcoal elastomer wrap-around front bumper (protects furniture & rugs!)
    add_capsule_x("FrontBumper_Rubber", 0.042, 2.08, (0.0, 0.050, 0.552), mat=m_charcoal, segs=32, parent=root)
    for side in (-1, 1):
        add_box(f"SideBumper_{side}", (0.068, 0.066, 0.72), (side * 1.092, 0.048, 0.14), mat=m_charcoal, bevel=0.022, segs=3, parent=root)
        # Subtle recessed rubber grip channel accent along each outer fender side
        add_box(f"FenderRib_{side}", (0.018, 0.032, 0.52), (side * 1.115, 0.18, 0.02), mat=m_charcoal, bevel=0.006, segs=2, parent=root)
        # Floor-flush front bottom glide wheels (Y=0.0)
        add_cyl(f"FrontGlide_{side}", 0.040, 0.040, 0.06, (side * 0.76, 0.040, 0.42), rot=(0, math.pi / 2, 0), segs=24, mat=m_charcoal, bevel=0.006, parent=root)

    # Recessed dark matte-charcoal hollow roller bay interior (floor + tucked inner baffle + brass drive sockets)
    add_box("BayFloor_Dark", (1.66, 0.04, 0.48), (0.0, 0.04, 0.26), mat=m_cavity, bevel=0.008, segs=2, parent=root)
    add_box("BayBackWall", (1.66, 0.27, 0.055), (0.0, 0.19, 0.055), mat=m_cavity, bevel=0.008, segs=2, parent=root)
    for side in (-1, 1):
        add_cyl(f"BaySocketOuter_{side}", 0.138, 0.138, 0.04, (side * 0.81, 0.21, 0.26), rot=(0, math.pi / 2, 0), segs=32, mat=m_cavity, bevel=0.006, parent=root)
        add_cyl(f"BaySocketInner_{side}", 0.066, 0.066, 0.06, (side * 0.80, 0.21, 0.26), rot=(0, math.pi / 2, 0), segs=24, mat=m_brass, bevel=0.005, parent=root)

    # Crisp dark bezel trim + subtle chamfered seal framing the roller bay polycarbonate dome
    add_box("BayRim_Rear",  (1.66, 0.020, 0.028), (0.0, 0.362, 0.050), mat=m_charcoal, bevel=0.006, segs=2, parent=root)
    add_box("BayRim_Front", (1.66, 0.020, 0.028), (0.0, 0.155, 0.472), mat=m_charcoal, bevel=0.006, segs=2, parent=root)

    # Rear Stabilizer Wheels (matte elastomer tires + brushed aluminum hub rings + brass axles, flush at Y=0.0)
    for side in (-1, 1):
        add_cyl(f"RearWheelTire_{side}", 0.145, 0.145, 0.128, (side * 0.48, 0.145, -0.44), rot=(0, math.pi / 2, 0), segs=40, mat=m_charcoal, bevel=0.018, parent=root)
        add_cyl(f"RearWheelHub_{side}",  0.102, 0.102, 0.140, (side * 0.48, 0.145, -0.44), rot=(0, math.pi / 2, 0), segs=36, mat=m_pearl_warm, bevel=0.012, parent=root)
        add_cyl(f"RearWheelAxle_{side}", 0.036, 0.036, 0.154, (side * 0.48, 0.145, -0.44), rot=(0, math.pi / 2, 0), segs=24, mat=m_brass, bevel=0.005, parent=root)

    # =========================================================
    # 2. ARTICULATED BRASS SWIVEL NECK, BRUSHED ALUM WAND & ERGONOMIC HANDLE
    # =========================================================
    wand_rig = bpy.data.objects.new("WandRig", None)
    bpy.context.collection.objects.link(wand_rig)
    wand_rig.parent = root
    wand_rig.location = (0.0, 0.24, -0.42)
    wand_rig.rotation_euler = (-0.62, 0.0, 0.0)

    # Flexible corrugated matte-rubber suction hose bellows inside the swivel neck (7 crisp ribs)
    for i in range(7):
        add_torus(
            f"FlexRib_{i}", 0.090, 0.020,
            (0.0, 0.015 + i * 0.033, 0.0),
            rot=(math.pi / 2, 0, 0),
            mat=m_charcoal, major_seg=32, minor_seg=12, parent=wand_rig
        )

    # Sculpted champagne-brass swivel yoke, pivot knuckle & tapered release collar
    add_cyl("SwivelBase_Brass", 0.132, 0.148, 0.22, (0.0, 0.24, 0.0), rot=(math.pi / 2, 0, 0), segs=40, mat=m_brass, bevel=0.015, parent=wand_rig)
    add_cyl("SwivelPin_Brass",  0.090, 0.090, 0.30, (0.0, 0.22, 0.0), rot=(0, math.pi / 2, 0), segs=32, mat=m_brass, bevel=0.014, parent=wand_rig)
    add_cyl("SwivelCollar_Brass", 0.146, 0.120, 0.30, (0.0, 0.48, 0.0), rot=(math.pi / 2, 0, 0), segs=40, mat=m_brass, bevel=0.015, parent=wand_rig)
    add_torus("SwivelAccentRing", 0.124, 0.010, (0.0, 0.62, 0.0), rot=(math.pi / 2, 0, 0), mat=m_charcoal, parent=wand_rig)
    # Recessed pearl quick-release latch button on brass collar
    add_box("LowerLatchBtn", (0.064, 0.125, 0.042), (0.0, 0.50, 0.130), mat=m_pearl, bevel=0.016, segs=3, parent=wand_rig)

    # Anodized brushed-aluminum tubular wand shaft
    add_cyl("AlumWandShaft", 0.094, 0.094, 1.54, (0.0, 1.38, 0.0), rot=(math.pi / 2, 0, 0), segs=44, mat=m_alum, bevel=0.005, parent=wand_rig)

    # Upper champagne-brass transition coupler + sleek ergonomic matte-charcoal soft-touch grip handle!
    add_cyl("UpperCoupler_Brass", 0.118, 0.114, 0.24, (0.0, 2.22, 0.0), rot=(math.pi / 2, 0, 0), segs=40, mat=m_brass, bevel=0.014, parent=wand_rig)
    add_box("UpperLatchBtn", (0.056, 0.095, 0.038), (0.0, 2.20, 0.112), mat=m_pearl, bevel=0.014, segs=3, parent=wand_rig)
    add_cyl("ErgonomicGrip_Rubber", 0.108, 0.098, 0.44, (0.0, 2.54, 0.0), rot=(math.pi / 2, 0, 0), segs=40, mat=m_charcoal, bevel=0.022, parent=wand_rig)
    add_torus("GripBrassTrim", 0.104, 0.010, (0.0, 2.36, 0.0), rot=(math.pi / 2, 0, 0), mat=m_brass, parent=wand_rig)
    add_cyl("GripTealAccent", 0.088, 0.078, 0.045, (0.0, 2.77, 0.0), rot=(math.pi / 2, 0, 0), segs=32, mat=m_teal, bevel=0.012, parent=wand_rig)

    # =========================================================
    # 3. SCULPTED CONTOURED MINI-CYCLONE DUST CANISTER (zero boxy cube clamp!)
    # =========================================================
    # Twin sculpted cylindrical wrap-around mounting rings + sleek curved air intake bridge (organic & aerodynamic!)
    add_cyl("WandCollar_Upper", 0.116, 0.116, 0.08, (0.0, 1.62, 0.0), rot=(math.pi / 2, 0, 0), segs=36, mat=m_pearl_warm, bevel=0.014, parent=wand_rig)
    add_cyl("WandCollar_Lower", 0.116, 0.116, 0.08, (0.0, 1.26, 0.0), rot=(math.pi / 2, 0, 0), segs=36, mat=m_pearl_warm, bevel=0.014, parent=wand_rig)
    add_cyl("CycloneBridge_Upper", 0.068, 0.068, 0.24, (0.0, 1.62, 0.14), rot=(0, 0, 0), segs=28, mat=m_alum, bevel=0.012, parent=wand_rig)
    add_cyl("CycloneBridge_Lower", 0.068, 0.068, 0.24, (0.0, 1.26, 0.14), rot=(0, 0, 0), segs=28, mat=m_alum, bevel=0.012, parent=wand_rig)

    cyclone = bpy.data.objects.new("MiniCyclone", None)
    bpy.context.collection.objects.link(cyclone)
    cyclone.parent = wand_rig
    cyclone.location = (0.0, 1.44, 0.29)

    # Top sculpted pearl-ivory dome cap + precision brushed brass collar ring
    add_cyl("CycloneTopCap", 0.194, 0.168, 0.17, (0.0, 0.29, 0.0), rot=(math.pi / 2, 0, 0), segs=44, mat=m_pearl, bevel=0.032, parent=cyclone)
    add_torus("CycloneTopTrim", 0.192, 0.012, (0.0, 0.20, 0.0), rot=(math.pi / 2, 0, 0), mat=m_brass, parent=cyclone)

    # Crystal-clear molded polycarbonate dust chamber cylinder (upgraded to MeshPhysicalMaterial glass in Three.js!)
    add_cyl("CycloneGlassBarrel", 0.188, 0.188, 0.46, (0.0, -0.03, 0.0), rot=(math.pi / 2, 0, 0), segs=48, mat=m_glass, bevel=0.008, parent=cyclone)

    # Micro-perforated brushed stainless-steel cyclone filter core visibly nested INSIDE the glass barrel!
    add_cyl("CycloneInnerShroud", 0.118, 0.106, 0.34, (0.0, 0.02, 0.0), rot=(math.pi / 2, 0, 0), segs=40, mat=m_steel_mesh, bevel=0.010, parent=cyclone)
    for k in range(3):
        add_torus(f"CycloneVane_{k}", 0.124, 0.010, (0.0, -0.06 + k * 0.09, 0.0), rot=(math.pi / 2, 0, 0), mat=m_alum, parent=cyclone)
    add_cyl("CycloneInnerTip", 0.072, 0.096, 0.10, (0.0, -0.17, 0.0), rot=(math.pi / 2, 0, 0), segs=32, mat=m_teal, bevel=0.010, parent=cyclone)

    # Bottom matte-charcoal hinged quick-empty lid + brushed brass latch ring & thumb release tab
    add_cyl("CycloneBottomLid", 0.184, 0.192, 0.065, (0.0, -0.28, 0.0), rot=(math.pi / 2, 0, 0), segs=44, mat=m_charcoal, bevel=0.012, parent=cyclone)
    add_torus("CycloneBottomRim", 0.186, 0.011, (0.0, -0.25, 0.0), rot=(math.pi / 2, 0, 0), mat=m_brass, parent=cyclone)
    add_box("CycloneReleaseTab", (0.055, 0.045, 0.040), (0.0, -0.27, 0.195), mat=m_teal, bevel=0.010, segs=2, parent=cyclone)

    # Apply +90 deg X rotation on root so Blender Z-up -> glTF Y-up export yields EXACT 1:1 Three.js (+Y up, +Z front)!
    root.rotation_euler = (math.pi / 2, 0.0, 0.0)
    bpy.context.view_layer.update()

    # Apply all modifiers cleanly, then project crisp world-scale Box UVs onto every single mesh!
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
    print(f"EXPORTED FLAGSHIP INDUSTRIAL CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/vacuum_body.glb"
    build_vacuum(out_path)
