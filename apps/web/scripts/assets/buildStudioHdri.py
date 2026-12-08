#!/usr/bin/env python3
"""
Procedural 1K (1024x512) Radiance RGBE (.hdr) Studio Tabletop HDRI Generator.

Generates a light-themed luxury board game studio equirectangular environment map at:
    apps/web/public/assets/env/studio-tabletop.hdr

Lighting rig:
- Soft bright daylight upper dome (~1.1–1.4 luminance)
- Crisp diffused overhead ceiling light strip
- Warm daylight key softbox (peak ~6.5 luminance, aligned with front-right key light)
- Cool sky fill softbox (peak ~3.8 luminance, aligned with back-left fill light)
- Subtle warm champagne-gold rim reflections for crisp metallic/gold/dice/glass highlights
- Warm pale-oak tabletop bounce (~0.65 luminance) on the lower hemisphere

Pure Python 3 implementation (no external dependencies), seamless phi=0/2pi wrap,
and standard Radiance new-style RLE scanline encoding verified against Three.js RGBELoader/HDRLoader.
"""

from __future__ import annotations

import math
import os
import time
from pathlib import Path

WIDTH = 1024
HEIGHT = 512
PI = math.pi
TWO_PI = 2.0 * math.pi


def normalize(v: tuple[float, float, float]) -> tuple[float, float, float]:
    len_sq = v[0] * v[0] + v[1] * v[1] + v[2] * v[2]
    inv = 1.0 / math.sqrt(len_sq)
    return (v[0] * inv, v[1] * inv, v[2] * inv)


def cross(
    a: tuple[float, float, float], b: tuple[float, float, float]
) -> tuple[float, float, float]:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def make_softbox_basis(
    direction: tuple[float, float, float],
    up_hint: tuple[float, float, float] = (0.0, 1.0, 0.0),
) -> tuple[
    tuple[float, float, float],
    tuple[float, float, float],
    tuple[float, float, float],
]:
    n = normalize(direction)
    if abs(n[0] * up_hint[0] + n[1] * up_hint[1] + n[2] * up_hint[2]) > 0.98:
        up_hint = (0.0, 0.0, 1.0)
    u = normalize(cross(up_hint, n))
    v = normalize(cross(n, u))
    return n, u, v


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    t = (x - edge0) / (edge1 - edge0)
    if t <= 0.0:
        return 0.0
    if t >= 1.0:
        return 1.0
    return t * t * (3.0 - 2.0 * t)


def rle_encode_channel(ch: bytearray) -> bytearray:
    """Encode a single scanline channel using Radiance 32-bit RLE."""
    out = bytearray()
    n = len(ch)
    i = 0
    while i < n:
        val = ch[i]
        run_len = 1
        while i + run_len < n and ch[i + run_len] == val and run_len < 127:
            run_len += 1
        if run_len >= 4:
            out.append(128 + run_len)
            out.append(val)
            i += run_len
        else:
            lit_start = i
            lit_len = 0
            while i < n and lit_len < 128:
                v = ch[i]
                r = 1
                while i + r < n and ch[i + r] == v and r < 4:
                    r += 1
                if r >= 4:
                    break
                i += 1
                lit_len += 1
            out.append(lit_len)
            out.extend(ch[lit_start : lit_start + lit_len])
    return out


def build_studio_hdri(output_path: Path) -> dict[str, float | int]:
    t0 = time.perf_counter()

    # Softbox definitions:
    # (normal, u_axis, v_axis, half_u, half_v, corner_r, feather, edge_vignette, r, g, b)
    # 1. Overhead diffused ceiling light strip (elongated architectural scrim)
    ceil_n, ceil_u, ceil_v = make_softbox_basis((0.0, 0.995, -0.10), (0.0, 0.0, -1.0))
    # 2. Warm daylight key softbox (aligned with front-right directional light [7, 15, 8])
    key_n, key_u, key_v = make_softbox_basis((0.52, 0.64, 0.56))
    # 3. Cool sky fill softbox (aligned with back-left fill light [-8, 6, -6])
    fill_n, fill_u, fill_v = make_softbox_basis((-0.70, 0.46, -0.54))
    # 4. Warm champagne-gold rim accent 1 (back-right low strip)
    rim1_n, rim1_u, rim1_v = make_softbox_basis((0.65, 0.27, -0.71))
    # 5. Warm champagne-gold rim accent 2 (front-left low strip)
    rim2_n, rim2_u, rim2_v = make_softbox_basis((-0.78, 0.23, 0.58))
    # 6. Crisp horizon bounce card (subtle bright reflection line for polished edges)
    card_n, card_u, card_v = make_softbox_basis((-0.30, 0.14, 0.94))

    # Color intensities chosen so total RGB luminance hits target values:
    # - Dome zenith ~1.33, mid-sky ~1.20, horizon ~1.13
    # - Ceiling strip adds ~3.2 -> ~4.5 peak
    # - Warm key softbox adds ~5.3 -> ~6.5 peak (warm daylight ~5200K)
    # - Cool fill softbox adds ~2.6 -> ~3.8 peak (cool sky ~6800K)
    # - Gold rim strips add ~2.4 / ~1.9 -> ~3.5 / ~3.0 peak (champagne gold highlights)
    softboxes = [
        (*ceil_n, *ceil_u, *ceil_v, 0.45, 0.14, 0.05, 0.055, 0.16, 3.22, 3.19, 3.12),
        (*key_n, *key_u, *key_v, 0.28, 0.20, 0.05, 0.050, 0.14, 5.68, 5.26, 4.72),
        (*fill_n, *fill_u, *fill_v, 0.34, 0.22, 0.06, 0.075, 0.18, 2.28, 2.58, 3.04),
        (*rim1_n, *rim1_u, *rim1_v, 0.24, 0.075, 0.025, 0.030, 0.12, 2.85, 2.30, 1.48),
        (*rim2_n, *rim2_u, *rim2_v, 0.22, 0.070, 0.025, 0.030, 0.12, 2.35, 1.90, 1.28),
        (*card_n, *card_u, *card_v, 0.32, 0.065, 0.020, 0.040, 0.15, 1.40, 1.37, 1.32),
    ]

    # Precompute azimuth trig for seamless horizontal wrap across phi = 0..2pi
    cos_phi = [0.0] * WIDTH
    sin_phi = [0.0] * WIDTH
    for x in range(WIDTH):
        phi = ((x + 0.5) / WIDTH) * TWO_PI
        cos_phi[x] = math.cos(phi)
        sin_phi[x] = math.sin(phi)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    header = (
        f"#?RADIANCE\n"
        f"FORMAT=32-bit_rle_rgbe\n"
        f"\n"
        f"-Y {HEIGHT} +X {WIDTH}\n"
    ).encode("ascii")

    scanline_prefix = bytes((2, 2, (WIDTH >> 8) & 0xFF, WIDTH & 0xFF))
    r_buf = bytearray(WIDTH)
    g_buf = bytearray(WIDTH)
    b_buf = bytearray(WIDTH)
    e_buf = bytearray(WIDTH)

    lum_min = float("inf")
    lum_max = 0.0
    peak_r = 0.0
    peak_g = 0.0
    peak_b = 0.0
    upper_lum_sum = 0.0
    upper_count = 0
    lower_lum_sum = 0.0
    lower_count = 0

    sqrt = math.sqrt
    frexp = math.frexp
    ldexp = math.ldexp
    exp = math.exp

    with open(output_path, "wb") as f:
        f.write(header)

        for y in range(HEIGHT):
            theta = ((y + 0.5) / HEIGHT) * PI
            dy = math.cos(theta)
            sin_t = math.sin(theta)

            # Base vertical studio dome & lower pale-oak bounce (azimuth-independent baseline)
            # Upper dome: zenith (~1.33 lum) -> mid-sky (~1.21) -> horizon (~1.13)
            sky_t = dy if dy > 0.0 else 0.0
            sky_curve = sky_t ** 0.75
            sky_r = 1.15 * (1.0 - sky_curve) + 1.29 * sky_curve
            sky_g = 1.13 * (1.0 - sky_curve) + 1.32 * sky_curve
            sky_b = 1.09 * (1.0 - sky_curve) + 1.38 * sky_curve

            # Subtle airy studio horizon band glow
            horizon_glow = exp(-((dy - 0.04) * (dy - 0.04)) / 0.018) * 0.12
            sky_r += horizon_glow * 1.02
            sky_g += horizon_glow * 1.00
            sky_b += horizon_glow * 0.96

            # Smooth transition across horizon to warm pale-oak bounce on lower hemisphere
            # ground_blend = 0 above dy=0.06, 1 below dy=-0.16
            ground_blend = smoothstep(0.06, -0.16, dy)
            nadir_t = -dy if dy < 0.0 else 0.0
            # Pale oak tabletop bounce (~0.65 luminance): warm honey/oatmeal wood tone
            oak_r = 0.76 - 0.05 * nadir_t
            oak_g = 0.65 - 0.04 * nadir_t
            oak_b = 0.50 - 0.04 * nadir_t

            for x in range(WIDTH):
                dx = sin_t * cos_phi[x]
                dz = sin_t * sin_phi[x]

                # Gentle directional variation in lower hemisphere from overhead key vs fill
                oak_mod = 1.0 + 0.09 * (dx * 0.46 + dz * 0.52)
                gr = oak_r * oak_mod
                gg = oak_g * oak_mod
                gb = oak_b * oak_mod

                inv_gb = 1.0 - ground_blend
                r = sky_r * inv_gb + gr * ground_blend
                g = sky_g * inv_gb + gg * ground_blend
                b = sky_b * inv_gb + gb * ground_blend

                # Accumulate rectangular studio softboxes & rim strips
                for (
                    nx, ny, nz,
                    ux, uy, uz,
                    vx, vy, vz,
                    hx, hy, cr, fe, vig,
                    sr, sg, sb,
                ) in softboxes:
                    nd = dx * nx + dy * ny + dz * nz
                    if nd <= 0.08:
                        continue
                    inv_nd = 1.0 / nd
                    px = (dx * ux + dy * uy + dz * uz) * inv_nd
                    py = (dx * vx + dy * vy + dz * vz) * inv_nd

                    # Early bounding-box reject
                    lim_x = hx + fe
                    lim_y = hy + fe
                    apx = px if px >= 0.0 else -px
                    apy = py if py >= 0.0 else -py
                    if apx >= lim_x or apy >= lim_y:
                        continue

                    qx = apx - (hx - cr)
                    qy = apy - (hy - cr)
                    ax = qx if qx > 0.0 else 0.0
                    ay = qy if qy > 0.0 else 0.0
                    m_q = qx if qx > qy else qy
                    if m_q > 0.0:
                        m_q = 0.0
                    dist = sqrt(ax * ax + ay * ay) + m_q - cr

                    t = (fe - dist) / (2.0 * fe)
                    if t <= 0.0:
                        continue
                    if t >= 1.0:
                        mask = 1.0
                    else:
                        mask = t * t * (3.0 - 2.0 * t)

                    # Soft diffuser vignette toward edges
                    rx = px / hx
                    ry = py / hy
                    rad = 0.5 * (rx * rx + ry * ry)
                    if rad > 1.0:
                        rad = 1.0
                    w = mask * (1.0 - vig * rad)
                    r += sr * w
                    g += sg * w
                    b += sb * w

                # Track luminance diagnostics (Rec.709 linear luminance)
                lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
                if lum < lum_min:
                    lum_min = lum
                if lum > lum_max:
                    lum_max = lum
                if r > peak_r:
                    peak_r = r
                if g > peak_g:
                    peak_g = g
                if b > peak_b:
                    peak_b = b
                if dy >= 0.15:
                    upper_lum_sum += lum
                    upper_count += 1
                elif dy <= -0.15:
                    lower_lum_sum += lum
                    lower_count += 1

                # Encode linear RGB -> Radiance RGBE (matches Three.js scale = 2^(E-128)/255)
                v = r if r >= g else g
                if b > v:
                    v = b
                if v < 1e-32:
                    r_buf[x] = 0
                    g_buf[x] = 0
                    b_buf[x] = 0
                    e_buf[x] = 0
                else:
                    _, exp2 = frexp(v)
                    scale = ldexp(255.0, -exp2)
                    ri = int(r * scale + 0.5)
                    gi = int(g * scale + 0.5)
                    bi = int(b * scale + 0.5)
                    if ri > 255:
                        ri = 255
                    if gi > 255:
                        gi = 255
                    if bi > 255:
                        bi = 255
                    ei = exp2 + 128
                    if ei < 1:
                        ei = 1
                    elif ei > 255:
                        ei = 255
                    r_buf[x] = ri
                    g_buf[x] = gi
                    b_buf[x] = bi
                    e_buf[x] = ei

            # Write new-style RLE scanline
            f.write(scanline_prefix)
            f.write(rle_encode_channel(r_buf))
            f.write(rle_encode_channel(g_buf))
            f.write(rle_encode_channel(b_buf))
            f.write(rle_encode_channel(e_buf))

    elapsed = time.perf_counter() - t0
    file_size = output_path.stat().st_size
    return {
        "width": WIDTH,
        "height": HEIGHT,
        "file_size_bytes": file_size,
        "lum_min": lum_min,
        "lum_max": lum_max,
        "upper_avg_lum": upper_lum_sum / max(1, upper_count),
        "lower_avg_lum": lower_lum_sum / max(1, lower_count),
        "peak_r": peak_r,
        "peak_g": peak_g,
        "peak_b": peak_b,
        "elapsed_s": elapsed,
    }


def main() -> None:
    repo_root = Path(__file__).resolve().parents[4]
    out_path = repo_root / "apps" / "web" / "public" / "assets" / "env" / "studio-tabletop.hdr"
    stats = build_studio_hdri(out_path)
    print(f"Generated: {out_path}")
    print(f"Dimensions: {stats['width']}x{stats['height']}")
    print(f"File size: {stats['file_size_bytes']} bytes ({stats['file_size_bytes'] / 1024:.1f} KiB)")
    print(f"Luminance min/max: {stats['lum_min']:.4f} / {stats['lum_max']:.4f}")
    print(f"Upper hemisphere avg lum (dy>=0.15): {stats['upper_avg_lum']:.4f}")
    print(f"Lower hemisphere avg lum (dy<=-0.15): {stats['lower_avg_lum']:.4f}")
    print(
        f"Peak RGB: ({stats['peak_r']:.4f}, {stats['peak_g']:.4f}, {stats['peak_b']:.4f})"
    )
    print(f"Elapsed: {stats['elapsed_s']:.2f}s")


if __name__ == "__main__":
    main()
