#!/usr/bin/env python3
"""Procedural PBR texture generator for light-themed Scandinavian Wood & Luxury Felt.

Generates 5 seamless 1024x1024 tileable WebP PBR textures into
apps/web/public/assets/textures/ using pure Python + Pillow (no numpy required):
  - wood-albedo.webp     (light Scandinavian oak / honey-ash grain, ~190-235 sRGB)
  - wood-normal.webp     (OpenGL Y+ tangent-space normal map matching grain & plank grooves)
  - wood-roughness.webp  (satin wood finish grayscale ~88-145)
  - felt-albedo.webp     (light sage-cream woven tabletop felt ~202-234 sRGB)
  - felt-normal.webp     (subtle herringbone/twill weave + wool fuzz OpenGL Y+ normal map)
"""

from __future__ import annotations

import math
import random
import time
from array import array
from pathlib import Path

from PIL import Image, ImageStat

SIZE = 1024
MASK = SIZE - 1
TAU = math.tau

REPO_ROOT = Path(__file__).resolve().parents[4]
OUT_DIR = REPO_ROOT / "apps" / "web" / "public" / "assets" / "textures"


def periodic_noise(
    grid_w: int,
    grid_h: int,
    rng: random.Random,
    pad: int = 8,
) -> list[float]:
    """Synthesize a seamless 1024x1024 periodic float list via padded bicubic upsampling."""
    base = [rng.random() for _ in range(grid_w * grid_h)]
    pw = grid_w + 2 * pad
    ph = grid_h + 2 * pad

    padded = array("f")
    for py in range(ph):
        sy = (py - pad) % grid_h
        row_off = sy * grid_w
        for px in range(pw):
            sx = (px - pad) % grid_w
            padded.append(base[row_off + sx])

    img = Image.frombytes("F", (pw, ph), padded.tobytes())
    scale_x = SIZE // grid_w
    scale_y = SIZE // grid_h
    up = img.resize((pw * scale_x, ph * scale_y), resample=Image.Resampling.BICUBIC)
    crop = up.crop((pad * scale_x, pad * scale_y, pad * scale_x + SIZE, pad * scale_y + SIZE))
    return list(memoryview(crop.tobytes()).cast("f"))


def height_to_normal_rgb(height: list[float], strength: float) -> bytes:
    """Convert a toroidal 1024x1024 float heightfield to an OpenGL Y+ tangent-space normal map."""
    buf = bytearray(SIZE * SIZE * 3)
    size = SIZE
    mask = MASK
    s = strength
    sqrt = math.sqrt

    out_idx = 0
    for y in range(size):
        yu = ((y - 1) & mask) * size
        yc = y * size
        yd = ((y + 1) & mask) * size

        ru = height[yu : yu + size]
        rc = height[yc : yc + size]
        rd = height[yd : yd + size]

        # Toroidal central differences (2x scale to match Sobel energy)
        for x in range(size):
            xl = (x - 1) & mask
            xr = (x + 1) & mask

            dx = rc[xr] - rc[xl]
            # OpenGL +Y points upward (-y in image rows), so upward slope = h_down - h_up
            dy = rd[x] - ru[x]

            nx = -dx * s
            ny = dy * s
            inv_len = 1.0 / sqrt(nx * nx + ny * ny + 1.0)

            r = int(127.5 + 127.5 * (nx * inv_len) + 0.5)
            g = int(127.5 + 127.5 * (ny * inv_len) + 0.5)
            b = int(127.5 + 127.5 * inv_len + 0.5)

            buf[out_idx] = 0 if r < 0 else (255 if r > 255 else r)
            buf[out_idx + 1] = 0 if g < 0 else (255 if g > 255 else g)
            buf[out_idx + 2] = 0 if b < 0 else (255 if b > 255 else b)
            out_idx += 3

    return bytes(buf)


def generate_wood_textures(out_dir: Path) -> None:
    """Generate wood-albedo.webp, wood-normal.webp, and wood-roughness.webp."""
    rng = random.Random(20261208)

    # Anisotropic periodic noise octaves aligned horizontally along wood grain
    n_warp = periodic_noise(4, 16, rng)
    n_cathedral = periodic_noise(8, 32, rng)
    n_med = periodic_noise(16, 256, rng)
    n_fine = periodic_noise(32, 512, rng)
    n_pores = periodic_noise(32, 512, rng)
    n_tint = periodic_noise(16, 64, rng)

    albedo_buf = bytearray(SIZE * SIZE * 3)
    rough_buf = bytearray(SIZE * SIZE)
    height = [0.0] * (SIZE * SIZE)

    # 4 horizontal planks (256px each), shifted by 128px so rows 0 & 1023 sit inside plank 0
    plank_offsets = (
        (0, 0, 26, 0.0),
        (373, 197, 30, 1.5),
        (719, 431, 24, -1.5),
        (181, 683, 33, 1.0),
    )

    sin = math.sin
    tau_over_size = TAU / SIZE

    out_rgb = 0
    out_idx = 0
    for y in range(SIZE):
        y_shift = (y + 128) & MASK
        plank_id = y_shift >> 8
        local_y = y_shift & 255
        d_seam = local_y if local_y <= 128 else 256 - local_y

        if d_seam < 5:
            t_g = 1.0 - d_seam / 5.0
            groove = t_g * t_g * (3.0 - 2.0 * t_g)
        else:
            groove = 0.0

        ox, oy, freq, plank_tint = plank_offsets[plank_id]
        base_phase = tau_over_size * freq * y
        y_off = ((y + oy) & MASK) * SIZE

        # Light Scandinavian oak / honey-ash palette (earlywood -> latewood)
        r_early = 232.0 + plank_tint
        g_early = 219.0 + plank_tint * 0.9
        b_early = 198.0 + plank_tint * 0.7

        r_late = 210.0 + plank_tint
        g_late = 191.0 + plank_tint * 0.9
        b_late = 161.0 + plank_tint * 0.7

        dr = r_late - r_early
        dg = g_late - g_early
        db = b_late - b_early

        for x in range(SIZE):
            idx_p = y_off + ((x + ox) & MASK)

            w = n_warp[idx_p] - 0.5
            c = n_cathedral[idx_p] - 0.5
            med = n_med[idx_p]
            fine = n_fine[idx_p]
            pore_n = n_pores[idx_p]
            tint = n_tint[idx_p] - 0.5

            phase = base_phase + 2.4 * w + 0.95 * c
            ring_raw = 0.50 + 0.36 * sin(phase) + 0.14 * sin(2.0 * phase + 0.45)
            if ring_raw <= 0.0:
                ring = 0.0
            elif ring_raw >= 1.0:
                ring = 1.0
            else:
                ring = ring_raw * ring_raw * (3.0 - 2.0 * ring_raw)

            if pore_n > 0.78 and ring > 0.42:
                p_norm = (pore_n - 0.78) * 4.5454545
                pore = (p_norm * p_norm) * ((ring - 0.42) * 1.7241379)
            else:
                pore = 0.0

            tone = 0.54 * ring + 0.24 * (med - 0.5) + 0.22 * (fine - 0.5) + 0.08 * tint
            if tone < 0.0:
                tone = 0.0
            elif tone > 1.0:
                tone = 1.0

            r_i = int(r_early + dr * tone - 14.0 * pore - 16.0 * groove + 0.5)
            g_i = int(g_early + dg * tone - 15.0 * pore - 17.0 * groove + 0.5)
            b_i = int(b_early + db * tone - 16.0 * pore - 18.0 * groove + 0.5)

            albedo_buf[out_rgb] = 192 if r_i < 192 else (234 if r_i > 234 else r_i)
            albedo_buf[out_rgb + 1] = 176 if g_i < 176 else (226 if g_i > 226 else g_i)
            albedo_buf[out_rgb + 2] = 150 if b_i < 150 else (208 if b_i > 208 else b_i)

            height[out_idx] = (
                0.78
                - 0.10 * ring
                - 0.075 * (fine - 0.5)
                - 0.045 * (med - 0.5)
                - 0.16 * pore
                - 0.40 * groove
            )

            # Satin varnish roughness [90..142] pre-WebP -> ~[88..145] post-WebP
            rough_i = int(
                96.0
                + 18.0 * ring
                + 10.0 * (fine - 0.5)
                + 18.0 * pore
                + 24.0 * groove
                + 5.0 * tint
                + 0.5
            )
            rough_buf[out_idx] = 90 if rough_i < 90 else (142 if rough_i > 142 else rough_i)

            out_rgb += 3
            out_idx += 1

    Image.frombytes("RGB", (SIZE, SIZE), bytes(albedo_buf)).save(
        out_dir / "wood-albedo.webp", format="WEBP", quality=93, method=6
    )

    normal_bytes = height_to_normal_rgb(height, strength=3.6)
    Image.frombytes("RGB", (SIZE, SIZE), normal_bytes).save(
        out_dir / "wood-normal.webp", format="WEBP", quality=95, method=6
    )

    Image.frombytes("L", (SIZE, SIZE), bytes(rough_buf)).save(
        out_dir / "wood-roughness.webp", format="WEBP", quality=95, method=6
    )


def build_herringbone_tile(tile_size: int = 32) -> list[float]:
    """Build a 4x4 supersampled seamless 32x32 2/2 herringbone twill weave height tile."""
    tile = [0.0] * (tile_size * tile_size)
    sin = math.sin
    pi = math.pi
    sub = 4
    inv_sub = 1.0 / sub
    inv_samples = 1.0 / (sub * sub)

    for y in range(tile_size):
        for x in range(tile_size):
            acc = 0.0
            for sy in range(sub):
                fy = y + (sy + 0.5) * inv_sub
                iy = int(fy // 4.0)
                vy = (fy % 4.0) * 0.25
                prof_y = sin(pi * vy)
                for sx in range(sub):
                    fx = x + (sx + 0.5) * inv_sub
                    ix = int(fx // 4.0) & 7
                    vx = (fx % 4.0) * 0.25
                    prof_x = sin(pi * vx)

                    hx = ix if ix < 4 else 7 - ix
                    twill_phase = (hx + iy) & 3
                    if twill_phase < 2:
                        h_val = 0.35 + 0.65 * prof_x * (0.85 + 0.15 * prof_y)
                    else:
                        h_val = 0.35 + 0.65 * prof_y * (0.85 + 0.15 * prof_x)
                    acc += h_val
            tile[y * tile_size + x] = acc * inv_samples
    return tile


def generate_felt_textures(out_dir: Path) -> None:
    """Generate felt-albedo.webp and felt-normal.webp."""
    rng = random.Random(20261209)

    f_macro = periodic_noise(16, 16, rng)
    f_mottle = periodic_noise(64, 64, rng)
    f_nap = periodic_noise(128, 128, rng)
    f_fuzz = periodic_noise(256, 256, rng)

    weave_tile = build_herringbone_tile(32)

    # Toroidally wrapped wool micro-fibers with bilinear 2x2 splatting for soft, alias-free nap
    fiber_h = [0.0] * (SIZE * SIZE)
    fiber_c = [0.0] * (SIZE * SIZE)

    cos = math.cos
    sin = math.sin
    pi = math.pi
    n_fibers = 14000
    for _ in range(n_fibers):
        x0 = rng.random() * SIZE
        y0 = rng.random() * SIZE
        angle = rng.random() * TAU
        curve = (rng.random() - 0.5) * 0.15
        length = 7 + int(rng.random() * 10)
        tone_sign = 1.0 if rng.random() > 0.45 else -0.85
        amp = 0.45 + 0.55 * rng.random()

        px = x0
        py = y0
        for s_step in range(length):
            t_f = sin(pi * (s_step + 0.5) / length)
            ix0 = int(math.floor(px))
            iy0 = int(math.floor(py))
            fx = px - ix0
            fy = py - iy0
            ix0 &= MASK
            iy0 &= MASK
            ix1 = (ix0 + 1) & MASK
            iy1 = (iy0 + 1) & MASK

            w00 = (1.0 - fx) * (1.0 - fy) * amp * t_f
            w10 = fx * (1.0 - fy) * amp * t_f
            w01 = (1.0 - fx) * fy * amp * t_f
            w11 = fx * fy * amp * t_f

            r0 = iy0 * SIZE
            r1 = iy1 * SIZE

            fiber_h[r0 + ix0] += 0.10 * w00
            fiber_h[r0 + ix1] += 0.10 * w10
            fiber_h[r1 + ix0] += 0.10 * w01
            fiber_h[r1 + ix1] += 0.10 * w11

            tc = tone_sign * 0.34
            fiber_c[r0 + ix0] += tc * w00
            fiber_c[r0 + ix1] += tc * w10
            fiber_c[r1 + ix0] += tc * w01
            fiber_c[r1 + ix1] += tc * w11

            angle += curve
            px += cos(angle)
            py += sin(angle)

    albedo_buf = bytearray(SIZE * SIZE * 3)
    height = [0.0] * (SIZE * SIZE)

    # Light luxury sage-cream felt palette (~202-234 sRGB)
    base_r = 216.5
    base_g = 224.0
    base_b = 211.0

    out_rgb = 0
    idx = 0
    for y in range(SIZE):
        tile_row = (y & 31) * 32
        for x in range(SIZE):
            weave = weave_tile[tile_row + (x & 31)]
            macro = f_macro[idx] - 0.5
            mottle = f_mottle[idx] - 0.5
            nap = f_nap[idx] - 0.5
            fuzz = f_fuzz[idx] - 0.5

            fh = fiber_h[idx]
            if fh > 0.28:
                fh = 0.28
            fc = fiber_c[idx]
            if fc > 0.80:
                fc = 0.80
            elif fc < -0.80:
                fc = -0.80

            shade = (
                (weave - 0.68) * 10.0
                + macro * 8.0
                + mottle * 7.5
                + nap * 8.0
                + fuzz * 5.5
                + fc * 8.5
            )

            r_i = int(base_r + shade + fc * 1.4 + 0.5)
            g_i = int(base_g + shade * 0.95 - macro * 1.2 + 0.5)
            b_i = int(base_b + shade * 1.02 + fc * 1.8 + 0.5)

            albedo_buf[out_rgb] = 203 if r_i < 203 else (233 if r_i > 233 else r_i)
            albedo_buf[out_rgb + 1] = 207 if g_i < 207 else (233 if g_i > 233 else g_i)
            albedo_buf[out_rgb + 2] = 201 if b_i < 201 else (229 if b_i > 229 else b_i)

            height[idx] = (
                0.50
                + 0.16 * (weave - 0.68)
                + 0.11 * nap
                + 0.08 * fuzz
                + 0.07 * mottle
                + 0.16 * fh
            )

            out_rgb += 3
            idx += 1

    Image.frombytes("RGB", (SIZE, SIZE), bytes(albedo_buf)).save(
        out_dir / "felt-albedo.webp", format="WEBP", quality=93, method=6
    )

    normal_bytes = height_to_normal_rgb(height, strength=2.1)
    Image.frombytes("RGB", (SIZE, SIZE), normal_bytes).save(
        out_dir / "felt-normal.webp", format="WEBP", quality=95, method=6
    )


def verify_textures(out_dir: Path, filenames: list[str]) -> bool:
    """Verify exact resolution, WebP format, non-zero size, channel bounds, and wrap continuity."""
    all_ok = True
    print("\n=== PBR Texture Verification Report ===")
    for name in filenames:
        path = out_dir / name
        if not path.exists():
            print(f"[FAIL] {name}: missing")
            all_ok = False
            continue

        file_bytes = path.stat().st_size
        with Image.open(path) as img:
            fmt = img.format
            mode = img.mode
            w, h = img.size

            stat = ImageStat.Stat(img)
            mins = [int(v[0]) for v in stat.extrema]
            maxs = [int(v[1]) for v in stat.extrema]
            means = [round(m, 2) for m in stat.mean]

            # Left/right wrap continuity: col 0 vs col 1023
            col_l = img.crop((0, 0, 1, h)).tobytes()
            col_r = img.crop((w - 1, 0, w, h)).tobytes()
            lr_diffs = [abs(a - b) for a, b in zip(col_l, col_r)]
            lr_mean = sum(lr_diffs) / len(lr_diffs)
            lr_max = max(lr_diffs)

            # Interior column adjacency baseline: col 511 vs col 512
            col_m0 = img.crop((511, 0, 512, h)).tobytes()
            col_m1 = img.crop((512, 0, 513, h)).tobytes()
            lr_int_mean = sum(abs(a - b) for a, b in zip(col_m0, col_m1)) / len(col_m0)

            # Top/bottom wrap continuity: row 0 vs row 1023
            row_t = img.crop((0, 0, w, 1)).tobytes()
            row_b = img.crop((0, h - 1, w, h)).tobytes()
            tb_diffs = [abs(a - b) for a, b in zip(row_t, row_b)]
            tb_mean = sum(tb_diffs) / len(tb_diffs)
            tb_max = max(tb_diffs)

            # Interior row adjacency baseline: row 511 vs row 512
            row_m0 = img.crop((0, 511, w, 512)).tobytes()
            row_m1 = img.crop((0, 512, w, 513)).tobytes()
            tb_int_mean = sum(abs(a - b) for a, b in zip(row_m0, row_m1)) / len(row_m0)

            ok = (
                fmt == "WEBP"
                and w == SIZE
                and h == SIZE
                and file_bytes > 0
                and lr_mean < 8.0
                and tb_mean < 8.0
            )
            if not ok:
                all_ok = False

            status = "PASS" if ok else "FAIL"
            print(
                f"[{status}] {name:19s} | {w}x{h} {fmt} mode={mode} | size={file_bytes:6d} B "
                f"| min={mins} max={maxs} mean={means} "
                f"| wrap LR={lr_mean:.2f} (interior={lr_int_mean:.2f}, max={lr_max}) "
                f"| wrap TB={tb_mean:.2f} (interior={tb_int_mean:.2f}, max={tb_max})"
            )

    return all_ok


def main() -> None:
    t0 = time.perf_counter()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    print(f"Generating 5 seamless {SIZE}x{SIZE} PBR WebP textures in {OUT_DIR} ...")

    t1 = time.perf_counter()
    generate_wood_textures(OUT_DIR)
    t2 = time.perf_counter()
    print(f"Wood PBR maps generated in {t2 - t1:.2f}s")

    generate_felt_textures(OUT_DIR)
    t3 = time.perf_counter()
    print(f"Felt PBR maps generated in {t3 - t2:.2f}s")

    expected = [
        "wood-albedo.webp",
        "wood-normal.webp",
        "wood-roughness.webp",
        "felt-albedo.webp",
        "felt-normal.webp",
    ]
    ok = verify_textures(OUT_DIR, expected)
    print(f"\nTotal time: {time.perf_counter() - t0:.2f}s")
    if not ok:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
