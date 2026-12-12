"""Build a walkable 3D map of Faculty of Science, University of Kelaniya in Blender.

Combines exact building polygons, heights, colors, landmarks, and Thal Weta palms
from Dulan-Vishwajith/University-3D-Map with OpenStreetMap road/walkway geometry.
"""

import json
import math
import os
import random
import xml.etree.ElementTree as ET

import bpy
import bmesh
from mathutils import Matrix, Vector, geometry

# Origin centered on Faculty of Science (University of Kelaniya, Dalugama)
LAT0 = 6.97359130890089
LON0 = 79.91598828350655
METERS_PER_LAT = 111132.92
METERS_PER_LON = 111319.49 * math.cos(math.radians(LAT0))

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.environ.get("KELANIYA_OUT_DIR", BASE_DIR)
OSM_PATH = os.environ.get("KELANIYA_OSM_PATH", os.path.join(BASE_DIR, "kelaniya_osm.xml"))
FACULTY_JSON_PATH = os.environ.get("KELANIYA_FACULTY_JSON", os.path.join(BASE_DIR, "faculty_map_data.json"))

BLEND_OUT = os.path.join(OUT_DIR, "kelaniya_science_3d_map.blend")
GLB_OUT = os.path.join(OUT_DIR, "kelaniya_science_3d_map.glb")
PREVIEW_AERIAL = os.path.join(OUT_DIR, "preview_aerial.png")
PREVIEW_STREET = os.path.join(OUT_DIR, "preview_street.png")


def latlon_to_xy(lat: float, lon: float) -> tuple[float, float]:
    """Convert WGS84 lat/lon to local metric (x, y) coordinates in meters."""
    x = (lon - LON0) * METERS_PER_LON
    y = (lat - LAT0) * METERS_PER_LAT
    return x, y


def hex_to_rgba(hex_str: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    """Convert #RRGGBB hex color to linear RGBA tuple for Blender materials."""
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    # Convert sRGB to linear approximation for accurate Blender Base Color
    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (s2l(r), s2l(g), s2l(b), alpha)


def clear_scene():
    """Start from a clean empty Blender scene."""
    bpy.ops.wm.read_factory_settings(use_empty=True)


def get_or_create_collection(name: str, parent=None):
    """Return an existing collection or create and link a new one."""
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col):
    """Link object exclusively to the target collection."""
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def make_material(name: str, color: tuple[float, float, float, float], roughness: float = 0.7, metallic: float = 0.0):
    """Create a Principled BSDF material compatible with Blender 4.x/5.x."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        if "Base Color" in bsdf.inputs:
            bsdf.inputs["Base Color"].default_value = color
        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = roughness
        if "Metallic" in bsdf.inputs:
            bsdf.inputs["Metallic"].default_value = metallic
    return mat


def make_windowed_building_material(name: str, wall_col: tuple, trim_col: tuple | None = None):
    """Create a procedural multi-story facade material with subtle horizontal window bands."""
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    if trim_col is None:
        trim_col = (
            max(0.05, wall_col[0] * 0.35),
            max(0.08, wall_col[1] * 0.42),
            max(0.12, wall_col[2] * 0.55),
            1.0,
        )
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex_coord = nt.nodes.new("ShaderNodeTexCoord")
    sep_xyz = nt.nodes.new("ShaderNodeSeparateXYZ")
    math_mod = nt.nodes.new("ShaderNodeMath")
    math_mod.operation = "MODULO"
    math_mod.inputs[1].default_value = 3.1  # matches 3.1m story height in repo

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = wall_col
    e_win = ramp.color_ramp.elements.new(0.38)
    e_win.color = trim_col
    e_top = ramp.color_ramp.elements.new(0.74)
    e_top.color = wall_col

    nt.links.new(tex_coord.outputs["Object"], sep_xyz.inputs["Vector"])
    nt.links.new(sep_xyz.outputs["Z"], math_mod.inputs[0])
    nt.links.new(math_mod.outputs["Value"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    if "Roughness" in bsdf.inputs:
        bsdf.inputs["Roughness"].default_value = 0.65
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def clean_ring_pts(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """Remove closing duplicate point and near-duplicate consecutive vertices."""
    if len(pts) < 3:
        return []
    if math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 0.05:
        pts = pts[:-1]
    cleaned = []
    for p in pts:
        if not cleaned or math.hypot(p[0] - cleaned[-1][0], p[1] - cleaned[-1][1]) > 0.05:
            cleaned.append(p)
    return cleaned if len(cleaned) >= 3 else []


def create_flat_polygon(name: str, pts: list[tuple[float, float]], z: float, mat, col):
    """Create a horizontal polygon mesh at height z with upward normal."""
    pts = clean_ring_pts(pts)
    if not pts:
        return None
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, z)) for x, y in pts]
    try:
        face = bm.faces.new(verts)
        if face.normal.z < 0:
            face.normal_flip()
    except ValueError:
        bm.free()
        return None
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


def create_building_from_rings(
    name: str,
    rings_xy: list[list[tuple[float, float]]],
    height: float,
    wall_mat,
    roof_mat,
    col,
):
    """Extrude a polygon (optionally with inner courtyard holes) using tessellate_polygon."""
    cleaned_rings = [clean_ring_pts(r) for r in rings_xy]
    cleaned_rings = [r for r in cleaned_rings if r]
    if not cleaned_rings:
        return None

    # Build flat vertex lists for tessellate_polygon (supports outer + hole rings)
    tess_input = [[Vector((x, y, 0.0)) for x, y in r] for r in cleaned_rings]
    tris = geometry.tessellate_polygon(tess_input)
    if not tris:
        return None

    flat_pts = []
    ring_offsets = []
    for r in cleaned_rings:
        ring_offsets.append((len(flat_pts), len(r)))
        flat_pts.extend(r)

    bm = bmesh.new()
    bot_verts = [bm.verts.new((x, y, 0.0)) for x, y in flat_pts]
    top_verts = [bm.verts.new((x, y, height)) for x, y in flat_pts]

    # Top roof faces from tessellation
    roof_faces = set()
    for i0, i1, i2 in tris:
        try:
            f = bm.faces.new((top_verts[i0], top_verts[i1], top_verts[i2]))
            if f.normal.z < 0:
                f.normal_flip()
            roof_faces.add(f)
        except ValueError:
            pass

    # Side walls for each ring (outer perimeter & inner courtyard holes)
    for start, count in ring_offsets:
        for k in range(count):
            a = start + k
            b = start + ((k + 1) % count)
            try:
                bm.faces.new((bot_verts[a], bot_verts[b], top_verts[b], top_verts[a]))
            except ValueError:
                pass

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        f.material_index = 1 if (f in roof_faces or f.normal.z > 0.8) else 0

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(wall_mat)
    obj.data.materials.append(roof_mat)
    link_obj(obj, col)
    return obj


def create_road_mesh(name: str, pts: list[tuple[float, float]], width: float, z: float, mat, col):
    """Build a continuous flat 3D road ribbon with circular joint caps at bends."""
    if len(pts) < 2:
        return None
    half_w = width * 0.5
    bm = bmesh.new()

    for i in range(len(pts) - 1):
        x1, y1 = pts[i]
        x2, y2 = pts[i + 1]
        dx, dy = x2 - x1, y2 - y1
        seg_len = math.hypot(dx, dy)
        if seg_len < 0.05:
            continue
        nx, ny = -dy / seg_len * half_w, dx / seg_len * half_w
        v1 = bm.verts.new((x1 + nx, y1 + ny, z))
        v2 = bm.verts.new((x1 - nx, y1 - ny, z))
        v3 = bm.verts.new((x2 - nx, y2 - ny, z))
        v4 = bm.verts.new((x2 + nx, y2 + ny, z))
        try:
            f = bm.faces.new((v1, v2, v3, v4))
            if f.normal.z < 0:
                f.normal_flip()
        except ValueError:
            pass

    segs = 12
    for x, y in pts:
        ring = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / segs
            ring.append(bm.verts.new((x + half_w * math.cos(ang), y + half_w * math.sin(ang), z)))
        try:
            f = bm.faces.new(ring)
            if f.normal.z < 0:
                f.normal_flip()
        except ValueError:
            pass

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.005)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


def add_3d_label(text: str, pos: tuple[float, float, float], size: float, mat, col):
    """Create an upright floating 3D text label readable from Sarasavi Mawatha & aerial view."""
    curve = bpy.data.curves.new(name=f"Label_{text}", type="FONT")
    curve.body = text
    curve.align_x = "CENTER"
    curve.align_y = "CENTER"
    curve.size = size
    curve.extrude = 0.08
    obj = bpy.data.objects.new(f"Label_{text}", curve)
    obj.location = pos
    obj.rotation_euler = (math.radians(75), 0.0, math.radians(80))
    obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


def create_tree_prototype(is_palm: bool, trunk_mat, leaf_mat):
    """Create reusable low-poly tropical or palm tree mesh."""
    bm = bmesh.new()
    if is_palm:
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=7,
            radius1=0.22, radius2=0.14, depth=7.5,
            matrix=Matrix.Translation((0.0, 0.0, 3.75)),
        )
        trunk_faces = set(bm.faces)
        bmesh.ops.create_icosphere(
            bm, subdivisions=1, radius=1.9,
            matrix=Matrix.Translation((0.0, 0.0, 7.6)) @ Matrix.Diagonal((1.4, 1.4, 0.50, 1.0)),
        )
    else:
        bmesh.ops.create_cone(
            bm, cap_ends=True, cap_tris=False, segments=7,
            radius1=0.32, radius2=0.22, depth=3.2,
            matrix=Matrix.Translation((0.0, 0.0, 1.6)),
        )
        trunk_faces = set(bm.faces)
        bmesh.ops.create_icosphere(
            bm, subdivisions=2, radius=2.6,
            matrix=Matrix.Translation((0.0, 0.0, 4.9)) @ Matrix.Diagonal((1.1, 1.1, 0.85, 1.0)),
        )

    for f in bm.faces:
        f.material_index = 0 if f in trunk_faces else 1
        f.smooth = True

    mesh_name = "PalmTreeMesh" if is_palm else "CampusTreeMesh"
    mesh = bpy.data.meshes.new(mesh_name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(trunk_mat)
    mesh.materials.append(leaf_mat)
    return mesh


def create_lamp_prototype(pole_mat, glow_mat):
    """Create reusable streetlamp mesh."""
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=8,
        radius1=0.10, radius2=0.06, depth=4.6,
        matrix=Matrix.Translation((0.0, 0.0, 2.3)),
    )
    pole_faces = set(bm.faces)
    bmesh.ops.create_icosphere(
        bm, subdivisions=1, radius=0.22,
        matrix=Matrix.Translation((0.0, 0.0, 4.7)) @ Matrix.Diagonal((1.0, 1.0, 0.7, 1.0)),
    )
    for f in bm.faces:
        f.material_index = 0 if f in pole_faces else 1
    mesh = bpy.data.meshes.new("StreetLampMesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(pole_mat)
    mesh.materials.append(glow_mat)
    return mesh


def point_to_segment_dist(px, py, x1, y1, x2, y2):
    dx, dy = x2 - x1, y2 - y1
    l2 = dx * dx + dy * dy
    if l2 == 0.0:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / l2))
    return math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))


def bboxes_overlap(a, b, pad=0.0):
    return not (a[2] + pad < b[0] or a[0] - pad > b[2] or a[3] + pad < b[1] or a[1] - pad > b[3])


def point_in_bbox(px, py, bbox, pad=2.0):
    return (bbox[0] - pad) <= px <= (bbox[2] + pad) and (bbox[1] - pad) <= py <= (bbox[3] + pad)


def setup_world_and_lighting():
    """Configure balanced tropical daylight sky and sun."""
    scene = bpy.context.scene
    world = bpy.data.worlds.new("KelaniyaSky")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    sky = nt.nodes.new("ShaderNodeTexSky")
    try:
        sky.sky_type = "NISHITA"
    except Exception:
        pass
    if hasattr(sky, "sun_elevation"):
        sky.sun_elevation = math.radians(45)
    if hasattr(sky, "sun_rotation"):
        sky.sun_rotation = math.radians(125)
    bg.inputs["Strength"].default_value = 0.035

    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_data = bpy.data.lights.new("TropicalSun", type="SUN")
    sun_data.energy = 2.2
    sun_data.angle = math.radians(1.5)
    sun_obj = bpy.data.objects.new("TropicalSun", sun_data)
    sun_obj.rotation_euler = (math.radians(42), math.radians(12), math.radians(-135))
    scene.collection.objects.link(sun_obj)

    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = -0.3


def build_walkthrough_cameras(road_ways: dict, col):
    """Create first-person walk camera, animated tour camera, and aerial overview camera."""
    scene = bpy.context.scene

    # 1. Walk Camera on Sarasavi Mawatha at the Science Complex / Thal Weta entrance
    start_lat, start_lon = 6.9741711, 79.9161741
    target_lat, target_lon = 6.97390, 79.91535  # Looking into Faculty of Science & B1
    sx, sy = latlon_to_xy(start_lat, start_lon)
    tx, ty = latlon_to_xy(target_lat, target_lon)

    walk_cam_data = bpy.data.cameras.new("Walk_Camera")
    walk_cam_data.lens = 24.0
    walk_cam_data.clip_start = 0.1
    walk_cam_data.clip_end = 1500.0
    walk_cam = bpy.data.objects.new("Walk_Camera", walk_cam_data)
    walk_cam.location = (sx, sy, 1.65)
    direction = Vector((tx - sx, ty - sy, 0.0))
    walk_cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    link_obj(walk_cam, col)
    scene.camera = walk_cam

    # 2. Guided Walk-Through Path along Sarasavi Mawatha -> Science Complex road
    path_coords = []
    if "340610936" in road_ways:
        path_coords.extend(road_ways["340610936"])
    if "378235406" in road_ways:
        path_coords.extend(road_ways["378235406"][:22])
    if "486504899" in road_ways:
        path_coords.extend(road_ways["486504899"])

    if len(path_coords) >= 4:
        curve_data = bpy.data.curves.new("WalkthroughPath", type="CURVE")
        curve_data.dimensions = "3D"
        curve_data.path_duration = 600
        curve_data.use_path = True
        spline = curve_data.splines.new("POLY")
        spline.points.add(len(path_coords) - 1)
        for idx, (px, py) in enumerate(path_coords):
            spline.points[idx].co = (px, py, 1.70, 1.0)
        path_obj = bpy.data.objects.new("WalkthroughPath", curve_data)
        link_obj(path_obj, col)

        tour_cam_data = bpy.data.cameras.new("Tour_Follow_Camera")
        tour_cam_data.lens = 26.0
        tour_cam_data.clip_start = 0.1
        tour_cam_data.clip_end = 1500.0
        tour_cam = bpy.data.objects.new("Tour_Follow_Camera", tour_cam_data)
        link_obj(tour_cam, col)

        c = tour_cam.constraints.new("FOLLOW_PATH")
        c.target = path_obj
        c.use_curve_follow = True
        c.forward_axis = "TRACK_NEGATIVE_Z"
        c.up_axis = "UP_Y"
        c.use_fixed_location = True
        c.offset_factor = 0.0
        c.keyframe_insert(data_path="offset_factor", frame=1)
        c.offset_factor = 1.0
        c.keyframe_insert(data_path="offset_factor", frame=600)
        scene.frame_start = 1
        scene.frame_end = 600

    # 3. Aerial Overview Camera focused on the Faculty of Science complex (MAP_CENTER)
    aerial_data = bpy.data.cameras.new("Aerial_Overview_Camera")
    aerial_data.lens = 28.0
    aerial_data.clip_end = 2500.0
    aerial_cam = bpy.data.objects.new("Aerial_Overview_Camera", aerial_data)
    aerial_cam.location = (195.0, -235.0, 210.0)
    look_dir = Vector((-45.0 - 195.0, 25.0 - (-235.0), 0.0 - 210.0))
    aerial_cam.rotation_euler = look_dir.to_track_quat("-Z", "Y").to_euler()
    link_obj(aerial_cam, col)

    return walk_cam, aerial_cam


def main():
    clear_scene()
    scene = bpy.context.scene

    # Load extracted University-3D-Map repo data
    with open(FACULTY_JSON_PATH, "r", encoding="utf-8") as f:
        faculty_data = json.load(f)

    # Parse OSM XML for roads, pathways, and surrounding campus buildings
    tree = ET.parse(OSM_PATH)
    root = tree.getroot()
    nodes = {}
    for n in root.findall("node"):
        nid = n.attrib["id"]
        lat = float(n.attrib["lat"])
        lon = float(n.attrib["lon"])
        tags = {t.attrib["k"]: t.attrib["v"] for t in n.findall("tag")}
        nodes[nid] = (lat, lon, tags)

    # Collections
    col_ground = get_or_create_collection("01_Ground_and_Campus")
    col_roads = get_or_create_collection("02_Roads_and_Walkways")
    col_faculty = get_or_create_collection("03_Faculty_of_Science_Map")
    col_surround = get_or_create_collection("04_Surrounding_Campus")
    col_nature = get_or_create_collection("05_Trees_and_Props")
    col_labels = get_or_create_collection("06_Faculty_Labels")
    col_cams = get_or_create_collection("07_Walkthrough_Cameras")

    # Shared Materials
    mat_grass_outer = make_material("OuterGrass", (0.10, 0.20, 0.07, 1.0), roughness=0.92)
    mat_campus_lawn = make_material("CampusLawn", (0.11, 0.26, 0.08, 1.0), roughness=0.88)
    mat_playground = make_material("MainGroundTurf", hex_to_rgba("#2ecc71"), roughness=0.85)
    mat_court = make_material("BasketballCourt", (0.45, 0.16, 0.11, 1.0), roughness=0.75)

    mat_trunk_road = make_material("TrunkAsphalt", (0.04, 0.04, 0.05, 1.0), roughness=0.80)
    mat_main_road = make_material("CampusAsphalt", (0.06, 0.06, 0.07, 1.0), roughness=0.78)
    mat_road_stripe = make_material("RoadStripe", (0.85, 0.72, 0.18, 1.0), roughness=0.55)
    mat_sidewalk = make_material("SidewalkConcrete", (0.38, 0.37, 0.35, 1.0), roughness=0.84)
    mat_service_road = make_material("ServiceLane", (0.12, 0.12, 0.13, 1.0), roughness=0.82)
    mat_footpath = make_material("BrickWalkway", (0.42, 0.22, 0.14, 1.0), roughness=0.85)

    mat_campus_wall = make_windowed_building_material(
        "SurroundingBuildingFacade",
        wall_col=(0.64, 0.62, 0.58, 1.0),
        trim_col=(0.22, 0.28, 0.34, 1.0),
    )
    mat_campus_roof = make_material("SurroundingRoof", (0.34, 0.32, 0.30, 1.0), roughness=0.75)

    mat_trunk = make_material("TreeTrunk", (0.20, 0.12, 0.07, 1.0), roughness=0.9)
    mat_leaf = make_material("TreeCanopy", (0.06, 0.24, 0.06, 1.0), roughness=0.82)
    mat_palm_leaf = make_material("PalmCanopy", (0.08, 0.32, 0.08, 1.0), roughness=0.78)
    mat_pole = make_material("LampPole", (0.16, 0.18, 0.20, 1.0), roughness=0.45, metallic=0.7)
    mat_glow = make_material("LampBulb", (1.0, 0.90, 0.68, 1.0), roughness=0.2)
    mat_label = make_material("LabelSign", (0.08, 0.12, 0.20, 1.0), roughness=0.35)

    # Outer Ground Plane
    bpy.ops.mesh.primitive_plane_add(size=1200.0, location=(0.0, 0.0, 0.0))
    ground = bpy.context.active_object
    ground.name = "Ground_Terrain"
    ground.data.materials.append(mat_grass_outer)
    link_obj(ground, col_ground)

    # Main Ground from University-3D-Map repo
    for idx, feat in enumerate(faculty_data["green_ground"]["features"]):
        ring = feat["geometry"]["coordinates"][0]
        pts_xy = [latlon_to_xy(lat, lon) for lon, lat in ring]
        create_flat_polygon(f"Main_Ground_Repo_{idx}", pts_xy, 0.015, mat_playground, col_ground)

    # 1. Build all 22 exact Faculty buildings from University-3D-Map repo
    faculty_bboxes = []
    building_heights = {}  # sourceId -> height for placing labels cleanly
    for bldg in faculty_data["buildings"]:
        sid = bldg["sourceId"]
        color_hex = bldg["color"]
        height = float(bldg["height"])
        geom = bldg["geometry"]

        base_rgba = hex_to_rgba(color_hex)
        roof_rgba = (
            min(1.0, base_rgba[0] * 0.82),
            min(1.0, base_rgba[1] * 0.82),
            min(1.0, base_rgba[2] * 0.82),
            1.0,
        )
        w_mat = make_windowed_building_material(f"Facade_{sid}", wall_col=base_rgba)
        r_mat = make_material(f"Roof_{sid}", color=roof_rgba, roughness=0.70)

        polygons = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
        for p_idx, poly_rings in enumerate(polygons):
            rings_xy = [[latlon_to_xy(lat, lon) for lon, lat in ring] for ring in poly_rings]
            xs = [p[0] for r in rings_xy for p in r]
            ys = [p[1] for r in rings_xy for p in r]
            faculty_bboxes.append((min(xs), min(ys), max(xs), max(ys)))
            building_heights[sid] = height
            obj_name = sid if len(polygons) == 1 else f"{sid}_wing_{p_idx}"
            create_building_from_rings(obj_name, rings_xy, height, w_mat, r_mat, col_faculty)

    # 2. Place all 24 official Campus Landmark Labels from University-3D-Map repo
    label_height_overrides = {
        "New Building": 23.0,
        "A8 Building": 17.0,
        "Hilton Canteen": 15.0,
        "A7 Building": 12.0,
        "A4 Building": 12.0,
        "Auditorium": 12.0,
        "Main Ground": 5.5,
        "Thal Weta": 10.5,
        "IT - Help Desk": 9.5,
        "Milk Bar": 5.5,
        "A11-Washrooms": 6.5,
        "A10 Building": 6.5,
        "Base Canteen": 6.5,
        "Medical Center": 6.5,
    }
    for feat in faculty_data["campus_features"]:
        lon, lat = feat["geometry"]["coordinates"]
        name = feat["properties"]["name"]
        lx, ly = latlon_to_xy(lat, lon)
        lz = label_height_overrides.get(name, 9.5)
        size = 2.8 if name in ("Faculty of Science", "Dharmaloka Hall", "Library", "Main Ground") else 1.9
        add_3d_label(name, (lx, ly, lz), size, mat_label, col_labels)

    # 3. Parse OSM ways for campus roads, footpaths, and non-overlapping surrounding buildings
    road_segments = []
    road_ways_xy = {}
    all_building_bboxes = list(faculty_bboxes)
    tree_rows = []
    sarasavi_lamp_pts = []

    for w in root.findall("way"):
        wid = w.attrib["id"]
        tags = {t.attrib["k"]: t.attrib["v"] for t in w.findall("tag")}
        pts = [latlon_to_xy(nodes[nd.attrib["ref"]][0], nodes[nd.attrib["ref"]][1])
               for nd in w.findall("nd") if nd.attrib["ref"] in nodes]
        if len(pts) < 2:
            continue

        if wid == "48960229":
            create_flat_polygon("University_of_Kelaniya_Grounds", pts, 0.005, mat_campus_lawn, col_ground)
        elif tags.get("leisure") == "stadium" and wid != "486503272":
            create_flat_polygon(tags.get("name", f"Playground_{wid}"), pts, 0.012, mat_playground, col_ground)
        elif tags.get("leisure") == "pitch":
            create_flat_polygon(tags.get("name", f"Pitch_{wid}"), pts, 0.018, mat_court, col_ground)
        elif tags.get("natural") == "tree_row":
            is_palm = "Palm" in tags.get("taxon:en", "") or "Arecaceae" in tags.get("taxon", "")
            tree_rows.append((pts, is_palm))
        elif "highway" in tags:
            hw = tags["highway"]
            rname = tags.get("name", f"Road_{wid}")
            road_ways_xy[wid] = pts

            if hw == "trunk":
                create_road_mesh(f"{rname}_Curb_{wid}", pts, 13.5, 0.014, mat_sidewalk, col_roads)
                create_road_mesh(f"{rname}_{wid}", pts, 11.0, 0.024, mat_trunk_road, col_roads)
                create_road_mesh(f"{rname}_Line_{wid}", pts, 0.22, 0.032, mat_road_stripe, col_roads)
                road_segments.append((pts, 7.5))
            elif hw in ("tertiary", "residential", "unclassified"):
                create_road_mesh(f"{rname}_Sidewalk_{wid}", pts, 8.2, 0.016, mat_sidewalk, col_roads)
                create_road_mesh(f"{rname}_{wid}", pts, 6.0, 0.028, mat_main_road, col_roads)
                if wid in ("340610936", "378235406"):
                    create_road_mesh(f"{rname}_Line_{wid}", pts, 0.16, 0.035, mat_road_stripe, col_roads)
                    sarasavi_lamp_pts.append(pts)
                road_segments.append((pts, 5.2))
            elif hw in ("service", "living_street"):
                create_road_mesh(f"{rname}_{wid}", pts, 4.4, 0.025, mat_service_road, col_roads)
                road_segments.append((pts, 3.5))
                if wid == "486504899":
                    sarasavi_lamp_pts.append(pts)
            else:
                create_road_mesh(f"{rname}_{wid}", pts, 2.2, 0.032, mat_footpath, col_roads)
                road_segments.append((pts, 2.2))
        elif "building" in tags:
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            bbox = (min(xs), min(ys), max(xs), max(ys))
            # Skip OSM buildings that overlap with the exact repo Faculty buildings
            if any(bboxes_overlap(bbox, fb, pad=-1.5) for fb in faculty_bboxes):
                continue
            bname = tags.get("name", f"Building_{wid}")
            try:
                levels = float(tags.get("building:levels", "2"))
            except ValueError:
                levels = 2.0
            height = max(3.4, levels * 3.2)
            all_building_bboxes.append(bbox)
            create_building_from_rings(f"{bname}_{wid}", [pts], height, mat_campus_wall, mat_campus_roof, col_surround)
            if "name" in tags and tags["name"] not in ("Medical Center", "Milk Bar", "Dharmaloka Hall", "Main IT Center"):
                cx, cy = sum(xs) / len(xs), sum(ys) / len(ys)
                add_3d_label(tags["name"], (cx, cy, height + 3.0), 2.4, mat_label, col_labels)

    # 4. Place exact Thal Weta Palm Trees from University-3D-Map + OSM tree rows + campus trees
    tree_mesh = create_tree_prototype(False, mat_trunk, mat_leaf)
    palm_mesh = create_tree_prototype(True, mat_trunk, mat_palm_leaf)

    tree_idx = 0
    for lon, lat in faculty_data["palm_coords"]:
        px, py = latlon_to_xy(lat, lon)
        p_obj = bpy.data.objects.new(f"ThalWeta_Palm_{tree_idx}", palm_mesh)
        p_obj.location = (px, py, 0.0)
        p_obj.scale = (0.95, 0.95, 0.95 + (tree_idx % 3) * 0.07)
        link_obj(p_obj, col_nature)
        tree_idx += 1

    def is_clear_of_obstacles(px, py):
        for b in all_building_bboxes:
            if point_in_bbox(px, py, b, pad=3.5):
                return False
        for rpts, rw in road_segments:
            for k in range(len(rpts) - 1):
                if point_to_segment_dist(px, py, rpts[k][0], rpts[k][1], rpts[k + 1][0], rpts[k + 1][1]) < rw:
                    return False
        return True

    for pts, is_palm in tree_rows:
        mesh_to_use = palm_mesh if is_palm else tree_mesh
        for i in range(len(pts) - 1):
            x1, y1 = pts[i]
            x2, y2 = pts[i + 1]
            dist = math.hypot(x2 - x1, y2 - y1)
            steps = max(2, int(dist / 8.0))
            for s in range(steps + 1):
                t = s / steps
                tx, ty = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
                t_obj = bpy.data.objects.new(f"TreeRow_{tree_idx}", mesh_to_use)
                t_obj.location = (tx, ty, 0.0)
                link_obj(t_obj, col_nature)
                tree_idx += 1

    pg_x, pg_y = latlon_to_xy(6.97305, 79.91595)
    rng = random.Random(42)
    for _ in range(160):
        rx = rng.uniform(-240.0, 200.0)
        ry = rng.uniform(-210.0, 280.0)
        if math.hypot(rx - pg_x, ry - pg_y) < 58.0:
            continue
        if is_clear_of_obstacles(rx, ry):
            m = palm_mesh if rng.random() < 0.22 else tree_mesh
            t_obj = bpy.data.objects.new(f"CampusTree_{tree_idx}", m)
            t_obj.location = (rx, ry, 0.0)
            sc = rng.uniform(0.8, 1.3)
            t_obj.scale = (sc, sc, sc * rng.uniform(0.9, 1.15))
            t_obj.rotation_euler = (0.0, 0.0, rng.uniform(0.0, math.tau))
            link_obj(t_obj, col_nature)
            tree_idx += 1

    # 5. Streetlamps along Sarasavi Mawatha
    lamp_mesh = create_lamp_prototype(mat_pole, mat_glow)
    lamp_idx = 0
    cam_sx, cam_sy = latlon_to_xy(6.9741711, 79.9161741)
    for pts in sarasavi_lamp_pts:
        accum = 0.0
        for i in range(len(pts) - 1):
            x1, y1 = pts[i]
            x2, y2 = pts[i + 1]
            seg = math.hypot(x2 - x1, y2 - y1)
            if seg < 0.5:
                continue
            nx, ny = -((y2 - y1) / seg), (x2 - x1) / seg
            accum += seg
            if accum >= 32.0:
                accum = 0.0
                lx, ly = x2 + nx * 4.1, y2 + ny * 4.1
                if math.hypot(lx - cam_sx, ly - cam_sy) < 8.0 or not is_clear_of_obstacles(lx, ly):
                    continue
                l_obj = bpy.data.objects.new(f"StreetLamp_{lamp_idx}", lamp_mesh)
                l_obj.location = (lx, ly, 0.0)
                link_obj(l_obj, col_nature)
                lamp_idx += 1

    # Lighting, Cameras, Viewport
    setup_world_and_lighting()
    walk_cam, aerial_cam = build_walkthrough_cameras(road_ways_xy, col_cams)

    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720

    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                for space in area.spaces:
                    if space.type == "VIEW_3D":
                        space.region_3d.view_perspective = "CAMERA"
                        space.clip_end = 2000.0
                        space.shading.type = "MATERIAL"

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"Saved Blender file: {BLEND_OUT}")

    try:
        bpy.ops.export_scene.gltf(filepath=GLB_OUT, export_format="GLB")
        print(f"Exported GLB: {GLB_OUT}")
    except Exception as exc:
        print(f"GLB export skipped: {exc}")

    scene.camera = walk_cam
    scene.render.filepath = PREVIEW_STREET
    bpy.ops.render.render(write_still=True)

    scene.camera = aerial_cam
    scene.render.filepath = PREVIEW_AERIAL
    bpy.ops.render.render(write_still=True)

    scene.camera = walk_cam
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print("Done!")


if __name__ == "__main__":
    main()
