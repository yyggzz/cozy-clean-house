#!/usr/bin/env python3
"""
Flagship Industrial-Design Hard-Surface CAD Builder (Blender 4.0+ bpy) for Cozy Clean House.
Models the Boutique Professional T-Bar Fine-Tooth Carpet Grooming Rake (Grandi Groomer x MUJI):
  - 28 slender tapered brushed-brass/steel fine grooming tines resting cleanly at Y = 0.000
    with smooth hemispherical rounded tips and subtle ergonomic forward rake curve
  - Matte charcoal shock-mount tine retention strip nestled cleanly under the head bar
  - Extruded brushed-aluminum T-bar head with rounded crown, protective charcoal end-bumpers,
    champagne-brass decorative top spine strip, and 6 flush domed brass rivets
  - Sculpted champagne-brass center clevis yoke + stepped machined brass ferrule collar
  - Turned ergonomic blonde-oak wood handle angled naturally back toward the player (+Z/+Y)
    with cylindrical grain-aligned UVs and a brushed-brass hanging pommel eyelet

Canonical Coordinate Convention (1:1 in Three.js after +90 deg X root rotation & glTF Y-up export):
  Y = 0.000 : Exact bottom rounded tips of the 28 fine grooming tines touching the carpet pile
  X         : Rake head width (-1.04 .. +1.04, aligned with BRUSH_TOOLS.comb across-stroke axis)
  +Z        : Handle extends gently up & back toward the player for natural ergonomic grip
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


def finalize_mesh(name, bm, mat=None, parent=None, loc=(0, 0, 0), rot=(0, 0, 0), smooth_angle=38.0, bevel=0.0, bevel_segs=3):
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


def add_lathe_y(name, profile_ry, segs=40, loc=(0, 0, 0), rot=(0, 0, 0), mat=None, parent=None, cap_bottom=True, cap_top=True, smooth_angle=44.0):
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


def add_dome_rivet_y(name, x, y_surface, z, radius=0.017, height=0.010, mat=None, parent=None):
    profile = []
    steps = 6
    for k in range(steps + 1):
        t = k / steps
        ang = t * (math.pi * 0.5)
        r = max(0.0012, radius * math.cos(ang))
        h = height * math.sin(ang)
        profile.append((r, -0.003 if k == 0 else h))
    return add_lathe_y(name, profile, segs=18, loc=(x, y_surface, z), mat=mat, parent=parent, cap_bottom=False, cap_top=True, smooth_angle=55.0)


def build_groom_comb(out_glb):
    clear_scene()

    # Exact boutique MUJI x Scandinavian Craft palette matching squeegee.glb
    m_aluminum = make_pbr_mat("BrushedAluminum", (0.80, 0.83, 0.86), metallic=0.88, roughness=0.28, coat=0.14)
    m_brass = make_pbr_mat("ChampagneBrass", (0.83, 0.70, 0.47), metallic=0.86, roughness=0.25, coat=0.24)
    m_tine = make_pbr_mat("FineSteelTine", (0.76, 0.74, 0.70), metallic=0.90, roughness=0.22, coat=0.18)
    m_rubber = make_pbr_mat("CharcoalRubber", (0.17, 0.19, 0.22), metallic=0.04, roughness=0.72, coat=0.04)
    m_oak = make_pbr_mat("OakWoodGrip", (0.50, 0.31, 0.16), metallic=0.0, roughness=0.46, coat=0.18)
    m_cavity = make_pbr_mat("DarkCavity", (0.09, 0.10, 0.12), metallic=0.12, roughness=0.64, coat=0.0)

    root = bpy.data.objects.new("GroomRakeRoot", None)
    bpy.context.collection.objects.link(root)

    # =========================================================
    # 1. 46 DENSE SLENDER TAPERED FINE GROOMING TINES (single merged mesh for optimal draw call!)
    #    Tips rest cleanly at Y = 0.000, closely spaced like a true wool carpet finishing comb
    # =========================================================
    bm_tines = bmesh.new()
    n_tines = 46
    span_x = 1.90
    segs = 8
    # Stations along each fine tine: (y, z_curve, radius)
    tine_stations = [
        (0.000, -0.040, 0.0024),  # rounded tip apex at exact Y = 0.000
        (0.005, -0.039, 0.0052),  # smooth ball-rounded carpet-safe fine tip
        (0.016, -0.037, 0.0064),
        (0.085, -0.027, 0.0076),
        (0.175, -0.013, 0.0088),
        (0.265, -0.002, 0.0100),
        (0.320,  0.000, 0.0108),  # seated deep into retention bar
    ]

    for idx in range(n_tines):
        tx = -span_x * 0.5 + (span_x * idx) / (n_tines - 1)
        rings = []
        for (sy, sz, sr) in tine_stations:
            ring = []
            for s in range(segs):
                a = (2.0 * math.pi * s) / segs
                ring.append(bm_tines.verts.new((tx + math.cos(a) * sr, sy, sz + math.sin(a) * sr)))
            rings.append(ring)
        for k in range(len(rings) - 1):
            r0, r1 = rings[k], rings[k + 1]
            for s in range(segs):
                sn = (s + 1) % segs
                bm_tines.faces.new((r0[s], r1[s], r1[sn], r0[sn]))
        # Cap bottom tip cleanly
        c_bot = bm_tines.verts.new((tx, 0.000, -0.042))
        for s in range(segs):
            sn = (s + 1) % segs
            bm_tines.faces.new((rings[0][s], rings[0][sn], c_bot))

    finalize_mesh("FineGroomTines", bm_tines, mat=m_tine, parent=root, smooth_angle=52.0)

    # Subtle recessed brass root collar strip right where the 28 tines enter the bar
    collar_pts = [
        (-0.026, 0.278),
        ( 0.026, 0.278),
        ( 0.030, 0.302),
        (-0.030, 0.302),
    ]
    add_extruded_profile_x("TineSeatingStrip", collar_pts, -0.975, 0.975, mat=m_cavity, parent=root, bevel=0.003, segs=2)

    # =========================================================
    # 2. EXTRUDED BRUSHED-ALUMINUM T-BAR HEAD (Y = 0.295 .. 0.445, X = -0.995 .. +0.995)
    # =========================================================
    head_pts = []
    # Flared lower lip -> curved brushed-aluminum crown
    head_pts.append(( 0.048, 0.298))
    head_pts.append(( 0.068, 0.312))
    head_pts.append(( 0.072, 0.362))
    arc_segs = 14
    for k in range(arc_segs + 1):
        ang = (math.pi * k) / arc_segs
        z = math.cos(ang) * 0.072
        y = 0.368 + math.sin(ang) * 0.068
        head_pts.append((z, y))
    head_pts.append((-0.072, 0.362))
    head_pts.append((-0.068, 0.312))
    head_pts.append((-0.048, 0.298))
    add_extruded_profile_x("AluminumHeadBar", head_pts, -0.992, 0.992, mat=m_aluminum, parent=root, bevel=0.005, segs=3)

    # Champagne-Brass Top Spine Inlay Strip running cleanly along the head crown
    spine_pts = [
        (-0.024, 0.431),
        ( 0.024, 0.431),
        ( 0.020, 0.446),
        (-0.020, 0.446),
    ]
    add_extruded_profile_x("BrassCrownInlay", spine_pts, -0.94, 0.94, mat=m_brass, parent=root, bevel=0.003, segs=2)

    # 6 flush domed champagne-brass rivets along the top spine
    for rx in (-0.82, -0.52, -0.24, 0.24, 0.52, 0.82):
        add_dome_rivet_y(f"HeadRivet_{rx:+.2f}", rx, 0.444, 0.0, radius=0.015, height=0.008, mat=m_brass, parent=root)

    # Molded Charcoal Protective End-Bumpers capping both sides of the T-bar head
    bumper_pts = []
    bumper_pts.append(( 0.056, 0.292))
    bumper_pts.append(( 0.078, 0.310))
    bumper_pts.append(( 0.080, 0.366))
    for k in range(12 + 1):
        ang = (math.pi * k) / 12
        z = math.cos(ang) * 0.080
        y = 0.368 + math.sin(ang) * 0.074
        bumper_pts.append((z, y))
    bumper_pts.append((-0.080, 0.366))
    bumper_pts.append((-0.078, 0.310))
    bumper_pts.append((-0.056, 0.292))
    add_extruded_profile_x("EndBumper_L", bumper_pts, -1.048, -0.985, mat=m_rubber, parent=root, bevel=0.010, segs=3)
    add_extruded_profile_x("EndBumper_R", bumper_pts,  0.985,  1.048, mat=m_rubber, parent=root, bevel=0.010, segs=3)

    # =========================================================
    # 3. CENTER BRASS SADDLE + ERGONOMIC ANGLED BLONDE-OAK HANDLE (tilted back toward +Z)
    # =========================================================
    saddle_pts = []
    for k in range(14 + 1):
        ang = (math.pi * k) / 14
        z = math.cos(ang) * 0.084
        y = 0.368 + math.sin(ang) * 0.080
        saddle_pts.append((z, y))
    saddle_pts.append((-0.080, 0.338))
    saddle_pts.append(( 0.080, 0.338))
    add_extruded_profile_x("BrassCenterSaddle", saddle_pts, -0.135, 0.135, mat=m_brass, parent=root, bevel=0.006, segs=3)

    # Angled Handle Pivot (angled ~36 deg toward +Z player side so the wooden grip sits naturally in hand)
    handle_pivot = bpy.data.objects.new("RakeHandlePivot", None)
    bpy.context.collection.objects.link(handle_pivot)
    handle_pivot.parent = root
    handle_pivot.location = (0.0, 0.430, 0.012)
    handle_pivot.rotation_euler = (math.radians(38.0), 0.0, 0.0)

    # Turned Stepped Champagne-Brass Ferrule Collar (local Y = 0.00 .. 0.26)
    add_lathe_y(
        "BrassFerruleCollar",
        [
            (0.056, -0.020),
            (0.064,  0.030),
            (0.082,  0.065),
            (0.088,  0.140),
            (0.082,  0.148),  # lathed decorative ring groove
            (0.088,  0.156),
            (0.090,  0.245),
            (0.084,  0.258),
            (0.072,  0.258),
        ],
        segs=40,
        mat=m_brass,
        parent=handle_pivot,
        cap_bottom=True,
        cap_top=True,
        smooth_angle=40.0,
    )

    # Dark compression gasket between brass ferrule and oak wood
    add_lathe_y(
        "FerruleGasket",
        [(0.085, 0.254), (0.085, 0.266)],
        segs=36,
        mat=m_cavity,
        parent=handle_pivot,
    )

    # Turned Scandinavian Blonde-Oak Handle (local Y = 0.262 .. 1.18)
    oak_profile = [
        (0.082, 0.262),
        (0.086, 0.295),
        (0.091, 0.420),
        (0.098, 0.580),
        (0.104, 0.760),
        (0.107, 0.920),
        (0.106, 1.030),
        (0.100, 1.095),
        (0.086, 1.140),
        (0.062, 1.168),
        (0.030, 1.180),
        (0.008, 1.184),
    ]
    oak_handle_obj = add_lathe_y(
        "BlondeOakHandle",
        oak_profile,
        segs=44,
        mat=m_oak,
        parent=handle_pivot,
        cap_bottom=True,
        cap_top=True,
        smooth_angle=52.0,
    )

    # Brushed-brass pommel cap & hanging eyelet loop at handle end
    add_lathe_y(
        "BrassPommelRing",
        [
            (0.064, 1.158),
            (0.066, 1.174),
            (0.042, 1.186),
            (0.016, 1.188),
        ],
        segs=32,
        mat=m_brass,
        parent=handle_pivot,
        cap_bottom=True,
        cap_top=True,
    )
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.044,
        minor_radius=0.011,
        major_segments=28,
        minor_segments=12,
        location=(0.0, 1.224, 0.0),
        rotation=(0.0, 0.0, 0.0),
    )
    eyelet = bpy.context.active_object
    eyelet.name = "BrassHangLoop"
    eyelet.parent = handle_pivot
    eyelet.data.materials.append(m_brass)
    set_smooth(eyelet, 52.0)

    # =========================================================
    # 4. APPLY +90 DEG X EXPORT ROTATION & CLEAN UVs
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
                apply_cylindrical_y_uv(obj, u_tiles=1.6, v_scale=1.1)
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
    print(f"EXPORTED FLAGSHIP GROOM RAKE CAD GLB: {out_glb} ({size:,} bytes, {size/1024:.1f} KB)")


if __name__ == "__main__":
    out_path = sys.argv[-1] if "--" in sys.argv else "public/games/rug-spa/models/groom_comb.glb"
    build_groom_comb(out_path)
