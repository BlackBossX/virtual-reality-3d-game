"""Give the screenshot-identified western wing the ICT-centre design.

This short wing was included in the imported campus-block object. Split at its
existing junction, keep the large Thal Weta frontage B1, and share ICT materials.
"""
import bpy,bmesh,json,math,os
from pathlib import Path
from mathutils import Vector

def apply_scene(root,footprints=None):
    root=Path(root);s=bpy.context.scene
    if bpy.data.objects.get('Repo_new-it-center'):raise RuntimeError('New IT centre already separated')
    if footprints is None:footprints=json.loads((root/'scene_report.json').read_text())['original_footprints']
    ring=[Vector(p) for p in footprints['Repo_campus-block']]
    origin=Vector((-60.35145950317383,22.507089614868164,0))
    normal=Vector((33.34200668334961,7.261094093322754,0)).normalized()
    def clipped_poly(negative):
        result=[]
        for a,b in zip(ring,ring[1:]+ring[:1]):
            da=(Vector((a.x,a.y,0))-origin).dot(normal);db=(Vector((b.x,b.y,0))-origin).dot(normal)
            ia=da<=1e-5 if negative else da>=-1e-5;ib=db<=1e-5 if negative else db>=-1e-5
            if ia:result.append(a.copy())
            if ia!=ib:result.append(a.lerp(b,da/(da-db)))
        clean=[]
        for p in result:
            if not clean or (p-clean[-1]).length>1e-4:clean.append(p)
        if len(clean)>1 and (clean[0]-clean[-1]).length<1e-4:clean.pop()
        return clean
    wing_ring=clipped_poly(True);main_ring=clipped_poly(False)
    assert len(wing_ring)==4,wing_ring
    main=bpy.data.objects['Repo_campus-block'];source=bpy.data.objects['Repo_ict-center']
    col=bpy.data.collections.new('10_New_IT_centre_wing');s.collection.children.link(col)
    wing=bpy.data.objects.new('Repo_new-it-center',main.data.copy());wing.matrix_world=main.matrix_world.copy();col.objects.link(wing)
    def cut(ob,negative):
        bm=bmesh.new();bm.from_mesh(ob.data)
        inv=ob.matrix_world.inverted();co=inv@origin;no=ob.matrix_world.to_3x3().transposed()@normal
        bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),dist=1e-5,plane_co=co,plane_no=no,clear_outer=negative,clear_inner=not negative)
        bm.to_mesh(ob.data);bm.free();ob.data.update()
    cut(main,False);cut(wing,True)
    # Trim B1's red fascia/columns at the junction so no B1 trim remains on the IT wing.
    for ob in list(bpy.data.collections['09_B1_main_block_facade'].objects):
        if ob.type=='MESH':cut(ob,False)
    wing.data.materials.clear()
    for mat in list(source.data.materials)[:2]:wing.data.materials.append(mat)
    uv=wing.data.uv_layers.active or wing.data.uv_layers.new(name='UVMap')
    candidates=[]
    for p in wing.data.polygons:
        if abs(p.normal.z)>.7:p.material_index=1;continue
        p.material_index=0
        coords=[wing.data.vertices[i].co for i in p.vertices]
        zmin=min(v.z for v in coords);zmax=max(v.z for v in coords);ground=(zmin+zmax)/2<3.4
        index=1 if ground else 0;x=index%2*.5;y=.5 if index<2 else 0
        tangent=(coords[1]-coords[0]);tangent.z=0
        if tangent.length<1e-6:tangent=Vector((1,0,0))
        tangent.normalize();ts=[v.dot(tangent) for v in coords];t0=min(ts);t1=max(ts)
        for li in p.loop_indices:
            v=wing.data.vertices[wing.data.loops[li].vertex_index].co
            u=(v.dot(tangent)-t0)/max(t1-t0,1e-6);vv=(v.z-zmin)/max(zmax-zmin,1e-6)
            uv.data[li].uv=(x+.004+.492*u,y+.004+.492*vv)
        if ground and len(p.vertices)==4:candidates.append(p)
    # Restore one door bay on the exposed front rather than copying any labels.
    if candidates:
        center=Vector((-77.02,18.88,1.75));p=min(candidates,key=lambda p:(p.center-center).length)
        coords=[wing.data.vertices[i].co for i in p.vertices];tangent=coords[1]-coords[0];tangent.z=0
        if tangent.length<1e-6:tangent=Vector((1,0,0))
        tangent.normalize();ts=[v.dot(tangent) for v in coords];z0=min(v.z for v in coords);z1=max(v.z for v in coords)
        for li in p.loop_indices:
            v=wing.data.vertices[wing.data.loops[li].vertex_index].co;u=(v.dot(tangent)-min(ts))/max(max(ts)-min(ts),1e-6);vv=(v.z-z0)/max(z1-z0,1e-6);uv.data[li].uv=(.504+.492*u,.004+.492*vv)
    # Copy the existing ICT centre's warm coping/floor-band detailing.
    coping=bpy.data.materials.get('Warm limestone / coping');verts=[];faces=[]
    def box(a,b,z,width,depth):
        d=(b-a).normalized();n=Vector((-d.y,d.x));start=len(verts)
        outline=[a-n*width/2,b-n*width/2,b+n*width/2,a+n*width/2]
        verts.extend([(p.x,p.y,zz) for zz in [z-depth/2,z+depth/2] for p in outline])
        faces.extend([tuple(start+i for i in f) for f in [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]])
    for a,b in zip(wing_ring,wing_ring[1:]+wing_ring[:1]):
        box(a,b,.22,.16,.42);box(a,b,3.33,.16,.12);box(a,b,6.52,.25,.24)
    me=bpy.data.meshes.new('New_IT_centre_coping');me.from_pydata(verts,[],faces);me.update();me.materials.append(coping)
    uv2=me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices:
            v=me.vertices[me.loops[li].vertex_index].co;uv2.data[li].uv=(v.x/4,v.y/4)
    detail=bpy.data.objects.new('New IT centre • matching ICT coping',me);col.objects.link(detail)
    wing['display_name']='New IT Centre';wing['facade_style_source']='Repo_ict-center';wing['source_parent']='Repo_campus-block';wing['identification']='White short west wing shown in user screenshot beside blue-white tower'
    main['display_name']='B1 main block beside Thal Weta'
    s['new_it_center_identified']=True
    c=bpy.data.objects.new('Preview_New_IT_Centre',bpy.data.cameras.new('Preview_New_IT_Centre'));bpy.data.collections['05_Preview_cameras_and_lights'].objects.link(c)
    c.location=(-116,-2,8.5);c.rotation_euler=(Vector((-80,29,3.2))-c.location).to_track_quat('-Z','Y').to_euler();c.data.lens=32;c.data.clip_end=1500
    return {'object':'Repo_new-it-center','source_style':'Repo_ict-center','source_parent':'Repo_campus-block','wing_footprint':[list(p) for p in wing_ring],'main_block_footprint':[list(p) for p in main_ring],'cut_origin_m':list(origin),'cut_normal':list(normal),'identification':'Screenshot white short west wing beside blue-white tower','existing_building_geometry_partitioned':True}

if __name__=='__main__':
    root=Path(__file__).resolve().parent;bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'));info=apply_scene(root)
    s=bpy.context.scene;s.camera=bpy.data.objects['Preview_Aerial'];bpy.context.preferences.filepaths.save_version=0;bpy.ops.object.select_all(action='DESELECT');bpy.ops.wm.save_as_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
    for ob in s.objects:ob.select_set(ob.type=='MESH')
    bpy.ops.export_scene.gltf(filepath=str(root/'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True,export_yup=True)
    r=json.loads((root/'scene_report.json').read_text());r['new_it_center']=info;r['current_footprints']['Repo_new-it-center']=info['wing_footprint'];r['current_footprints']['Repo_campus-block']=info['main_block_footprint'];r['glb_bytes']=(root/'kelaniya_science_mobile.glb').stat().st_size;r['mesh_objects']=sum(ob.type=='MESH' for ob in s.objects);r['triangles']=sum(sum(len(p.vertices)-2 for p in ob.data.polygons) for ob in s.objects if ob.type=='MESH');r['building_objects']=sum(ob.type=='MESH' and ob.name.startswith('Repo_') for ob in s.objects);(root/'scene_report.json').write_text(json.dumps(r,indent=2))
    r['layout_corrections']['new_it_center']=info
    r['layout_corrections']['current_footprints']=r['current_footprints']
    (root/'scene_report.json').write_text(json.dumps(r,indent=2))
    print('NEW_IT_CENTRE_EXPORTED',json.dumps(info),flush=True)
    s.cycles.samples=16;s.render.resolution_percentage=80;s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=92
    for name,file in [('Preview_Aerial','preview_aerial.jpg'),('Preview_New_IT_Centre','preview_new_it_center.jpg'),('Preview_B1_Main_Block','preview_b1_main_block.jpg'),('Preview_Base_Canteen','preview_base_canteen.jpg'),('Preview_Field_Terraces','preview_field_terraces.jpg'),('Preview_Palm_walk','preview_palm_walk.jpg')]:
        s.camera=bpy.data.objects[name];s.render.filepath=str(root/file);bpy.ops.render.render(write_still=True)
    print('NEW_IT_CENTRE_COMPLETE',flush=True);os._exit(0)
