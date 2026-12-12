"""Add the photo-referenced lowered field and stone seating to the campus.

Six seating terraces: 0.45 m rise, 1.10 m tread. Side access: 18 smaller stairs.
Measurements are estimates from the supplied reference photographs.
"""
import bpy, math, os, json
from mathutils import Vector, geometry
from pathlib import Path

def inside(p,poly):
    x,y=p; hit=False
    for a,b in zip(poly,poly[1:]+poly[:1]):
        if (a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]:hit=not hit
    return hit

def apply_scene(root):
    root=Path(root); scene=bpy.context.scene
    if bpy.data.collections.get('06_Lowered_field_and_terraces'):
        raise RuntimeError('Terraces already applied; use the saved previous version or rebuild the base.')
    col=bpy.data.collections.new('06_Lowered_field_and_terraces'); scene.collection.children.link(col)
    def material(name,image):
        m=bpy.data.materials.new(name); m.use_nodes=True; m.diffuse_color=(.44,.45,.40,1)
        bs=m.node_tree.nodes.get('Principled BSDF'); bs.inputs['Roughness'].default_value=.94
        t=m.node_tree.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(str(root/'textures'/image),check_existing=True); t.image.pack()
        m.node_tree.links.new(t.outputs['Color'],bs.inputs['Base Color']); return m
    stone=material('Terraces • local rubble fieldstone','terrace_fieldstone.jpg')
    cement=material('Terraces • weathered concrete treads','terrace_concrete.jpg')
    grass=next(m for m in bpy.data.materials if m.name.startswith('Lawn'))
    metal=bpy.data.materials.get('Painted charcoal metal')
    white=bpy.data.materials.new('Access stair rail • pale painted steel'); white.diffuse_color=(.63,.65,.59,1); white.use_nodes=True
    white.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.63,.65,.59,1)
    white.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value=.65
    def mesh(name,verts,faces,mats,indices=None):
        me=bpy.data.meshes.new(name); me.from_pydata(verts,[],faces); me.update()
        ob=bpy.data.objects.new(name,me); col.objects.link(ob)
        for m in mats:me.materials.append(m)
        uv=me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            if indices:p.material_index=indices[p.index]
            coords=[me.vertices[i].co for i in p.vertices]
            origin=coords[0]; tangent=(coords[1]-origin).normalized()
            vertical=abs(p.normal.z)<.4
            for li in p.loop_indices:
                v=me.vertices[me.loops[li].vertex_index].co
                uv.data[li].uv=((v-origin).dot(tangent)/3.5,v.z/1.75) if vertical else (v.x/4,v.y/4)
        ob['collision']='Static field / seating surface; generate collider in runtime'
        return ob
    A=Vector((0,-15)); B=Vector((64,2)); axis=(B-A).normalized(); normal=Vector((axis.y,-axis.x)); span=(B-A).length
    width=6.6; drop=2.7; upper=-.02; lower=upper-drop
    c=A+normal*width; d=B+normal*width
    hole=[tuple(A),tuple(B),(79,-85),(39,-108),(26,-99),(20,-82),(15,-69),(7,-61)]
    field=[tuple(c),tuple(d),(74,-82),(39,-103),(30,-95),(25,-80),(20,-67),(11,-59)]
    # Constrained triangulation leaves a real hole in the former level ground.
    outer=[(-112,-180),(83,-180),(83,100),(-112,100)]
    coords=[Vector(p) for p in outer+hole]
    edges=[(i,(i+1)%4) for i in range(4)]+[(4+i,4+(i+1)%len(hole)) for i in range(len(hole))]
    outvs,oute,outfs,*_=geometry.delaunay_2d_cdt(coords,edges,[],0,1e-6)
    upper_faces=[]
    for f in outfs:
        center=sum((outvs[i] for i in f),Vector((0,0)))/len(f)
        if not inside(center,hole):upper_faces.append(f)
    ground=bpy.data.objects.get('Campus_ground')
    replacement=mesh('Campus_ground_with_field_cutout',[(v.x,v.y,upper) for v in outvs],upper_faces,[grass])
    if ground:bpy.data.objects.remove(ground,do_unlink=True)
    replacement['ground_level_m']=upper
    fieldvs,_,fieldfs,*_=geometry.delaunay_2d_cdt([Vector(p) for p in field],[(i,(i+1)%len(field)) for i in range(len(field))],[],0,1e-6)
    fieldfs=[f for f in fieldfs if inside(sum((fieldvs[i] for i in f),Vector((0,0)))/len(f),field)]
    surface=mesh('Main_ground_lowered_2_7m',[(v.x,v.y,lower) for v in fieldvs],fieldfs,[grass]); surface['ground_level_m']=lower
    # Grass banks at the other edges blend the playing field into campus level.
    bankv=[]; bankf=[]
    for i in range(1,len(hole)):
        j=(i+1)%len(hole); k=len(bankv)
        bankv.extend([(*hole[i],upper),(*hole[j],upper),(*field[j],lower),(*field[i],lower)])
        bankf.append((k,k+1,k+2,k+3))
    mesh('Grassed_side_banks',bankv,bankf,[grass])
    def point(u,v,z):
        p=A+axis*u+normal*v;return (p.x,p.y,z)
    def block(name,u0,u1,v0,v1,z0,z1,topmat=cement):
        v=[point(u0,v0,z0),point(u1,v0,z0),point(u1,v1,z0),point(u0,v1,z0),point(u0,v0,z1),point(u1,v0,z1),point(u1,v1,z1),point(u0,v1,z1)]
        return mesh(name,v,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],[stone,topmat],[0,1,0,0,0,0])
    stair_width=2.8
    # Narrow upper promenade remains at the palms' level.
    block('Upper_promenade',0,span,-1.6,0,upper-.18,upper+.015)
    for i in range(6):
        height=upper-(i+1)*.45
        step=block('Seating_terrace_%02d'%(i+1),stair_width,span,i*1.1,(i+1)*1.1,lower-.12,height)
        step['tread_depth_m']=1.1; step['rise_m']=.45
        # Pale worn lip and shallow groove emphasize each long stone-faced tier.
        block('Terrace_nosing_%02d'%(i+1),stair_width,span,(i+1)*1.1-.14,(i+1)*1.1+.035,height-.045,height+.018)
    # 18 ordinary steps run down the end of the broad seating tiers.
    for i in range(18):
        height=upper-(i+1)*.15
        block('Access_stair_%02d'%(i+1),0,stair_width,i*width/18,(i+1)*width/18,lower-.12,height)
    def tube(name,start,end,radius=.034):
        a=Vector(start); b=Vector(end); length=(b-a).length; verts=[]
        q=(b-a).to_track_quat('Z','Y')
        for z in [0,length]:
            verts.extend([a+q@Vector((radius*math.cos(i*math.tau/8),radius*math.sin(i*math.tau/8),z)) for i in range(8)])
        fs=[tuple(reversed(range(8))),tuple(range(8,16))]+[(i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8)]
        return mesh(name,verts,fs,[white])
    for u in [.13,stair_width-.13]:
        tube('Access_handrail',point(u,0,upper+.92),point(u,width,lower+.92))
        for i in range(7):
            v=width*i/6; z=upper-drop*i/6
            tube('Access_rail_post',point(u,v,z),point(u,v,z+.92))
    # Remove complete disconnected planting components from the newly open field.
    removed=0
    for ob in list(bpy.data.collections['03_Trees_and_planting'].objects):
        if ob.type!='MESH':continue
        me=ob.data; adjacency=[[] for v in me.vertices]
        for e in me.edges:
            a,b=e.vertices; adjacency[a].append(b); adjacency[b].append(a)
        unseen=set(range(len(me.vertices))); remove=set()
        while unseen:
            first=unseen.pop(); component={first}; queue=[first]
            while queue:
                a=queue.pop()
                for b in adjacency[a]:
                    if b in unseen:unseen.remove(b);component.add(b);queue.append(b)
            center=sum((ob.matrix_world@me.vertices[i].co for i in component),Vector())/len(component)
            if inside((center.x,center.y),hole):remove.update(component);removed+=1
        if remove:
            import bmesh
            bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[i] for i in remove],context='VERTS');bm.to_mesh(me);bm.free()
    # Consolidate terraces by material set, while retaining useful semantic names.
    groups={}
    for ob in list(col.objects):
        if ob.name.startswith(('Seating_terrace','Terrace_nosing','Access_stair','Access_rail','Access_hand')):
            groups.setdefault(tuple(m.name for m in ob.data.materials),[]).append(ob)
    for key,objects in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for ob in objects:ob.select_set(True)
        bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join()
        objects[0].name='Stone_seating_and_access_stairs' if len(key)>1 else 'Access_stair_handrails'
    # Recalculate new geometry normals without relying on winding assumptions.
    import bmesh
    for ob in col.objects:
        if ob.type!='MESH':continue
        bm=bmesh.new();bm.from_mesh(ob.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        if ob.name.startswith(('Campus_ground','Main_ground','Grassed_side')):
            for f in bm.faces:
                if f.normal.z<0:f.normal_flip()
        bm.to_mesh(ob.data);bm.free()
    def camera(name,loc,target,lens):
        ob=bpy.data.objects.get(name)
        if ob is None:
            ob=bpy.data.objects.new(name,bpy.data.cameras.new(name));bpy.data.collections['05_Preview_cameras_and_lights'].objects.link(ob)
        ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();ob.data.lens=lens;ob.data.clip_end=1500
        return ob
    camera('Preview_Field_Terraces',(-2,-36,1.7),(35,-6,-1.0),26)
    camera('Preview_Hall',(36,-58,lower+1.7),(-21,-61,3),23)
    scene['terrain_note']='Upper campus -0.02m; playing field -2.72m; six 0.45m-rise stone seating tiers and 18 side access stairs. Approximate photo-based dimensions.'
    scene['field_drop_m']=drop;scene['seating_terraces']=6;scene['access_stairs']=18
    return {'field_drop_m':drop,'terrace_count':6,'terrace_rise_m':.45,'terrace_tread_m':1.1,'terrace_length_m':round(span-stair_width,2),'access_stairs':18,'access_stair_rise_m':.15,'removed_planting_components':removed}

if __name__=='__main__':
    root=Path(__file__).resolve().parent
    bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
    info=apply_scene(root)
    scene=bpy.context.scene;scene.camera=bpy.data.objects['Preview_Aerial'];bpy.context.preferences.filepaths.save_version=0
    scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=92
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
    for ob in scene.objects:ob.select_set(ob.type=='MESH')
    bpy.ops.export_scene.gltf(filepath=str(root/'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True,export_yup=True)
    report=json.loads((root/'scene_report.json').read_text()); report['terraces']=info
    report['triangles']=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in scene.objects if o.type=='MESH')
    report['mesh_objects']=sum(o.type=='MESH' for o in scene.objects);report['glb_bytes']=(root/'kelaniya_science_mobile.glb').stat().st_size
    report['textures']=[{'name':i.name,'size':list(i.size)} for i in bpy.data.images if i.source=='FILE']
    (root/'scene_report.json').write_text(json.dumps(report,indent=2))
    print('TERRACE_REPORT',json.dumps(info),flush=True)
    for name,file in [('Preview_Field_Terraces','preview_field_terraces.jpg'),('Preview_Aerial','preview_aerial.jpg'),('Preview_Palm_walk','preview_palm_walk.jpg'),('Preview_Hall','preview_hall.jpg')]:
        scene.camera=bpy.data.objects[name];scene.render.filepath=str(root/file);bpy.ops.render.render(write_still=True)
    print('TERRACES_COMPLETE',flush=True)
    os._exit(0)
