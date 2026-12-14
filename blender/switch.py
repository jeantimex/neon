"""Black latching rocker on the rear shoulder. Profile dimensions are in mm."""
import bpy
from math import sin, cos, pi, atan, radians
from mathutils import Vector


def fit_switch(root):
    seat = Vector((0, .046, .028))
    axis = Vector((0, 1, .32)).normalized()
    pivot = seat + axis * .0025

    def part(name, points, faces, tone, roughness, moving=False):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([(-x*.001, h*.001, y*.001) for x,y,h in points], [], faces)
        mesh.update()
        mesh.polygons.foreach_set('use_smooth', [True]*len(faces))
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = root
        obj.location = pivot if moving else seat
        obj.rotation_euler.x = atan(.32) + (radians(15) if moving else 0)
        material = bpy.data.materials.new(name)
        material.use_nodes = True
        color = (tone, tone, tone*1.05, 1)
        material.diffuse_color = color
        bs = next(n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bs.inputs['Base Color'].default_value = color
        bs.inputs['Roughness'].default_value = roughness
        mesh.materials.append(material)

    def profile(name, sections, tone, roughness, moving=False):
        points, faces = [], []
        for w,h,r,d in sections:
            ring = []
            for corner,(sx,sy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
                for j in range(9):
                    a = pi/2*(corner+j/8)
                    x = sx*(w-r)+r*cos(a)
                    y = sy*(h-r)+r*sin(a)
                    ring.append((x,y,d+(.008*y*y if moving else 0)))
                if moving and corner in (1,3):
                    for step in range(1,24):
                        y = sy*(h-r)*(1-step/12)
                        ring.append((sx*w,y,d+.008*y*y))
            n = len(ring)
            start = len(points)
            if start:
                for i in range(n):
                    a,b = start+i,start+(i+1)%n
                    faces.append((a-n,b-n,b,a))
            points.extend(ring)
        if not moving:
            faces.append(tuple(range(start,start+n)))
        else:
            # Subdivide the face along the height for a shallow finger scoop.
            for i in range(8):
                faces.append((start+i,start+i+1,start+16-i,start+17-i))
                faces.append((start+41+i,start+42+i,start+57-i,start+58-i))
            for k in range(24):
                a,b = start+41-k,start+58+k
                faces.append((a,b,start+(59+k)%n,a-1))
        part(name, points, faces, tone, roughness, moving)

    profile('SwitchFrame', [
        (9.4,13.7,1.9,-4),(9.4,13.7,1.9,3.1),(9.3,13.6,1.8,3.55),
        (8.9,13.2,1.5,4.03),(8.55,12.85,1.2,4.15),(7.5,11.8,.9,4.15),
        (7.2,11.5,.7,3.95),(7.1,11.4,.6,3.7),(7.1,11.4,.6,2.3)],
        .009,.46)
    profile('SwitchRocker', [
        (6.55,9.75,1,-2.4),(6.55,9.75,1,2.85),(6.49,9.69,.94,3.1),
        (6.3,9.5,.75,3.3),(6.08,9.28,.56,3.38),(5.9,9.1,.45,3.38)],
        .013,.4,True)

    # Muted pad-printed I / O marks, no light source.
    ink = [(-.36,3.1),(.36,3.1),(.36,7.2),(-.36,7.2)]
    faces = [(0,1,2,3)]
    for i in range(48):
        a = i*pi/24
        ink.extend((r*cos(a),-5+r*sin(a)) for r in (1.72,2.36))
        j,k = 4+2*i,4+2*((i+1)%48)
        faces.append((j,j+1,k+1,k))
    part('SwitchInk',[(x,y,3.405+.008*y*y) for x,y in ink],faces,.39,.58,True)


if __name__ == '__main__':
    for name in ('SwitchGasket','SwitchBezel','SwitchCap','SwitchMark','SwitchFrame','SwitchRocker','SwitchInk'):
        old = bpy.data.objects.get(name)
        if old:
            bpy.data.objects.remove(old, do_unlink=True)
    fit_switch(bpy.data.objects['Google | Neon'])
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=bpy.data.filepath, compress=True)
