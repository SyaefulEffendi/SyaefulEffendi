"""
Procedural high-craft Galaxy Dark Purple + Luminous Sky-Blue Cloud artwork renderer (v2).
Produces crisp alpine ridges, volumetric domain-warped nebula clouds, cosmic ringed planet,
shimmering water reflections, natural silhouettes, and 3 cohesive cosmic mini-scenes.
"""
import os
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "art")
os.makedirs(OUT_DIR, exist_ok=True)


def smoothstep(t):
    return t * t * (3.0 - 2.0 * t)


def value_noise_2d(h, w, grid_y, grid_x, rng):
    g = rng.random((grid_y + 2, grid_x + 2), dtype=np.float32)
    y = np.linspace(0, grid_y, h, endpoint=False, dtype=np.float32)
    x = np.linspace(0, grid_x, w, endpoint=False, dtype=np.float32)
    yi = np.floor(y).astype(np.int32)
    xi = np.floor(x).astype(np.int32)
    yf = smoothstep(y - yi)[:, None]
    xf = smoothstep(x - xi)[None, :]

    v00 = g[yi[:, None], xi[None, :]]
    v10 = g[yi[:, None], xi[None, :] + 1]
    v01 = g[yi[:, None] + 1, xi[None, :]]
    v11 = g[yi[:, None] + 1, xi[None, :] + 1]

    top = v00 * (1.0 - xf) + v10 * xf
    bot = v01 * (1.0 - xf) + v11 * xf
    return top * (1.0 - yf) + bot * yf


def fbm(h, w, base_gy, base_gx, octaves=5, seed=42, persistence=0.52):
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for i in range(octaves):
        gy = max(2, int(base_gy * (2 ** i)))
        gx = max(2, int(base_gx * (2 ** i)))
        acc += amp * value_noise_2d(h, w, gy, gx, rng)
        norm += amp
        amp *= persistence
    return acc / norm


def warp_sample(field, dy, dx, strength_y, strength_x):
    h, w = field.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    sy = np.clip(yy + (dy - 0.5) * strength_y, 0, h - 1.001)
    sx = np.clip(xx + (dx - 0.5) * strength_x, 0, w - 1.001)
    y0 = np.floor(sy).astype(np.int32)
    x0 = np.floor(sx).astype(np.int32)
    fy = sy - y0
    fx = sx - x0
    v00 = field[y0, x0]
    v10 = field[y0, x0 + 1]
    v01 = field[y0 + 1, x0]
    v11 = field[y0 + 1, x0 + 1]
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy


def fractal_mountain_1d(n, octaves=7, seed=1, roughness=0.55):
    """True jagged alpine ridge profile via multi-octave ridged 1D noise (values 0..1)."""
    rng = np.random.default_rng(seed)
    xs = np.linspace(0, 1, n, dtype=np.float32)
    acc = np.zeros(n, dtype=np.float32)
    amp = 1.0
    norm = 0.0
    freq = 3
    for _ in range(octaves):
        pts = rng.random(freq + 2, dtype=np.float32)
        pos = xs * freq
        idx = np.floor(pos).astype(np.int32)
        frac = pos - idx  # linear interpolation gives sharper rocky facets than smoothstep!
        val = pts[idx] * (1 - frac) + pts[idx + 1] * frac
        # Ridged transform for dramatic alpine peaks
        ridged = 1.0 - np.abs(val * 2.0 - 1.0)
        acc += (ridged ** 1.35) * amp
        norm += amp
        amp *= roughness
        freq *= 2
    out = acc / norm
    return (out - out.min()) / max(1e-5, out.max() - out.min())


def add_stars(rgb, count, rng, y_max_ratio=0.7, x_bias=None, hero_count=12):
    h, w, _ = rgb.shape
    y_max = int(h * y_max_ratio)
    star_colors = np.array([
        [248, 250, 255],
        [186, 230, 253],
        [125, 211, 252],
        [233, 213, 255],
        [216, 180, 254],
    ], dtype=np.float32) / 255.0

    for _ in range(count):
        x = int(rng.integers(0, w))
        y = int(rng.integers(0, y_max))
        bright = float(rng.random() ** 2.3) * 0.92 + 0.10
        col = star_colors[rng.integers(0, len(star_colors))]
        if rng.random() > 0.16:
            rgb[y, x] = np.clip(rgb[y, x] + col * bright, 0, 1)
        else:
            for dy in range(-1, 2):
                for dx in range(-1, 2):
                    ny, nx = y + dy, x + dx
                    if 0 <= ny < y_max and 0 <= nx < w:
                        fall = 1.0 if (dy == 0 and dx == 0) else (0.42 if (dy == 0 or dx == 0) else 0.15)
                        rgb[ny, nx] = np.clip(rgb[ny, nx] + col * bright * fall, 0, 1)

    for _ in range(hero_count):
        if x_bias is not None:
            x = int(rng.integers(int(w * x_bias[0]), int(w * x_bias[1])))
        else:
            x = int(rng.integers(int(w * 0.05), int(w * 0.95)))
        y = int(rng.integers(int(h * 0.06), int(y_max * 0.80)))
        col = star_colors[rng.integers(0, 4)]
        arm = int(rng.integers(5, 11))
        for d in range(-arm, arm + 1):
            fall = math.exp(-abs(d) * 0.44) * 0.92
            if 0 <= x + d < w:
                rgb[y, x + d] = np.clip(rgb[y, x + d] + col * fall, 0, 1)
            if 0 <= y + d < y_max:
                rgb[y + d, x] = np.clip(rgb[y + d, x] + col * fall, 0, 1)
        for dy in range(-3, 4):
            for dx in range(-3, 4):
                ny, nx = y + dy, x + dx
                if 0 <= ny < y_max and 0 <= nx < w:
                    dist = math.hypot(dx, dy)
                    rgb[ny, nx] = np.clip(rgb[ny, nx] + col * math.exp(-dist * 0.85) * 0.62, 0, 1)


def draw_pine_tree(draw, x, base_y, h, col):
    """Crisp silhouetted alpine conifer tree."""
    w_base = h * 0.34
    # 3 tiered evergreen boughs
    tiers = [
        (0.0, 0.42, 0.42),
        (0.28, 0.72, 0.72),
        (0.56, 1.0, 1.0),
    ]
    for top_f, bot_f, wf in tiers:
        y_top = base_y - h * (1.0 - top_f)
        y_bot = base_y - h * (1.0 - bot_f)
        hw = w_base * wf * 0.5
        draw.polygon([(x, y_top), (x - hw, y_bot), (x + hw, y_bot)], fill=col)
    draw.rectangle([x - max(1, h * 0.04), base_y - h * 0.12, x + max(1, h * 0.04), base_y + 4], fill=col)


def render_hero():
    W, H = 1200, 460
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ny = yy / H
    nx = xx / W

    horizon_y = int(H * 0.665)
    moon_cx, moon_cy = W * 0.655, H * 0.34
    moon_r = 92.0

    # 1. Deep space galaxy base gradient
    top_col = np.array([0.024, 0.020, 0.075], dtype=np.float32)
    mid_col = np.array([0.085, 0.045, 0.215], dtype=np.float32)
    hor_col = np.array([0.105, 0.155, 0.365], dtype=np.float32)

    t_sky = np.clip(ny / 0.68, 0, 1)[:, :, None]
    rgb = np.where(
        t_sky < 0.55,
        top_col * (1 - t_sky / 0.55) + mid_col * (t_sky / 0.55),
        mid_col * (1 - (t_sky - 0.55) / 0.45) + hor_col * ((t_sky - 0.55) / 0.45),
    )

    # 2. Domain-warped Galaxy Purple Nebula + Luminous Sky-Blue Clouds
    n1 = fbm(H, W, 3, 5, octaves=6, seed=101, persistence=0.55)
    n2 = fbm(H, W, 4, 6, octaves=5, seed=202, persistence=0.52)
    w_base = fbm(H, W, 3, 6, octaves=6, seed=303, persistence=0.56)
    warped_purple = warp_sample(w_base, n1, n2, 130.0, 210.0)
    warped_clouds = warp_sample(n2, warped_purple, n1, 95.0, 170.0)

    diag = np.exp(-(((ny - 0.58 + (nx - 0.45) * 0.56) / 0.27) ** 2))
    right_focus = smoothstep(np.clip((nx - 0.10) / 0.52, 0, 1))
    sky_mask = np.clip(1.0 - smoothstep(np.clip((ny - 0.60) / 0.10, 0, 1)), 0, 1)

    nebula_intensity = np.clip((warped_purple - 0.35) * 2.15, 0, 1) * (0.45 + 0.78 * diag) * (0.35 + 0.65 * right_focus) * sky_mask
    rgb += nebula_intensity[:, :, None] * np.array([0.46, 0.16, 0.85], dtype=np.float32) * 0.74
    rgb += (np.clip((warped_purple - 0.56) * 2.6, 0, 1) * diag * right_focus * sky_mask)[:, :, None] * np.array([0.76, 0.38, 0.98], dtype=np.float32) * 0.52

    # Billowing Luminous Sky-Blue Clouds around moon & horizon
    dist_moon = np.hypot(xx - moon_cx, yy - moon_cy)
    moon_proximity = np.exp(-((dist_moon / 295.0) ** 2))
    cloud_band = np.exp(-(((ny - 0.45) / 0.22) ** 2)) * (0.30 + 0.70 * smoothstep(np.clip((nx - 0.20) / 0.40, 0, 1)))
    cloud_density = np.clip((warped_clouds - 0.41) * 2.35, 0, 1) * cloud_band * sky_mask
    cloud_rim = np.clip((warped_clouds - 0.54) * 3.1, 0, 1) * (0.35 + 0.85 * moon_proximity) * cloud_band * sky_mask

    rgb += cloud_density[:, :, None] * np.array([0.18, 0.60, 0.98], dtype=np.float32) * 0.65
    rgb += cloud_rim[:, :, None] * np.array([0.58, 0.88, 1.00], dtype=np.float32) * 0.55
    rgb += (np.clip((warped_clouds - 0.64) * 3.8, 0, 1) * moon_proximity * sky_mask)[:, :, None] * np.array([0.88, 0.96, 1.00], dtype=np.float32) * 0.45

    hor_glow = np.exp(-(((ny - 0.66) / 0.085) ** 2)) * np.exp(-(((nx - 0.65) / 0.34) ** 2))
    rgb += hor_glow[:, :, None] * np.array([0.30, 0.72, 1.00], dtype=np.float32) * 0.65

    # 3. Cosmic Stars
    add_stars(rgb, count=820, rng=np.random.default_rng(777), y_max_ratio=0.65, x_bias=(0.12, 0.96), hero_count=15)

    # 4. Radiant Ringed Planet
    halo_outer = np.exp(-((dist_moon / (moon_r * 2.4)) ** 2))
    halo_inner = np.exp(-((dist_moon / (moon_r * 1.25)) ** 2))
    rgb += halo_outer[:, :, None] * np.array([0.26, 0.34, 0.86], dtype=np.float32) * 0.44
    rgb += halo_inner[:, :, None] * np.array([0.40, 0.82, 1.00], dtype=np.float32) * 0.62

    moon_tex = fbm(H, W, 10, 18, octaves=5, seed=909, persistence=0.58)
    in_moon = dist_moon <= moon_r
    moon_edge = np.clip((moon_r - dist_moon) * 0.65, 0, 1)
    mx = np.clip((xx - moon_cx) / moon_r, -1, 1)
    my = np.clip((yy - moon_cy) / moon_r, -1, 1)
    mz = np.sqrt(np.clip(1.0 - mx * mx - my * my, 0, 1))
    light = np.clip(mx * 0.48 - my * 0.52 + mz * 0.72, 0, 1)
    fresnel = (1.0 - mz) ** 2.2

    m_lit = np.clip(light * (0.78 + 0.42 * moon_tex), 0, 1)[:, :, None]
    planet_rgb = (
        np.array([0.16, 0.14, 0.42], dtype=np.float32) * (1 - m_lit)
        + np.array([0.36, 0.72, 0.98], dtype=np.float32) * (m_lit * 0.85)
        + np.array([0.90, 0.97, 1.00], dtype=np.float32) * (np.clip(m_lit - 0.55, 0, 1) * 1.35)
        + np.array([0.62, 0.90, 1.00], dtype=np.float32) * (fresnel * np.clip(light + 0.25, 0, 1))[:, :, None] * 0.62
    )
    rgb = rgb * (1 - moon_edge[:, :, None]) + planet_rgb * moon_edge[:, :, None]

    # Tilted translucent ring
    ang = math.radians(-18)
    rx = (xx - moon_cx) * math.cos(ang) - (yy - moon_cy) * math.sin(ang)
    ry = ((xx - moon_cx) * math.sin(ang) + (yy - moon_cy) * math.cos(ang)) * 4.4
    r_dist = np.hypot(rx, ry)
    ring_band = np.exp(-(((r_dist - moon_r * 1.62) / 13.5) ** 2)) * (0.55 + 0.45 * np.sin(r_dist * 0.48))
    front_ring = np.where((in_moon) & (ry < 0), 0.0, 1.0)
    rgb += (ring_band * front_ring * 0.42)[:, :, None] * np.array([0.70, 0.88, 1.00], dtype=np.float32)

    # Whisper clouds crossing lower moon edge
    front_cloud = np.clip((warped_clouds - 0.50) * 2.5, 0, 1) * np.exp(-(((ny - 0.48) / 0.11) ** 2)) * smoothstep(np.clip((nx - 0.34) / 0.3, 0, 1))
    rgb = rgb * (1 - front_cloud[:, :, None] * 0.36) + np.array([0.42, 0.72, 0.98], dtype=np.float32) * (front_cloud[:, :, None] * 0.46)

    # 5. Cosmic Lake Reflection (y >= horizon_y)
    sky_copy = np.clip(rgb[:horizon_y, :, :].copy(), 0, 1)
    lake_h = H - horizon_y
    ref_indices = np.linspace(horizon_y - 1, max(0, horizon_y - int(lake_h * 1.65)), lake_h).astype(np.int32)
    reflected = sky_copy[ref_indices, :, :].copy()

    ly = np.linspace(0, 1, lake_h, dtype=np.float32)[:, None]
    ripple = np.sin(ly * 72.0 + np.linspace(0, 8, W)[None, :] * 1.7) * (2.2 + 10.0 * ly)
    ripple += np.sin(ly * 150.0 - np.linspace(0, 22, W)[None, :]) * (1.0 + 4.0 * ly)
    base_x = np.arange(W, dtype=np.float32)[None, :]
    samp_x = np.clip((base_x + ripple).astype(np.int32), 0, W - 1)
    reflected = reflected[np.arange(lake_h)[:, None], samp_x]

    reflected = reflected * np.array([0.62, 0.68, 0.88], dtype=np.float32) * (0.90 - 0.36 * ly[:, :, None])
    path_w = 24.0 + 130.0 * ly
    path_mask = np.exp(-(((base_x - moon_cx) / path_w) ** 2))
    shimmer = np.clip((fbm(lake_h, W, 28, 12, octaves=3, seed=555) - 0.56) * 4.2, 0, 1) * path_mask * (0.85 - 0.25 * ly)
    reflected += shimmer[:, :, None] * np.array([0.64, 0.90, 1.00], dtype=np.float32) * 0.92
    rgb[horizon_y:, :, :] = reflected

    # Soft horizon mist seam
    mist = np.exp(-(((yy - horizon_y) / 14.0) ** 2)) * (0.35 + 0.65 * right_focus)
    rgb += mist[:, :, None] * np.array([0.36, 0.72, 1.00], dtype=np.float32) * 0.38

    # 6. Readability atmospheric darkening on LEFT 46% for hero typography
    left_dark = smoothstep(np.clip((0.50 - nx) / 0.42, 0, 1))
    rgb = rgb * (1.0 - left_dark[:, :, None] * 0.64) + np.array([0.028, 0.022, 0.082], dtype=np.float32) * (left_dark[:, :, None] * 0.56)

    img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).convert("RGBA")

    # 7. Crisp 2x Supersampled Alpine Mountains + Pine Forest + Natural Seated Hooded Coder Silhouette
    S = 2
    ov = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(ov)

    xs = np.linspace(0, W, 420)
    # Valley opening right below planet (x ~ 0.655)
    valley1 = 1.0 - 0.85 * np.exp(-(((xs / W - 0.655) / 0.145) ** 2))
    r1 = fractal_mountain_1d(len(xs), octaves=7, seed=41, roughness=0.56)
    m1_y = np.minimum(horizon_y, horizon_y - (r1 * 110.0 + 10.0) * valley1)
    poly1 = [(0, horizon_y * S)] + [(float(x * S), float(y * S)) for x, y in zip(xs, m1_y)] + [(W * S, horizon_y * S)]
    draw.polygon(poly1, fill=(22, 18, 56, 220))

    # Mid jagged peaks flanking the cosmic bay
    valley2 = 1.0 - 0.96 * np.exp(-(((xs / W - 0.655) / 0.19) ** 2))
    r2 = fractal_mountain_1d(len(xs), octaves=7, seed=82, roughness=0.58)
    m2_y = np.minimum(horizon_y, horizon_y - (r2 * 105.0 + 4.0) * valley2)
    poly2 = [(0, horizon_y * S)] + [(float(x * S), float(y * S)) for x, y in zip(xs, m2_y)] + [(W * S, horizon_y * S)]
    draw.polygon(poly2, fill=(10, 9, 28, 248))

    # Subtle mirrored shadow of mountains in water near shoreline
    ref_m2 = [(0, horizon_y * S)] + [(float(x * S), float((horizon_y + (horizon_y - y) * 0.42) * S)) for x, y in zip(xs, m2_y)] + [(W * S, horizon_y * S)]
    draw.polygon(ref_m2, fill=(8, 7, 24, 95))

    # Distant alpine pine trees along right & left shore edges
    rng_t = np.random.default_rng(99)
    for tx in list(range(410, 560, 13)) + list(range(920, 1020, 14)):
        th = float(rng_t.integers(14, 30)) * S
        idx = min(len(xs) - 1, int(tx / W * len(xs)))
        ty = float(m2_y[idx] + 3) * S
        draw_pine_tree(draw, tx * S, ty, th, (10, 9, 26, 240))

    # Foreground rocky cliff + sleek hooded traveler silhouette (around x=61.5%)
    cx = int(W * 0.615 * S)
    cy = int(H * 0.785 * S)

    cliff_pts = [
        (cx - 210 * S, H * S),
        (cx - 160 * S, H * S - 26 * S),
        (cx - 112 * S, H * S - 46 * S),
        (cx - 72 * S, cy + 36 * S),
        (cx - 32 * S, cy + 20 * S),
        (cx + 28 * S, cy + 19 * S),
        (cx + 68 * S, cy + 34 * S),
        (cx + 118 * S, H * S - 42 * S),
        (cx + 178 * S, H * S - 16 * S),
        (cx + 235 * S, H * S),
    ]
    draw.polygon(cliff_pts, fill=(7, 6, 18, 255))
    draw.line(cliff_pts[3:7], fill=(125, 211, 252, 115), width=2 * S)

    # Pine tree silhouettes framing cliff edges softly
    draw_pine_tree(draw, cx - 128 * S, H * S - 36 * S, 44 * S, (8, 7, 20, 255))
    draw_pine_tree(draw, cx - 104 * S, H * S - 42 * S, 32 * S, (8, 7, 20, 255))

    # Natural hooded coder silhouette (smooth rounded hood + natural sloped shoulders, NO awkward spikes!)
    # Outer rim glow silhouette (shifted 2px up toward moon)
    body_pts = [
        (cx - 38 * S, cy + 26 * S),  # left knee/base
        (cx - 31 * S, cy + 4 * S),   # left elbow
        (cx - 25 * S, cy - 16 * S),  # left shoulder
        (cx - 14 * S, cy - 25 * S),  # hood collar left
        (cx - 15 * S, cy - 39 * S),  # hood side left
        (cx - 9 * S, cy - 49 * S),   # hood crown left
        (cx + 1 * S, cy - 52 * S),   # hood top center
        (cx + 11 * S, cy - 48 * S),  # hood crown right
        (cx + 16 * S, cy - 37 * S),  # hood side right
        (cx + 14 * S, cy - 25 * S),  # hood collar right
        (cx + 26 * S, cy - 15 * S),  # right shoulder
        (cx + 32 * S, cy + 5 * S),   # right elbow
        (cx + 38 * S, cy + 26 * S),  # right knee/base
    ]
    rim_pts = [(x + 1 * S, y - 2 * S) for (x, y) in body_pts]
    draw.polygon(rim_pts, fill=(125, 211, 252, 165))
    draw.polygon(body_pts, fill=(9, 8, 22, 255))

    # Subtle glowing cosmic core ring on jacket back
    ex, ey = cx, cy - 6 * S
    glow_layer = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    gdraw = ImageDraw.Draw(glow_layer)
    gdraw.ellipse((ex - 15 * S, ey - 15 * S, ex + 15 * S, ey + 15 * S), fill=(56, 189, 248, 125))
    gdraw.ellipse((ex - 9 * S, ey - 9 * S, ex + 9 * S, ey + 9 * S), fill=(168, 85, 247, 175))
    glow_layer = glow_layer.filter(ImageFilter.GaussianBlur(radius=6 * S))
    ov = Image.alpha_composite(ov, glow_layer)

    draw = ImageDraw.Draw(ov)
    draw.ellipse((ex - 6 * S, ey - 6 * S, ex + 6 * S, ey + 6 * S), outline=(186, 230, 253, 240), width=2 * S)
    draw.ellipse((ex - 2 * S, ey - 2 * S, ex + 2 * S, ey + 2 * S), fill=(240, 249, 255, 255))

    ov_small = ov.resize((W, H), Image.Resampling.LANCZOS)
    final = Image.alpha_composite(img, ov_small).convert("RGB")
    out_path = os.path.join(OUT_DIR, "hero-bg.jpg")
    final.save(out_path, format="JPEG", quality=88, optimize=True)
    print(f"Saved {out_path} ({os.path.getsize(out_path)//1024} KB)")


def render_thumb_1():
    """Thumb 1: Cosmic Sky-Blue Cloud Sea & Crescent Moon under Deep Purple Galaxy."""
    W, H = 360, 168
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ny, nx = yy / H, xx / W

    rgb = np.array([0.04, 0.025, 0.14], dtype=np.float32) * (1 - ny[:, :, None]) + np.array([0.14, 0.08, 0.34], dtype=np.float32) * ny[:, :, None]

    n1 = fbm(H, W, 3, 5, octaves=5, seed=401)
    n2 = fbm(H, W, 4, 6, octaves=5, seed=402)
    w_c = warp_sample(n1, n2, n1, 55.0, 85.0)

    # Soft crescent moon glow (balanced exposure, not blown out!)
    mcx, mcy = W * 0.56, H * 0.34
    d = np.hypot(xx - mcx, yy - mcy)
    rgb += np.exp(-((d / 75.0) ** 2))[:, :, None] * np.array([0.36, 0.68, 1.00], dtype=np.float32) * 0.55

    # Violet nebula & soft luminous sky-blue billowing clouds
    purple = np.clip((w_c - 0.34) * 2.2, 0, 1)
    clouds = np.clip((n2 - 0.42) * 2.4, 0, 1) * smoothstep(np.clip((ny - 0.28) / 0.52, 0, 1))
    rgb += purple[:, :, None] * np.array([0.58, 0.22, 0.90], dtype=np.float32) * 0.62
    rgb += clouds[:, :, None] * np.array([0.26, 0.72, 1.00], dtype=np.float32) * 0.78

    # Crisp luminous crescent moon
    m_in = np.clip((22.0 - d) * 0.8, 0, 1)
    d_cut = np.hypot(xx - (mcx - 7.5), yy - (mcy - 4.0))
    crescent = m_in * np.clip((d_cut - 18.5) * 0.8, 0, 1)
    rgb = rgb * (1 - crescent[:, :, None]) + np.array([0.90, 0.97, 1.00], dtype=np.float32) * crescent[:, :, None]

    add_stars(rgb, count=145, rng=np.random.default_rng(403), y_max_ratio=0.72, hero_count=4)

    # Dark silhouetted lower cloud horizon ridge
    img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).convert("RGBA")
    draw = ImageDraw.Draw(img)
    xs = np.linspace(0, W, 140)
    r = fractal_mountain_1d(len(xs), octaves=5, seed=409, roughness=0.52)
    my = H * 0.84 - r * 26.0
    poly = [(0, H)] + [(float(x), float(y)) for x, y in zip(xs, my)] + [(W, H)]
    draw.polygon(poly, fill=(10, 8, 28, 240))

    out_path = os.path.join(OUT_DIR, "thumb-1.jpg")
    img.convert("RGB").save(out_path, "JPEG", quality=86, optimize=True)
    print(f"Saved {out_path} ({os.path.getsize(out_path)//1024} KB)")


def render_thumb_2():
    """Thumb 2: Atmospheric Cyberpunk Skyline with Spires & Glowing Waterfront Reflection."""
    W, H = 360, 168
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ny, nx = yy / H, xx / W
    water_y = int(H * 0.72)

    rgb = np.array([0.035, 0.028, 0.13], dtype=np.float32) * (1 - ny[:, :, None]) + np.array([0.24, 0.12, 0.48], dtype=np.float32) * ny[:, :, None]
    n1 = fbm(H, W, 3, 5, octaves=5, seed=501)
    cloud = np.clip((n1 - 0.43) * 2.4, 0, 1) * np.exp(-(((ny - 0.36) / 0.22) ** 2))
    rgb += cloud[:, :, None] * np.array([0.28, 0.70, 1.00], dtype=np.float32) * 0.62
    rgb += np.exp(-(((ny - 0.68) / 0.12) ** 2))[:, :, None] * np.array([0.62, 0.26, 0.96], dtype=np.float32) * 0.65

    add_stars(rgb, count=85, rng=np.random.default_rng(502), y_max_ratio=0.58, hero_count=3)

    img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).convert("RGBA")
    draw = ImageDraw.Draw(img)
    rng = np.random.default_rng(515)

    # Distant background towers (hazy violet silhouette)
    bx = 0
    while bx < W:
        bw = int(rng.integers(14, 28))
        bh = int(rng.integers(24, 68))
        draw.rectangle([bx, water_y - bh, bx + bw - 2, water_y], fill=(22, 16, 48, 225))
        bx += bw - 3

    # Foreground detailed skyscrapers with stepped roofs & glowing spires
    bx = -4
    neon_dots = []
    while bx < W:
        bw = int(rng.integers(16, 30))
        bh = int(rng.integers(26, 74))
        by = water_y - bh
        draw.rectangle([bx, by, bx + bw - 3, water_y], fill=(9, 8, 24, 255))
        # Stepped crown or spire on taller buildings
        if bh > 52:
            cw = max(6, bw - 10)
            cx0 = bx + (bw - 3 - cw) // 2
            draw.rectangle([cx0, by - 7, cx0 + cw, by], fill=(9, 8, 24, 255))
            if rng.random() > 0.35:
                sx = cx0 + cw // 2
                draw.line([(sx, by - 22), (sx, by - 7)], fill=(125, 211, 252, 200), width=1)
                draw.ellipse([sx - 1, by - 23, sx + 1, by - 21], fill=(192, 132, 252, 255))
        # Top neon trim
        trim = (56, 189, 248, 175) if rng.random() > 0.45 else (192, 132, 252, 175)
        draw.line([(bx, by), (bx + bw - 3, by)], fill=trim, width=1)
        # Fine glowing window strips
        for wy in range(by + 5, water_y - 4, 6):
            if rng.random() > 0.45:
                wcol = (125, 211, 252, 215) if rng.random() > 0.38 else (216, 180, 254, 200)
                x_s = bx + 3
                x_e = bx + bw - 6
                draw.line([(x_s, wy), (x_e, wy)], fill=wcol, width=1)
                neon_dots.append(((x_s + x_e) // 2, wcol))
        bx += bw - 1

    # Shimmering waterfront reflection below water_y
    arr = np.array(img.convert("RGB"), dtype=np.float32) / 255.0
    lh = H - water_y
    ref = arr[water_y - 1:max(0, water_y - lh - 1):-1, :, :].copy()
    if ref.shape[0] < lh:
        ref = np.pad(ref, ((0, lh - ref.shape[0]), (0, 0), (0, 0)), mode="edge")
    ly = np.linspace(0, 1, lh, dtype=np.float32)[:, None]
    rip = (np.sin(ly * 55.0 + np.linspace(0, 10, W)[None, :]) * (1.8 + 4.5 * ly)).astype(np.int32)
    sx = np.clip(np.arange(W)[None, :] + rip, 0, W - 1)
    ref = ref[np.arange(lh)[:, None], sx] * 0.65
    arr[water_y:, :, :] = ref
    # Cyan/purple horizon water sheen
    arr[water_y:water_y + 2, :, :] = np.clip(arr[water_y:water_y + 2, :, :] + np.array([0.28, 0.55, 0.90]) * 0.45, 0, 1)

    out_path = os.path.join(OUT_DIR, "thumb-2.jpg")
    Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8)).save(out_path, "JPEG", quality=86, optimize=True)
    print(f"Saved {out_path} ({os.path.getsize(out_path)//1024} KB)")


def render_thumb_3():
    """Thumb 3: Cosmic Sky-Blue & Violet Aurora Curtains over Jagged Alpine Peaks & Lake."""
    W, H = 360, 168
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    ny, nx = yy / H, xx / W
    water_y = int(H * 0.74)

    rgb = np.array([0.025, 0.025, 0.10], dtype=np.float32) * (1 - ny[:, :, None]) + np.array([0.09, 0.05, 0.24], dtype=np.float32) * ny[:, :, None]

    # Vertical aurora curtain shimmer ribbons
    wave1 = 0.34 + 0.11 * np.sin(nx * 5.2 + 0.4) + 0.04 * np.sin(nx * 11.5)
    curtain1 = np.exp(-(((ny - wave1) / 0.12) ** 2)) * (0.55 + 0.45 * np.sin(nx * 24.0 + ny * 3.0))
    wave2 = 0.44 + 0.09 * np.cos(nx * 4.5 - 0.7)
    curtain2 = np.exp(-(((ny - wave2) / 0.13) ** 2)) * (0.5 + 0.5 * np.cos(nx * 19.0 - ny * 4.0))

    rgb += np.clip(curtain1, 0, 1)[:, :, None] * np.array([0.22, 0.80, 1.00], dtype=np.float32) * 0.86
    rgb += np.clip(curtain2, 0, 1)[:, :, None] * np.array([0.70, 0.30, 0.98], dtype=np.float32) * 0.78
    add_stars(rgb, count=125, rng=np.random.default_rng(603), y_max_ratio=0.72, hero_count=4)

    # Mirror lake below water_y
    lh = H - water_y
    ref = rgb[water_y - 1:max(0, water_y - lh - 1):-1, :, :].copy() * 0.62
    rgb[water_y:, :, :] = ref

    img = Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).convert("RGBA")
    draw = ImageDraw.Draw(img)
    xs = np.linspace(0, W, 180)
    r = fractal_mountain_1d(len(xs), octaves=6, seed=614, roughness=0.58)
    my = water_y - (r * 48.0 + 4.0)
    poly = [(0, water_y)] + [(float(x), float(y)) for x, y in zip(xs, my)] + [(W, water_y)]
    draw.polygon(poly, fill=(9, 8, 24, 252))
    # Subtle pine trees on shore
    for tx in range(10, W, 24):
        draw_pine_tree(draw, tx, water_y + 2, 14, (8, 7, 20, 245))

    out_path = os.path.join(OUT_DIR, "thumb-3.jpg")
    img.convert("RGB").save(out_path, "JPEG", quality=86, optimize=True)
    print(f"Saved {out_path} ({os.path.getsize(out_path)//1024} KB)")


if __name__ == "__main__":
    render_hero()
    render_thumb_1()
    render_thumb_2()
    render_thumb_3()
