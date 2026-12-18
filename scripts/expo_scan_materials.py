"""Repair portable OBJ material references without inventing image data."""
import pathlib, re
import bpy

def repair_obj_references(obj, root):
    files=[p for p in root.rglob("*") if p.is_file()]
    def resolve(name, extensions):
        base=pathlib.PurePosixPath(name.replace(chr(92),"/")).name.casefold()
        matches=[p for p in files if p.name.casefold()==base and p.suffix.lower() in extensions]
        return matches[0] if len(matches)==1 else None
    original=obj.read_text(encoding="utf-8",errors="replace")
    material_names=set(re.findall(r"^usemtl\s+(.+)$",original,re.M))
    refs=re.findall(r"^mtllib\s+(.+)$",original,re.M)
    images=[p for p in files if p.suffix.lower() in (".png",".jpg",".jpeg",".tif",".tiff")]
    print("Archive material and texture entries:",[str(p.relative_to(root)) for p in files if p.suffix.lower() in (".mtl",".png",".jpg",".jpeg",".tif",".tiff")])
    mtls=[p for p in files if p.suffix.lower()==".mtl"]
    texture_dir=obj.parent/"expo_repaired_textures"
    texture_dir.mkdir(exist_ok=True)
    import shutil
    def local_texture(p):
        import hashlib
        name=hashlib.sha256(str(p.relative_to(root)).encode()).hexdigest()[:10]+p.suffix.lower()
        dest=texture_dir/name
        if not dest.exists(): shutil.copyfile(p,dest)
        return "expo_repaired_textures/"+name
    mtl=resolve(refs[0].strip(),{".mtl"}) if len(refs)==1 else None
    if mtl is None and len(mtls)==1: mtl=mtls[0]
    repaired=[]; diffuse=0
    if mtl:
        for line in mtl.read_text(encoding="utf-8",errors="replace").splitlines():
            if re.match(r"^(map_\w+|bump|norm)\s+",line,re.I):
                key,value=line.split(None,1)
                # Resolve only known image names; preserve map options before the filename.
                matches=[p for p in images if value.replace(chr(92),"/").casefold().rstrip('"').endswith(p.name.casefold())]
                if len(matches)==1:
                    repaired.append(key+" "+local_texture(matches[0]))
                    if key.lower()=="map_kd": diffuse+=1
                else: print("Unresolved material image:",key,value)
            else: repaired.append(line)
    if not diffuse:
        colors=[p for p in images if re.search(r"diffuse|albedo|base.?colou?r|texture|tex|_color|_colour",p.stem,re.I) and not re.search(r"normal|rough|metal|spec|ao|ambient|mask|bump|displace|opacity",p.stem,re.I)]
        if len(images)==1: colors=images
        if len(colors)!=1 or len(material_names)!=1: raise RuntimeError("Cannot uniquely identify original diffuse texture/material")
        name=next(iter(material_names))
        repaired=["newmtl "+name,"Kd 1 1 1","map_Kd "+local_texture(colors[0])]
    fixed=obj.parent/"expo_repaired.mtl"
    fixed.write_text("\n".join(repaired)+"\n",encoding="utf-8")
    original=re.sub(r"^mtllib\s+.+$","mtllib expo_repaired.mtl",original,count=1,flags=re.M)
    if not refs: original="mtllib expo_repaired.mtl\n"+original
    fixed_obj=obj.parent/"expo_repaired.obj"
    fixed_obj.write_text(original,encoding="utf-8")
    return fixed_obj

def require_photo_materials(meshes):
    used=set()
    for obj in meshes:
        if not obj.data.uv_layers: raise RuntimeError("Scan lacks UV coordinates")
        for material in obj.data.materials:
            if not material or not material.use_nodes: continue
            for node in material.node_tree.nodes:
                if node.type=="BSDF_PRINCIPLED":
                    for link in node.inputs["Base Color"].links:
                        texture=link.from_node
                        if texture.type=="TEX_IMAGE" and texture.image and texture.image.size[0]>0: used.add(texture.image)
    if not used: raise RuntimeError("Original photographic texture not connected to base color")
    return list(used)
