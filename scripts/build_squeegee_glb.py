#!/usr/bin/env python3
"""
Flagship Industrial-Design Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the boutique Heavy Extruded Aluminum & Blonde Oak Carpet Squeegee (MUJI x Scandinavian Craft):
  - Heavy tapered dual-bevel matte black EPDM rubber scraping blade resting cleanly at Y = 0.000
  - Molded wrap-around matte charcoal protective end-bumpers with crisp seam parting lines
  - Extruded brushed-aluminum U-channel clamp bar with rounded crown, flared clamping lips,
    and 6 domed CNC champagne-brass rivet fasteners (front & back)
  - Contoured CNC champagne-brass center saddle plate with 4 top shoulder rivets + twin arched
    clevis yoke ears & concentric chamfered pivot hinge bolt with recessed hex sockets
  - Articulated swivel knuckle + stepped machined brass ferrule collar + turned ergonomic
    blonde-oak wood handle with grain-aligned cylindrical UVs (`SqueegeeHandlePivot` node!)

Canonical Coordinate Convention (1:1 in Three.js after +90 deg X root rotation & glTF Y-up export):
  Y = 0.000 : Exact bottom rubber scraping lip touching the wet carpet pile
  +Z        : Forward pushing direction (3D liquid bow-wave rides right along +Z face of blade)
  X         : Blade width (-1.31 .. +1.31, matching 2.54-unit water bow-wave 1:1!)
Named animated sub-node preserved in GLB:
  - SqueegeeHandlePivot : positioned at exact brass clevis pin (0.0, 0.445, 0.0) for live pitch articulation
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


def set_smooth(obj, angle_deg=36.0):
    mesh = obj.data
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
        mesh.auto_smooth_angle = math.radians(angle_deg)
    mesh.update()


def add_bevel(obj, width=0.007, segments=3, angle_deg=28.0):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(angle_deg)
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


def apply_cylindrical_y_uv(obj, u_tiles=1.6, v_scale=1.05):
    """Apply seamless cylindrical woodgrain UVs along local Y so oak grain runs cleanly along the handle."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for loop in face.loops:
            co = loop.vert.co
            ang = math.atan2(co.z, co.x)
            u = (ang / (2.0 * math.pi) + 0.5) * u_tiles
            v = co.y * v_scale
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


def add_extruded_profile_x(name, pts_zy, x0, x1, mat=None, parent=None, bevel=0.005, segs=3, smooth_angle=38.0):
    """Extrude a 2D closed profile defined as [(z, y), ...] cleanly along X from x0 to x1."""
    bm = bmesh.new()
    v_l = [bm.verts.new((x0, y, z)) for (z, y) in pts_zy]
    v_r = [bm.verts.new((x1, y, z)) for (z, y) in pts_zy]
    n = len(pts_zy)
    bm.faces.new(list(reversed(v_l)))
    bm.faces.new(v_r)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((v_l[i], v_l[j], v_r[j], v_r[i]))
    return finalize_mesh(name, bm, mat=mat, parent=parent, smooth_angle=smooth_angle, bevel=bevel, bevel_segs=segs)


def add_lathe_y(name, profile_ry, segs=48, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None, cap_bottom=True, cap_top=True, smooth_angle=40.0):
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


def add_lathe_x(name, profile_rx, segs=36, loc=(0, 0, 0), mat=None, parent=None, cap_left=True, cap_right=True, smooth_angle=36.0):
    """Build a revolved solid around local X from [(r, x), ...] stations (for horizontal clevis pin!)."""
    bm = bmesh.new()
    rings = []
    for (r, x) in profile_rx:
        ring = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            ring.append(bm.verts.new((x, math.cos(a) * r, math.sin(a) * r)))
        rings.append(ring)

    for k in range(len(rings) - 1):
        r0, r1 = rings[k], rings[k + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))

    if cap_left and profile_rx[0][0] > 1e-4:
        c0 = bm.verts.new((profile_rx[0][1], 0.0, 0.0))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[0][sn], rings[0][s], c0))
    if cap_right and profile_rx[-1][0] > 1e-4:
        c1 = bm.verts.new((profile_rx[-1][1], 0.0, 0.0))
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new((rings[-1][s], rings[-1][sn], c1))

    return finalize_mesh(name, bm, mat=mat, parent=parent, loc=loc, smooth_angle=smooth_angle)


def add_dome_rivet_z(name, x, y, z_surface, dir_z, radius=0.021, height=0.014, mat=None, parent=None):
    """Machined mushroom-domed brass rivet protruding cleanly along +Z or -Z."""
    profile = []
    steps = 8
    for k in range(steps + 1):
        t = k / steps
        ang = t * (math.pi * 0.5)
        r = radius * math.cos(ang)
        h = height * math.sin(ang)
        if r < 0.0015:
            r = 0.0015
        profile.append((r, -0.004 if k == 0 else h))
    # Build along +Y then rotate +/-90X so dome points along dir_z
    rot_x = (math.pi * 0.5) if dir_z > 0 else (-math.pi * 0.5)
    return add_lathe_y(name, profile, segs=22, loc=(x, y, z_surface), rot=(rot_x, 0.0, 0.0), mat=mat, parent=parent, cap_bottom=False, cap_top=True, smooth_angle=55.0)


def build_channel_profile_zy(r_top, y_crown_center, y_lip_bottom, half_wall, lip_flare, arc_segs=18):
    """
    Build the exact extruded brushed-aluminum U-channel cross-section from the concept art:
    rounded semi-cylindrical top crown -> vertical brushed clamp faces -> crisp flared lower gripping lips.
    """
    pts = []
    # Right side (+Z) bottom flared lip going up to top crown
    pts.append((half_wall - 0.022, y_lip_bottom))
    pts.append((half_wall + lip_flare, y_lip_bottom))
    pts.append((half_wall + lip_flare * 0.85, y_lip_bottom + 0.016))
    pts.append((half_wall, y_lip_bottom + 0.032))
    # Rounded top crown arc from +Z (angle 0) over top (pi/2) to -Z (pi)
    for k in range(arc_segs + 1):
        ang = (math.pi * k) / arc_segs
        z = math.cos(ang) * r_top
        y = y_crown_center + math.sin(ang) * r_top
        pts.append((z, y))
    # Left side (-Z) descending to flared lip
    pts.append((-half_wall, y_lip_bottom + 0.032))
    pts.append((-(half_wall + lip_flare * 0.85), y_lip_bottom + 0.016))
    pts.append((-(half_wall + lip_flare), y_lip_bottom))
    pts.append((-(half_wall - 0.022), y_lip_bottom))
    return pts


def build_squeegee(out_glb):
    clear_scene()

    # Exact material names mapped 1:1 in upgradedVacMats (wash-tools-3d.js)
    m_aluminum = make_pbr_mat("BrushedAluminum", (0.80, 0.83, 0.86), metallic=0.88, roughness=0.28, coat=0.15)
    m_brass = make_pbr_mat("ChampagneBrass", (0.83, 0.70, 0.47), metallic=0.86, roughness=0.25, coat=0.26)
    m_rubber = make_pbr_mat("CharcoalRubber", (0.16, 0.18, 0.21), metallic=0.04, roughness=0.74, coat=0.04)
    m_oak = make_pbr_mat("OakWoodGrip", (0.81, 0.67, 0.50), metallic=0.0, roughness=0.48, coat=0.18)
    m_cavity = make_pbr_mat("DarkCavity", (0.08, 0.09, 0.11), metallic=0.12, roughness=0.66, coat=0.0)

    root = bpy.data.objects.new("SqueegeeRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. HEAVY TAPERED DUAL-BEVEL EPDM RUBBER BLADE (Y = 0.000 .. 0.270, X = -1.275 .. +1.275)
    # =========================================================
    blade_profile_zy = [
        ( 0.015, 0.000),  # crisp flat scraping contact lip at exact Y = 0.000
        ( 0.024, 0.022),  # subtle lower chamfer bevel
        ( 0.038, 0.145),  # heavy mid-blade web
        ( 0.046, 0.270),  # upper clamped tang seated inside aluminum channel
        (-0.046, 0.270),
        (-0.038, 0.145),
        (-0.024, 0.022),
        (-0.015, 0.000),
    ]
    add_extruded_profile_x(
        "EpdmRubberBlade",
        blade_profile_zy,
        -1.275,
        1.275,
        mat=m_rubber,
        parent=root,
        bevel=0.003,
        segs=2,
        smooth_angle=34.0,
    )

    # =========================================================
    # 2. EXTRUDED BRUSHED-ALUMINUM U-CHANNEL CLAMP BAR (X = -1.242 .. +1.242, Y = 0.135 .. 0.345)
    # =========================================================
    channel_zy = build_channel_profile_zy(
        r_top=0.072,
        y_crown_center=0.272,
        y_lip_bottom=0.135,
        half_wall=0.072,
        lip_flare=0.017,
        arc_segs=20,
    )
    add_extruded_profile_x(
        "AluminumClampChannel",
        channel_zy,
        -1.242,
        1.242,
        mat=m_aluminum,
        parent=root,
        bevel=0.004,
        segs=3,
        smooth_angle=40.0,
    )

    # 6 Machined Champagne-Brass Domed Rivets clamping blade through front & rear channel faces!
    for rx in (-1.04, 0.0, 1.04):
        for side_z, ztag in ((1.0, "F"), (-1.0, "B")):
            # Center rivet sits slightly further out on the brass saddle face!
            z_off = 0.084 if abs(rx) < 0.05 else 0.073
            add_dome_rivet_z(
                f"ChannelBrassRivet_{ztag}_{'C' if abs(rx) < 0.05 else ('L' if rx < 0 else 'R')}",
                rx,
                0.205,
                side_z * z_off,
                side_z,
                radius=0.022,
                height=0.015,
                mat=m_brass,
                parent=root,
            )

    # =========================================================
    # 3. MOLDED WRAP-AROUND PROTECTIVE RUBBER END-BUMPERS (X = ±1.242 .. ±1.308)
    # =========================================================
    endcap_zy = build_channel_profile_zy(
        r_top=0.075,
        y_crown_center=0.272,
        y_lip_bottom=0.128,
        half_wall=0.075,
        lip_flare=0.010,
        arc_segs=18,
    )
    for side_x, tag in ((-1.0, "L"), (1.0, "R")):
        x_in = side_x * 1.240
        x_out = side_x * 1.308
        add_extruded_profile_x(
            f"SqueegeeEndBumper_{tag}",
            endcap_zy,
            min(x_in, x_out),
            max(x_in, x_out),
            mat=m_rubber,
            parent=root,
            bevel=0.011,
            segs=3,
            smooth_angle=42.0,
        )
        # Hairline dark parting gasket where aluminum channel meets protective end-bumper
        gx0 = side_x * 1.236
        gx1 = side_x * 1.246
        add_extruded_profile_x(
            f"EndBumperSeam_{tag}",
            build_channel_profile_zy(0.071, 0.272, 0.136, 0.071, 0.012, arc_segs=16),
            min(gx0, gx1),
            max(gx0, gx1),
            mat=m_cavity,
            parent=root,
            bevel=0.0015,
            segs=1,
            smooth_angle=35.0,
        )

    # =========================================================
    # 4. CNC CHAMPAGNE-BRASS SADDLE BRACKET & TWIN CLEVIS YOKE (X = -0.265 .. +0.265)
    # =========================================================
    saddle_zy = build_channel_profile_zy(
        r_top=0.084,
        y_crown_center=0.272,
        y_lip_bottom=0.172,
        half_wall=0.084,
        lip_flare=0.004,
        arc_segs=20,
    )
    add_extruded_profile_x(
        "BrassCenterSaddle",
        saddle_zy,
        -0.265,
        0.265,
        mat=m_brass,
        parent=root,
        bevel=0.007,
        segs=3,
        smooth_angle=38.0,
    )

    # 4 Flush Domed Brass Saddle Top-Shoulder Studs (exact detail from concept ref!)
    for sx in (-0.195, 0.195):
        for sz in (-0.044, 0.044):
            add_lathe_y(
                f"SaddleStud_{'L' if sx < 0 else 'R'}_{'F' if sz > 0 else 'B'}",
                [(0.019, 0.0), (0.019, 0.006), (0.013, 0.012), (0.002, 0.014)],
                segs=18,
                loc=(sx, 0.340, sz),
                mat=m_brass,
                parent=root,
                cap_bottom=False,
                smooth_angle=50.0,
            )

    # Twin Precision Arched Brass Clevis Ears flanking the swivel knuckle (pivot pin at Y = 0.445!)
    # Defined in (z, y) and extruded symmetrically along X for left (-0.106..-0.070) & right (+0.070..+0.106)
    ear_zy = []
    ear_zy.append(( 0.068, 0.335))
    ear_zy.append(( 0.064, 0.445))
    ear_segs = 16
    for k in range(ear_segs + 1):
        ang = (math.pi * k) / ear_segs
        ear_zy.append((math.cos(ang) * 0.064, 0.445 + math.sin(ang) * 0.064))
    ear_zy.append((-0.064, 0.445))
    ear_zy.append((-0.068, 0.335))

    for side_x, tag in ((-1.0, "L"), (1.0, "R")):
        x0 = side_x * 0.070
        x1 = side_x * 0.108
        add_extruded_profile_x(
            f"BrassClevisEar_{tag}",
            ear_zy,
            min(x0, x1),
            max(x0, x1),
            mat=m_brass,
            parent=root,
            bevel=0.006,
            segs=3,
            smooth_angle=36.0,
        )

    # Concentric Machined Brass Hinge Pin + Chamfered Bolt Heads + Dark Hex Socket Recesses!
    add_lathe_x(
        "ClevisPivotBolt",
        [
            (0.022, -0.122),
            (0.036, -0.118),
            (0.036, -0.106),
            (0.030, -0.104),
            (0.030,  0.104),
            (0.036,  0.106),
            (0.036,  0.118),
            (0.022,  0.122),
        ],
        segs=32,
        loc=(0.0, 0.445, 0.0),
        mat=m_brass,
        parent=root,
    )
    for side_x, tag in ((-1.0, "L"), (1.0, "R")):
        add_lathe_x(
            f"PivotHexSocket_{tag}",
            [(0.017, side_x * 0.116), (0.017, side_x * 0.123)],
            segs=6,
            loc=(0.0, 0.445, 0.0),
            mat=m_cavity,
            parent=root,
        )

    # =========================================================
    # 5. ARTICULATED SWIVEL KNUCKLE + BRASS FERRULE + BLONDE OAK WOOD HANDLE (`SqueegeeHandlePivot`)
    # =========================================================
    handle_pivot = bpy.data.objects.new("SqueegeeHandlePivot", None)
    bpy.context.collection.objects.link(handle_pivot)
    handle_pivot.parent = root
    handle_pivot.location = (0.0, 0.445, 0.0)
    # Default ergonomic pushing angle tilted cleanly backward toward the user (-0.54 rad ≈ -31 deg)
    handle_pivot.rotation_euler = (-0.54, 0.0, 0.0)

    # Horizontal machined brass knuckle barrel nestled tightly between the twin clevis ears
    add_lathe_x(
        "SwivelKnuckleBarrel",
        [
            (0.056, -0.066),
            (0.064, -0.058),
            (0.064,  0.058),
            (0.056,  0.066),
        ],
        segs=32,
        loc=(0.0, 0.0, 0.0),
        mat=m_brass,
        parent=handle_pivot,
    )
    # Dark friction washers flanking the brass swivel barrel inside the clevis yoke
    for side_x, tag in ((-1.0, "L"), (1.0, "R")):
        add_lathe_x(
            f"SwivelWasher_{tag}",
            [(0.052, side_x * 0.065), (0.052, side_x * 0.070)],
            segs=24,
            loc=(0.0, 0.0, 0.0),
            mat=m_cavity,
            parent=handle_pivot,
        )

    # Turned Brass Stem + Stepped CNC Champagne-Brass Handle Ferrule Collar (local Y = 0.02 .. 0.34)
    add_lathe_y(
        "BrassHandleFerrule",
        [
            (0.054, 0.015),
            (0.062, 0.055),
            (0.066, 0.095),
            (0.088, 0.115),
            (0.096, 0.128),
            (0.098, 0.215),
            (0.092, 0.222),  # precision lathed decorative groove
            (0.098, 0.230),
            (0.100, 0.332),
            (0.094, 0.344),  # chamfered ferrule rim gripping oak wood
            (0.082, 0.344),
        ],
        segs=48,
        mat=m_brass,
        parent=handle_pivot,
        cap_bottom=True,
        cap_top=True,
        smooth_angle=38.0,
    )

    # Subtle dark compression ring at the brass-to-oak transition
    add_lathe_y(
        "WoodFerruleGasket",
        [(0.095, 0.340), (0.095, 0.352)],
        segs=40,
        mat=m_cavity,
        parent=handle_pivot,
    )

    # Sculpted Turned Blonde-Oak Ergonomic Handle (local Y = 0.346 .. 1.300)
    # Graceful Scandinavian taper: 0.094 at brass ferrule -> warm 0.120 palm swell -> silky rounded dome cap!
    oak_profile = [
        (0.092, 0.346),
        (0.096, 0.375),
        (0.102, 0.480),
        (0.109, 0.640),
        (0.115, 0.820),
        (0.119, 0.980),
        (0.120, 1.110),
        (0.116, 1.185),
        (0.104, 1.235),
        (0.082, 1.270),
        (0.050, 1.292),
        (0.018, 1.302),
    ]
    oak_handle_obj = add_lathe_y(
        "BlondeOakHandle",
        oak_profile,
        segs=52,
        mat=m_oak,
        parent=handle_pivot,
        cap_bottom=True,
        cap_top=True,
        smooth_angle=52.0,
    )

    # =========================================================
    # 6. APPLY +90 DEG X EXPORT ROTATION & TAILORED UVs
    # =========================================================
    root.rotation_euler = (math.pi / 2.0, 0.0, 0.0)
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action="DESELECT")
    for obj in list(bpy.data.objects):
        if obj.type == "MESH":
            bpy.context.view_layer.objects.active = obj
            for mod in list(obj.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
            if obj == oak_handle_obj:
                apply_cylindrical_y_uv(obj, u_tiles=1.6, v_scale=1.05)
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
    print(f"EXPORTED FLAGSHIP SQUEEGEE CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/squeegee.glb"
    build_squeegee(out_path)
