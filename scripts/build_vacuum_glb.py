#!/usr/bin/env python3
"""
Precision Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the MUJI x Dyson cordless carpet vacuum (with hollow recessed front roller bay)
with mathematically crisp beveled edges, zero melted clay artifacts, real smoked-glass
mini-cyclone canister + inner steel filter, and independent PBR material slots.

Coordinate Convention (matches Three.js wash-tools-3d.js vacuumGroup directly!):
  +Y = Up (bottom rubber wheels & base flush at Y = 0.0)
  +Z = Front nozzle direction (where the optical green LED fan shines)
  -Z = Rear wand leaning back toward user
  X  = Nozzle width (-1.12 .. +1.12, total width = 2.24 units)
  Hollow Roller Bay center = (0.0, 0.20, +0.26), clear inner X = -0.82 .. +0.82 (1.64 wide)
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector, Euler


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
    mod.angle_limit = math.radians(32.0)
    mod.harden_normals = False
    return mod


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


def add_cyl(name, r1, r2, depth, loc, rot=(0, 0, 0), segs=40, mat=None, bevel=0.008, parent=None):
    bpy.ops.mesh.primitive_cone_add(
        vertices=segs, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot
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


def add_capsule_x(name, radius, length, loc, mat=None, segs=36, parent=None):
    """Horizontal rounded cylinder along X with spherical end-caps (zero sharp corners)."""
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


def add_torus(name, major_r, minor_r, loc, rot=(0, 0, 0), mat=None, major_seg=36, minor_seg=14, parent=None):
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


def add_rounded_side_block(name, x_center, width_x, z_min, z_max, y_min, y_max, mat, parent=None):
    """Sculpted rounded MUJI-style side cheek housing with clean curved nose and rear profile."""
    bm = bmesh.new()
    # Create extruded stadium/rounded rectangle profile in YZ plane, then extrude along X
    n_arc = 14
    r_front = (y_max - y_min) * 0.44
    r_rear = (y_max - y_min) * 0.42
    pts = []
    # Front top-to-bottom rounded nose (at z_max)
    cz_f = z_max - r_front
    cy_f = y_min + r_front
    for i in range(n_arc + 1):
        a = math.pi * 0.5 - (i / n_arc) * math.pi * 0.92
        pts.append((cz_f + math.cos(a) * r_front, cy_f + math.sin(a) * r_front))
    # Bottom flat edge to rear
    pts.append((z_min + r_rear * 0.45, y_min))
    # Rear sloped rounded corner up to top
    cz_r = z_min + r_rear * 0.72
    cy_r = y_min + r_rear * 0.72
    for i in range(8):
        a = -math.pi * 0.5 - (i / 7) * math.pi * 0.85
        pts.append((cz_r + math.cos(a) * r_rear * 0.72, cy_r + math.sin(a) * r_rear * 0.72))
    # Top sloped deck forward
    pts.append((z_min + 0.14, y_max * 0.96))
    pts.append((z_max - r_front * 1.05, y_max))

    half_x = width_x * 0.5
    v_left = [bm.verts.new((x_center - half_x, y, z)) for (z, y) in pts]
    v_right = [bm.verts.new((x_center + half_x, y, z)) for (z, y) in pts]
    bm.faces.new(v_left)
    bm.faces.new(list(reversed(v_right)))
    n = len(pts)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v_left[i], v_right[i], v_right[j], v_left[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    add_bevel(obj, width=0.024, segments=3)
    obj.data.materials.append(mat)
    set_smooth(obj, 38.0)
    if parent:
        obj.parent = parent
    return obj


def build_vacuum(out_glb):
    clear_scene()

    # Calibrated linear PBR Material Palette (converts to rich MUJI warm-ivory, brushed satin alum & champagne brass in sRGB)
    m_pearl = make_pbr_mat("PearlIvory", (0.64, 0.58, 0.49), metallic=0.04, roughness=0.30, coat=0.16)
    m_charcoal = make_pbr_mat("CharcoalRubber", (0.048, 0.054, 0.064), metallic=0.04, roughness=0.58)
    m_cavity = make_pbr_mat("DarkCavity", (0.022, 0.025, 0.032), metallic=0.14, roughness=0.52)
    m_brass = make_pbr_mat("ChampagneBrass", (0.58, 0.44, 0.23), metallic=0.76, roughness=0.25)
    m_alum = make_pbr_mat("BrushedAluminum", (0.50, 0.54, 0.59), metallic=0.78, roughness=0.24)
    m_steel_mesh = make_pbr_mat("CycloneSteelMesh", (0.36, 0.39, 0.43), metallic=0.80, roughness=0.32)
    m_glass = make_pbr_mat("SmokedClearGlass", (0.66, 0.72, 0.78), metallic=0.06, roughness=0.05, alpha=0.28, coat=0.45)
    m_teal = make_pbr_mat("SageTealAccent", (0.12, 0.34, 0.40), metallic=0.12, roughness=0.30)

    # Root empty in Blender Z-up -> we build in Three.js Y-up coords, then rotate root X=+90 so glTF Y-up export matches 1:1!
    # Wait: Blender's glTF exporter automatically converts Blender (+Z up, -Y forward) -> glTF (+Y up, +Z forward)!
    # Exact mapping performed by Blender's glTF exporter (`export_yup=True`):
    #   glTF.x = Blender.x
    #   glTF.y = Blender.z
    #   glTF.z = -Blender.y
    # So to build effortlessly in glTF/Three.js (+Y up, +Z front), we build inside `root` in Three.js coords
    # and simply apply `root.rotation_euler = (math.pi / 2, 0, 0)` in Blender! Let's verify:
    #   A point (gx, gy, gz) inside root rotated by +90° around X becomes Blender (gx, -gz, gy).
    #   Then glTF exporter maps Blender (bx, by, bz) -> glTF (bx, bz, -by) = (gx, gy, gz)!! EXACT 1:1 IDENTITY!!
    root = bpy.data.objects.new("VacuumRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. WIDE SCULPTED FLOOR NOZZLE HEAD (width = 2.24, front = +Z, bottom = Y=0)
    # =========================================================
    # Left & right sculpted rounded side cheeks framing the hollow roller bay (inner clear X = -0.82 .. +0.82)
    add_rounded_side_block("Cheek_Left",  -0.96, 0.28, -0.44, 0.56, 0.04, 0.39, m_pearl, root)
    add_rounded_side_block("Cheek_Right", +0.96, 0.28, -0.44, 0.56, 0.04, 0.39, m_pearl, root)

    # Rear main motor deck connecting left & right cheeks BEHIND the hollow bay (Z = -0.44 .. +0.04)
    add_box("RearDeck_Main", (1.68, 0.32, 0.48), (0.0, 0.21, -0.20), mat=m_pearl, bevel=0.032, segs=3, parent=root)

    # Sleek low HORIZONTAL cylindrical intake arch along Z bridging the rear deck cleanly into the brass swivel neck!
    add_cyl("CenterArchDome", 0.20, 0.17, 0.42, (0.0, 0.22, -0.22), rot=(0, 0, 0), segs=36, mat=m_pearl, bevel=0.018, parent=root)
    # Crisp thin champagne-brass trim bar & subtle sage-teal status pill flush on the pearl rear deck
    add_box("DeckTrim_Brass", (1.42, 0.018, 0.028), (0.0, 0.372, -0.10), mat=m_brass, bevel=0.004, segs=2, parent=root)
    add_box("DeckLED_Teal",   (0.14, 0.016, 0.030), (0.0, 0.415, -0.22), mat=m_teal, bevel=0.005, segs=2, parent=root)

    # Lower thin ivory front nose skirt directly in front of the hollow roller bay (Z = +0.49 .. +0.56, low so bay stays wide open!)
    add_box("FrontSkirt_Ivory", (1.68, 0.10, 0.09), (0.0, 0.11, 0.51), mat=m_pearl, bevel=0.016, segs=2, parent=root)

    # Continuous matte-charcoal elastomer wrap-around front bumper lip (Y = 0.02..0.09, hugs front + rounded corners!)
    add_capsule_x("FrontBumper_Rubber", 0.042, 2.08, (0.0, 0.052, 0.555), mat=m_charcoal, segs=28, parent=root)
    for side in (-1, 1):
        add_box(f"SideBumper_{side}", (0.075, 0.072, 0.72), (side * 1.075, 0.052, 0.18), mat=m_charcoal, bevel=0.018, segs=2, parent=root)
        # Small subtle front bottom glide rollers touching Y = 0.0
        add_cyl(f"FrontGlide_{side}", 0.040, 0.040, 0.06, (side * 0.78, 0.040, 0.42), rot=(0, math.pi / 2, 0), segs=20, mat=m_charcoal, bevel=0.006, parent=root)

    # Recessed dark matte-charcoal U-shaped hollow roller bay interior (floor + tucked inner back baffle + drive sockets!)
    add_box("BayFloor_Dark", (1.66, 0.04, 0.48), (0.0, 0.04, 0.26), mat=m_cavity, bevel=0.008, segs=2, parent=root)
    # Recessed inner dark back wall tucked cleanly BELOW RearDeck_Main top (Y = 0.06 .. 0.34)
    add_box("BayBackWall", (1.66, 0.28, 0.055), (0.0, 0.195, 0.055), mat=m_cavity, bevel=0.008, segs=2, parent=root)
    # Recessed left & right circular drive-gear sockets inside the bay walls (X = ±0.815, Y = 0.21, Z = +0.26)
    for side in (-1, 1):
        add_cyl(f"BaySocketOuter_{side}", 0.135, 0.135, 0.04, (side * 0.81, 0.21, 0.26), rot=(0, math.pi / 2, 0), segs=28, mat=m_cavity, bevel=0.006, parent=root)
        add_cyl(f"BaySocketInner_{side}", 0.065, 0.065, 0.06, (side * 0.80, 0.21, 0.26), rot=(0, math.pi / 2, 0), segs=20, mat=m_brass, bevel=0.005, parent=root)

    # Crisp slim dark bezel trim framing the top opening of the roller bay window!
    add_box("BayRim_Rear",  (1.66, 0.022, 0.028), (0.0, 0.365, 0.050), mat=m_charcoal, bevel=0.005, segs=2, parent=root)
    add_box("BayRim_Front", (1.66, 0.022, 0.028), (0.0, 0.162, 0.475), mat=m_charcoal, bevel=0.005, segs=2, parent=root)

    # Rear Stabilizer Wheels (crisp charcoal rubber tires + pearl-ivory hubcaps, resting cleanly at Y = 0.0!)
    for side in (-1, 1):
        add_cyl(f"RearWheelTire_{side}", 0.145, 0.145, 0.13, (side * 0.48, 0.145, -0.44), rot=(0, math.pi / 2, 0), segs=36, mat=m_charcoal, bevel=0.015, parent=root)
        add_cyl(f"RearWheelHub_{side}",  0.105, 0.105, 0.145, (side * 0.48, 0.145, -0.44), rot=(0, math.pi / 2, 0), segs=32, mat=m_pearl, bevel=0.010, parent=root)
        add_cyl(f"RearWheelAxle_{side}", 0.035, 0.035, 0.158, (side * 0.48, 0.145, -0.44), rot=(0, math.pi / 2, 0), segs=20, mat=m_brass, bevel=0.004, parent=root)

    # =========================================================
    # 2. ARTICULATED BRASS SWIVEL NECK, ANODIZED WAND & REAL GLASS MINI-CYCLONE
    # =========================================================
    # Wand rig anchored at rear swivel pivot (0, 0.24, -0.42), tilted smoothly back by -0.62 rad (~35.5 deg from vertical)
    wand_rig = bpy.data.objects.new("WandRig", None)
    bpy.context.collection.objects.link(wand_rig)
    wand_rig.parent = root
    wand_rig.location = (0.0, 0.24, -0.42)
    wand_rig.rotation_euler = (-0.62, 0.0, 0.0)

    # Ribbed flexible dark suction hose bellows inside the swivel neck (6 crisp ribs!)
    for i in range(6):
        add_torus(
            f"FlexRib_{i}", 0.092, 0.022,
            (0.0, 0.02 + i * 0.036, 0.0),
            rot=(math.pi / 2, 0, 0),
            mat=m_charcoal, major_seg=28, minor_seg=10, parent=wand_rig
        )

    # Articulated champagne-brass swivel yoke + side pivot knuckles
    add_cyl("SwivelBase_Brass", 0.135, 0.150, 0.22, (0.0, 0.24, 0.0), rot=(math.pi / 2, 0, 0), segs=36, mat=m_brass, bevel=0.012, parent=wand_rig)
    add_cyl("SwivelPin_Brass",  0.092, 0.092, 0.30, (0.0, 0.22, 0.0), rot=(0, math.pi / 2, 0), segs=28, mat=m_brass, bevel=0.010, parent=wand_rig)
    add_cyl("SwivelCollar_Brass", 0.148, 0.125, 0.30, (0.0, 0.48, 0.0), rot=(math.pi / 2, 0, 0), segs=36, mat=m_brass, bevel=0.012, parent=wand_rig)
    # Raised oval quick-release latch button on front of brass collar
    add_box("LowerLatchBtn", (0.068, 0.13, 0.045), (0.0, 0.50, 0.132), mat=m_pearl, bevel=0.015, segs=3, parent=wand_rig)

    # Sleek satin anodized brushed-aluminum wand shaft (mathematically perfect cylinder!)
    add_cyl("AlumWandShaft", 0.095, 0.095, 1.56, (0.0, 1.38, 0.0), rot=(math.pi / 2, 0, 0), segs=40, mat=m_alum, bevel=0.005, parent=wand_rig)

    # Upper champagne-brass coupler sleeve + raised release latch button
    add_cyl("UpperCoupler_Brass", 0.122, 0.118, 0.34, (0.0, 2.26, 0.0), rot=(math.pi / 2, 0, 0), segs=36, mat=m_brass, bevel=0.012, parent=wand_rig)
    add_box("UpperLatchBtn", (0.062, 0.11, 0.042), (0.0, 2.24, 0.115), mat=m_pearl, bevel=0.014, segs=3, parent=wand_rig)
    add_cyl("UpperEndCap", 0.100, 0.096, 0.06, (0.0, 2.45, 0.0), rot=(math.pi / 2, 0, 0), segs=32, mat=m_charcoal, bevel=0.008, parent=wand_rig)

    # =========================================================
    # 3. SIGNATURE TRANSPARENT MINI-CYCLONE DUST CANISTER (mounted cleanly in front of upper wand!)
    # =========================================================
    # Pearl-ivory wrap-around mounting clamp connecting canister to aluminum wand
    add_box("CycloneClamp", (0.23, 0.30, 0.30), (0.0, 1.46, 0.12), mat=m_pearl, bevel=0.024, segs=3, parent=wand_rig)

    cyclone = bpy.data.objects.new("MiniCyclone", None)
    bpy.context.collection.objects.link(cyclone)
    cyclone.parent = wand_rig
    cyclone.location = (0.0, 1.44, 0.29)

    # Top pearl-ivory cyclone dome cap + chamfered seam collar
    add_cyl("CycloneTopCap", 0.195, 0.180, 0.17, (0.0, 0.29, 0.0), rot=(math.pi / 2, 0, 0), segs=40, mat=m_pearl, bevel=0.022, parent=cyclone)
    add_torus("CycloneTopTrim", 0.192, 0.014, (0.0, 0.20, 0.0), rot=(math.pi / 2, 0, 0), mat=m_charcoal, parent=cyclone)

    # REAL transparent smoked polycarbonate dust chamber cylinder!
    add_cyl("CycloneGlassBarrel", 0.188, 0.188, 0.46, (0.0, -0.03, 0.0), rot=(math.pi / 2, 0, 0), segs=44, mat=m_glass, bevel=0.006, parent=cyclone)

    # REAL brushed stainless-steel cyclone filter core visibly nested INSIDE the glass barrel!
    add_cyl("CycloneInnerShroud", 0.115, 0.105, 0.34, (0.0, 0.02, 0.0), rot=(math.pi / 2, 0, 0), segs=36, mat=m_steel_mesh, bevel=0.008, parent=cyclone)
    for k in range(3):
        add_torus(f"CycloneVane_{k}", 0.122, 0.012, (0.0, -0.06 + k * 0.09, 0.0), rot=(math.pi / 2, 0, 0), mat=m_alum, parent=cyclone)
    add_cyl("CycloneInnerTip", 0.072, 0.095, 0.10, (0.0, -0.17, 0.0), rot=(math.pi / 2, 0, 0), segs=28, mat=m_teal, bevel=0.008, parent=cyclone)

    # Bottom hinged dust-release lid & chamfered brass latch ring
    add_cyl("CycloneBottomLid", 0.182, 0.190, 0.065, (0.0, -0.28, 0.0), rot=(math.pi / 2, 0, 0), segs=40, mat=m_charcoal, bevel=0.010, parent=cyclone)
    add_torus("CycloneBottomRim", 0.186, 0.012, (0.0, -0.25, 0.0), rot=(math.pi / 2, 0, 0), mat=m_brass, parent=cyclone)

    # Apply +90 deg X rotation on root so Blender Z-up -> glTF Y-up export yields EXACT Three.js (+Y up, +Z front) coordinates!
    root.rotation_euler = (math.pi / 2, 0.0, 0.0)
    bpy.context.view_layer.update()

    # Apply all modifiers cleanly before exporting
    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)

    os.makedirs(os.path.dirname(os.path.abspath(out_glb)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
    )
    size = os.path.getsize(out_glb)
    print(f"EXPORTED PRECISION CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/vacuum_body.glb"
    build_vacuum(out_path)
