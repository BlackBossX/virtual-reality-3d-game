"""Reference-matched, mobile-friendly facades for five named campus buildings.

Colors and architectural rhythms interpreted from user photographs. Hidden sides
remain plausible extrapolations; footprints and shell heights are preserved.
"""
import bpy,math,json,os
from pathlib import Path
from mathutils import Vector

TARGETS={'Repo_auditorium':('Auditorium',9.3,0),'Repo_b1-building':('B1',6.2,2),'Repo_dharmaloka':('Dharmaloka Hall',6.2,4),'Repo_new-building':('New building',20.,6),'Repo_A7':('A7',9.3,7)}
def add_auditorium_service_units(col,ring,grey):
    signed=sum(a.x*b.y-b.x*a.y for a,b in zip(ring,ring[1:]+ring[:1]));edges=[]
    for a,b in zip(ring,ring[1:]+ring[:1]):
        d=(b-a).normalized();n=Vector((-d.y,d.x)) if signed<0 else Vector((d.y,-d.x));edges.append((a,b,d,n))
    a,b,d,n=max(edges,key=lambda edge:edge[3].dot((Vector((25,-60))-(edge[0]+edge[1])/2).normalized()))
    grille=bpy.data.materials.get('Reference • auditorium service grille')
    if grille is None:
        grille=bpy.data.materials.new('Reference • auditorium service grille');grille.use_nodes=True;grille.diffuse_color=(.022,.03,.024,1);grille.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.022,.03,.024,1)
    for sign in [-1,1]:
        for kind,offset,size,mat in [('housing',.26,(1.2,.5,.9),grey),('dark inset',.515,(.94,.02,.64),grille)]:
            p=(a+b)/2+d*sign*1.35+n*offset;x,y,z=size
            vs=[(aa*x/2,bb*y/2,cc*z/2) for aa,bb,cc in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
            me=bpy.data.meshes.new('Auditorium_service_unit');me.from_pydata(vs,[],[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]);me.update();me.materials.append(mat);uv=me.uv_layers.new(name='UVMap')
            ob=bpy.data.objects.new('Auditorium • service '+kind,me);col.objects.link(ob);ob.location=(p.x,p.y,5.35);ob.rotation_euler.z=math.atan2(d.y,d.x)
def apply_scene(root,footprints=None,targets=None,collection_name='07_Reference_matched_facades'):
    root=Path(root);scene=bpy.context.scene
    targets=TARGETS if targets is None else targets
    if bpy.data.collections.get(collection_name):raise RuntimeError('Reference facades already applied')
    col=bpy.data.collections.new(collection_name);scene.collection.children.link(col)
    if footprints is None:footprints=json.loads((root/'scene_report.json').read_text())['original_footprints']
    rings={name:[Vector(p) for p in footprints[name]] for name in targets}
    def srgb(v):return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
    def material(name,rgb):
        existing=bpy.data.materials.get(name)
        if existing is not None:return existing
        m=bpy.data.materials.new(name);c=tuple(srgb(v/255) for v in rgb);m.diffuse_color=(*c,1);m.use_nodes=True
        bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*c,1);bs.inputs['Roughness'].default_value=.85;return m
    white=material('Reference • warm white concrete',(224,226,214));cream=material('Reference • B1 pale yellow',(225,213,165))
    blue=material('Reference • A7 structural blue',(42,82,136));newblue=material('Reference • new building blue',(32,82,140))
    red=material('Reference • B1 maroon downpipes',(137,43,40));ochre=material('Reference • auditorium ochre posts',(216,184,105))
    darkroof=material('Reference • hall weathered dark roof',(84,80,68));grey=material('Reference • auditorium grey canopy',(163,175,167))
    atlas=material('Reference • eight rectified facade bays',(222,222,205));tex=atlas.node_tree.nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(root/'textures'/'reference_building_facades.jpg'),check_existing=True);tex.image.pack()
    atlas.node_tree.links.new(tex.outputs['Color'],atlas.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    def mesh(name,verts,faces,mats,uvfaces=None,ids=None):
        me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
        ob=bpy.data.objects.new(name,me);col.objects.link(ob)
        for m in mats:me.materials.append(m)
        uv=me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            if ids is not None:p.material_index=ids[p.index]
            for j,li in enumerate(p.loop_indices):
                v=me.vertices[me.loops[li].vertex_index].co;uv.data[li].uv=uvfaces[p.index][j] if uvfaces else (v.x/4,v.y/4)
        return ob
    def uv_tile(i):
        x=(i%4)*.25;y=.5 if i<4 else 0
        return [(x+.002,y+.004),(x+.248,y+.004),(x+.248,y+.496),(x+.002,y+.496)]
    def box(name,center,size,mat,angle=0):
        x,y,z=size
        v=[(a*x/2,b*y/2,c*z/2) for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
        o=mesh(name,v,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],[mat]);o.location=center;o.rotation_euler.z=angle;return o
    def strip(name,a,b,z,width,depth,mat,offset=Vector((0,0))):
        mid=(a+b)/2+offset;d=b-a;return box(name,(mid.x,mid.y,z),(d.length,width,depth),mat,math.atan2(d.y,d.x))
    def in_ring(p,ring):
        x,y=p;hit=False
        for a,b in zip(ring,ring[1:]+ring[:1]):
            if (a.y>y)!=(b.y>y) and x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x:hit=not hit
        return hit
    def near_boundary(p,ring):
        return min((p-a-(b-a)*max(0,min(1,(p-a).dot(b-a)/(b-a).length_squared))).length for a,b in zip(ring,ring[1:]+ring[:1]))
    # Existing generic trims/roof surfaces were consolidated; remove only their
    # connected pieces belonging to the five target footprints.
    import bmesh
    removed=0
    for ob in list(bpy.data.collections['01_Architecture'].objects):
        if ob.type!='MESH' or ob.name.startswith('Repo_'):continue
        me=ob.data;adj=[[] for v in me.vertices]
        for e in me.edges:
            a,b=e.vertices;adj[a].append(b);adj[b].append(a)
        unseen=set(range(len(me.vertices)));remove=set()
        while unseen:
            a=unseen.pop();component={a};queue=[a]
            while queue:
                for b in adj[queue.pop()]:
                    if b in unseen:unseen.remove(b);component.add(b);queue.append(b)
            center=sum((ob.matrix_world@me.vertices[i].co for i in component),Vector())/len(component);p=Vector((center.x,center.y))
            belongs=any(near_boundary(p,ring)<.7 or in_ring(p,ring) for ring in rings.values())
            if belongs:remove.update(component);removed+=1
        if remove:
            bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[i] for i in remove],context='VERTS');bm.to_mesh(me);bm.free()
    source_notes={}
    for name,(label,height,tile) in targets.items():
        ob=bpy.data.objects[name];old=ob.data;ring=rings[name]
        signed=sum(a.x*b.y-b.x*a.y for a,b in zip(ring,ring[1:]+ring[:1]));cw=signed<0
        roofmat=old.materials[1];verts=[];faces=[];uvfaces=[];ids=[]
        def face(coords,uv,idx):
            start=len(verts);verts.extend(coords);faces.append(tuple(range(start,len(verts))));uvfaces.append(uv);ids.append(idx)
        # Preserve cap geometry and exact heights, replace just the wall UV bays.
        for p in old.polygons:
            if p.normal.z>.7:
                coords=[tuple(old.vertices[i].co) for i in p.vertices];face(coords,[(v[0]/4,v[1]/4) for v in coords],1)
        floors=1 if tile==0 else max(1,round(height/3.1))
        edges=[]
        for edge,(a,b) in enumerate(zip(ring,ring[1:]+ring[:1])):
            d=b-a;length=d.length;direction=d.normalized();normal=Vector((-direction.y,direction.x)) if cw else Vector((direction.y,-direction.x))
            edges.append((a,b,direction,normal))
            baywidth=5.8 if tile==0 else (4.2 if tile==4 else 3.5)
            bays=max(1,round(length/baywidth))
            for row in range(floors):
                z0=.18+row*height/floors;z1=.18+(row+1)*height/floors
                index=tile+(1 if tile in [2,4] and row>0 else 0)
                for bay in range(bays):
                    aa=a.lerp(b,bay/bays);bb=a.lerp(b,(bay+1)/bays)
                    coords=[(aa.x,aa.y,z0),(bb.x,bb.y,z0),(bb.x,bb.y,z1),(aa.x,aa.y,z1)];uv=uv_tile(index)
                    if cw:coords.reverse();uv.reverse()
                    face(coords,uv,0)
            detail=blue if tile==7 else (newblue if tile==6 else (cream if tile==2 else white))
            strip(label+' • base',a,b,.22,.22,.40,white)
            strip(label+' • roof eaves',a,b,height+.25,.65,.18,white)
            if tile in [2,6,7]:
                for bay in range(bays+1):
                    p=a.lerp(b,bay/bays)+normal*.10
                    box(label+' • facade columns',(p.x,p.y,.18+height/2),(.25 if tile==2 else .34,.30,height),detail,math.atan2(d.y,d.x))
                for row in range(1,floors):
                    z=.18+row*height/floors
                    strip(label+' • gallery slab',a,b,z,.78,.18,white,normal*.12)
                    if tile in [6,7]:strip(label+' • blue floor beam',a,b,z-.13,.28,.23,detail,normal*.10)
                    if tile==7:
                        for dz in [.62,.82,1.02]:strip(label+' • white gallery rails',a,b,z+dz,.075,.065,white,normal*.22)
                if tile==2:
                    strip(label+' • maroon fascia',a,b,height+.34,.69,.08,red)
                    for bay in range(1,bays,3):
                        p=a.lerp(b,bay/bays)+normal*.29
                        box(label+' • red drainpipe',(p.x,p.y,height/2),(.075,.075,height+.2),red)
            if tile==4:
                strip(label+' • white parapet',a,b,3.40,.40,.35,white,normal*.15)
        # Choose a plausible outward-facing entrance from the visible surroundings.
        toward=Vector((25,-60))
        if tile==0:
            a,b,d,n=max(edges,key=lambda edge:edge[3].dot((toward-(edge[0]+edge[1])/2).normalized()))
            mid=(a+b)/2;w=min(8.0,(b-a).length*.78);p=mid+n*.035
            aa=p-d*w/2;bb=p+d*w/2
            coords=[(aa.x,aa.y,.18),(bb.x,bb.y,.18),(bb.x,bb.y,3.88),(aa.x,aa.y,3.88)];uv=uv_tile(1)
            test=(Vector(coords[1])-Vector(coords[0])).cross(Vector(coords[2])-Vector(coords[0]))
            if test.dot(Vector((n.x,n.y,0)))<0:coords.reverse();uv.reverse()
            mesh('Auditorium • entry projection',coords,[(0,1,2,3)],[atlas],[uv])
            angle=math.atan2(d.y,d.x);center=mid+n*1.0
            box('Auditorium • entry canopy',(center.x,center.y,3.95),(w+1,2.5,.28),grey,angle)
            for sign in [-1,1]:
                p=mid+d*sign*(w*.46)+n*1.9
                box('Auditorium • ochre portico post',(p.x,p.y,1.98),(.25,.25,3.85),ochre,angle)
            add_auditorium_service_units(col,ring,grey)
        if tile==4:
            # Dark low-pitch roof matches the hall's long weathered front roof.
            pts=[Vector((p.x,p.y,height+.38)) for p in ring]
            if len(pts)==4:
                if (pts[1]-pts[0]).length>(pts[2]-pts[1]).length:pts=pts[1:]+pts[:1]
                r0=(pts[0]+pts[1])/2;r1=(pts[2]+pts[3])/2;r0.z+=.9;r1.z+=.9
                ro=mesh('Dharmaloka Hall • low dark roof',pts+[r0,r1],[(0,3,5,4),(1,4,5,2),(0,4,1),(3,2,5)],[darkroof,white],ids=[0,0,1,1])
                bm=bmesh.new();bm.from_mesh(ro.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(ro.data);bm.free()
            a,b,d,n=max(edges,key=lambda edge:edge[3].dot((toward-(edge[0]+edge[1])/2).normalized()))
            strip('Dharmaloka Hall • front canopy',a,b,3.28,1.0,.16,white,n*.38)
            for i in range(1,max(2,round((b-a).length/6))):
                p=a.lerp(b,i/max(2,round((b-a).length/6)))+n*.67
                box('Dharmaloka Hall • veranda post',(p.x,p.y,1.68),(.18,.18,3.0),white,math.atan2(d.y,d.x))
        replacement=mesh(name+'__wall_replacement',verts,faces,[atlas,roofmat],uvfaces,ids)
        ob.data=replacement.data;bpy.data.objects.remove(replacement,do_unlink=True)
        ob['facade_reference']=label+' — user-supplied campus photograph(s)'
        ob['facade_style']={0:'Pale plaster, ochre posts, grey entry canopy, dark doors',2:'Cream columned corridors, white parapets, red downpipes',4:'White veranda, teak glazing, ochre upper fascia, dark low roof',6:'Blue structural grid, white floor decks, shaded galleries',7:'Blue beams and columns, ivory walls, white gallery louvers'}[tile]
        source_notes[name]={'label':label,'style':ob['facade_style'],'height_m':height,'footprint_preserved':True,'atlas_tile':tile,'upper_tile':tile+1 if tile in [2,4] else tile}
    # Batch architectural details by material and building for few added draws.
    groups={}
    for ob in list(col.objects):
        prefix=ob.name.split(' •')[0];key=(prefix,tuple(m.name for m in ob.data.materials));groups.setdefault(key,[]).append(ob)
    for (prefix,mats),obs in groups.items():
        if len(obs)<2:continue
        bpy.ops.object.select_all(action='DESELECT')
        for ob in obs:ob.select_set(True)
        bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join();obs[0].name=prefix+' • '+mats[0].split(' •')[-1]
    # Atlas-only unused materials should not be exported; mesh-only export handles this.
    scene['facade_note']='Five named facades interpreted from six supplied photographs using one shared 2048x1024 atlas; hidden elevations extrapolated.'
    scene['fidelity_note']='Five named facade styles follow supplied photographs; dimensions and unseen elevations remain approximate.'
    def camera(name,loc,target,lens=38):
        ob=bpy.data.objects.get(name)
        if ob is None:ob=bpy.data.objects.new(name,bpy.data.cameras.new(name));bpy.data.collections['05_Preview_cameras_and_lights'].objects.link(ob)
        ob.location=loc;ob.rotation_euler=(Vector(target)-ob.location).to_track_quat('-Z','Y').to_euler();ob.data.lens=lens;ob.data.clip_end=1500
        return ob
    camera('Preview_Auditorium',(-21,-100,4.7),(-51,-127,4.0),36)
    camera('Preview_B1',(2,101,5.5),(-25,66,3.2),40)
    camera('Preview_New_Building',(-43,-49,7),(-58,-21,10.2),28)
    camera('Preview_A7',(7,-177,5),(-35,-154,4.6),40)
    return {'buildings':source_notes,'atlas':'reference_building_facades.jpg','atlas_dimensions':[2048,1024],'removed_generic_detail_components':removed,'hidden_elevations':'Extrapolated from visible facade style'}

if __name__=='__main__':
    root=Path(__file__).resolve().parent;bpy.ops.wm.open_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
    info=apply_scene(root);scene=bpy.context.scene;scene.camera=bpy.data.objects['Preview_Aerial'];bpy.context.preferences.filepaths.save_version=0
    bpy.ops.object.select_all(action='DESELECT');bpy.ops.wm.save_as_mainfile(filepath=str(root/'kelaniya_science_mobile.blend'))
    for ob in scene.objects:ob.select_set(ob.type=='MESH')
    bpy.ops.export_scene.gltf(filepath=str(root/'kelaniya_science_mobile.glb'),export_format='GLB',use_selection=True,export_cameras=False,export_lights=False,export_extras=True,export_yup=True)
    report=json.loads((root/'scene_report.json').read_text());report['reference_facades']=info
    report['triangles']=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in scene.objects if o.type=='MESH');report['mesh_objects']=sum(o.type=='MESH' for o in scene.objects)
    report['glb_bytes']=(root/'kelaniya_science_mobile.glb').stat().st_size;report['textures']=[{'name':i.name,'size':list(i.size)} for i in bpy.data.images if i.source=='FILE']
    (root/'scene_report.json').write_text(json.dumps(report,indent=2));print('REFERENCE_FACADES_EXPORTED',json.dumps(info),flush=True)
    scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=92
    previews=[('Preview_Aerial','preview_aerial.jpg'),('Preview_Auditorium','preview_auditorium.jpg'),('Preview_B1','preview_b1.jpg'),('Preview_Hall','preview_hall.jpg'),('Preview_New_Building','preview_new_building.jpg'),('Preview_A7','preview_a7.jpg'),('Preview_Field_Terraces','preview_field_terraces.jpg'),('Preview_Palm_walk','preview_palm_walk.jpg')]
    for name,file in previews:
        scene.camera=bpy.data.objects[name];scene.render.filepath=str(root/file);bpy.ops.render.render(write_still=True)
    print('REFERENCE_FACADES_COMPLETE',flush=True);os._exit(0)
