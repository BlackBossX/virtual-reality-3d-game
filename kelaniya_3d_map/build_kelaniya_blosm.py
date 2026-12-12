"""Build a walkable 3D city & campus map of Faculty of Science, University of Kelaniya
using the Blosm add-on (SRTM terrain + satellite imagery overlay + OpenStreetMap city)
combined with the exact Faculty buildings, courtyard, palms, and labels from
Dulan-Vishwajith/University-3D-Map.
"""

import json
import math
import os
import sys
import xml.etree.ElementTree as ET

import addon_utils
import bpy
import bmesh
from mathutils import Matrix, Vector, geometry

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SCRATCH_DIR = os.environ.get("KELANIYA_SCRATCH_DIR", BASE_DIR)
OUT_DIR = os.environ.get("KELANIYA_OUT_DIR", BASE_DIR)

BASE_TERRAIN_BLEND = os.path.join(SCRATCH_DIR, "blosm_terrain_overlay.blend")
OSM_CITY_XML = os.path.join(SCRATCH_DIR, "kelaniya_city_osm.xml")
FACULTY_JSON_PATH = os.environ.get("KELANIYA_FACULTY_JSON", os.path.join(BASE_DIR, "faculty_map_data.json"))
BLOSM_DATA_DIR = os.path.join(SCRATCH_DIR, "blosm_data")
BLOSM_REPO_DIR = os.path.join(SCRATCH_DIR, "blosm_repo")

BLEND_OUT = os.path.join(OUT_DIR, "kelaniya_science_blosm_3d_map.blend")
GLB_OUT = os.path.join(OUT_DIR, "kelaniya_science_blosm_3d_map.glb")
PREVIEW_AERIAL = os.path.join(OUT_DIR, "preview_blosm_aerial.png")
PREVIEW_STREET = os.path.join(OUT_DIR, "preview_blosm_street.png")

if BLOSM_REPO_DIR not in sys.path and os.path.isdir(BLOSM_REPO_DIR):
    sys.path.insert(0, os.path.dirname(BLOSM_REPO_DIR))


def hex_to_rgba(hex_str: str, alpha: float = 1.0) -> tuple[float, float, float, float]:
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))

    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (s2l(r), s2l(g), s2l(b), alpha)


def get_or_create_collection(name: str, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col


def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)


def make_material(name: str, color: tuple, roughness: float = 0.72, metallic: float = 0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        if "Base Color" in bsdf.inputs:
            bsdf.inputs["Base Color"].default_value = color
        if "Roughness" in bsdf.inputs:
            bsdf.inputs["Roughness"].default_value = roughness
        if "Metallic" in bsdf.inputs:
            bsdf.inputs["Metallic"].default_value = metallic
    return mat


def make_windowed_building_material(name: str, wall_col: tuple):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    trim_col = (
        max(0.04, wall_col[0] * 0.34),
        max(0.06, wall_col[1] * 0.40),
        max(0.10, wall_col[2] * 0.52),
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
    math_mod.inputs[1].default_value = 3.1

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
    if len(pts) < 3:
        return []
    if math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 0.05:
        pts = pts[:-1]
    cleaned = []
    for p in pts:
        if not cleaned or math.hypot(p[0] - cleaned[-1][0], p[1] - cleaned[-1][1]) > 0.05:
            cleaned.append(p)
    return cleaned if len(cleaned) >= 3 else []


def make_terrain_sampler(terrain_obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = terrain_obj.evaluated_get(depsgraph)
    mw = terrain_obj.matrix_world
    inv_mw = mw.inverted()
    dir_local = (inv_mw.to_3x3() @ Vector((0.0, 0.0, -1.0))).normalized()

    def sample_z(x: float, y: float, default_z: float = 18.0) -> float:
        orig_local = inv_mw @ Vector((x, y, 500.0))
        hit, loc, _, _ = eval_obj.ray_cast(orig_local, dir_local)
        if hit:
            return (mw @ loc).z
        return default_z

    return sample_z


def create_building_on_terrain(
    name: str,
    rings_xy: list[list[tuple[float, float]]],
    height: float,
    sample_z,
    wall_mat,
    roof_mat,
    col,
):
    cleaned_rings = [clean_ring_pts(r) for r in rings_xy]
    cleaned_rings = [r for r in cleaned_rings if r]
    if not cleaned_rings:
        return None

    tess_input = [[Vector((x, y, 0.0)) for x, y in r] for r in cleaned_rings]
    tris = geometry.tessellate_polygon(tess_input)
    if not tris:
        return None

    flat_pts = []
    ring_offsets = []
    for r in cleaned_rings:
        ring_offsets.append((len(flat_pts), len(r)))
        flat_pts.extend(r)

    zs = [sample_z(x, y) for x, y in flat_pts]
    z_base = min(zs) - 0.6
    z_top = max(zs) + height

    bm = bmesh.new()
    bot_verts = [bm.verts.new((x, y, z_base)) for x, y in flat_pts]
    top_verts = [bm.verts.new((x, y, z_top)) for x, y in flat_pts]

    roof_faces = set()
    for i0, i1, i2 in tris:
        try:
            f = bm.faces.new((top_verts[i0], top_verts[i1], top_verts[i2]))
            if f.normal.z < 0:
                f.normal_flip()
            roof_faces.add(f)
        except ValueError:
            pass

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


def world_bbox_2d(obj):
    mw = obj.matrix_world
    xs, ys = [], []
    for corner in obj.bound_box:
        wc = mw @ Vector(corner)
        xs.append(wc.x)
        ys.append(wc.y)
    return (min(xs), min(ys), max(xs), max(ys))


def bboxes_overlap(a, b, pad=0.0):
    return not (a[2] + pad < b[0] or a[0] - pad > b[2] or a[3] + pad < b[1] or a[1] - pad > b[3])


def add_3d_label(text: str, pos: tuple[float, float, float], size: float, mat, col):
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


def create_palm_prototype(trunk_mat, leaf_mat):
    bm = bmesh.new()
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
    for f in bm.faces:
        f.material_index = 0 if f in trunk_faces else 1
        f.smooth = True
    mesh = bpy.data.meshes.new("PalmTreeMesh")
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(trunk_mat)
    mesh.materials.append(leaf_mat)
    return mesh


def convert_blosm_roads_to_walkable_meshes(scene):
    """Apply shrinkwrap & bevel on Blosm road curves so they are solid meshes for Walk Nav & GLB."""
    bpy.ops.object.select_all(action="DESELECT")
    road_cols = [c for c in bpy.data.collections if "_roads_" in c.name or "_paths_" in c.name]
    curves_to_convert = []
    for c in road_cols:
        for obj in list(c.objects):
            if obj.type == "CURVE":
                curves_to_convert.append(obj)

    for obj in curves_to_convert:
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        for mod in list(obj.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception:
                pass
        obj.select_set(False)

    if curves_to_convert:
        bpy.ops.object.select_all(action="DESELECT")
        for obj in curves_to_convert:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = curves_to_convert[0]
        bpy.ops.object.convert(target="MESH")
        bpy.ops.object.select_all(action="DESELECT")

    # Tune Blosm road material colors & raise slightly above terrain to prevent z-fighting
    road_styles = {
        "roads_trunk": (0.045, 0.045, 0.052, 1.0),
        "roads_tertiary": (0.065, 0.065, 0.072, 1.0),
        "roads_residential": (0.075, 0.075, 0.085, 1.0),
        "roads_unclassified": (0.09, 0.09, 0.10, 1.0),
        "roads_service": (0.13, 0.13, 0.14, 1.0),
        "paths_footway": (0.36, 0.22, 0.15, 1.0),
    }
    for mname, col in road_styles.items():
        mat = bpy.data.materials.get(mname)
        if mat and mat.use_nodes:
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            if bsdf and "Base Color" in bsdf.inputs:
                bsdf.inputs["Base Color"].default_value = col
            if bsdf and "Roughness" in bsdf.inputs:
                bsdf.inputs["Roughness"].default_value = 0.80

    # Style Blosm's surrounding city buildings cleanly
    wall_mat = bpy.data.materials.get("wall")
    if wall_mat and wall_mat.use_nodes:
        bsdf = wall_mat.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Base Color" in bsdf.inputs:
            bsdf.inputs["Base Color"].default_value = (0.58, 0.56, 0.53, 1.0)
    roof_mat = bpy.data.materials.get("roof")
    if roof_mat and roof_mat.use_nodes:
        bsdf = roof_mat.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Base Color" in bsdf.inputs:
            bsdf.inputs["Base Color"].default_value = (0.34, 0.30, 0.28, 1.0)


def setup_world_and_lighting():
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
        sky.sun_elevation = math.radians(46)
    if hasattr(sky, "sun_rotation"):
        sky.sun_rotation = math.radians(125)
    bg.inputs["Strength"].default_value = 0.035

    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    sun_data = bpy.data.lights.new("TropicalSun", type="SUN")
    sun_data.energy = 2.4
    sun_data.angle = math.radians(1.5)
    sun_obj = bpy.data.objects.new("TropicalSun", sun_data)
    sun_obj.rotation_euler = (math.radians(42), math.radians(12), math.radians(-135))
    scene.collection.objects.link(sun_obj)

    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = -0.3


def main():
    # 1. Load Blosm Terrain + Satellite Overlay base file
    bpy.ops.wm.open_mainfile(filepath=BASE_TERRAIN_BLEND)
    scene = bpy.context.scene

    # Clean default startup objects
    for name in ("Cube", "Camera", "Light"):
        obj = bpy.data.objects.get(name)
        if obj:
            bpy.data.objects.remove(obj, do_unlink=True)

    # 2. Enable Blosm and run Blosm OSM city import on Terrain
    addon_utils.enable("blosm", default_set=True, persistent=False)
    prefs = bpy.context.preferences.addons["blosm"].preferences
    prefs.dataDir = BLOSM_DATA_DIR

    b = scene.blosm
    b.commandLineMode = True
    b.progressiveImport = False
    b.dataType = "osm"
    b.osmSource = "file"
    b.osmFilepath = OSM_CITY_XML
    b.terrainObject = "Terrain"
    b.singleObject = False
    b.mode = "3Dsimple"
    b.buildings = True
    b.highways = True
    b.water = True
    b.forests = True
    b.vegetation = False
    b.coordinatesAsFilter = True

    res = bpy.ops.blosm.import_data()
    print("Blosm OSM import result:", res)

    # Convert Blosm curve roads to walkable meshes & refine Blosm materials
    convert_blosm_roads_to_walkable_meshes(scene)

    # 3. Projection & Terrain height sampler matching Blosm origin
    from blosm.util.transverse_mercator import TransverseMercator
    proj = TransverseMercator(lat=scene["lat"], lon=scene["lon"])
    terrain = bpy.data.objects["Terrain"]
    sample_z = make_terrain_sampler(terrain)

    # 4. Load Faculty repo data & build exact Faculty buildings on Terrain
    with open(FACULTY_JSON_PATH, "r", encoding="utf-8") as f:
        faculty_data = json.load(f)

    col_faculty = get_or_create_collection("Faculty_of_Science_Repo")
    col_labels = get_or_create_collection("Faculty_Labels")
    col_palms = get_or_create_collection("Thal_Weta_Palms")

    faculty_bboxes = []
    for bldg in faculty_data["buildings"]:
        sid = bldg["sourceId"]
        height = float(bldg["height"])
        base_rgba = hex_to_rgba(bldg["color"])
        roof_rgba = (
            min(1.0, base_rgba[0] * 0.82),
            min(1.0, base_rgba[1] * 0.82),
            min(1.0, base_rgba[2] * 0.82),
            1.0,
        )
        w_mat = make_windowed_building_material(f"RepoFacade_{sid}", base_rgba)
        r_mat = make_material(f"RepoRoof_{sid}", roof_rgba, roughness=0.70)

        geom = bldg["geometry"]
        polygons = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
        for p_idx, poly_rings in enumerate(polygons):
            rings_xy = [[proj.fromGeographic(lat, lon)[:2] for lon, lat in ring] for ring in poly_rings]
            xs = [p[0] for r in rings_xy for p in r]
            ys = [p[1] for r in rings_xy for p in r]
            faculty_bboxes.append((min(xs), min(ys), max(xs), max(ys)))
            obj_name = f"Repo_{sid}" if len(polygons) == 1 else f"Repo_{sid}_wing_{p_idx}"
            create_building_on_terrain(obj_name, rings_xy, height, sample_z, w_mat, r_mat, col_faculty)

    # Remove overlapping Blosm OSM buildings inside Faculty core so there are no duplicates
    bldg_col = bpy.data.collections.get("kelaniya_city_osm.xml_buildings")
    removed = 0
    if bldg_col:
        for obj in list(bldg_col.objects):
            if obj.type == "MESH":
                ob_box = world_bbox_2d(obj)
                if any(bboxes_overlap(ob_box, fb, pad=-1.5) for fb in faculty_bboxes):
                    bpy.data.objects.remove(obj, do_unlink=True)
                    removed += 1
    print(f"Removed {removed} overlapping Blosm OSM buildings in Faculty core.")

    # 5. Add 24 Campus Landmark Labels at exact terrain-adjusted heights cleanly above roofs
    mat_label = make_material("LabelSign", (0.98, 0.95, 0.84, 1.0), roughness=0.35)
    if mat_label.use_nodes:
        bsdf = mat_label.node_tree.nodes.get("Principled BSDF")
        if bsdf and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = (0.98, 0.95, 0.84, 1.0)
            bsdf.inputs["Emission Strength"].default_value = 0.22
    label_z_offsets = {
        "New Building": 24.5,
        "A8 Building": 18.5,
        "Hilton Canteen": 16.5,
        "Faculty of Science": 14.5,
        "B1 Building": 13.0,
        "IT - Help Desk": 13.0,
        "A7 Building": 13.5,
        "A4 Building": 13.5,
        "Auditorium": 13.5,
        "Main Ground": 5.5,
        "Thal Weta": 11.5,
        "Milk Bar": 6.5,
        "A11-Washrooms": 7.5,
        "A10 Building": 7.5,
        "Base Canteen": 7.5,
        "Medical Center": 7.5,
    }
    for feat in faculty_data["campus_features"]:
        lon, lat = feat["geometry"]["coordinates"]
        name = feat["properties"]["name"]
        lx, ly = proj.fromGeographic(lat, lon)[:2]
        gz = sample_z(lx, ly)
        lz = gz + label_z_offsets.get(name, 11.5)
        size = 2.8 if name in ("Faculty of Science", "Dharmaloka Hall", "Library", "Main Ground") else 1.9
        add_3d_label(name, (lx, ly, lz), size, mat_label, col_labels)

    # 6. Place Thal Weta Palm Trees seated on Terrain
    mat_trunk = make_material("PalmTrunk", (0.20, 0.12, 0.07, 1.0), roughness=0.9)
    mat_palm_leaf = make_material("PalmCanopy", (0.08, 0.34, 0.08, 1.0), roughness=0.78)
    palm_mesh = create_palm_prototype(mat_trunk, mat_palm_leaf)
    for idx, (lon, lat) in enumerate(faculty_data["palm_coords"]):
        px, py = proj.fromGeographic(lat, lon)[:2]
        pz = sample_z(px, py)
        p_obj = bpy.data.objects.new(f"ThalWeta_Palm_{idx}", palm_mesh)
        p_obj.location = (px, py, pz)
        p_obj.scale = (0.95, 0.95, 0.95 + (idx % 3) * 0.07)
        link_obj(p_obj, col_palms)

    # 7. Distant Horizon Skirt (prevents black void past terrain edges in aerial views)
    mat_horizon = make_material("DistantGround", (0.055, 0.095, 0.045, 1.0), roughness=0.95)
    bpy.ops.mesh.primitive_plane_add(size=5000.0, location=(0.0, 0.0, -1.5))
    skirt = bpy.context.active_object
    skirt.name = "Distant_Horizon_Ground"
    skirt.data.materials.append(mat_horizon)

    # 8. Setup Lighting & Cameras (Walk_Camera, Tour_Follow_Camera, Aerial_Overview_Camera)
    setup_world_and_lighting()
    col_cams = get_or_create_collection("Walkthrough_Cameras")

    # Stand on Sarasavi Mawatha looking northwest along Thal Weta toward Faculty of Science & Dharmaloka Hall
    sx, sy = proj.fromGeographic(6.97332, 79.91634)[:2]
    tx, ty = proj.fromGeographic(6.97378, 79.91548)[:2]
    sz = sample_z(sx, sy)
    tz = sample_z(tx, ty)

    walk_data = bpy.data.cameras.new("Walk_Camera")
    walk_data.lens = 24.0
    walk_data.clip_start = 0.1
    walk_data.clip_end = 3500.0
    walk_cam = bpy.data.objects.new("Walk_Camera", walk_data)
    walk_cam.location = (sx, sy, sz + 1.75)
    walk_cam.rotation_euler = Vector((tx - sx, ty - sy, (tz - sz) + 2.5)).to_track_quat("-Z", "Y").to_euler()
    link_obj(walk_cam, col_cams)
    scene.camera = walk_cam

    # Parse OSM road path for guided Tour_Follow_Camera along Sarasavi Mawatha -> Science lane
    tree = ET.parse(OSM_CITY_XML)
    root = tree.getroot()
    osm_nodes = {n.attrib["id"]: (float(n.attrib["lat"]), float(n.attrib["lon"])) for n in root.findall("node")}
    way_pts = {}
    for w in root.findall("way"):
        if w.attrib["id"] in ("340610936", "378235406", "486504899"):
            way_pts[w.attrib["id"]] = [osm_nodes[nd.attrib["ref"]] for nd in w.findall("nd") if nd.attrib["ref"] in osm_nodes]

    tour_ll = []
    tour_ll.extend(way_pts.get("340610936", []))
    tour_ll.extend(way_pts.get("378235406", [])[:22])
    tour_ll.extend(way_pts.get("486504899", []))
    if len(tour_ll) >= 4:
        curve_data = bpy.data.curves.new("WalkthroughPath", type="CURVE")
        curve_data.dimensions = "3D"
        curve_data.path_duration = 600
        curve_data.use_path = True
        spline = curve_data.splines.new("POLY")
        spline.points.add(len(tour_ll) - 1)
        for idx, (lat, lon) in enumerate(tour_ll):
            px, py = proj.fromGeographic(lat, lon)[:2]
            pz = sample_z(px, py)
            spline.points[idx].co = (px, py, pz + 1.70, 1.0)
        path_obj = bpy.data.objects.new("WalkthroughPath", curve_data)
        link_obj(path_obj, col_cams)

        tour_data = bpy.data.cameras.new("Tour_Follow_Camera")
        tour_data.lens = 26.0
        tour_data.clip_start = 0.1
        tour_data.clip_end = 2500.0
        tour_cam = bpy.data.objects.new("Tour_Follow_Camera", tour_data)
        link_obj(tour_cam, col_cams)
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

    # Aerial Overview Camera showing the Blosm city + Faculty of Science
    ax, ay = proj.fromGeographic(6.9718, 79.9175)[:2]
    fx, fy = proj.fromGeographic(6.9739, 79.9154)[:2]
    az = sample_z(ax, ay) + 185.0
    fz = sample_z(fx, fy)
    aerial_data = bpy.data.cameras.new("Aerial_Overview_Camera")
    aerial_data.lens = 28.0
    aerial_data.clip_end = 4000.0
    aerial_cam = bpy.data.objects.new("Aerial_Overview_Camera", aerial_data)
    aerial_cam.location = (ax, ay, az)
    aerial_cam.rotation_euler = Vector((fx - ax, fy - ay, fz - az)).to_track_quat("-Z", "Y").to_euler()
    link_obj(aerial_cam, col_cams)

    # Viewport & Render settings
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720

    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                for space in area.spaces:
                    if space.type == "VIEW_3D":
                        space.region_3d.view_perspective = "CAMERA"
                        space.clip_end = 2500.0
                        space.shading.type = "MATERIAL"

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print("Saved Blosm + Faculty blend:", BLEND_OUT)

    try:
        bpy.ops.export_scene.gltf(filepath=GLB_OUT, export_format="GLB")
        print("Exported GLB:", GLB_OUT)
    except Exception as exc:
        print("GLB export warning:", exc)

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
