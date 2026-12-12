"""Swap the canteen/A10 sites, extend B1 design and match the IT Hall facade.

IT Hall target: long hall immediately right of the relocated canteen in the
established aerial view (legacy object Repo_A11). ICT centre is the style source.
Legacy Repo_* identifiers are kept stable; display names record corrected roles.
"""
import bpy,bmesh,json,math,os,sys
from pathlib import Path
from mathutils import Vector,Matrix

def apply_scene(root,footprints=None):
    root=Path(root);scene=bpy.context.scene
    if scene.get('layout_corrections_applied'):raise RuntimeError('Layout corrections already applied')
    if footprints is None:footprints=json.loads((root/'scene_report.json').read_text())['original_footprints']
    old={name:[Vector(p) for p in footprints[name]] for name in ['Repo_A10','Repo_base-canteen']}
    center={name:sum(r,Vector((0,0)))/len(r) for name,r in old.items()}
    delta=center['Repo_A10']-center['Repo_base-canteen']
    offsets={'Repo_base-canteen':Vector((delta.x,delta.y,0)),'Repo_A10':Vector((-delta.x,-delta.y,0))}
    moved_objects=[]
    for ob in list(scene.objects):
        owner='Repo_base-canteen' if ob.name=='Repo_base-canteen' or ob.name.startswith('Base canteen •') else ('Repo_A10' if ob.name=='Repo_A10' else None)
        if owner:
            ob.matrix_world=Matrix.Translation(offsets[owner])@ob.matrix_world;moved_objects.append(ob.name)
    def inside(p,ring):
        hit=False
        for a,b in zip(ring,ring[1:]+ring[:1]):
            if (a.y>p.y)!=(b.y>p.y) and p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x:hit=not hit
        return hit
    def distance(p,ring):return min((p-a-(b-a)*max(0,min(1,(p-a).dot(b-a)/(b-a).length_squared))).length for a,b in zip(ring,ring[1:]+ring[:1]))
    moved_components=0
    # Trims, plinths and aprons are batched meshes: translate only the connected
    # pieces belonging to either old site, without moving campus roads/curbs.
    for ob in list(scene.objects):
        if ob.type!='MESH' or ob.name in moved_objects:continue
        architecture=any(c.name=='01_Architecture' for c in ob.users_collection) and not ob.name.startswith('Repo_')
        foundation=ob.name.startswith('Reference 2 • continuous ground plinths')
        apron=any(c.name=='02_Ground_and_paths' for c in ob.users_collection) and any(m.name.startswith('Concrete pavers') for m in ob.data.materials)
        if not (architecture or foundation or apron):continue
        me=ob.data;adj=[[] for v in me.vertices]
        for e in me.edges:
            a,b=e.vertices;adj[a].append(b);adj[b].append(a)
        unseen=set(range(len(me.vertices)));inverse=ob.matrix_world.inverted().to_3x3()
        while unseen:
            a=unseen.pop();part={a};queue=[a]
            while queue:
                for b in adj[queue.pop()]:
                    if b in unseen:unseen.remove(b);part.add(b);queue.append(b)
            coords=[ob.matrix_world@me.vertices[i].co for i in part];c=sum(coords,Vector())/len(coords);p=Vector((c.x,c.y))
            if apron and not (.035<max(v.z for v in coords)-min(v.z for v in coords)<.045 and len(part)==8):continue
            owner=next((name for name,ring in old.items() if inside(p,ring) or distance(p,ring)<.80),None)
            if owner:
                shift=inverse@offsets[owner]
                for i in part:me.vertices[i].co+=shift
                moved_components+=1
        me.update()
    current={name:[list(p) for p in ring] for name,ring in footprints.items()}
    for name,shift in offsets.items():current[name]=[[p.x+shift.x,p.y+shift.y] for p in old[name]]

    # Same pale-yellow gallery design as the existing B1 hall, applied to the
    # full large block fronting Thal Weta, including its courtyard elevations.
    if str(root) not in sys.path:sys.path.insert(0,str(root))
    from apply_reference_facades import apply_scene as reference_facade
    b1=reference_facade(root,footprints,targets={'Repo_campus-block':('B1 main block',6.3,2)},collection_name='09_B1_main_block_facade')
    main=bpy.data.objects['Repo_campus-block'];main['display_name']='B1 main block beside Thal Weta'
    bpy.data.objects['Repo_b1-building']['display_name']='B1 hall / annex'

    # Copy the existing ICT centre's actual wall/roof materials and bay pattern
    # to the long hall on the relocated canteen's right. Its shape/height stay.
    target=bpy.data.objects['Repo_A11'];source=bpy.data.objects['Repo_ict-center'];ring=[Vector(p) for p in footprints['Repo_A11']]
    original=target.data;verts=[];faces=[];uvs=[];ids=[]
    for p in original.polygons:
        if p.normal.z>.7:
            coords=[tuple(original.vertices[i].co) for i in p.vertices];start=len(verts);verts.extend(coords);faces.append(tuple(range(start,len(verts))));uvs.append([(v[0]/4,v[1]/4) for v in coords]);ids.append(1)
    cw=sum(a.x*b.y-b.x*a.y for a,b in zip(ring,ring[1:]+ring[:1]))<0
    longest=max(range(len(ring)),key=lambda i:(ring[(i+1)%len(ring)]-ring[i]).length)
    def tile(i):
        x=i%2*.5;y=.5 if i<2 else 0
        return [(x+.004,y+.004),(x+.496,y+.004),(x+.496,y+.496),(x+.004,y+.496)]
    for edge,(a,b) in enumerate(zip(ring,ring[1:]+ring[:1])):
        bays=max(1,round((b-a).length/3.25))
        for row in range(2):
            for k in range(bays):
                aa=a.lerp(b,k/bays);bb=a.lerp(b,(k+1)/bays);z0=.18+row*3.1;z1=z0+3.1
                coords=[(aa.x,aa.y,z0),(bb.x,bb.y,z0),(bb.x,bb.y,z1),(aa.x,aa.y,z1)];index=3 if row==0 and edge==longest and k==bays//2 else (1 if row==0 else 0);uv=tile(index)
                if cw:coords.reverse();uv.reverse()
                start=len(verts);verts.extend(coords);faces.append(tuple(range(start,len(verts))));uvs.append(uv);ids.append(0)
    me=bpy.data.meshes.new('IT_Hall_matched_to_ICT_centre');me.from_pydata(verts,[],faces);me.update()
    for m in list(source.data.materials)[:2]:me.materials.append(m)
    uv=me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        p.material_index=ids[p.index]
        for j,li in enumerate(p.loop_indices):uv.data[li].uv=uvs[p.index][j]
    target.data=me;target['display_name']='IT Hall';target['facade_style_source']='Repo_ict-center';target['facade_style']='Same cream wall, blue-grey framed windows and roof materials as current ICT centre'
    bpy.data.objects['Repo_A10']['display_name']='Small hall at former canteen site'
    bpy.data.objects['Repo_base-canteen']['display_name']='Base canteen at former small hall site'
    col=bpy.data.collections['05_Preview_cameras_and_lights']
    def camera(name,loc,look,lens):
        ob=bpy.data.objects.get(name)
        if ob is None:ob=bpy.data.objects.new(name,bpy.data.cameras.new(name));col.objects.link(ob)
        ob.location=loc;ob.rotation_euler=(Vector(look)-ob.location).to_track_quat('-Z','Y').to_euler();ob.data.lens=lens;ob.data.clip_end=1500
    camera('Preview_Base_Canteen',(-59,-74,6.8),(-82,-57,3.0),34)
    camera('Preview_B1_Main_Block',(88,-25,7),(-17,29,3.2),30)
    camera('Preview_IT_Hall',(-107,-72,7),(-51,-68,3.2),30)
    from apply_new_it_center import apply_scene as apply_new_it_center
    new_it=apply_new_it_center(root,footprints)
    current['Repo_new-it-center']=new_it['wing_footprint']
    current['Repo_campus-block']=new_it['main_block_footprint']
    scene['layout_corrections_applied']=True
    scene['layout_note']='Canteen and small A10 hall exchanged sites; B1 main block beside Thal Weta uses B1 gallery design; long A11 hall right of relocated canteen uses ICT-centre style.'
    return {'canteen_translation_m':list(offsets['Repo_base-canteen']),'small_hall_translation_m':list(offsets['Repo_A10']),'moved_objects':moved_objects,'moved_trim_foundation_apron_components':moved_components,'b1_main_block':'Repo_campus-block','b1_main_facade':b1,'it_design_source':'Repo_ict-center','it_hall_target':'Repo_A11','it_hall_position_note':'Long hall immediately right of the relocated canteen in the established aerial view','new_it_center':new_it,'current_footprints':current}

if __name__=='__main__':
    root=Path(__file__).resolve().parent;bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'));info=apply_scene(root)
    s=bpy.context.scene;s.camera=bpy.data.objects['Preview_Aerial'];bpy.context.preferences.filepaths.save_version=0;bpy.ops.object.select_all(action='DESELECT');bpy.ops.wm.save_as_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
    for ob in s.objects:ob.select_set(ob.type=='MESH')
    bpy.ops.export_scene.gltf(filepath=str(root/'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True,export_yup=True)
    r=json.loads((root/'scene_report.json').read_text());r['layout_corrections']=info;r['current_footprints']=info['current_footprints'];r['glb_bytes']=(root/'kelaniya_science_mobile.glb').stat().st_size;r['mesh_objects']=sum(ob.type=='MESH' for ob in s.objects);r['triangles']=sum(sum(len(p.vertices)-2 for p in ob.data.polygons) for ob in s.objects if ob.type=='MESH');(root/'scene_report.json').write_text(json.dumps(r,indent=2))
    print('LAYOUT_CORRECTIONS_EXPORTED',json.dumps({k:v for k,v in info.items() if k not in ['current_footprints','b1_main_facade']}),flush=True)
    s.cycles.samples=16;s.render.resolution_percentage=80;s.render.image_settings.file_format='JPEG';s.render.image_settings.quality=92
    for name,file in [('Preview_Aerial','preview_aerial.jpg'),('Preview_B1_Main_Block','preview_b1_main_block.jpg'),('Preview_Base_Canteen','preview_base_canteen.jpg'),('Preview_IT_Hall','preview_it_hall.jpg'),('Preview_New_IT_Centre','preview_new_it_center.jpg'),('Preview_Field_Terraces','preview_field_terraces.jpg'),('Preview_Palm_walk','preview_palm_walk.jpg')]:
        s.camera=bpy.data.objects[name];s.render.filepath=str(root/file);bpy.ops.render.render(write_still=True)
    print('LAYOUT_CORRECTIONS_COMPLETE',flush=True);os._exit(0)
