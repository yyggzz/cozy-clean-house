#!/usr/bin/env python3
"""
Render studio-lit transparent RGBA product icons directly from the 6 flagship
Blender 3D wash tool GLBs (+ matching beechwood brush & hinoki comb for Grooming mode).
Outputs crisp 256x256 WebP icons to public/assets/ui/tools/.
"""
import math
import os
import sys
import bpy
from mathutils import Vector, Euler

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MODELS_DIR = os.path.join(ROOT_DIR, 'public', 'games', 'rug-spa', 'models')
OUT_DIR = os.path.join(ROOT_DIR, 'public', 'assets', 'ui', 'tools')
os.makedirs(OUT_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 64
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.02
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 6

    scene.render.resolution_x = 256
    scene.render.resolution_y = 256
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'

    scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
    scene.view_settings.exposure = 0.18

    # Soft bright studio world environment for realistic metallic/glossy reflections
    world = bpy.data.worlds.new('StudioWorld')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs[0].default_value = (0.72, 0.70, 0.67, 1.0)
        bg.inputs[1].default_value = 0.55

    # 3-point boutique product photography softbox rig
    def add_area(name, loc, rot_deg, energy, size, color):
        ldata = bpy.data.lights.new(name, type='AREA')
        ldata.energy = energy
        ldata.size = size
        ldata.color = color
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = loc
        lobj.rotation_euler = Euler([math.radians(a) for a in rot_deg], 'XYZ')
        return lobj

    add_area('KeySoftbox',   (3.2, -3.5, 4.2), (48, 0, 38),   360, 2.8, (1.0, 0.96, 0.90))
    add_area('FillSoftbox',  (-3.6, -2.2, 2.2), (65, 0, -58), 160, 3.2, (0.90, 0.95, 1.0))
    add_area('RimSoftbox',   (-1.5, 3.8, 3.2), (125, 0, -25), 240, 2.4, (1.0, 0.97, 0.92))
    add_area('TopSkylight',  (0.0, 0.0, 5.0),  (0, 0, 0),     110, 4.0, (0.98, 0.98, 1.0))


def collect_mesh_bounds(objs):
    mins = Vector((1e9, 1e9, 1e9))
    maxs = Vector((-1e9, -1e9, -1e9))
    found = False
    bpy.context.view_layer.update()
    for obj in objs:
        if obj.type != 'MESH':
            continue
        for corner in obj.bound_box:
            w = obj.matrix_world @ Vector(corner)
            mins.x = min(mins.x, w.x)
            mins.y = min(mins.y, w.y)
            mins.z = min(mins.z, w.z)
            maxs.x = max(maxs.x, w.x)
            maxs.y = max(maxs.y, w.y)
            maxs.z = max(maxs.z, w.z)
            found = True
    if not found:
        return Vector((0, 0, 0)), Vector((1, 1, 1))
    center = (mins + maxs) * 0.5
    size = maxs - mins
    return center, size


def fit_and_render(root_objs, out_png, rot_deg=(12, 8, -32), elev_deg=24, fill_ratio=0.80):
    scene = bpy.context.scene

    # Parent all top-level imported objects to a clean pivot so we can center & orient cleanly
    pivot = bpy.data.objects.new('Pivot', None)
    scene.collection.objects.link(pivot)
    top_level = [o for o in root_objs if o.parent is None]
    for o in top_level:
        o.parent = pivot

    # Center at origin before rotating
    center, size = collect_mesh_bounds(root_objs)
    max_dim = max(size.x, size.y, size.z, 0.001)
    scale = 2.0 / max_dim
    for o in top_level:
        o.location = (o.location - center) * scale
        o.scale = o.scale * scale

    pivot.rotation_euler = Euler([math.radians(a) for a in rot_deg], 'XYZ')
    bpy.context.view_layer.update()

    # Recompute exact world bounds after rotation for pixel-perfect orthographic framing!
    center2, size2 = collect_mesh_bounds(root_objs)
    pivot.location -= center2
    bpy.context.view_layer.update()

    # Camera placed along -Y looking at origin with slight top-down angle
    cam_data = bpy.data.cameras.new('IconCam')
    cam_data.type = 'PERSP'
    cam_data.lens = 68.0
    cam_obj = bpy.data.objects.new('IconCam', cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    elev = math.radians(elev_deg)
    cam_dir = Vector((0.0, -math.cos(elev), math.sin(elev))).normalized()

    # Compute exact projected extents on camera X and Y axes
    up_world = Vector((0.0, 0.0, 1.0))
    right = (-cam_dir).cross(up_world).normalized()
    cam_up = right.cross(-cam_dir).normalized()

    max_proj_x = 0.0
    max_proj_y = 0.0
    max_depth = 0.0
    for obj in root_objs:
        if obj.type != 'MESH':
            continue
        mesh = obj.data
        mw = obj.matrix_world
        for v in mesh.vertices:
            wp = mw @ v.co
            px = abs(wp.dot(right))
            py = abs(wp.dot(cam_up))
            pz = wp.dot(cam_dir)
            if px > max_proj_x: max_proj_x = px
            if py > max_proj_y: max_proj_y = py
            if pz > max_depth: max_depth = pz

    half_span = max(max_proj_x, max_proj_y, 0.1)
    fov = 2.0 * math.atan((cam_data.sensor_width * 0.5) / cam_data.lens)
    dist = (half_span / (math.tan(fov * 0.5) * fill_ratio)) + max_depth * 0.85

    cam_obj.location = cam_dir * dist
    direction = -cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

    scene.render.filepath = out_png
    bpy.ops.render.render(write_still=True)


def make_pbr_mat(name, color, roughness=0.45, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    return mat


def build_groom_brush():
    """Build Scandinavian Beechwood & Brass Boar-Bristle Spa Brush matching 3D runtime."""
    wood = make_pbr_mat('Beechwood', (0.76, 0.53, 0.30), 0.38, 0.02)
    brass = make_pbr_mat('BrushedBrass', (0.82, 0.65, 0.33), 0.24, 0.88)
    bristle = make_pbr_mat('CreamBristle', (0.92, 0.86, 0.74), 0.85, 0.0)
    objs = []

    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=0.80, depth=0.30, location=(0, 0, 0.15))
    b = bpy.context.active_object
    b.scale = (1.0, 0.72, 1.0)
    b.data.materials.append(bristle)
    objs.append(b)

    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=0.82, depth=0.09, location=(0, 0, 0.34))
    c = bpy.context.active_object
    c.scale = (1.0, 0.74, 1.0)
    c.data.materials.append(brass)
    objs.append(c)

    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, radius=0.82, location=(0, 0, 0.38))
    d = bpy.context.active_object
    d.scale = (1.0, 0.74, 0.42)
    d.data.materials.append(wood)
    bpy.ops.object.shade_smooth()
    objs.append(d)

    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.14, depth=0.66, location=(0, 0, 0.72), rotation=(0, math.pi / 2, 0))
    g = bpy.context.active_object
    g.data.materials.append(wood)
    bpy.ops.object.shade_smooth()
    objs.append(g)

    for sx in (-0.33, 0.33):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.14, location=(sx, 0, 0.72))
        cap = bpy.context.active_object
        cap.data.materials.append(wood)
        bpy.ops.object.shade_smooth()
        objs.append(cap)

    return objs


def build_groom_comb():
    """Build Japanese Hinoki Wood Carpet Groomer Comb matching 3D runtime."""
    hinoki = make_pbr_mat('HinokiWood', (0.85, 0.67, 0.44), 0.36, 0.02)
    tooth_mat = make_pbr_mat('WarmTooth', (0.68, 0.44, 0.22), 0.42, 0.04)
    brass = make_pbr_mat('BrassStrip', (0.83, 0.66, 0.34), 0.24, 0.88)
    objs = []

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.32))
    spine = bpy.context.active_object
    spine.scale = (1.76, 0.20, 0.18)
    spine.data.materials.append(hinoki)
    objs.append(spine)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.22))
    ferrule = bpy.context.active_object
    ferrule.scale = (1.78, 0.21, 0.055)
    ferrule.data.materials.append(brass)
    objs.append(ferrule)

    for i in range(-5, 6):
        bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.026, radius2=0.044, depth=0.28, location=(i * 0.155, 0, 0.06))
        t = bpy.context.active_object
        t.data.materials.append(tooth_mat)
        bpy.ops.object.shade_smooth()
        objs.append(t)

    bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.088, depth=1.05, location=(0, 0.38, 0.72), rotation=(-0.62, 0, 0))
    h = bpy.context.active_object
    h.data.materials.append(hinoki)
    bpy.ops.object.shade_smooth()
    objs.append(h)

    return objs


def build_groom_palm():
    """Build Scandinavian Lambswool & Sage-Linen Grooming Mitt ('抚摸') matching studio tool icons."""
    wool = make_pbr_mat('LambswoolCream', (0.85, 0.76, 0.64), 0.84, 0.0)
    sage_cuff = make_pbr_mat('SageLinenCuff', (0.18, 0.42, 0.38), 0.72, 0.0)
    trim = make_pbr_mat('WarmLinenTrim', (0.68, 0.50, 0.32), 0.52, 0.04)
    brass = make_pbr_mat('BrushedBrass', (0.83, 0.66, 0.34), 0.24, 0.88)
    objs = []

    # Main plush mitt body (soft rounded cushion oval)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=44, ring_count=24, radius=0.68, location=(0.0, 0.14, 0.22))
    body = bpy.context.active_object
    body.scale = (0.92, 1.24, 0.38)
    body.data.materials.append(wool)
    bpy.ops.object.shade_smooth()
    objs.append(body)

    # Soft finger-tip dome extension for natural glove silhouette
    bpy.ops.mesh.primitive_uv_sphere_add(segments=36, ring_count=20, radius=0.52, location=(0.0, 0.66, 0.22))
    tip = bpy.context.active_object
    tip.scale = (0.98, 0.78, 0.42)
    tip.data.materials.append(wool)
    bpy.ops.object.shade_smooth()
    objs.append(tip)

    # Sculpted ergonomic thumb lobe on the left side
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=18, radius=0.30, location=(-0.56, 0.04, 0.21))
    thumb = bpy.context.active_object
    thumb.scale = (0.85, 1.48, 0.68)
    thumb.rotation_euler = Euler((0.0, 0.0, math.radians(34)), 'XYZ')
    thumb.data.materials.append(wool)
    bpy.ops.object.shade_smooth()
    objs.append(thumb)

    # Tactile quilted palm stitching band across the back of the mitt
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=0.56, depth=0.11, location=(0.0, -0.54, 0.22), rotation=(math.pi / 2, 0, 0))
    band = bpy.context.active_object
    band.scale = (1.02, 0.44, 1.0)
    band.data.materials.append(trim)
    bpy.ops.object.shade_smooth()
    objs.append(band)

    # Ribbed sage-teal woven linen wrist cuff
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=0.54, depth=0.40, location=(0.0, -0.78, 0.22), rotation=(math.pi / 2, 0, 0))
    cuff = bpy.context.active_object
    cuff.scale = (1.0, 0.43, 1.0)
    cuff.data.materials.append(sage_cuff)
    bpy.ops.object.shade_smooth()
    objs.append(cuff)

    # Brushed brass hanging eyelet button on cuff corner
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.075,
        minor_radius=0.022,
        major_segments=28,
        minor_segments=14,
        location=(0.38, -0.82, 0.40)
    )
    eyelet = bpy.context.active_object
    eyelet.data.materials.append(brass)
    bpy.ops.object.shade_smooth()
    objs.append(eyelet)

    return objs


SPECS = [
    # (output_key, glb_file, rot_deg, elev_deg, fill_ratio)
    ('vacuum',   'vacuum_body.glb',     (6, 10, -42),  22, 0.84),
    ('foam',     'foam_cannon.glb',     (4, 12, -38),  16, 0.84),
    ('scrub',    'rotary_scrubber.glb', (10, 8, -36),  24, 0.84),
    ('rinse',    'pressure_gun.glb',    (6, 12, -52),  16, 0.84),
    ('squeegee', 'squeegee.glb',        (10, 14, -36), 24, 0.84),
    ('dryer',    'air_dryer.glb',       (6, 10, -48),  18, 0.84),
]

only_keys = set()
if '--' in sys.argv:
    extra = sys.argv[sys.argv.index('--') + 1:]
    for i, arg in enumerate(extra):
        if arg == '--only' and i + 1 < len(extra):
            only_keys.update(k.strip() for k in extra[i + 1].split(',') if k.strip())


def should_render(key):
    return not only_keys or key in only_keys


for key, glb_name, rot_deg, elev_deg, fill_ratio in SPECS:
    if not should_render(key):
        continue
    reset_scene()
    glb_path = os.path.join(MODELS_DIR, glb_name)
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=glb_path)
    imported = [o for o in bpy.context.scene.objects if o not in before]
    out_png = os.path.join(OUT_DIR, f'{key}.png')
    fit_and_render(imported, out_png, rot_deg=rot_deg, elev_deg=elev_deg, fill_ratio=fill_ratio)
    print(f'[OK] Rendered {key} -> {out_png}')

# Also render the 3 physical grooming tools in identical studio lighting
if should_render('palm'):
    reset_scene()
    palm_objs = build_groom_palm()
    fit_and_render(palm_objs, os.path.join(OUT_DIR, 'palm.png'), rot_deg=(18, -10, -28), elev_deg=42, fill_ratio=0.82)
    print('[OK] Rendered palm')

if should_render('brush'):
    reset_scene()
    brush_objs = build_groom_brush()
    fit_and_render(brush_objs, os.path.join(OUT_DIR, 'brush.png'), rot_deg=(10, 8, -32), elev_deg=26, fill_ratio=0.82)
    print('[OK] Rendered brush')

if should_render('comb'):
    reset_scene()
    comb_objs = build_groom_comb()
    fit_and_render(comb_objs, os.path.join(OUT_DIR, 'comb.png'), rot_deg=(8, 10, -34), elev_deg=24, fill_ratio=0.84)
    print('[OK] Rendered comb')
