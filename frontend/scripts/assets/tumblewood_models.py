"""Generate original low-poly Tumblewood props and animal visitors.
Run: blender -b -t 1 -P frontend/scripts/assets/tumblewood_models.py -- frontend/public/models/tumblewood/props.glb
"""
import bpy, math, sys, random
from mathutils import Vector
random.seed(23)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
for item in list(bpy.data.materials):bpy.data.materials.remove(item)
palette={}
def mat(name,hexval,rough=.83,metal=0):
    if name in palette:return palette[name]
    m=bpy.data.materials.new(name)
    def srgb_to_linear(c):return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
    m.diffuse_color=tuple(srgb_to_linear(int(hexval[i:i+2],16)/255) for i in (0,2,4))+(1,)
    m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF"); p.inputs['Base Color'].default_value=m.diffuse_color
    p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    palette[name]=m;return m
M=lambda n,h:mat(n,h)
wood=M('Warm bark','7B4D35'); woodlight=M('Honey timber','BD8950'); wooddark=M('Walnut','493A31')
leaf=M('Olive leaf','73945A');leaf2=M('Spring leaf','B1BC62');leaf3=M('Deep pine','426D5D')
sand=M('Pale path','E8C899'); cream=M('Ivory','F5EAD0'); water=mat('Pond glazed blue','63B6B9',.36)
stone=M('Stone','8C9183'); stone2=M('Pale stone','BDC0AB'); black=M('Eyes','252F2D')
pink=M('Wildflower pink','D998A9'); yellow=M('Pollen','E8BD54'); purple=M('Lavender','9987BD')
grass=M('Grass','92B36E'); green=M('Soft fern','4D8062'); orange=M('Fox rust','C47345')
scarf=M('Ochre cloth','D4A94F'); blue=M('Overalls','608F8E')
def root(name):
    obj=bpy.data.objects.new(name,None);bpy.context.scene.collection.objects.link(obj);return obj
def attach(obj,parent,name,material):
    obj.name=parent.name+'_'+name
    obj.parent=parent
    obj.data.materials.append(material)
    return obj
def ell(parent,name,xyz,s,material,rot=None,seg=14,rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=rings,radius=1,location=xyz)
    obj=bpy.context.object;obj.scale=s
    if rot:obj.rotation_euler=rot
    for p in obj.data.polygons:p.use_smooth=True
    return attach(obj,parent,name,material)
def cube(parent,name,xyz,s,material,bevel=.025,rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
    obj=bpy.context.object;obj.dimensions=s
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if rot:obj.rotation_euler=rot
    if bevel:
        mod=obj.modifiers.new('Soft bevel','BEVEL');mod.width=bevel;mod.segments=2
        mod=obj.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return attach(obj,parent,name,material)
def cone(parent,name,xyz,r1,r2,depth,material,vertices=12,rot=None):
    bpy.ops.mesh.primitive_cone_add(vertices=vertices,radius1=r1,radius2=r2,depth=depth,location=xyz)
    obj=bpy.context.object
    if rot:obj.rotation_euler=rot
    return attach(obj,parent,name,material)
def rod(parent,name,a,b,r,material,vertices=10):
    va=Vector(a);vb=Vector(b);vec=vb-va
    obj=cone(parent,name,(va+vb)/2,r,r,vec.length,material,vertices)
    obj.rotation_euler=vec.to_track_quat('Z','Y').to_euler();return obj
def torus(parent,name,xyz,r,minor,material,scale=(1,1,1),rot=None):
    bpy.ops.mesh.primitive_torus_add(major_segments=20,minor_segments=8,location=xyz,major_radius=r,minor_radius=minor)
    obj=bpy.context.object;obj.scale=scale
    if rot:obj.rotation_euler=rot
    return attach(obj,parent,name,material)
# A compact, deliberately simplified set; geometry reused per tile by Three.js.
p=root('tree');cone(p,'trunk',(0,0,.25),.09,.055,.5,wood,10)
for j,(x,y,z,s) in enumerate([(-.15,0,.57,.25),(.16,.015,.60,.26),(0,.11,.82,.29),(-.05,-.12,.78,.23),(.14,-.09,.85,.18)]):
    ell(p,'canopy%d'%j,(x,y,z),(s,s*.88,s*.92),[leaf,leaf2,leaf,leaf3,leaf2][j],seg=10,rings=6)
for j,(x,y) in enumerate([(-.2,.1),(.16,.18),(.15,-.19),(-.12,-.2)]):
    cone(p,'root%d'%j,(x*.55,y*.55,.04),.07,.025,.14,wood,8,rot=(.55,0,math.atan2(y,x)))
p=root('flowers')
for j,(x,y) in enumerate([(-.24,-.16),(-.02,-.22),(.2,-.13),(.18,.17),(-.18,.18),(0,.02)]):
    height=.17+random.random()*.12;rod(p,'stem%d'%j,(x,y,.02),(x,y,height),.018,green)
    for k in range(5):
        a=k*math.tau/5;ell(p,f'petal{j}_{k}',(x+.048*math.cos(a),y+.048*math.sin(a),height),(.048,.035,.026),[pink,purple,cream][j%3],rot=(0,0,a),seg=8,rings=5)
    ell(p,'centre%d'%j,(x,y,height+.01),(.026,.026,.024),yellow,seg=8,rings=5)
    ell(p,'leaf%d'%j,(x-.035,y,.08),(.045,.017,.016),leaf)
p=root('pond');ell(p,'water',(0,0,.045),(.385,.30,.052),water)
for j in range(11):
    a=j*math.tau/11;x=.367*math.cos(a);y=.292*math.sin(a)
    ell(p,'roundstone%d'%j,(x,y,.06),(.07,.052,.055),stone if j%3 else stone2,seg=9,rings=5)
for j,(x,y) in enumerate([(-.11,.09),(.19,-.05)]):
    ell(p,'lily%d'%j,(x,y,.105),(.083,.058,.012),green)
    ell(p,'blossom%d'%j,(x,y,.126),(.035,.035,.022),pink)
for j in range(4):
    rod(p,'reed%d'%j,(-.3,-.15+j*.05,.04),(-.31,-.16+j*.05,.22+j*.018),.014,leaf3)
p=root('bench')
for x in (-.225,.225):
    cube(p,'leg'+str(x),(x,-.065,.105),(.07,.075,.19),wooddark)
    cube(p,'backleg'+str(x),(x,.105,.20),(.062,.07,.39),wooddark,.015)
for j in range(3):
    cube(p,'seat'+str(j),(0,-.117+j*.079,.22),(.59,.068,.055),woodlight,.018)
for j in range(2):
    cube(p,'back'+str(j),(0,.135,.31+j*.09),(.59,.05,.065),woodlight,.017)
for x in (-.29,.29):
    rod(p,'arm'+str(x),(x,-.12,.3),(x,.12,.3),.026,wooddark)
p=root('kiosk')
cube(p,'counter',(0,0,.19),(.59,.44,.37),woodlight,.035)
cube(p,'front',(0,-.23,.19),(.46,.025,.24),cream,.02)
cube(p,'surface',(0,-.025,.40),(.68,.49,.06),wooddark,.025)
for x in (-.28,.28):
    for y in (-.18,.18):cube(p,'post'+str(x)+str(y),(x,y,.59),(.045,.045,.36),wood,.01)
for j in range(6):
    x=-.30+j*.12
    cube(p,'awning'+str(j),(x,0,.82),(.119,.60,.075),cream if j%2 else leaf3,.015,rot=(math.radians(6),0,0))
    cube(p,'valance'+str(j),(x,-.293,.76),(.119,.03,.09),cream if j%2 else leaf3,.015)
cube(p,'sign',(0,-.24,.54),(.28,.035,.118),woodlight,.02)
for j in range(2):
    cone(p,'cup'+str(j),(-.08+j*.17,-.14,.465),.039,.052,.09,cream,10)
p=root('rock')
for j,(x,y,s) in enumerate([(-.15,.08,.22),(.19,.02,.17),(.02,-.16,.14)]):
    ell(p,'stone%d'%j,(x,y,s*.55),(s,s*.87,s*.73),stone if j%2 else stone2,seg=7,rings=4)
    ell(p,'moss%d'%j,(x-.035,y,s*1.1),(s*.55,s*.48,.035),leaf,seg=8,rings=4)
p=root('gate')
for x in (-.32,.32):
    cone(p,'post'+str(x),(x,0,.30),.05,.055,.60,woodlight,10)
    ell(p,'knob'+str(x),(x,0,.62),(.071,.071,.065),wooddark)
cube(p,'sign',(0,0,.59),(.56,.08,.15),green,.035)
cube(p,'signframe',(0,.04,.59),(.61,.033,.19),woodlight,.024)
# Sign leaf sits on the outward/front face.
ell(p,'emblem',(0,-.053,.59),(.105,.013,.052),cream,rot=(0,-.25,.2))
for x in (-.38,.38):
    ell(p,'bush'+str(x),(x,.04,.10),(.115,.10,.12),leaf,seg=10,rings=6)
def animal(name,kind,bodycol,facecol,outfit):
    p=root(name)
    # Y negative is front. Tiny body and oversized head give readable silhouettes.
    ell(p,'torso',(0,0,.235),(.13,.11,.16),bodycol)
    ell(p,'shirt',(0,-.009,.22),(.133,.112,.105),outfit)
    ell(p,'head',(0,-.005,.455),(.19,.155,.17),bodycol)
    ell(p,'cheeks',(0,-.124,.426),(.132,.052,.086),facecol)
    for x in (-.14,.14):
        ell(p,'arm'+str(x),(x,-.008,.237),(.052,.055,.09),bodycol,rot=(0,x*2,0))
    for x in (-.077,.077):ell(p,'foot'+str(x),(x,-.034,.063),(.061,.092,.053),bodycol)
    if kind=='fox' or kind=='cat':
        for x in (-.119,.119):
            cone(p,'ear'+str(x),(x,.007,.615),.072,.006,.175,bodycol,vertices=3,rot=(0,x*.5,math.radians(30)))
            cone(p,'inner'+str(x),(x,-.028,.619),.036,.001,.105,facecol,vertices=3,rot=(0,x*.5,math.radians(30)))
        ell(p,'tail',(0,.13,.23),(.09,.19,.08),bodycol,rot=(.35,0,.2))
        ell(p,'tailtip',(0,.265,.245),(.07,.07,.065),facecol)
    elif kind=='rabbit':
        for x in (-.082,.082):
            ell(p,'ear'+str(x),(x,.01,.675),(.055,.04,.164),bodycol,rot=(0,x*2,0))
            ell(p,'inner'+str(x),(x,-.025,.68),(.026,.012,.11),pink,rot=(0,x*2,0))
        ell(p,'tail',(0,.13,.15),(.07,.07,.06),facecol)
    elif kind=='duck':
        ell(p,'bill',(0,-.17,.421),(.09,.075,.035),yellow)
        ell(p,'tuft',(0,0,.627),(.04,.035,.056),yellow,rot=(.3,0,0))
    elif kind=='frog':
        for x in (-.11,.11):
            ell(p,'eyehood'+str(x),(x,-.01,.59),(.074,.071,.073),bodycol)
    else:
        for x in (-.15,.15):
            ell(p,'ear'+str(x),(x,.005,.565),(.074,.05,.07),bodycol)
            ell(p,'inner'+str(x),(x,-.036,.57),(.041,.012,.038),facecol)
        if kind=='otter':ell(p,'tail',(0,.155,.115),(.06,.19,.053),bodycol)
        elif kind=='hedgehog':
            for j in range(12):
                a=j*math.tau/12;ell(p,'spine%d'%j,(.13*math.sin(a),.105,.39+.125*math.cos(a)),(.075,.06,.09),wooddark,rot=(0,a,0),seg=8,rings=4)
    eyey=-.142;eyez=.49
    if kind=='frog':eyez=.61;eyey=-.069
    for x in (-.072,.072):
        ell(p,'eye'+str(x),(x,eyey,eyez),(.018,.014,.024),black,seg=10,rings=6)
        ell(p,'eyeshine'+str(x),(x-.004,eyey-.012,eyez+.007),(.006,.004,.008),cream,seg=6,rings=4)
    if kind not in ('duck','frog'):
        ell(p,'nose',(0,-.176,.445),(.024,.018,.018),black)
    if kind in ('fox','rabbit','otter','bear'):
        ell(p,'scarf',(0,-.01,.337),(.136,.122,.035),outfit)
        cube(p,'scarf_tail',(.08,-.10,.265),(.056,.025,.13),outfit,.012,rot=(0,.15,.1))
    else:
        ell(p,'button',(0,-.11,.215),(.018,.011,.018),cream)
        ell(p,'button2',(0,-.106,.16),(.018,.011,.018),cream)
    return p
animal('fern','fox',orange,cream,scarf)
animal('poppy','rabbit',M('Rabbit oat','D9C4A8'),cream,green)
animal('brook','otter',M('Otter teal','739A92'),cream,scarf)
animal('pebble','duck',M('Duck warm','E2C46F'),cream,blue)
animal('miso','cat',M('Slate cat','8792A2'),cream,pink)
animal('clover','hedgehog',M('Hedgehog','9A7965'),cream,purple)
animal('wren','bear',M('Bear','946F55'),cream,green)
animal('kip','frog',M('Frog','9FBC76'),cream,orange)
# Batch parts into one mesh per prop, retains distinct material groups and
# keeps per-instance draw calls bounded when a whole garden is visible.
for parent in [o for o in list(bpy.context.scene.objects) if o.type=='EMPTY']:
    parts=[o for o in parent.children if o.type=='MESH']
    if len(parts)<2:continue
    for part in parts:
        bpy.ops.object.select_all(action='DESELECT'); part.select_set(True);bpy.context.view_layer.objects.active=part
        for modifier in list(part.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.ops.object.select_all(action='DESELECT')
    for part in parts:part.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.join()
    bpy.context.object.name=parent.name+'_mesh'
# Models stay origin-aligned for cloning; each is its own named glTF node.
out=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else '/tmp/tumblewood-props.glb'
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_apply=True,export_cameras=False,export_lights=False,export_animations=False)
