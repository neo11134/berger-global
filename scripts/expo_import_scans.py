"""Build a small, attributed pack of real HSRD-100 standing scans for EXPO.
Run with: blender -b --python scripts/expo_import_scans.py
Only the LOD2 meshes are downloaded; source photographs are never imported.
"""
import bpy
import json
import urllib.request
import pathlib
import tempfile
import zipfile
import math
from mathutils import Vector, Matrix
import sys
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from expo_scan_materials import repair_obj_references, require_photo_materials
from concurrent.futures import ThreadPoolExecutor

BASE = "https://huggingface.co/datasets/digitalrealitylab/HSRD-100/resolve/main/"
SOURCE = "https://huggingface.co/datasets/digitalrealitylab/HSRD-100"
OUT = pathlib.Path("assets/models/scans")
OUT.mkdir(parents=True, exist_ok=True)

def get(path):
    req = urllib.request.Request(BASE + path, headers={"User-Agent":"BERGER-EXPO-asset-builder/1.0"})
    with urllib.request.urlopen(req, timeout=60) as response:
        return response.read()

def inspect(row):
    try:
        pose = row["pose_id"]
        meta = json.loads(get(f'data/{row["person_id"]}/{pose}/metadata/pose_meta.json'))
        if meta.get("pose_type", "").lower() != "standing":
            return None
        outfit = " ".join(str(meta.get(k, "")) for k in ("outfit_type","clothing","upper_clothing")).lower()
        if any(k in outfit for k in ("swimwear","underwear","sportswear","costume","nude")):
            return None
        if not any(k in outfit for k in ("business","formal","suit","blazer","smart","casual","shirt","jacket","coat","sweater","trousers")):
            return None
        activity = meta.get("activity","").lower()
        role = "phone" if "phone" in activity else "documents" if any(k in activity for k in ("read","document","paper")) else "observe"
        if role=="observe" and not any(k in activity for k in ("stand","look","wait","relax","talk","conversation","pose","crossed","pocket")):
            return None
        return row, meta, role
    except Exception as e:
        print("Metadata skipped:", row.get("pose_id"), str(e))
        return None

rows = [json.loads(line) for line in get("manifest/poses.jsonl").decode().splitlines() if line.strip()]
with ThreadPoolExecutor(max_workers=4) as executor:
    candidates = [x for x in executor.map(inspect, rows) if x]
candidates.sort(key=lambda x: (not any(k in str(x[1]).lower() for k in ("business","formal","suit","blazer")), x[0]["pose_id"]))
selected = []
seen = set()
# Keep at most four distinct people, prioritize two per gender if available.
for sex in ("Female","Male"):
    for c in candidates:
        row, meta, role = c
        if row.get("sex") != sex or row["person_id"] in seen:
            continue
        if sum(x[0].get("sex")==sex for x in selected)>=2:
            break
        selected.append(c); seen.add(row["person_id"])
print("Matching standing scans:",len(candidates),"selected:",len(selected))
if not selected:
    raise RuntimeError("No matching business/formal standing scans. Do not substitute inappropriate poses.")

def build(row,meta,role):
    pose=row["pose_id"]
    with tempfile.TemporaryDirectory() as temp:
        root=pathlib.Path(temp)
        archive=root/"scan.zip"
        archive.write_bytes(get(row["files"]["lod2"]))
        with zipfile.ZipFile(archive) as z:
            for info in z.infolist():
                if not (root/info.filename).resolve().is_relative_to(root.resolve()):
                    raise RuntimeError("Unsafe archive entry")
            z.extractall(root)
        objs=list(root.rglob("*.obj"))
        if not objs: raise RuntimeError("Missing OBJ in "+pose)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        obj=repair_obj_references(max(objs,key=lambda p:p.stat().st_size),root)
        if hasattr(bpy.ops.wm,"obj_import"):
            bpy.ops.wm.obj_import(filepath=str(obj),forward_axis="NEGATIVE_Z",up_axis="Y")
        else:
            bpy.ops.import_scene.obj(filepath=str(obj),axis_forward="-Z",axis_up="Y")
        meshes=[o for o in bpy.context.scene.objects if o.type=="MESH"]
        if not meshes: raise RuntimeError("No mesh")
        # Export only the textured mesh, with a web-friendly 2K texture.
        images=require_photo_materials(meshes)
        if not images: raise RuntimeError("Missing photographic texture")
        for image in images:
            width,height=image.size
            if max(width,height)>2048:
                ratio=2048/max(width,height)
                image.scale(max(1,round(width*ratio)),max(1,round(height*ratio)))
            image.pack()
        bpy.context.view_layer.update()
        points=[o.matrix_world@Vector(v) for o in meshes for v in o.bound_box]
        lo=Vector(tuple(min(v[i] for v in points) for i in range(3)))
        hi=Vector(tuple(max(v[i] for v in points) for i in range(3)))
        size=hi-lo
        if size.y>max(size.x,size.z)*1.15:
            rotation=Matrix.Rotation(math.pi/2,4,"X")
            for o in meshes: o.matrix_world=rotation@o.matrix_world
            bpy.context.view_layer.update()
            points=[o.matrix_world@Vector(v) for o in meshes for v in o.bound_box]
            lo=Vector(tuple(min(v[i] for v in points) for i in range(3)))
            hi=Vector(tuple(max(v[i] for v in points) for i in range(3)))
            size=hi-lo
        if size.z <= 0 or size.z < max(size.x,size.y)*1.15:
            raise RuntimeError("Unverified scan orientation: "+str(size))
        center=Vector(((lo.x+hi.x)/2,(lo.y+hi.y)/2,lo.z))
        height=float(row.get("height") or 170)/100
        scale=height/size.z
        for o in meshes:
            matrix=o.matrix_world.copy()
            matrix.translation-=center
            matrix.translation*=scale
            for i in range(3):
                for j in range(3): matrix[i][j]*=scale
            o.matrix_world=matrix
        output=OUT/(pose+".glb")
        bpy.ops.export_scene.gltf(filepath=str(output.resolve()),export_format="GLB",export_animations=False)
        if output.stat().st_size>8*1024*1024:
            output.unlink()
            raise RuntimeError("GLB exceeds 8 MB web budget")
        return {"id":pose,"file":output.name,"role":role,"height":height,"source":SOURCE+"/tree/main/data/"+row["person_id"]+"/"+pose,"license":"CC BY 4.0","credit":"HSRD-100 by Digital Reality Lab (modified: GLB conversion and texture resize)"}

built=[]
for row,meta,role in selected:
    try:
        built.append(build(row,meta,role))
    except Exception as e:
        print("Scan conversion failed:",row["pose_id"],str(e))
if not built: raise RuntimeError("No actual scan converted; no manifest published")
(OUT/"manifest.json").write_text(json.dumps({"version":1,"models":built},indent=2),encoding="utf-8")
(OUT/"ATTRIBUTION.txt").write_text("HSRD-100 by Digital Reality Lab, licensed under CC BY 4.0. Modified: GLB conversion, scaling and texture resizing.\n"+SOURCE+"\nhttps://creativecommons.org/licenses/by/4.0/\n",encoding="utf-8")
print("Converted real scans:",len(built))
