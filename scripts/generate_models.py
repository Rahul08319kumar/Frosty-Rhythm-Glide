import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

OUTPUT_DIR = "/workspace/assets/models"
os.makedirs(OUTPUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_uv_and_ao(obj, base_ao_bottom=0.82, base_ao_top=1.0):
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)

    # Box-project clean UVs
    uv_layer = bm.loops.layers.uv.verify()
    xs = [v.co.x for v in bm.verts] or [0.0]
    ys = [v.co.y for v in bm.verts] or [0.0]
    zs = [v.co.z for v in bm.verts] or [0.0]
    min_z, max_z = min(zs), max(zs)
    span_z = max(0.001, max_z - min_z)

    # Vertex color AO layer
    color_layer = bm.loops.layers.color.verify()

    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * 1.5 + 0.5, co.y * 1.5 + 0.5
            elif ax >= ay:
                u, v = co.y * 1.5 + 0.5, co.z * 1.5 + 0.5
            else:
                u, v = co.x * 1.5 + 0.5, co.z * 1.5 + 0.5
            loop[uv_layer].uv = (u, v)

            t = (co.z - min_z) / span_z
            ao = base_ao_bottom + (base_ao_top - base_ao_bottom) * (0.35 + 0.65 * t)
            # Subtle underside darkening
            if n.z < -0.2:
                ao *= 0.88
            ao = max(0.55, min(1.0, ao))
            loop[color_layer] = (ao, ao, ao, 1.0)

    bm.to_mesh(mesh)
    bm.free()
    mesh.update()

    # Smooth shading
    for poly in mesh.polygons:
        poly.use_smooth = True


def make_material(name, base_color, roughness=0.35, metallic=0.0, coat=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength

    # Multiply base color by vertex AO (COLOR_0)
    vc = nodes.new("ShaderNodeVertexColor")
    mix = nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs["A"].default_value = (*base_color, 1.0)

    links.new(vc.outputs["Color"], mix.inputs["B"])
    links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def create_mesh_obj(name, bm, mat, location=(0, 0, 0), parent=None):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    add_uv_and_ao(obj)
    obj.location = location
    if parent is not None:
        obj.parent = parent
    return obj


def create_empty(name, location=(0, 0, 0), parent=None):
    empty = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(empty)
    empty.location = location
    if parent is not None:
        empty.parent = parent
    return empty


def build_lathe_bmesh(profile, segments=28):
    """profile: list of (radius, z) from bottom to top."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r <= 0.0001:
            v = bm.verts.new((0.0, 0.0, z))
            rings.append([v])
        else:
            ring = []
            for i in range(segments):
                a = (i / segments) * math.tau
                ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
            rings.append(ring)

    for idx in range(len(rings) - 1):
        r0 = rings[idx]
        r1 = rings[idx + 1]
        if len(r0) == 1 and len(r1) > 1:
            c = r0[0]
            for i in range(len(r1)):
                bm.faces.new((c, r1[(i + 1) % len(r1)], r1[i]))
        elif len(r0) > 1 and len(r1) == 1:
            c = r1[0]
            for i in range(len(r0)):
                bm.faces.new((r0[i], r0[(i + 1) % len(r0)], c))
        elif len(r0) > 1 and len(r1) > 1:
            n = len(r0)
            for i in range(n):
                ni = (i + 1) % n
                bm.faces.new((r0[i], r0[ni], r1[ni], r1[i]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def build_pleated_skirt_bmesh(z_top, z_bot, r_top, r_bot, pleats=14, segments=56):
    bm = bmesh.new()
    rows = 5
    rings = []
    for r_i in range(rows):
        t = r_i / (rows - 1)
        z = z_top + (z_bot - z_top) * t
        # Graceful bell flare
        flare = math.pow(t, 0.85)
        base_r = r_top + (r_bot - r_top) * flare
        pleat_amp = 0.045 * flare
        ring = []
        for s in range(segments):
            a = (s / segments) * math.tau
            wave = math.sin(a * pleats) * pleat_amp
            # Slight front-to-back oval for elegance
            rx = (base_r + wave) * 1.04
            ry = (base_r + wave) * 0.96
            z_dip = math.sin(a * pleats) * 0.015 * flare
            ring.append(bm.verts.new((math.cos(a) * rx, math.sin(a) * ry, z + z_dip)))
        rings.append(ring)

    for r_i in range(rows - 1):
        ring0 = rings[r_i]
        ring1 = rings[r_i + 1]
        for s in range(segments):
            ns = (s + 1) % segments
            bm.faces.new((ring0[s], ring0[ns], ring1[ns], ring1[s]))

    # Give the skirt a subtle underside by solidifying via duplicate inverted faces
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def build_tapered_limb_bmesh(length, r_top, r_mid, r_bot, segments=16):
    """Extends downward along -Z from origin (0,0,0) to (0,0,-length)."""
    profile = [
        (0.0, -length),
        (r_bot, -length + 0.01),
        (r_mid, -length * 0.5),
        (r_top, -0.01),
        (0.0, 0.0),
    ]
    return build_lathe_bmesh(profile, segments=segments)


def build_skate_boot_and_blade(parent, mat_boot, mat_blade, side_sign=1):
    # Boot shell centered at ankle (0,0,0) going down to -0.18
    bm_boot = bmesh.new()
    # Ankle cuff + foot box sculpted nicely
    bmesh.ops.create_icosphere(bm_boot, subdivisions=2, radius=0.065)
    for v in bm_boot.verts:
        # Stretch forward (+Y is forward in Blender -> -Z in glTF, wait: in Blender +Y is forward or -Y?
        # Let's make +Y forward in Blender (which exports to -Z in Three.js, or -Y forward -> +Z in Three.js).
        # Let's use -Y as forward in Blender so in Three.js (Y-up) forward is +Z!
        if v.co.y < 0:
            v.co.y *= 2.15  # toe box extends along -Y
        v.co.x *= 0.85
        v.co.z *= 0.85
        v.co.z -= 0.08
    # Upper ankle collar
    bm_cuff = build_lathe_bmesh([
        (0.048, -0.08),
        (0.052, 0.02),
        (0.045, 0.05),
        (0.0, 0.05),
    ], segments=14)
    for f in bm_cuff.faces:
        verts = [bm_boot.verts.new(v.co) for v in f.verts]
        try:
            bm_boot.faces.new(verts)
        except ValueError:
            pass
    bm_cuff.free()
    bmesh.ops.recalc_face_normals(bm_boot, faces=bm_boot.faces)
    boot_obj = create_mesh_obj(f"SkateBoot_{'R' if side_sign > 0 else 'L'}", bm_boot, mat_boot, (0, 0, 0), parent)

    # Steel blade + stanchions below boot (bottom at z = -0.18)
    bm_blade = bmesh.new()
    # Blade runner bar
    res = bmesh.ops.create_cube(bm_blade, size=1.0)
    for v in res["verts"]:
        v.co.x *= 0.012
        v.co.y *= 0.26
        v.co.z *= 0.022
        v.co.y -= 0.035  # extend slightly toward toe (-Y)
        v.co.z -= 0.168
    # Front and rear blade stanchions
    for sy in (-0.09, 0.04):
        st = bmesh.ops.create_cube(bm_blade, size=1.0)
        for v in st["verts"]:
            v.co.x *= 0.016
            v.co.y *= 0.026
            v.co.z *= 0.045
            v.co.y += sy
            v.co.z -= 0.14
    bmesh.ops.recalc_face_normals(bm_blade, faces=bm_blade.faces)
    blade_obj = create_mesh_obj(f"SkateBlade_{'R' if side_sign > 0 else 'L'}", bm_blade, mat_blade, (0, 0, 0), parent)
    return boot_obj, blade_obj


def build_skater_glb():
    clear_scene()

    # Materials (named cleanly so Three.js can recolor for all 5 outfits!)
    mat_dress_primary = make_material("DressPrimary", (0.38, 0.80, 0.98), roughness=0.28, metallic=0.18, coat=0.6)
    mat_dress_secondary = make_material("DressSecondary", (0.88, 0.97, 1.0), roughness=0.22, metallic=0.25, coat=0.7)
    mat_dress_trim = make_material("DressTrim", (1.0, 0.88, 0.55), roughness=0.18, metallic=0.75, coat=0.8, emission=(1.0, 0.86, 0.45), emission_strength=0.45)
    mat_skin = make_material("Skin", (0.98, 0.84, 0.76), roughness=0.48, metallic=0.0)
    mat_hair = make_material("Hair", (0.20, 0.14, 0.28), roughness=0.38, metallic=0.12, coat=0.35)
    mat_eye = make_material("Eyes", (0.08, 0.16, 0.30), roughness=0.12, metallic=0.0, coat=0.9)
    mat_boot = make_material("Boot", (0.96, 0.98, 1.0), roughness=0.25, metallic=0.05, coat=0.5)
    mat_blade = make_material("Blade", (0.88, 0.94, 1.0), roughness=0.10, metallic=0.95, coat=0.8)

    root = create_empty("SkaterRoot", (0, 0, 0))
    # Hips at z = 0.88 (legs + boots reach cleanly to z = 0.0)
    hips = create_empty("Hips", (0, 0, 0.88), root)

    # Torso / Bodice (sculpted hourglass figure skating bodice)
    bm_torso = build_lathe_bmesh([
        (0.0, 0.0),
        (0.135, 0.02),
        (0.115, 0.14),   # waist
        (0.155, 0.34),   # chest
        (0.145, 0.44),   # shoulders
        (0.068, 0.48),   # collar
        (0.0, 0.49),
    ], segments=24)
    for v in bm_torso.verts:
        v.co.x *= 1.12
        v.co.y *= 0.82
    create_mesh_obj("Bodice", bm_torso, mat_dress_primary, (0, 0, 0), hips)

    # Shimmering waist belt / trim
    bm_belt = build_lathe_bmesh([
        (0.120, 0.10),
        (0.128, 0.13),
        (0.126, 0.16),
        (0.118, 0.18),
    ], segments=24)
    for v in bm_belt.verts:
        v.co.x *= 1.12
        v.co.y *= 0.84
    create_mesh_obj("WaistTrim", bm_belt, mat_dress_trim, (0, 0, 0), hips)

    # Flared pleated outer skating skirt
    bm_skirt = build_pleated_skirt_bmesh(z_top=0.13, z_bot=-0.22, r_top=0.125, r_bot=0.40, pleats=14, segments=56)
    create_mesh_obj("SkirtOuter", bm_skirt, mat_dress_primary, (0, 0, 0), hips)

    # Inner translucent/sparkling petticoat layer slightly below
    bm_petti = build_pleated_skirt_bmesh(z_top=0.10, z_bot=-0.25, r_top=0.115, r_bot=0.37, pleats=18, segments=56)
    create_mesh_obj("SkirtInner", bm_petti, mat_dress_secondary, (0, 0, 0), hips)

    # Glowing crystal hem ring
    bm_hem = bmesh.new()
    bmesh.ops.create_circle(bm_hem, cap_ends=False, radius=0.40, segments=48)
    # Build torus for sparkling hem
    bm_hem.free()
    bm_hem = bmesh.new()
    segs_u, segs_v = 48, 8
    R, r = 0.395, 0.012
    ring_verts = []
    for i in range(segs_u):
        u = (i / segs_u) * math.tau
        cu, su = math.cos(u), math.sin(u)
        wave_r = R + math.sin(u * 14) * 0.042
        z_off = -0.22 + math.sin(u * 14) * 0.014
        ring = []
        for j in range(segs_v):
            v_ang = (j / segs_v) * math.tau
            cv, sv = math.cos(v_ang), math.sin(v_ang)
            x = (wave_r + r * cv) * cu * 1.04
            y = (wave_r + r * cv) * su * 0.96
            z = z_off + r * sv
            ring.append(bm_hem.verts.new((x, y, z)))
        ring_verts.append(ring)
    for i in range(segs_u):
        ni = (i + 1) % segs_u
        for j in range(segs_v):
            nj = (j + 1) % segs_v
            bm_hem.faces.new((ring_verts[i][j], ring_verts[ni][j], ring_verts[ni][nj], ring_verts[i][nj]))
    bmesh.ops.recalc_face_normals(bm_hem, faces=bm_hem.faces)
    create_mesh_obj("SkirtHemTrim", bm_hem, mat_dress_trim, (0, 0, 0), hips)

    # Neck + Head pivot
    head_pivot = create_empty("HeadPivot", (0, 0, 0.48), hips)
    bm_neck = build_lathe_bmesh([(0.052, -0.02), (0.046, 0.08), (0.0, 0.09)], segments=14)
    create_mesh_obj("Neck", bm_neck, mat_skin, (0, 0, 0), head_pivot)

    bm_head = bmesh.new()
    bmesh.ops.create_icosphere(bm_head, subdivisions=3, radius=0.145)
    for v in bm_head.verts:
        v.co.z *= 1.08
        v.co.y *= 0.96
        v.co.z += 0.20
    create_mesh_obj("Head", bm_head, mat_skin, (0, 0, 0), head_pivot)

    # Stylized eyes (facing -Y -> +Z in Three.js)
    for side in (-1, 1):
        bm_eye = bmesh.new()
        bmesh.ops.create_icosphere(bm_eye, subdivisions=2, radius=0.022)
        for v in bm_eye.verts:
            v.co.y *= 0.55
            v.co.x += side * 0.052
            v.co.y -= 0.132
            v.co.z += 0.21
        create_mesh_obj(f"Eye_{'R' if side > 0 else 'L'}", bm_eye, mat_eye, (0, 0, 0), head_pivot)

    # Sculpted hair cap + graceful high bun + flowing hair ribbon
    bm_hair = bmesh.new()
    bmesh.ops.create_icosphere(bm_hair, subdivisions=3, radius=0.156)
    for v in bm_hair.verts:
        # Leave face front (-Y) slightly open
        if v.co.y < -0.05 and v.co.z < 0.06:
            v.co.y = -0.05
        v.co.z *= 1.07
        v.co.z += 0.215
        v.co.y += 0.015
    create_mesh_obj("HairCap", bm_hair, mat_hair, (0, 0, 0), head_pivot)

    bm_bun = bmesh.new()
    bmesh.ops.create_icosphere(bm_bun, subdivisions=2, radius=0.082)
    for v in bm_bun.verts:
        v.co.y += 0.12
        v.co.z += 0.34
    create_mesh_obj("HairBun", bm_bun, mat_hair, (0, 0, 0), head_pivot)

    # Sparkling tiara crown
    bm_tiara = bmesh.new()
    pts = 5
    for i in range(pts):
        ang = -0.75 + (i / (pts - 1)) * 1.5
        r_t = 0.145
        cx = math.sin(ang) * r_t
        cy = -math.cos(ang) * r_t + 0.01
        cz = 0.31 + (1.0 - abs(ang)) * 0.035
        res = bmesh.ops.create_cone(bm_tiara, cap_ends=True, cap_tris=False, segments=6, radius1=0.018, radius2=0.002, depth=0.055)
        for v in res["verts"]:
            v.co.x += cx
            v.co.y += cy
            v.co.z += cz
    bmesh.ops.recalc_face_normals(bm_tiara, faces=bm_tiara.faces)
    create_mesh_obj("Tiara", bm_tiara, mat_dress_trim, (0, 0, 0), head_pivot)

    # Arms (graceful extended figure-skater arms, pivoted at shoulders)
    for side in (-1, 1):
        name = "R" if side > 0 else "L"
        arm_pivot = create_empty(f"ArmPivot_{name}", (side * 0.16, 0.0, 0.42), hips)
        # Upper + lower arm extending outward along +/-X with gentle curve
        bm_arm = build_tapered_limb_bmesh(0.48, 0.044, 0.036, 0.026, segments=14)
        # Rotate limb from -Z to +/-X
        rot_angle = side * (math.pi * 0.5 - 0.18)
        for v in bm_arm.verts:
            x, y, z = v.co.x, v.co.y, v.co.z
            nx = x * math.cos(rot_angle) - z * math.sin(rot_angle)
            nz = x * math.sin(rot_angle) + z * math.cos(rot_angle)
            v.co = Vector((nx, y, nz))
        bmesh.ops.recalc_face_normals(bm_arm, faces=bm_arm.faces)
        create_mesh_obj(f"Arm_{name}", bm_arm, mat_skin, (0, 0, 0), arm_pivot)

        # Delicate sleeve cuff
        bm_cuff = bmesh.new()
        bmesh.ops.create_icosphere(bm_cuff, subdivisions=2, radius=0.052)
        for v in bm_cuff.verts:
            v.co.x *= 1.3
            v.co.x += side * 0.04
        create_mesh_obj(f"ShoulderPuff_{name}", bm_cuff, mat_dress_secondary, (0, 0, 0), arm_pivot)

    # Legs (pivoted at hip sockets z = 0.04 relative to Hips (0.88), length 0.74 -> ankle at z = 0.18, blade bottom at z = 0.0)
    for side in (-1, 1):
        name = "R" if side > 0 else "L"
        leg_pivot = create_empty(f"LegPivot_{name}", (side * 0.082, 0.0, 0.02), hips)
        bm_leg = build_tapered_limb_bmesh(0.72, 0.068, 0.050, 0.042, segments=16)
        create_mesh_obj(f"Leg_{name}", bm_leg, mat_skin, (0, 0, 0), leg_pivot)

        ankle_pivot = create_empty(f"Ankle_{name}", (0, 0, -0.72), leg_pivot)
        build_skate_boot_and_blade(ankle_pivot, mat_boot, mat_blade, side_sign=side)

    # Ensure min_z == 0 exactly across all meshes
    bpy.context.view_layer.update()
    min_z = 999.0
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            for v in obj.data.vertices:
                w = obj.matrix_world @ v.co
                if w.z < min_z:
                    min_z = w.z
    if min_z < 999.0:
        root.location.z -= min_z
        bpy.context.view_layer.update()

    out_path = os.path.join(OUTPUT_DIR, "skater.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_lights=False,
        export_image_format="WEBP",
        export_image_quality=85,
    )
    print(f"Exported {out_path} (grounded shift={-min_z:.4f})")


def build_arena_props_glb():
    clear_scene()

    mat_pillar_ice = make_material("IceCrystal", (0.52, 0.88, 1.0), roughness=0.14, metallic=0.12, coat=0.9, emission=(0.22, 0.65, 0.95), emission_strength=0.35)
    mat_post_metal = make_material("LampPostMetal", (0.12, 0.18, 0.28), roughness=0.32, metallic=0.82, coat=0.3)
    mat_post_gold = make_material("LampPostGold", (0.98, 0.80, 0.42), roughness=0.22, metallic=0.88, coat=0.5)
    mat_lantern = make_material("LanternGlow", (1.0, 0.92, 0.72), roughness=0.15, metallic=0.0, emission=(1.0, 0.86, 0.52), emission_strength=2.2)
    mat_pine_trunk = make_material("PineTrunk", (0.28, 0.18, 0.12), roughness=0.78, metallic=0.0)
    mat_pine_needles = make_material("PineNeedles", (0.10, 0.28, 0.26), roughness=0.68, metallic=0.0)
    mat_pine_snow = make_material("PineSnow", (0.88, 0.95, 1.0), roughness=0.45, metallic=0.0, coat=0.25)

    # 1. LampPost prop (grounded at z=0, height ~3.4m)
    lamp_root = create_empty("ArenaLampPost", (0, 0, 0))
    bm_pole = build_lathe_bmesh([
        (0.0, 0.0),
        (0.24, 0.0),
        (0.22, 0.16),
        (0.14, 0.28),
        (0.08, 0.45),
        (0.065, 2.85),
        (0.14, 2.95),
        (0.08, 3.05),
        (0.0, 3.05),
    ], segments=16)
    create_mesh_obj("LampPole", bm_pole, mat_post_metal, (0, 0, 0), lamp_root)

    bm_cap = build_lathe_bmesh([
        (0.0, 3.04),
        (0.20, 3.04),
        (0.24, 3.12),
        (0.16, 3.45),
        (0.26, 3.48),
        (0.05, 3.66),
        (0.0, 3.74),
    ], segments=12)
    create_mesh_obj("LampCap", bm_cap, mat_post_gold, (0, 0, 0), lamp_root)

    bm_globe = bmesh.new()
    bmesh.ops.create_icosphere(bm_globe, subdivisions=2, radius=0.17)
    for v in bm_globe.verts:
        v.co.z *= 1.18
        v.co.z += 3.28
    create_mesh_obj("LampGlobe", bm_globe, mat_lantern, (0, 0, 0), lamp_root)

    # 2. Faceted Ice Crystal Cluster prop (grounded at z=0)
    crystal_root = create_empty("IceCrystalCluster", (3.0, 0, 0))
    spire_specs = [
        (0.0, 0.0, 0.46, 2.6, 0.0, 0.0),
        (0.36, 0.18, 0.30, 1.75, 0.14, -0.18),
        (-0.32, 0.22, 0.28, 1.50, -0.16, 0.12),
        (0.12, -0.34, 0.26, 1.35, 0.18, 0.14),
    ]
    bm_crys = bmesh.new()
    for sx, sy, rad, h, rx, ry in spire_specs:
        # 6-sided faceted crystal prism + pointed pyramid tip
        ring_bot = []
        ring_mid = []
        for i in range(6):
            a = (i / 6) * math.tau
            px = math.cos(a) * rad
            py = math.sin(a) * rad
            ring_bot.append(bm_crys.verts.new((sx + px, sy + py, 0.0)))
            # Slight lean
            mx = sx + px * 0.82 + math.sin(rx) * h * 0.72
            my = sy + py * 0.82 + math.sin(ry) * h * 0.72
            ring_mid.append(bm_crys.verts.new((mx, my, h * 0.72)))
        tip = bm_crys.verts.new((sx + math.sin(rx) * h, sy + math.sin(ry) * h, h))
        for i in range(6):
            ni = (i + 1) % 6
            bm_crys.faces.new((ring_bot[i], ring_bot[ni], ring_mid[ni], ring_mid[i]))
            bm_crys.faces.new((ring_mid[i], ring_mid[ni], tip))
    bmesh.ops.recalc_face_normals(bm_crys, faces=bm_crys.faces)
    crys_obj = create_mesh_obj("CrystalSpires", bm_crys, mat_pillar_ice, (0, 0, 0), crystal_root)
    # Keep crystal facets crisp (flat shading!)
    for poly in crys_obj.data.polygons:
        poly.use_smooth = False

    # 3. Snow-Dusted Winter Pine Tree prop (grounded at z=0)
    pine_root = create_empty("SnowPine", (6.5, 0, 0))
    bm_trunk = build_lathe_bmesh([(0.0, 0.0), (0.26, 0.0), (0.18, 1.1), (0.0, 1.15)], segments=10)
    create_mesh_obj("PineTrunkMesh", bm_trunk, mat_pine_trunk, (0, 0, 0), pine_root)

    tiers = [
        (0.90, 2.35, 1.45),
        (1.85, 3.30, 1.12),
        (2.75, 4.15, 0.80),
        (3.55, 4.80, 0.48),
    ]
    bm_foliage = bmesh.new()
    bm_snow = bmesh.new()
    for z0, z1, r0 in tiers:
        segs = 12
        # Foliage cone
        ring_b = []
        for i in range(segs):
            a = (i / segs) * math.tau
            jitter = 0.92 + (i % 2) * 0.14
            ring_b.append(bm_foliage.verts.new((math.cos(a) * r0 * jitter, math.sin(a) * r0 * jitter, z0)))
        tip = bm_foliage.verts.new((0.0, 0.0, z1))
        center_b = bm_foliage.verts.new((0.0, 0.0, z0))
        for i in range(segs):
            ni = (i + 1) % segs
            bm_foliage.faces.new((ring_b[i], ring_b[ni], tip))
            bm_foliage.faces.new((center_b, ring_b[ni], ring_b[i]))

        # Snow cap on upper half of each tier
        sz0 = z0 + (z1 - z0) * 0.44
        sr0 = r0 * 0.62
        sring = []
        for i in range(segs):
            a = (i / segs) * math.tau
            jitter = 0.94 + ((i + 1) % 2) * 0.12
            sring.append(bm_snow.verts.new((math.cos(a) * sr0 * jitter, math.sin(a) * sr0 * jitter, sz0)))
        stip = bm_snow.verts.new((0.0, 0.0, z1 + 0.04))
        for i in range(segs):
            ni = (i + 1) % segs
            bm_snow.faces.new((sring[i], sring[ni], stip))

    bmesh.ops.recalc_face_normals(bm_foliage, faces=bm_foliage.faces)
    bmesh.ops.recalc_face_normals(bm_snow, faces=bm_snow.faces)
    create_mesh_obj("PineFoliage", bm_foliage, mat_pine_needles, (0, 0, 0), pine_root)
    create_mesh_obj("PineSnowCap", bm_snow, mat_pine_snow, (0, 0, 0), pine_root)

    out_path = os.path.join(OUTPUT_DIR, "arena_props.glb")
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_lights=False,
        export_image_format="WEBP",
        export_image_quality=85,
    )
    print(f"Exported {out_path}")


if __name__ == "__main__":
    build_skater_glb()
    build_arena_props_glb()
