"""Check portable GLB geometry, texture embedding and index validity."""
import json, struct, math
from pathlib import Path
root=Path(__file__).resolve().parent
raw=(root/'kelaniya_science_mobile.glb').read_bytes()
magic,version,total=struct.unpack_from('<4sII',raw)
assert magic==b'glTF' and version==2 and total==len(raw)
length,kind=struct.unpack_from('<II',raw,12)
assert kind==0x4e4f534a
doc=json.loads(raw[20:20+length]); start=20+length
binlength,binkind=struct.unpack_from('<II',raw,start)
assert binkind==0x004e4942
payload=raw[start+8:start+8+binlength]
assert not doc.get('extensionsRequired'), 'Unexpected runtime extension requirement'
assert all('bufferView' in image and 'uri' not in image for image in doc['images'])
def values(index):
    acc=doc['accessors'][index]; view=doc['bufferViews'][acc['bufferView']]
    count={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[acc['type']]
    fmt={5120:'b',5121:'B',5122:'h',5123:'H',5125:'I',5126:'f'}[acc['componentType']]
    size=struct.calcsize('<'+fmt*count); stride=view.get('byteStride',size)
    offset=view.get('byteOffset',0)+acc.get('byteOffset',0)
    assert offset+(acc['count']-1)*stride+size<=len(payload)
    return [struct.unpack_from('<'+fmt*count,payload,offset+i*stride) for i in range(acc['count'])]
triangles=0; primitives=0
for m in doc['meshes']:
    for p in m['primitives']:
        assert p.get('mode',4)==4
        attributes=p['attributes']; assert 'POSITION' in attributes and 'NORMAL' in attributes and 'TEXCOORD_0' in attributes
        positions=values(attributes['POSITION']); indices=values(p['indices'])
        assert len(indices)%3==0
        assert all(0<=i[0]<len(positions) for i in indices)
        assert all(math.isfinite(c) for position in positions for c in position)
        assert all(math.isfinite(c) for uv in values(attributes['TEXCOORD_0']) for c in uv)
        triangles+=len(indices)//3; primitives+=1
report={'passed':True,'meshes':len(doc['meshes']),'draw_primitives':primitives,'triangles':triangles,'materials':len(doc['materials']),'embedded_images':len(doc['images']),'glb_bytes':len(raw),'external_resources':False,'phone_fps_tested':False}
(root/'export_validation.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
