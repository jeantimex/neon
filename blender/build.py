import bpy as b, math, json, os, sys
from mathutils import Vector as V, Matrix
from math import sin,cos,pi
D=os.path.dirname(os.path.abspath(__file__))
os.chdir(D)
b.ops.wm.read_factory_settings(use_empty=True)
S=b.context.scene
S.render.engine='CYCLES'
S.cycles.samples=12
S.cycles.use_denoising=True
cp=b.context.preferences.addons['cycles'].preferences
try:
 cp.compute_device_type='OPTIX'
 cp.get_devices()
 for d in cp.devices:d.use=d.type=='OPTIX'
 if any(d.use for d in cp.devices):S.cycles.device='GPU'
except Exception as ex: print(ex)
S.view_settings.view_transform='Standard'
S.render.resolution_x=2128;S.render.resolution_y=1197
S.render.resolution_percentage=50
S.world=b.data.worlds.new('Softbox room')
S.world.color=(.19,.21,.25)
unit=.000155
def vec(x):return V(x)*unit
def link(obj):
 S.collection.objects.link(obj);return obj
root=link(b.data.objects.new('Google | Neon',None))
root.empty_display_size=.03
root['marso_poly_path']='high'
root['marso_path_basis']='Close-up tabletop replica'
def mat(name,col,rough=.3,metal=.1,light=False,grain=False):
 m=b.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*col,1)
 nt=m.node_tree; new=nt.nodes.new;wire=nt.links.new
 bs=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED')
 def put(k,x):bs.inputs[k].default_value=x
 put('Base Color',(*col,1));put('Metallic',metal);put('Roughness',rough)
 if grain:
  tex=new('ShaderNodeTexNoise');tex.location=(-550,-160);tex.inputs['Scale'].default_value=350
  bump=new('ShaderNodeBump');bump.location=(-280,-150);bump.inputs['Strength'].default_value=.24;bump.inputs['Distance'].default_value=.00043
  wire(tex.outputs[0],bump.inputs['Height']);wire(bump.outputs[0],bs.inputs['Normal'])
 if light:
  put('Specular IOR Level',.48);put('Coat Weight',.26);put('Coat Roughness',.16)
  layer=new('ShaderNodeLayerWeight');layer.location=(-610,70)
  ramp=new('ShaderNodeValToRGB');ramp.location=(-380,80)
  cr=ramp.color_ramp
  cr.elements.new(.52)
  for el,x,q in zip(cr.elements,[0,.52,1],[1,.39,.075]):
   el.position=x;el.color=(*(k*q for k in col),1)
  wire(layer.outputs['Facing'],ramp.inputs[0]);emit=new('ShaderNodeEmission');emit.location=(0,300)
  wire(ramp.outputs[0],emit.inputs[0]);emit.inputs[1].default_value=5.6
  mix=new('ShaderNodeMixShader');mix.location=(320,180);mix.inputs[0].default_value=.23
  wire(emit.outputs[0],mix.inputs[1]);wire(bs.outputs[0],mix.inputs[2])
  out=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL');out.location=(1080,180)
  # Signed coating distance is in millimetres along the tube, not world axes.
  edge=new('ShaderNodeAttribute');edge.attribute_name='Coating_mm';edge.location=(-630,-320)
  coord=new('ShaderNodeTexCoord');coord.location=(-1050,-610)
  noise=new('ShaderNodeTexNoise');noise.location=(-800,-610)
  noise.inputs['Scale'].default_value=310
  noise.inputs['Detail'].default_value=4
  noise.inputs['Roughness'].default_value=.62
  wire(coord.outputs['Object'],noise.inputs['Vector'])
  ripple=new('ShaderNodeMath');ripple.operation='MULTIPLY_ADD';ripple.location=(-550,-630)
  ripple.inputs[1].default_value=6;ripple.inputs[2].default_value=-3
  wire(noise.outputs['Fac'],ripple.inputs[0])
  dist=new('ShaderNodeMath');dist.operation='ADD';dist.location=(-320,-410)
  wire(edge.outputs['Fac'],dist.inputs[0]);wire(ripple.outputs[0],dist.inputs[1])
  fade=new('ShaderNodeMapRange');fade.location=(270,-270);fade.interpolation_type='SMOOTHERSTEP'
  fade.label='Phosphor falloff (mm)'
  fade.inputs['From Min'].default_value=-8;fade.inputs['From Max'].default_value=5
  wire(dist.outputs[0],fade.inputs['Value'])
  density=new('ShaderNodeMath');density.operation='POWER';density.location=(490,-210)
  density.inputs[1].default_value=1.7;wire(fade.outputs[0],density.inputs[0])
  smoke=new('ShaderNodeBsdfPrincipled');smoke.location=(510,-510)
  src=next(n for n in dark.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
  for key in ('Base Color','Metallic','Roughness'):smoke.inputs[key].default_value=src.inputs[key].default_value
  blend=new('ShaderNodeMixShader');blend.location=(800,180)
  wire(density.outputs[0],blend.inputs[0]);wire(smoke.outputs[0],blend.inputs[1])
  wire(mix.outputs[0],blend.inputs[2]);wire(blend.outputs[0],out.inputs[0])
 return m
dark=mat('Blackout | smoked lacquer',(.045,.044,.052),.24,.49)
palette=[dark]+[mat(label,rgb,.24,.15,True) for label,rgb in [('01 | Azure',(.0004,.203,1)),('02 | Scarlet',(1,.001,.001)),('03 | Gold',(1,.49,.0003)),('04 | Jade',(.0003,.86,.135))]]
iron=mat('Graphite | fine grain',(.085,.083,.088),.39,.4,grain=True)
boot=mat('Bakelite',(.009,.009,.012),.25,.18)
steel=mat('Gunmetal',(.07,.075,.085),.29,.63)
def mesh(name,verts,faces,mats,part=True):
 me=b.data.meshes.new(name);me.from_pydata(verts,[],faces);me.update()
 ob=link(b.data.objects.new(name,me))
 if part:ob.parent=root
 for m in mats:me.materials.append(m)
 me.polygons.foreach_set('use_smooth',[True]*len(faces))
 return ob
def rings(n,m):return [(i*m+j,i*m+(j+1)%m,(i+1)*m+(j+1)%m,(i+1)*m+j) for i in range(n-1) for j in range(m)]
A,r,marks,controls=json.load(open('tube.json'))
A=list(map(vec,A))
verts=[];idx=[];M=40
length=[0.]
for a,bp in zip(A,A[1:]):length.append(length[-1]+1000*(bp-a).length)
zones=[(length[i],length[j],m) for (i,m),(j,_) in zip(marks,marks[1:]) if m]
coverage=[]
normal=V((1,0,0));last=V((0,0,1));mi=0
for i,x in enumerate(A):
 t=(A[min(i+1,len(A)-1)]-A[max(0,i-1)]).normalized()
 normal=(last.rotation_difference(t)@normal).normalized()
 side=t.cross(normal);last=t
 for j in range(M):
  a=j*2*pi/M
  verts.append(x+(cos(a)*normal+sin(a)*side)*r[i]*unit)
 distance,material=max((min(length[i]-lo,hi-length[i]),m) for lo,hi,m in zones)
 coverage.extend([distance]*M)
 mi=material if distance>-14 else 0
 if i<len(A)-1:idx.extend([mi]*M)
ob=mesh('01 | Continuous glass • G o o g l e',verts,rings(len(A),M),palette)
ob.data.polygons.foreach_set('material_index',idx)
ob.data.attributes.new('Coating_mm','FLOAT','POINT').data.foreach_set('value',coverage)
ob['route']='Base L > G > clockwise red > clockwise yellow > g tail to bowl > l > e > Base R'
cu=b.data.curves.new('Bending guide','CURVE');cu.dimensions='3D'
sp=cu.splines.new('BEZIER')
ids=list(range(0,len(A)-1,6))+[len(A)-1]
sp.bezier_points.add(len(ids)-1)
for bp,k in zip(sp.bezier_points,ids):
 bp.co=A[k];bp.handle_left_type=bp.handle_right_type='AUTO';bp.radius=r[k]/34
guide=link(b.data.objects.new('02 | Centerline • Bézier',cu));guide.parent=root;guide.hide_render=True;guide.hide_set(True)
def lathe(name,prof,material,x=0,y=0,m=128):
 vv=[vec((x+rr*cos(j*2*pi/m),y+rr*sin(j*2*pi/m),z)) for rr,z in prof for j in range(m)]
 return mesh(name,vv,rings(len(prof),m),[material])
lathe('03 | Weighted pedestal',[(.1,2),(315,2),(340,3),(352,7),(361,14),(365,25),(364,36),(358,48),(348,58),(333,66),(320,70),(316,74),(316,83),(317,112),(315,143),(309,174),(298,207),(282,240),(263,269),(242,295),(218,317),(190,336),(164,347),(148,350),(139,351),(130,353),(.1,353)],iron)
lathe('04 | Sole seam',[(340,0),(347,2),(350,7),(340,10)],boot)
for x,label in [(controls[0][0],'L'),(controls[-1][0],'R')]:
 lathe(label+' | Socket',[(66,331),(68,349),(67,357),(62,369),(59,468),(58,477),(55,481),(46,481),(44,478),(44,455)],iron,x,0,80)
 lathe(label+' | Insulator',[(45,450),(44,483),(41,499),(41,601),(39,610),(35,612),(33,608)],boot,x,0,80)
 lathe(label+' | Ferrule',[(37,599),(38,602),(38,614),(37,616),(33,616)],steel,x,0,80)
mesh('Studio | Slate',[vec((x,y,-1)) for x,y in [(-90000,-90000),(90000,-90000),(90000,90000),(-90000,90000)]],[(0,1,2,3)],[mat('Slate',(.044,.041,.04),.48,.16,grain=True)],False)
import runpy
runpy.run_path(os.path.join(D,'switch.py'))['fit_switch'](root)
def aim(o,target):o.rotation_euler=(vec(target)-o.location).to_track_quat('-Z','Y').to_euler()
def soft(name,xyz,power,size,color):
 l=b.data.lights.new(name,'AREA');l.energy=power;l.size=size;l.color=color
 o=link(b.data.objects.new(name,l));o.location=vec(xyz);aim(o,(0,0,600))
soft('Window',(-2400,-1600,2950),5,.29,(1,.88,.76))
soft('Fill',(2450,-1290,1560),3,.26,(.62,.84,1))
soft('Edge',(-530,1870,2740),2.6,.44,(1,.89,.76))
def camera(name):
 o=link(b.data.objects.new(name,b.data.cameras.new(name)));o.data.clip_start=.005;o.data.lens=4700*36/4256;return o
cam=camera('Photo | matched')
rot=Matrix.Rotation(math.radians(-10),3,'Z') @ Matrix.Rotation(math.radians(74),3,'X')
cam.location=rot@vec((-10,818,4700));cam.rotation_euler=rot.to_euler()
S.camera=cam
rear=camera('Reverse | routing');rear.location=vec((2380,3770,2250));aim(rear,(0,0,930))
comp=b.data.node_groups.new('Neon | Diffusion','CompositorNodeTree')
S.compositing_node_group=comp
comp.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
rl=comp.nodes.new('CompositorNodeRLayers');rl.location=(-500,0)
gl=comp.nodes.new('CompositorNodeGlare')
gl.inputs['Type'].default_value='Fog Glow'
gl.inputs['Quality'].default_value='High'
print([(k.name,str(k.default_value)) for k in gl.inputs if hasattr(k,'default_value')])
gl.inputs['Threshold'].default_value=1.3
gl.inputs['Strength'].default_value=.25
gl.inputs['Size'].default_value=.32
output=comp.nodes.new('NodeGroupOutput');output.location=(350,0)
comp.links.new(rl.outputs['Image'],gl.inputs[0]);comp.links.new(gl.outputs[0],output.inputs[0])
def shot(camera,filename):
 S.camera=camera
 S.render.filepath=os.path.join(D,filename+'.png')
 b.ops.render.render(write_still=True)
from mathutils.bvhtree import BVHTree
import bmesh
bm=bmesh.new();bm.from_mesh(ob.data)
tree=BVHTree.FromBMesh(bm)
hits=[(i,j) for i,j in tree.overlap(tree) if abs(i//M-j//M)>1]
print('Tube intersections:',len(hits),'Lamp height',max(v.co.z for v in ob.data.vertices))
assert not hits
bm.free()
S.cycles.preview_samples=16
S.cycles.use_preview_denoising=True
S.cycles.samples=36
S.render.resolution_percentage=100
macro=camera('Macro | coating')
macro.location=vec((-120,900,880));aim(macro,(-345,-64,1200))
macro.data.lens=90
shot(macro,'Coating')
shot(rear,'Back')
close=camera('Detail | lettering')
close.location=cam.location;close.rotation_euler=cam.rotation_euler
close.data.lens=cam.data.lens*1.8
close.data.shift_y=.19
shot(close,'Detail')
shot(cam,'Google')
S.render.filepath='//Google.png'
for area in b.context.screen.areas:
 if area.type=='VIEW_3D':
  space=area.spaces.active
  space.overlay.show_overlays=False
  space.region_3d.view_distance=.52
  space.region_3d.view_location=vec((0,0,875))
  space.region_3d.view_perspective='CAMERA'
  space.region_3d.view_camera_zoom=-17
  space.shading.type='RENDERED'
  space.shading.color_type='MATERIAL'
  space.shading.light='STUDIO'
  space.clip_start=.001
cam.data.passepartout_alpha=1
b.context.view_layer.objects.active=ob
b.ops.wm.save_as_mainfile(filepath=os.path.join(D,'GoogleNeon-Phosphor.blend'),compress=True)

