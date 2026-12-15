"""Run with blender -b -t 2 -P tools/build_expo_assets.py.
Normalize approved CC0 furniture and create a custom beveled PBR reception counter.
Export self-contained GLB files; no production writes.
"""
import bpy, pathlib, json, math, shutil, struct
from mathutils import Vector
ROOT=pathlib.Path('expo-asset-build').resolve()
SRC=ROOT/'source'; OUT=ROOT/'public'; OUT.mkdir(exist_ok=True)
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def export(name):
    p=OUT/(name+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(p),export_format='GLB',export_apply=True)
    b=p.read_bytes()
    if len(b)>12*1024*1024: raise RuntimeError(name+' exceeds runtime budget')
    magic,version,total,n,chunk=struct.unpack_from('<5I',b)
    if (magic,version,total,chunk)!=(0x46546c67,2,len(b),0x4e4f534a):raise RuntimeError('Invalid GLB')
    doc=json.loads(b[20:20+n])
    if any(x.get('uri') for x in doc.get('buffers',[])+doc.get('images',[])):raise RuntimeError('External dependency')
    return {'name':name,'bytes':len(b),'meshes':len(doc.get('meshes',[])),'materials':len(doc.get('materials',[]))}
def normalize(key,asset):
    reset();bpy.ops.import_scene.gltf(filepath=str(SRC/key/(asset+'.gltf')))
    meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
    if not meshes:raise RuntimeError('Missing mesh '+key)
    pts=[o.matrix_world@Vector(v) for o in meshes for v in o.bound_box]
    lo=Vector(tuple(min(v[i] for v in pts) for i in range(3)));hi=Vector(tuple(max(v[i] for v in pts) for i in range(3)))
    center=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z))
    for o in bpy.context.scene.objects:
        if o.parent is None:o.location-=center
    return export(key)
def mat(name,color,rough,metal=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,1)
    bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*color,1);bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
    return m,bs
def marble():
    m,bs=mat('Polished white marble',(.72,.68,.61),.3)
    nodes=m.node_tree.nodes;links=m.node_tree.links
    uv=nodes.new('ShaderNodeTexCoord');mapping=nodes.new('ShaderNodeMapping');mapping.inputs['Scale'].default_value=(1,1,1);links.new(uv.outputs['UV'],mapping.inputs['Vector'])
    for k,target in [('diff','Base Color'),('rough','Roughness'),('nor_gl','Normal')]:
        im=nodes.new('ShaderNodeTexImage');im.image=bpy.data.images.load(str(SRC/'marble'/(k+'.jpg')),check_existing=True);links.new(mapping.outputs['Vector'],im.inputs['Vector'])
        if k!='diff':im.image.colorspace_settings.name='Non-Color'
        if k=='nor_gl':
            normal=nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.22;links.new(im.outputs['Color'],normal.inputs['Color']);links.new(normal.outputs['Normal'],bs.inputs[target])
        else:links.new(im.outputs['Color'],bs.inputs[target])
    return m
def block(name,loc,dimensions,m,r=.025):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=dimensions;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
    mod=o.modifiers.new('Machined edges','BEVEL');mod.width=r;mod.segments=4
    o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return o
def desk():
    reset();stone=marble();bronze,_=mat('Champagne bronze',(.60,.42,.20),.32,.82);wood,_=mat('Dark walnut',(.18,.085,.038),.48);base,_=mat('Graphite',(.035,.045,.055),.45,.16)
    glow,bs=mat('Warm light',(.95,.65,.25),.42);bs.inputs['Emission Color'].default_value=(1,.65,.28,1);bs.inputs['Emission Strength'].default_value=2.2
    # X width, Y depth, Z height. Front is -Y. Ground at 0.
    block('Plinth',(0,0,.065),(2.38,.74,.13),base)
    block('Front',(0,-.29,.57),(2.38,.24,.89),wood,.035)
    for a in [-1,1]:block('Marble end',(a*1.05,0,.57),(.30,.83,.94),stone,.035)
    for i in range(28):block('Bronze rib',(-.87+i*.064,-.427,.58),(.016,.03,.77),bronze,.005)
    block('Marble worktop',(0,0,1.08),(2.52,.92,.085),stone,.025)
    block('Lower warm line',(0,-.439,.15),(2.05,.022,.025),glow,.008)
    block('Upper warm line',(0,-.439,.98),(2.05,.022,.022),glow,.007)
    return export('reception')
report=[normalize('plant','potted_plant_02'),normalize('chair','modern_arm_chair_01'),normalize('table','modern_coffee_table_01'),desk()]
for key in ['marble','leather']:
    for p in (SRC/key).glob('*.jpg'):shutil.copy2(p,OUT/(key+'-'+p.name))
(OUT/'LICENSE.txt').write_text('Poly Haven CC0 assets: White Marble, Leather White, Potted Plant 02, Modern Arm Chair 01, Modern Coffee Table 01. https://polyhaven.com/license\nBERGER GLOBAL EXPO reception geometry: original project asset; incorporates CC0 marble.\n')
(OUT/'manifest.json').write_text(json.dumps(report,indent=2))
print(json.dumps(report,indent=2))
