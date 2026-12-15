"""Import Artec 3D Car, CC BY 4.0, into a compact static web exhibit.
Source page: https://www.artec3d.com/3d-models/car
Run: blender -b --python-exit-code 1 --python scripts/expo_import_car_scan.py
The archive is downloaded to temporary storage, never committed.
"""
import bpy
import pathlib, tempfile, zipfile, urllib.request, shutil, json, math
from mathutils import Vector
URL="https://prod-cdn.artec3d.com/content-hub-3dmodels/car_pbr.zip?VersionId=1Lp6IRqf206Efx79y89CEUesGyliWR7S"
SOURCE="https://www.artec3d.com/3d-models/car"
OUT=pathlib.Path("assets/models/automotive-scans")
OUT.mkdir(parents=True,exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
    root=pathlib.Path(tmp)
    archive=root/"car.zip"
    req=urllib.request.Request(URL,headers={"User-Agent":"BERGER-EXPO-asset-builder/1.0"})
    with urllib.request.urlopen(req,timeout=180) as response, archive.open("wb") as file:
        shutil.copyfileobj(response,file,1024*1024)
    with zipfile.ZipFile(archive) as z:
        if sum(i.file_size for i in z.infolist())>3*1024**3: raise RuntimeError("Archive exceeds budget")
        for i in z.infolist():
            if not (root/i.filename).resolve().is_relative_to(root.resolve()): raise RuntimeError("Unsafe path")
        z.extractall(root)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    gltfs=list(root.rglob("*.glb"))+list(root.rglob("*.gltf"))
    objs=list(root.rglob("*.obj"))
    fbxs=list(root.rglob("*.fbx"))
    if gltfs:
        bpy.ops.import_scene.gltf(filepath=str(max(gltfs,key=lambda p:p.stat().st_size)))
    elif objs:
        obj=max(objs,key=lambda p:p.stat().st_size)
        if hasattr(bpy.ops.wm,"obj_import"): bpy.ops.wm.obj_import(filepath=str(obj),forward_axis="NEGATIVE_Z",up_axis="Y")
        else: bpy.ops.import_scene.obj(filepath=str(obj),axis_forward="-Z",axis_up="Y")
    elif fbxs:
        bpy.ops.import_scene.fbx(filepath=str(max(fbxs,key=lambda p:p.stat().st_size)))
    else: raise RuntimeError("No supported mesh format in archive")
    meshes=[o for o in bpy.context.scene.objects if o.type=="MESH"]
    if not meshes: raise RuntimeError("No mesh")
    bpy.context.view_layer.update()
    def bounds():
        points=[o.matrix_world@Vector(v) for o in meshes for v in o.bound_box]
        lo=Vector(tuple(min(v[i] for v in points) for i in range(3)))
        hi=Vector(tuple(max(v[i] for v in points) for i in range(3)))
        return lo,hi
    lo,hi=bounds()
    size=hi-lo
    if not (max(size.x,size.y)>size.z*2 and min(size.x,size.y)>size.z*.9): raise RuntimeError("Car orientation must be reviewed: "+str(size))
    if size.x>size.y:
        from mathutils import Matrix
        rotation=Matrix.Rotation(math.pi/2,4,"Z")
        originals={o:o.matrix_world.copy() for o in meshes}
        for o in meshes: o.matrix_world=rotation@originals[o]
        bpy.context.view_layer.update()
    lo,hi=bounds()
    size=hi-lo
    center=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z))
    scale=4.4/size.y
    originals={o:o.matrix_world.copy() for o in meshes}
    for o in meshes:
        matrix=originals[o]
        matrix.translation=(matrix.translation-center)*scale
        for i in range(3):
            for j in range(3): matrix[i][j]*=scale
        o.matrix_world=matrix
    bpy.context.view_layer.update()
    # Decimate geometry while preserving material assignments and UV coordinates.
    total=sum(len(o.data.polygons) for o in meshes)
    for o in meshes:
        bpy.context.view_layer.objects.active=o
        if total>100000:
            modifier=o.modifiers.new("Web optimization","DECIMATE")
            modifier.ratio=min(1,100000/total)
            bpy.ops.object.modifier_apply(modifier=modifier.name)
    images=[i for i in bpy.data.images if i.type=="IMAGE" and i.size[0]>0]
    if not images: raise RuntimeError("Missing photographic textures; do not publish")
    output=OUT/"artec-car.glb"
    for resolution in (2048,1024,512):
        for image in images:
            width,height=image.size
            if max(width,height)>resolution:
                factor=resolution/max(width,height)
                image.scale(max(1,round(width*factor)),max(1,round(height*factor)))
            image.pack()
        bpy.ops.export_scene.gltf(filepath=str(output.resolve()),export_format="GLB",export_animations=False)
        if output.stat().st_size<=8*1024*1024: break
    if output.stat().st_size>8*1024*1024:
        output.unlink()
        raise RuntimeError("Scan exceeds 8 MB web budget")
    (OUT/"manifest.json").write_text(json.dumps({"version":1,"models":[{"file":"artec-car.glb","kind":"car","source":SOURCE,"license":"CC BY 4.0","credit":"Car by Artec 3D; modified: decimation, scaling, texture resizing and GLB conversion"}]},indent=2))
    (OUT/"ATTRIBUTION.txt").write_text("Car by Artec 3D, CC BY 4.0. Modified: decimation, scaling, texture resizing and GLB conversion.\n"+SOURCE+"\nhttps://creativecommons.org/licenses/by/4.0/\n")
    print("Validated file size:",output.stat().st_size)
