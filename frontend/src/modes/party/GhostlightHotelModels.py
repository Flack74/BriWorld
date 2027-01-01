"""Original Ghostlight Hotel mascot asset builder (Blender 4.3).
Run: blender -b -t 2 -P GhostlightHotelModels.py -- /path/to/public/art
Produces two compact mesh/material-only glTF assets; no external textures.
"""
import bpy
import math
import pathlib
import sys
from mathutils import Vector

out=pathlib.Path(sys.argv[sys.argv.index("--")+1] if "--" in sys.argv else ".")
out.mkdir(parents=True,exist_ok=True)

def reset():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)

def mat(name, rgb, rough=.5, metal=0):
    m=bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*rgb,1)
    p.inputs["Roughness"].default_value=rough
    p.inputs["Metallic"].default_value=metal
    return m

lav=mat("Mist lavender",(.60,.53,.86),.42)
light=mat("Pearlescent violet",(.84,.75,.98),.36)
rose=mat("Warm blush",(.96,.44,.59),.65)
dark=mat("Midnight eyes",(.042,.032,.073),.34)
white=mat("Eye sparkle",(1,.94,.82),.3)
gold=mat("Hotel brass",(.85,.52,.16),.35,.5)
red=mat("Concierge maroon",(.38,.05,.12),.76)
red2=mat("Coat piping",(.61,.14,.18),.65)
grey=mat("Raccoon grey",(.33,.36,.44),.7)
cream=mat("Soft muzzle",(.91,.82,.69),.77)
mask=mat("Charcoal markings",(.12,.13,.19),.76)

def finish(o,name,m):
    o.name=name
    if m:o.data.materials.append(m)
    for poly in o.data.polygons:poly.use_smooth=True
    return o

def ell(name,loc,scale,m,rot=(0,0,0),seg=24,rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=rings,location=loc)
    o=bpy.context.object;o.scale=scale;o.rotation_euler=rot
    return finish(o,name,m)

def cyl(name,loc,radius,depth,m,scale=(1,1,1),rot=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=radius,depth=depth,location=loc,rotation=rot)
    o=bpy.context.object;o.scale=scale
    bevel=o.modifiers.new("Soft edges","BEVEL");bevel.width=.035;bevel.segments=2
    o.modifiers.new("Weighted normals","WEIGHTED_NORMAL")
    return finish(o,name,m)

def ring(name,loc,major,minor,m,scale=(1,1,1)):
    bpy.ops.mesh.primitive_torus_add(major_segments=32,minor_segments=8,location=loc,major_radius=major,minor_radius=minor)
    o=bpy.context.object;o.scale=scale
    return finish(o,name,m)

def capsule_between(name,a,b,r,m):
    v=Vector(b)-Vector(a);o=ell(name,(Vector(a)+Vector(b))/2,(r,r,v.length/2+r*.5),m)
    o.rotation_mode='QUATERNION';o.rotation_quaternion=v.to_track_quat('Z','Y')
    return o

def ghost_body():
    verts=[];faces=[];N=48
    # soft domed body, scalloped bottom and gently asymmetric hem
    profiles=[(.12,.39),(.2,.49),(.35,.51),(.60,.48),(.86,.42),(1.03,.34),(1.16,.20),(1.20,.01)]
    for i,(z,r) in enumerate(profiles):
        for k in range(N):
            a=2*math.pi*k/N
            scallop=(.075*math.cos(5*a)+.025*math.sin(3*a))*(1-i/2 if i<2 else 0)
            verts.append((r*math.cos(a),r*.84*math.sin(a),z+scallop))
    for i in range(len(profiles)-1):
        for k in range(N):faces.append((i*N+k,i*N+(k+1)%N,(i+1)*N+(k+1)%N,(i+1)*N+k))
    faces.append(tuple(reversed(range(N))))
    faces.append(tuple((len(profiles)-1)*N+k for k in range(N)))
    mesh=bpy.data.meshes.new("Scalloped body mesh");mesh.from_pydata(verts,[],faces);mesh.update()
    o=bpy.data.objects.new("Ghost body",mesh);bpy.context.collection.objects.link(o)
    finish(o,"Ghost body",lav)
    mod=o.modifiers.new("Soft silhouette","SUBSURF");mod.levels=1;mod.render_levels=1

def hat(z,r=.30):
    cyl("Hat crown",(0,0,z),r,.20,red,scale=(1,.90,1))
    ring("Hat gilt band",(0,0,z-.07),r*.98,.022,gold,(1,.9,1))
    ell("Hat peak",(0,-r*.73,z-.11),(r*.90,.19,.045),red)
    ell("Bell cap emblem",(0,-r*.9,z+.012),(.065,.025,.069),gold)
    ell("Tiny emblem inset",(0,-r*.99,z+.012),(.028,.02,.036),red2)
def eyes(z,y,spacing=.13):
    for x in [-spacing,spacing]:
        ell("Oval eye",(x,y,z),(.058,.028,.087),dark)
        ell("Eye highlight",(x-.013,y-.024,z+.03),(.015,.014,.022),white)
def mouth(y,z):
    capsule_between("Smile left",(-.06,y,z+.018),(0,y-.014,z-.017),.017,dark)
    capsule_between("Smile right",(0,y-.014,z-.017),(.06,y,z+.018),.017,dark)
def export(path):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_apply=True,
                              export_cameras=False,export_lights=False,export_texcoords=False,export_normals=True)

reset()
ghost_body()
for side in [-1,1]:
    arm=ell("Floating arm",(side*.44,-.015,.59),(.23,.12,.125),light,rot=(0,side*.35,side*.10))
    ell("Rosy cheek",(side*.225,-.335,.60),(.088,.02,.047),rose)
eyes(.76,-.366,.142);mouth(-.400,.558)
ring("Concierge collar",(0,0,.41),.435,.030,red2,(1,.8,1))
ell("Gold lapel pin",(0,-.36,.41),(.061,.04,.065),gold)
hat(1.21,.30)
export(out/"ghostlight-ghost.glb")

reset()
ell("Porter plush body",(0,0,.43),(.30,.24,.42),red)
ell("Porter head",(0,0,.97),(.37,.295,.33),grey)
for side in [-1,1]:
    ell("Round ear",(side*.29,0,1.22),(.145,.095,.145),grey)
    ell("Ear lining",(side*.29,-.067,1.22),(.094,.043,.097),rose)
    ell("Raccoon mask",(side*.14,-.25,1.00),(.155,.048,.105),mask,rot=(0,side*.18,0))
    ell("Plush boot",(side*.16,-.08,.08),(.13,.19,.10),mask)
    capsule_between("Coat sleeve",(side*.245,0,.65),(side*.38,-.05,.38),.10,red2)
    ell("Paw",(side*.39,-.06,.34),(.103,.082,.10),grey)
    capsule_between("Shoulder piping",(side*.19,-.19,.68),(side*.064,-.235,.43),.023,gold)
ell("Cream muzzle",(0,-.27,.89),(.20,.09,.14),cream)
ell("Small nose",(0,-.35,.94),(.068,.042,.038),dark)
eyes(1.016,-.285,.135)
mouth(-.348,.843)
for z in [.38,.48,.58]:ell("Coat button",(0,-.236,z),(.037,.025,.038),gold)
# Ringed expressive tail curves around the porter's side.
tail_points=[(.18,.18,.35),(.37,.31,.33),(.57,.32,.40),(.71,.26,.53),(.77,.18,.67),(.74,.10,.70)]
for i in range(len(tail_points)-1):capsule_between("Ringed tail",tail_points[i],tail_points[i+1],.12-i*.008,mask if i%2 else grey)
hat(1.36,.24)
export(out/"ghostlight-porter.glb")
