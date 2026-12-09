
import bpy, bmesh, math
import numpy as np
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

def polar(r,th): return (r*math.sin(th), r*math.cos(th))
def bez(p0,p1,p2,t): return ((1-t)**2*p0[0]+2*(1-t)*t*p1[0]+t*t*p2[0],(1-t)**2*p0[1]+2*(1-t)*t*p1[1]+t*t*p2[1])

def stroke_samples(ctrl,w0,w1,n=40):
    P=[bez(*ctrl,i/(n-1)) for i in range(n)]
    R=[(w0+(w1-w0)*i/(n-1))/2 for i in range(n)]
    return np.array(P),np.array(R)

def sdf_stroke(X,Z,P,R):
    d=np.full(X.shape,1e9)
    for i in range(len(P)-1):
        ax,az=P[i]; bx,bz=P[i+1]; ra,rb=R[i],R[i+1]
        vx,vz=bx-ax,bz-az; L2=vx*vx+vz*vz
        t=np.clip(((X-ax)*vx+(Z-az)*vz)/L2,0,1)
        dx=X-(ax+t*vx); dz=Z-(az+t*vz)
        dd=np.sqrt(dx*dx+dz*dz)-(ra+(rb-ra)*t)
        d=np.minimum(d,dd)
    return d

def smin(a,b,k):
    h=np.clip(0.5+0.5*(b-a)/k,0,1)
    return b*(1-h)+a*h-k*h*(1-h)

def sdf_all(X,Z,strokes,k):
    d=None
    for P,R in strokes:
        s=sdf_stroke(X,Z,P,R)
        d=s if d is None else smin(d,s,k)
    return d

def march(F,xs,zs,level):
    nz,nx=F.shape; segs=[]
    def interp(p1,p2,v1,v2):
        t=(level-v1)/(v2-v1); return (p1[0]+t*(p2[0]-p1[0]), p1[1]+t*(p2[1]-p1[1]))
    for j in range(nz-1):
        for i in range(nx-1):
            v=[F[j,i],F[j,i+1],F[j+1,i+1],F[j+1,i]]
            c=sum(1<<k for k in range(4) if v[k]<level)
            if c==0 or c==15: continue
            p=[(xs[i],zs[j]),(xs[i+1],zs[j]),(xs[i+1],zs[j+1]),(xs[i],zs[j+1])]
            E=[interp(p[k],p[(k+1)%4],v[k],v[(k+1)%4]) if ((v[k]<level)!=(v[(k+1)%4]<level)) else None for k in range(4)]
            pts=[e for e in E if e is not None]
            idx=[k for k in range(4) if E[k] is not None]
            if len(pts)==2: segs.append((pts[0],pts[1]))
            elif len(pts)==4:
                cen=sum(v)/4
                if (cen<level)==(v[0]<level): segs+= [(E[0],E[1]),(E[2],E[3])]
                else: segs+= [(E[3],E[0]),(E[1],E[2])]
    # link into loops
    key=lambda p:(round(p[0]*1e6),round(p[1]*1e6))
    adj={}
    for a,b in segs:
        adj.setdefault(key(a),[]).append((key(b),b)); adj.setdefault(key(b),[]).append((key(a),a))
    coords={}
    for a,b in segs: coords[key(a)]=a; coords[key(b)]=b
    seen=set(); loops=[]
    for start in adj:
        if start in seen: continue
        loop=[start]; seen.add(start); prev=None; cur=start
        while True:
            nxt=[n for n,_ in adj[cur] if n!=prev and n not in seen]
            if not nxt: break
            prev,cur=cur,nxt[0]; seen.add(cur); loop.append(cur)
        if len(loop)>8: loops.append([coords[k] for k in loop])
    return loops

def resample(loop,step):
    pts=loop+[loop[0]]; out=[]; acc=0
    L=[math.dist(pts[i],pts[i+1]) for i in range(len(pts)-1)]
    total=sum(L); n=max(16,int(total/step)); seg=total/n
    i=0; pos=0.0; t_target=0.0
    cum=[0]
    for l in L: cum.append(cum[-1]+l)
    for k in range(n):
        tt=k*seg
        while cum[i+1]<tt: i+=1
        f=(tt-cum[i])/max(L[i],1e-12)
        out.append((pts[i][0]+f*(pts[i+1][0]-pts[i][0]), pts[i][1]+f*(pts[i+1][1]-pts[i][1])))
    return out

def smooth_loop(loop,it=6):
    n=len(loop)
    for _ in range(it):
        loop=[((loop[i-1][0]+2*loop[i][0]+loop[(i+1)%n][0])/4,(loop[i-1][1]+2*loop[i][1]+loop[(i+1)%n][1])/4) for i in range(n)]
    return loop

def area(loop):
    return 0.5*sum(loop[i][0]*loop[(i+1)%len(loop)][1]-loop[(i+1)%len(loop)][0]*loop[i][1] for i in range(len(loop)))

def build_spoke(name, strokes, yface, depth, k=0.007, edge_r=0.0022, draft=0.004, bbox=(-0.14,0.14,0.04,0.27), res=0.0005, step=0.0008):
    xs=np.arange(bbox[0],bbox[1],res); zs=np.arange(bbox[2],bbox[3],res)
    X,Z=np.meshgrid(xs,zs)
    S=[stroke_samples(*s) for s in strokes]
    F=sdf_all(X,Z,S,k)
    loops=march(F,xs,zs,-edge_r)
    loop=max(loops,key=lambda l:abs(area(l)))
    loop=resample(loop,step)
    loop=smooth_loop(loop,8)
    if area(loop)<0: loop=loop[::-1]
    def sd(x,z): return float(sdf_all(np.array([[x]]),np.array([[z]]),S,k)[0,0])
    def grad(x,z,e=1e-4):
        gx=(sd(x+e,z)-sd(x-e,z))/(2*e); gz=(sd(x,z+e)-sd(x,z-e))/(2*e); l=math.hypot(gx,gz) or 1
        return gx/l,gz/l
    G=[grad(x,z) for x,z in loop]
    # smooth gradients
    nG=len(G)
    for _ in range(25):
        G2=[]
        for i in range(nG):
            gx=G[i-1][0]+2*G[i][0]+G[(i+1)%nG][0]; gz=G[i-1][1]+2*G[i][1]+G[(i+1)%nG][1]
            l=math.hypot(gx,gz) or 1; G2.append((gx/l,gz/l))
        G=G2
    # interior points for CDT
    inner=[(float(X[j,i]),float(Z[j,i])) for j in range(0,len(zs),12) for i in range(0,len(xs),12) if F[j,i]< -edge_r-0.002]
    verts=[Vector((x,z)) for x,z in loop]+[Vector(p) for p in inner]
    n=len(loop); edges=[(i,(i+1)%n) for i in range(n)]
    vo,eo,fo,vorig,_,_=delaunay_2d_cdt(verts,edges,[],2,1e-7)
    bm=bmesh.new()
    def r_of(x,z): return math.hypot(x,z)
    fv=[bm.verts.new((v.x,yface(r_of(v.x,v.y)),v.y)) for v in vo]
    for f in fo:
        try: bm.faces.new([fv[i] for i in f])
        except ValueError: pass
    # map boundary loop index -> face vert
    bidx=[None]*n
    for i,orig in enumerate(vorig):
        for o in orig:
            if o<n: bidx[o]=fv[i]
    # rings: quarter-round edge then drafted side to back
    rings=[bidx]
    segs=5
    for s in range(1,segs+1):
        ph=(math.pi/2)*s/segs
        off=-edge_r+edge_r*math.sin(ph)
        ring=[]
        for i,(x,z) in enumerate(loop):
            gx,gz=G[i]; d=off+edge_r
            px,pz=x+gx*d,z+gz*d; r=r_of(px,pz)
            ring.append(bm.verts.new((px,yface(r_of(x,z))+edge_r*(1-math.cos(ph)),pz)))
        rings.append(ring)
    back=[]
    for i,(x,z) in enumerate(loop):
        gx,gz=G[i]; d=edge_r+draft; px,pz=x+gx*d,z+gz*d
        back.append(bm.verts.new((px,yface(r_of(x,z))+depth(r_of(x,z)),pz)))
    rings.append(back)
    for a,b in zip(rings[:-1],rings[1:]):
        for i in range(n):
            j=(i+1)%n
            if a[i] is None or a[j] is None: continue
            try: bm.faces.new((a[i],a[j],b[j],b[i]))
            except ValueError: pass
    try: bm.faces.new(back[::-1])
    except ValueError: pass
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(ob)
    return ob, len(loop), sum(1 for b in bidx if b is None)

def radial_copy(ob,count,name):
    objs=[ob]
    for i in range(1,count):
        c=ob.copy(); c.data=ob.data.copy(); bpy.context.scene.collection.objects.link(c)
        c.rotation_euler=(0,i*2*math.pi/count,0); objs.append(c)
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=ob
    bpy.ops.object.transform_apply(rotation=True); bpy.ops.object.join()
    j=bpy.context.active_object; j.name=name
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    return j


def finalize_normals(ob):
    bm=bmesh.new(); bm.from_mesh(ob.data); bm.normal_update()
    for e in bm.edges:
        if len(e.link_faces)==2:
            a,b=e.link_faces
            fa=a.normal.y<-0.8 and len(a.verts)==3; fb=b.normal.y<-0.8 and len(b.verts)==3
            if fa!=fb: e.smooth=False
    for f in bm.faces: f.smooth=True
    bm.to_mesh(ob.data); bm.free()
    for m in list(ob.modifiers): ob.modifiers.remove(m)
    wn=ob.modifiers.new("wn",'WEIGHTED_NORMAL'); wn.keep_sharp=True


def clamp_radius(ob, rmax=0.250, rmin=0.040):
    for v in ob.data.vertices:
        r=math.hypot(v.co.x,v.co.z)
        if r>rmax:
            k=rmax/r; v.co.x*=k; v.co.z*=k
        elif 1e-6<r<rmin:
            k=rmin/r; v.co.x*=k; v.co.z*=k
    ob.data.update()


def export_wheel(wid, root=r"C:\Users\Nikita\Desktop\bugatti"):
    import os
    sc=bpy.context.scene
    sc.render.resolution_x=sc.render.resolution_y=2048
    sc.render.image_settings.file_format='JPEG'; sc.render.image_settings.quality=90
    sc.camera=bpy.data.objects["Cam34"]; bpy.ops.render.render()
    thumb=os.path.join(root,"public","wheels",wid+"-34.jpg")
    bpy.data.images["Render Result"].save_render(filepath=thumb)
    sc.render.image_settings.file_format='PNG'; sc.render.resolution_x=sc.render.resolution_y=1024
    for o in bpy.context.selected_objects: o.select_set(False)
    names=[o.name for o in bpy.data.objects if o.type=='MESH']
    for n in names: bpy.data.objects[n].select_set(True)
    glb=os.path.join(root,"public","models",wid+".glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_apply=True,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6, export_cameras=False, export_lights=False)
    bpy.ops.wm.save_mainfile()
    dg=bpy.context.evaluated_depsgraph_get(); tris=0
    for n in names:
        me=bpy.data.objects[n].evaluated_get(dg).to_mesh(); me.calc_loop_triangles(); tris+=len(me.loop_triangles)
    return {"thumb_kb":os.path.getsize(thumb)//1024,"glb_kb":os.path.getsize(glb)//1024,"tris":tris}


def mat(name, base, rough, metal=1.0, coat=0.0):
    m=bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*base,1); p.inputs["Metallic"].default_value=metal; p.inputs["Roughness"].default_value=rough
    if "Coat Weight" in p.inputs: p.inputs["Coat Weight"].default_value=coat
    return m

def two_tone(ob, face_mat, side_mat):
    ob.data.materials.clear(); ob.data.materials.append(face_mat); ob.data.materials.append(side_mat)
    for p in ob.data.polygons:
        p.material_index = 0 if p.normal.y < -0.55 else 1

def set_mat(name, m):
    o=bpy.data.objects[name]; o.data.materials.clear(); o.data.materials.append(m)


def render_alpha(wid, root=r"C:\Users\Nikita\Desktop\bugatti"):
    import os
    sc=bpy.context.scene
    sc.render.film_transparent=True
    sc.render.resolution_x=sc.render.resolution_y=1024
    sc.render.image_settings.file_format='WEBP'
    sc.render.image_settings.color_mode='RGBA'
    sc.render.image_settings.quality=88
    sc.camera=bpy.data.objects["Cam34"]; bpy.ops.render.render()
    p=os.path.join(root,"public","wheels",wid+"-34.webp")
    bpy.data.images["Render Result"].save_render(filepath=p)
    sc.render.film_transparent=False
    sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'
    bpy.ops.wm.save_mainfile()
    return os.path.getsize(p)//1024
