"""Add batched, distance-limited geometry without changing campus shell meshes.

Run with Blender --background --python this_file.py. Reapplying replaces only
this pass's collection. Windows follow the existing facade atlas coordinates;
these details are illustrative rather than measured architectural reconstruction.
"""
import bpy, bmesh, math, json, hashlib, os
from pathlib import Path
from mathutils import Vector
from collections import defaultdict, Counter

ROOT=Path(__file__).resolve().parent
COLLECTION='09_Mobile_near_geometry'
BUDGET=32000
UP=Vector((0,0,1))
CUBE_FACES=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]

def fingerprint(ob):
    return hashlib.sha256(repr(([(tuple(v.co)) for v in ob.data.vertices],[tuple(p.vertices) for p in ob.data.polygons],tuple(tuple(row) for row in ob.matrix_world))).encode()).hexdigest()

def counts(scene):
    meshes=[ob for ob in scene.objects if ob.type=='MESH']
    return {'triangles':sum(sum(len(p.vertices)-2 for p in ob.data.polygons) for ob in meshes),'mesh_objects':len(meshes),'material_slots':sum(len(ob.data.materials) for ob in meshes)}

def apply_scene(root=ROOT,footprints=None):
    root=Path(root);scene=bpy.context.scene
    old=bpy.data.collections.get(COLLECTION)
    if old:
        for ob in list(old.objects):bpy.data.objects.remove(ob,do_unlink=True)
        bpy.data.collections.remove(old)
    baseline={ob.name:fingerprint(ob) for ob in scene.objects if ob.type=='MESH'}
    before=counts(scene)
    col=bpy.data.collections.new(COLLECTION);scene.collection.children.link(col)
    white=bpy.data.materials.get('Reference • warm white concrete') or bpy.data.materials.get('Warm limestone / coping')
    metal=bpy.data.materials.get('Painted charcoal metal')
    timber=bpy.data.materials.get('Warm timber')
    assert white and metal and timber,'Missing source materials'
    buckets={};added=0;features=Counter();per_building=Counter();examples={}

    def geometry(building,material,verts,faces):
        nonlocal added
        cost=sum(len(face)-2 for face in faces)
        if added+cost>BUDGET:return False
        key=(building,material.name)
        if key not in buckets:buckets[key]={'verts':[],'faces':[],'material':material}
        bucket=buckets[key];offset=len(bucket['verts']);bucket['verts'].extend([tuple(v) for v in verts]);bucket['faces'].extend([tuple(offset+i for i in face) for face in faces]);added+=cost
        return True

    def box(building,material,center,size,u=Vector((1,0,0)),n=Vector((0,1,0))):
        u=u.normalized();n=n.normalized()
        if u.cross(n).dot(UP)<0:u=-u
        center=Vector(center);x,y,z=size
        verts=[center+u*a*x/2+n*b*y/2+UP*c*z/2 for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
        return geometry(building,material,verts,CUBE_FACES)

    def cylinder(building,material,center,radius,height,sides=8):
        center=Vector(center)
        verts=[center+Vector((math.cos(i*2*math.pi/sides)*radius,math.sin(i*2*math.pi/sides)*radius,z*height/2)) for z in [-1,1] for i in range(sides)]
        faces=[tuple(reversed(range(sides))),tuple(range(sides,sides*2))]+[(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
        return geometry(building,material,verts,faces)

    # Atlas window/door rectangles in the original 512px tile artwork.
    # Kind d keeps the original door artwork and adds frames/handles/thresholds.
    reference={1:[('d',(158,224,354,505))],2:[('w',(54,127,201,254)),('d',(291,168,430,491))],3:[('w',(146,137,371,285))],4:[('w',(45,155,467,477))],6:[('w',(92,162,201,327)),('w',(311,162,420,327))],7:[('w',(135,173,376,325))]}
    additional={0:[('d',(55,132,457,498))],1:[('w',(x,114,x+65,357)) for x in [79,223,367]],2:[('w',(69,110,207,362)),('w',(305,110,443,362))],4:[('w',(153,61,359,420))],5:[('w',(42,23,470,487))],6:[('d',(73,275,439,505)),('w',(74,43,438,188))]}
    generic={0:[('w',(66,113,446,378))],1:[('w',(66,113,446,378))],3:[('d',(66,82,446,505))]}
    report_path=root/'scene_report.json'
    report=json.loads(report_path.read_text()) if report_path.exists() else {}
    rings=footprints or report.get('current_footprints',report.get('original_footprints',{}))
    def inside(point,ring):
        hit=False;x,y=point.x,point.y
        for a,b in zip(ring,ring[1:]+ring[:1]):
            if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:hit=not hit
        return hit
    candidates=defaultdict(list)
    sources=[ob for ob in scene.objects if ob.type=='MESH' and ob.name.startswith('Repo_')]
    projection=bpy.data.objects.get('Auditorium • entry projection')
    if projection:sources.append(projection)
    for ob in sources:
        layer=ob.data.uv_layers.active
        if not layer:continue
        building=ob.name if ob.name.startswith('Repo_') else 'Repo_auditorium'
        for polygon in ob.data.polygons:
            if len(polygon.vertices)!=4 or abs(polygon.normal.z)>.15:continue
            material=ob.data.materials[polygon.material_index]
            images=[node.image.name for node in material.node_tree.nodes if node.type=='TEX_IMAGE' and node.image] if material and material.use_nodes else []
            if 'reference_building_facades.jpg' in images:cols,rows,rects=4,2,reference
            elif 'additional_building_facades.jpg' in images:cols,rows,rects=4,2,additional
            elif 'campus_facade_atlas.jpg' in images:cols,rows,rects=2,2,generic
            else:continue
            uv=[layer.data[i].uv.copy() for i in polygon.loop_indices]
            tile=min(cols-1,int(sum(v.x for v in uv)/4*cols))+cols*min(rows-1,max(0,int((1-sum(v.y for v in uv)/4)*rows)))
            if tile not in rects:continue
            points=[ob.matrix_world@ob.data.vertices[i].co for i in polygon.vertices]
            du1,dv1=uv[1]-uv[0];du2,dv2=uv[2]-uv[0];det=du1*dv2-du2*dv1
            if abs(det)<1e-9:continue
            delta1=points[1]-points[0];delta2=points[2]-points[0]
            basis_u=(delta1*dv2-delta2*dv1)/det;basis_v=(delta2*du1-delta1*du2)/det
            normal=(ob.matrix_world.to_3x3().inverted().transposed()@polygon.normal).normalized()
            center_face=sum(points,Vector())/4
            ring=rings.get(building)
            if ring and inside(center_face+normal*.2,ring):normal=-normal
            def point(x,y):
                u=(tile%cols+x/512)/cols;v=1-(tile//cols+y/512)/rows
                return points[0]+basis_u*(u-uv[0].x)+basis_v*(v-uv[0].y)
            for kind,(x0,y0,x1,y1) in rects[tile]:
                a=point(x0,y1);b=point(x1,y1);c=point(x0,y0);center=(a+b+c+(b+c-a))/4
                width=(b-a).length;height=(c-a).length
                if width<.24 or height<.3 or width>8 or height>4.5:continue
                candidates[building].append({'center':center,'width':width,'height':height,'u':(b-a).normalized(),'normal':normal,'kind':kind})

    # Round-robin gives every building close-up detail before large blocks use
    # the remaining budget. Ground/lower floors are prioritized.
    for building,items in candidates.items():items.sort(key=lambda item:(max(0,int((item['center'].z-.18)/3.1)),abs(item['center'].x-25)+abs(item['center'].y)*.15))
    while any(candidates.values()):
        progressed=False
        for building in sorted(candidates):
            if not candidates[building]:continue
            item=candidates[building].pop(0);p=item['center'];u=item['u'];n=item['normal'];w=item['width'];h=item['height'];door=item['kind']=='d'
            mullion=p.z<6.8 and w>.75
            cost=48+12+(12 if mullion else 0)+(24 if door else 0)
            if added+cost>28000:continue
            progressed=True
            # Four extruded jamb/lintel pieces create real reveal depth around
            # the existing textured pane, without changing the original shell.
            trim=min(.065,w*.10,h*.08);depth=.15 if door else .115
            frame=metal if building in ['Repo_A11','Repo_ict-center','Repo_new-it-center','Repo_A8'] else white
            for sign in [-1,1]:
                box(building,frame,p+u*sign*(w/2)+n*.065,(trim,depth,h+trim),u,n)
                box(building,frame,p+UP*sign*(h/2)+n*.065,(w+trim,depth,trim),u,n)
            box(building,white,p-UP*(h/2+.045)+n*.11,(w+.16,.26,.07),u,n)
            if mullion:box(building,frame,p+n*.082,(.035,.075,h),u,n)
            if door:
                for sign in [-1,1]:box(building,metal,p+u*sign*min(.13,w*.15)+n*.18-UP*.05,(.035,.06,.28),u,n)
            features['door_surrounds' if door else 'window_surrounds']+=1;per_building[building]+=1
            if building not in examples and p.z<4:examples[building]={'center':p.copy(),'normal':n.copy(),'u':u.copy()}
        if not progressed:break

    # Follow actual roof-cap boundary edges, including different wing heights.
    # A single building-wide height would leave gutters floating above low wings.
    for ob in sources:
        building=ob.name
        if not building.startswith('Repo_') or building=='Repo_pavilion':continue
        edges={};uses=Counter()
        for polygon in ob.data.polygons:
            if polygon.normal.z<.7:continue
            points=[ob.matrix_world@ob.data.vertices[i].co for i in polygon.vertices]
            for a,b in zip(points,points[1:]+points[:1]):
                key=tuple(sorted([tuple(round(v,4) for v in a),tuple(round(v,4) for v in b)]));uses[key]+=1;edges[key]=(a,b)
        for key,(a,b) in edges.items():
            if uses[key]!=1 or added+12>BUDGET:continue
            d=b-a
            if d.length<1 or abs(d.z)>.05:continue
            u=d.normalized();n=Vector((u.y,-u.x,0))
            box(building,metal,(a+b)/2+UP*.06,(d.length,.075,.06),u,n);features['roof_lip_segments']+=1
    # Armrests and compact polygonal waste bins next to existing benches.
    furniture=bpy.data.collections.get('04_Campus_furniture')
    bench_centers=[]
    if furniture:
        for ob in furniture.objects:
            if ob.type!='MESH' or timber not in list(ob.data.materials):continue
            adjacency=[[] for _ in ob.data.vertices]
            for edge in ob.data.edges:
                a,b=edge.vertices;adjacency[a].append(b);adjacency[b].append(a)
            unseen=set(range(len(adjacency)))
            while unseen:
                seed=unseen.pop();group=[seed];queue=[seed]
                while queue:
                    for v in adjacency[queue.pop()]:
                        if v in unseen:unseen.remove(v);group.append(v);queue.append(v)
                points=[ob.matrix_world@ob.data.vertices[i].co for i in group]
                lo=Vector(tuple(min(v[i] for v in points) for i in range(3)));hi=Vector(tuple(max(v[i] for v in points) for i in range(3)));size=hi-lo
                if 1.9<size.x<2.3 and size.y<.15 and .45<size.z<.65:bench_centers.append((lo+hi)/2)
    for i,p in enumerate(bench_centers):
        if added+240>BUDGET:break
        key='furniture_'+str(i)
        for sign in [-1,1]:
            box(key,metal,(p.x+sign*.96,p.y-.30,.72),(.065,.58,.065))
            box(key,metal,(p.x+sign*.96,p.y-.51,.61),(.065,.065,.23))
        center=Vector((p.x+1.6,p.y-.3,.47));cylinder(key,metal,center,.21,.8,10);cylinder(key,white,center+UP*.43,.24,.08,10)
        box(key,metal,center+UP*.475,(.22,.09,.016));features['bench_armrest_sets']+=1;features['waste_bins']+=1

    for (building,_),bucket in buckets.items():
        mesh=bpy.data.meshes.new('Near detail mesh');mesh.from_pydata(bucket['verts'],[],bucket['faces']);mesh.update();mesh.materials.append(bucket['material'])
        # Explicit normals and UVs make the extra geometry portable to glTF.
        bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
        uv=mesh.uv_layers.new(name='UVMap')
        for polygon in mesh.polygons:
            for li in polygon.loop_indices:
                vertex=mesh.vertices[mesh.loops[li].vertex_index].co;uv.data[li].uv=(vertex.x/4,vertex.z/4)
        ob=bpy.data.objects.new('NearDetail__'+building+'__'+bucket['material'].name,mesh);col.objects.link(ob)
        ob['mobile_detail']=True;ob['detail_distance_m']=45.0;ob['detail_building']=building
    assert all(fingerprint(bpy.data.objects[name])==digest for name,digest in baseline.items()),'Original mesh changed'
    after=counts(scene)
    info={'version':1,'added_triangles':after['triangles']-before['triangles'],'baseline_triangles':before['triangles'],'total_triangles':after['triangles'],'triangle_budget':BUDGET,'added_meshes':len(col.objects),'lod_distance_m':45,'features':dict(features),'building_feature_counts':dict(per_building),'original_meshes_preserved':True,'texture_images_added':0,'architectural_fidelity':'Illustrative detail aligned to existing atlas openings; not surveyed','phone_fps_tested':False}
    assert info['added_triangles']<=BUDGET
    # Select useful eye-level closeups for the exported preview images.
    view=bpy.data.collections.get('05_Preview_cameras_and_lights')
    for name,building in [('Preview_Geometry_B1','Repo_campus-block'),('Preview_Geometry_A4','Repo_A4')]:
        item=examples.get(building)
        if not item:continue
        camera=bpy.data.objects.get(name)
        if camera is None:camera=bpy.data.objects.new(name,bpy.data.cameras.new(name));view.objects.link(camera)
        target=item['center'];camera.location=target+item['normal']*4+item['u']*.5+UP*.35;camera.rotation_euler=(target-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.lens=32
    # This established A4 view stays clear of the curved entrance projection.
    a4=bpy.data.objects.get('Preview_Geometry_A4')
    if a4:
        a4.location=(70,-83,4);a4.rotation_euler=(Vector((46,-119,4))-a4.location).to_track_quat('-Z','Y').to_euler();a4.data.lens=46
    if bench_centers:
        p=bench_centers[0];camera=bpy.data.objects.get('Preview_Geometry_Furniture')
        if camera is None:camera=bpy.data.objects.new('Preview_Geometry_Furniture',bpy.data.cameras.new('Preview_Geometry_Furniture'));view.objects.link(camera)
        camera.location=p+Vector((3,-4,1.1));camera.rotation_euler=(p+Vector((.4,-.15,-.35))-camera.location).to_track_quat('-Z','Y').to_euler();camera.data.lens=36
    return info

if __name__=='__main__':
    bpy.ops.wm.open_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'))
    info=apply_scene(ROOT);scene=bpy.context.scene
    bpy.context.preferences.filepaths.save_version=0
    scene['geometry_detail_note']=info['architectural_fidelity']
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'kelaniya_science_mobile.blend'))
    bpy.ops.object.select_all(action='DESELECT')
    for ob in scene.objects:ob.select_set(ob.type=='MESH')
    bpy.ops.export_scene.gltf(filepath=str(ROOT/'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True,export_yup=True,export_texcoords=True,export_normals=True)
    report=json.loads((ROOT/'scene_report.json').read_text());report.update(counts(scene));report['glb_bytes']=(ROOT/'kelaniya_science_mobile.glb').stat().st_size;report['geometry_details']=info
    (ROOT/'scene_report.json').write_text(json.dumps(report,indent=2)+'\n');(ROOT/'geometry_detail_validation.json').write_text(json.dumps(info,indent=2)+'\n')
    print('GEOMETRY_DETAIL_REPORT',json.dumps(info),flush=True)
    scene.render.engine='CYCLES';scene.cycles.samples=12;scene.cycles.use_denoising=True;scene.render.resolution_x=1100;scene.render.resolution_y=800;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=90
    for camera,filename in [('Preview_Geometry_B1','preview_geometry_b1.jpg'),('Preview_Geometry_A4','preview_geometry_a4.jpg'),('Preview_Geometry_Furniture','preview_geometry_furniture.jpg')]:
        if bpy.data.objects.get(camera):scene.camera=bpy.data.objects[camera];scene.render.filepath=str(ROOT/filename);bpy.ops.render.render(write_still=True)
    print('GEOMETRY_PASS_COMPLETE',flush=True);os._exit(0)
