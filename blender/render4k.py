import bpy as b
s=b.context.scene
prefs=b.context.preferences.addons['cycles'].preferences
prefs.compute_device_type='OPTIX'
prefs.get_devices()
for d in prefs.devices:d.use=d.type=='OPTIX'
s.cycles.device='GPU'
s.cycles.samples=128
s.cycles.use_adaptive_sampling=True
s.cycles.adaptive_threshold=.012
s.cycles.use_denoising=True
s.render.resolution_percentage=100
s.render.resolution_x=3840
s.render.resolution_y=2160
s.render.image_settings.file_format='PNG'
s.render.image_settings.color_mode='RGB'
for camera,name in [('Photo | matched','Lamp'),('Detail | lettering','Letters'),('Macro | coating','Phosphor')]:
 s.camera=b.data.objects[camera]
 s.render.filepath=b.path.abspath('//renders/'+name+'-4K.png')
 b.ops.render.render(write_still=True)
