import bpy,sys,math
import sys
root=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'image-2-3d-cloud/'
bpy.ops.wm.read_factory_settings(use_empty=True)
v=bpy.data.volumes.new('cloud');v.filepath=root+'volume/cloud.vdb';ok=v.grids.load()
print('VDB load',ok,'error:',v.grids.error_message);
for g in v.grids:
    g.load();print(' grid',g.name,g.data_type,'loaded',g.is_loaded)
ob=bpy.data.objects.new('cloudvol',v);bpy.context.scene.collection.objects.link(ob)
print('VDB bbox',[tuple(round(c,3) for c in ob.bound_box[i]) for i in (0,6)])
bpy.ops.import_scene.gltf(filepath=root+'mesh/cloud.glb')
m=[o for o in bpy.context.scene.objects if o.type=='MESH'][0];print('GLB',m.name,len(m.data.vertices),'verts',len(m.data.polygons),'tris','color attrs',[a.name for a in m.data.color_attributes])
# check normals point outward: mean dot(normal, pos-centroid)
import mathutils
cen=sum((vv.co for vv in m.data.vertices),mathutils.Vector())/len(m.data.vertices)
m.data.calc_normals_split() if hasattr(m.data,'calc_normals_split') else None
dots=[(p.normal.dot(p.center-cen)>0) for p in m.data.polygons];print('GLB faces outward fraction',round(sum(dots)/len(dots),3))
bpy.ops.wm.obj_import(filepath=root+'mesh/cloud.obj');print('OBJ objects',[o.name for o in bpy.context.selected_objects],len(bpy.context.selected_objects[0].data.vertices))
