#!/usr/bin/env python3
"""
Procedural seamless 1024x1024 Calacatta Gold / Carrara marble PBR generator.

Outputs into apps/web/public/assets/textures/:
  - marble-albedo.webp    (bright alabaster/ivory ~220-244 sRGB, slate-taupe & champagne-gold veins)
  - marble-roughness.webp (honed-to-polished ~34-56 stone field, ~85-115 inside mineral veins)

Pure Python + Pillow (no numpy required). Uses periodically padded float grids
upsampled via Image.Resampling.BICUBIC for exact C2 periodic wrap continuity.
"""

from __future__ import annotations

import array
import math
import random
import struct
import time
from pathlib import Path

from PIL import Image

SIZE = 1024
TAU = 2.0 * math.pi


def make_periodic_octave(grid_size: int, target_size: int, seed: int) -> array.array:
    """Generate a strictly periodic target_size x target_size float field in [0, 1]."""
    rng = random.Random(seed)
    base = [[rng.random() for _ in range(grid_size)] for _ in range(grid_size)]

    pad = 4
    padded_w = grid_size + 2 * pad
    packed = struct.pack(
        f"{padded_w * padded_w}f",
        *(
            base[(y - pad) % grid_size][(x - pad) % grid_size]
            for y in range(padded_w)
            for x in range(padded_w)
        ),
    )

    img = Image.frombytes("F", (padded_w, padded_w), packed)
    scale = target_size // grid_size
    up = img.resize((padded_w * scale, padded_w * scale), Image.Resampling.BICUBIC)
    cropped = up.crop((pad * scale, pad * scale, pad * scale + target_size, pad * scale + target_size))

    out = array.array("f")
    out.frombytes(cropped.tobytes())
    return out


def upsample_periodic_field(field: array.array, src_size: int, dst_size: int) -> array.array:
    """Periodically pad and bicubically upsample a normalized float field from src_size to dst_size."""
    if src_size == dst_size:
        return field
    pad = 8
    padded_w = src_size + 2 * pad
    packed = struct.pack(
        f"{padded_w * padded_w}f",
        *(
            field[((y - pad) % src_size) * src_size + ((x - pad) % src_size)]
            for y in range(padded_w)
            for x in range(padded_w)
        ),
    )
    img = Image.frombytes("F", (padded_w, padded_w), packed)
    scale = dst_size // src_size
    up = img.resize((padded_w * scale, padded_w * scale), Image.Resampling.BICUBIC)
    cropped = up.crop((pad * scale, pad * scale, pad * scale + dst_size, pad * scale + dst_size))

    out = array.array("f")
    out.frombytes(cropped.tobytes())
    return out


def build_periodic_fbm(
    octaves: list[tuple[int, float, int]],
    work_size: int = 256,
) -> array.array:
    """Combine weighted periodic octaves at work_size, normalize to [0, 1], and upsample to SIZE."""
    n = work_size * work_size
    acc = array.array("f", [0.0]) * n
    weight_sum = 0.0

    for grid_size, weight, seed in octaves:
        layer = make_periodic_octave(grid_size, work_size, seed)
        for i in range(n):
            acc[i] += layer[i] * weight
        weight_sum += weight

    inv = 1.0 / weight_sum if weight_sum > 0 else 1.0
    mn = 1e9
    mx = -1e9
    for i in range(n):
        v = acc[i] * inv
        acc[i] = v
        if v < mn:
            mn = v
        if v > mx:
            mx = v

    span = mx - mn if mx > mn else 1.0
    inv_span = 1.0 / span
    for i in range(n):
        acc[i] = (acc[i] - mn) * inv_span

    return upsample_periodic_field(acc, work_size, SIZE)


def smoothstep(edge0: float, edge1: float, x: float) -> float:
    if x <= edge0:
        return 0.0
    if x >= edge1:
        return 1.0
    t = (x - edge0) / (edge1 - edge0)
    return t * t * (3.0 - 2.0 * t)


def generate_marble_textures(out_dir: Path) -> tuple[Path, Path]:
    t0 = time.perf_counter()

    # Smooth macro calcite clouding & stone temperature variation
    stone_cloud = build_periodic_fbm(
        [(4, 0.45, 1101), (8, 0.30, 1102), (16, 0.17, 1103), (32, 0.08, 1104)],
        work_size=256,
    )

    # Organic domain warps (tuned so veins meander luxuriously without closed topo rings)
    warp_a = build_periodic_fbm(
        [(4, 0.50, 1201), (8, 0.28, 1202), (16, 0.14, 1203), (32, 0.08, 1204)],
        work_size=256,
    )
    warp_b = build_periodic_fbm(
        [(4, 0.48, 1301), (8, 0.28, 1302), (16, 0.16, 1303), (32, 0.08, 1304)],
        work_size=256,
    )

    # Fine fracture turbulence for crisp jagged mineral edges
    warp_fine = build_periodic_fbm(
        [(16, 0.42, 1401), (32, 0.32, 1402), (64, 0.18, 1403), (128, 0.08, 1404)],
        work_size=512,
    )

    # Regional vein density & gold clustering masks
    vein_cluster = build_periodic_fbm(
        [(4, 0.58, 1501), (8, 0.27, 1502), (16, 0.15, 1503)],
        work_size=256,
    )
    gold_mask_field = build_periodic_fbm(
        [(4, 0.46, 1601), (8, 0.34, 1602), (16, 0.20, 1603)],
        work_size=256,
    )

    # High-frequency micro-crystalline calcite grain
    micro_grain = build_periodic_fbm(
        [(128, 0.55, 1701), (256, 0.45, 1702)],
        work_size=1024,
    )

    t_noise = time.perf_counter()
    print(f"Periodic fBm fields built in {t_noise - t0:.2f}s")

    n = SIZE * SIZE
    albedo_buf = bytearray(n * 3)
    rough_buf = bytearray(n)

    inv_size = 1.0 / SIZE
    x_coord = [x * inv_size for x in range(SIZE)]
    y_coord = [y * inv_size for y in range(SIZE)]

    sin = math.sin
    exp = math.exp

    stone_r_vals: list[int] = []
    field_rough_vals: list[int] = []
    vein_rough_vals: list[int] = []

    idx = 0
    idx3 = 0
    for y in range(SIZE):
        vy = y_coord[y]
        for x in range(SIZE):
            ux = x_coord[x]

            sc = stone_cloud[idx]
            wa_raw = warp_a[idx]
            wb_raw = warp_b[idx]
            wa = wa_raw - 0.5
            wb = wb_raw - 0.5
            wf = warp_fine[idx] - 0.5
            vc = vein_cluster[idx]
            gm = gold_mask_field[idx]
            mg = micro_grain[idx] - 0.5

            # Integer wave vectors ensure exact periodicity on [0, 1)^2
            # Moderate warp amplitudes keep veins sweeping diagonally without closed topo loops
            phase1 = TAU * (1.0 * ux + 1.0 * vy) + 2.55 * wa + 0.95 * wf
            phase2 = TAU * (2.0 * ux - 1.0 * vy) + 2.75 * wb + 1.15 * wf
            phase3 = TAU * (2.0 * ux + 3.0 * vy) + 2.85 * wa + 1.35 * wf
            # Champagne-gold mineral filament coupled directly along primary fracture centerline
            phase_gold = phase1 + 0.28 * wf

            r1 = abs(sin(phase1))
            r2 = abs(sin(phase2))
            r3 = abs(sin(phase3))
            rg = abs(sin(phase_gold))

            # Organic cluster envelopes: wide luminous alabaster pools beside rich veined bands
            cluster1 = smoothstep(0.20, 0.78, vc)
            width_mod = 0.65 + 0.95 * wa_raw

            # 1. Broad Calacatta feathered grey-taupe wash around primary fractures
            halo_sigma = 0.25 * width_mod
            halo1 = exp(-(r1 * r1) / (halo_sigma * halo_sigma)) * (0.25 + 0.62 * cluster1)

            # 2. Primary slate-taupe vein core (organic thickness modulation)
            core1_sigma = 0.046 * (0.65 + 0.80 * wb_raw)
            core1 = exp(-(r1 * r1) / (core1_sigma * core1_sigma)) * (0.40 + 0.60 * cluster1)

            # 3. Secondary diagonal slate-grey tributary veins (100% independent crossing angle)
            cluster2 = smoothstep(0.28, 0.80, 0.55 * (1.0 - vc) + 0.45 * wb_raw)
            halo2 = exp(-(r2 * r2) / 0.026) * 0.34 * cluster2
            core2 = exp(-(r2 * r2) / 0.0022) * 0.72 * cluster2

            # 4. Fine Carrara branching hairline filaments
            cluster3 = smoothstep(0.36, 0.84, wa_raw)
            hairline = exp(-(r3 * r3) / 0.0011) * 0.38 * cluster3

            # 5. Delicate champagne-gold mineral fissures nestled within primary vein zones
            gold_gate = smoothstep(0.44, 0.74, gm) * (0.35 + 0.65 * cluster1)
            gold_halo = exp(-(rg * rg) / 0.0075) * 0.42 * gold_gate
            gold_core = exp(-(rg * rg) / 0.00070) * 0.92 * gold_gate

            # --- Albedo: Bright Alabaster / Calacatta White-Ivory (~222-244 sRGB) ---
            base_r = 241.5 - 11.0 * sc + 2.4 * mg
            base_g = 238.5 - 11.5 * sc + 2.3 * mg
            base_b = 232.0 - 10.5 * sc + 2.2 * mg

            # Soft Calacatta mineral cloud wash (~205, 199, 192)
            w_halo = min(0.72, halo1 * 0.62 + halo2 * 0.52)
            col_r = base_r * (1.0 - w_halo) + 206.0 * w_halo
            col_g = base_g * (1.0 - w_halo) + 200.0 * w_halo
            col_b = base_b * (1.0 - w_halo) + 193.0 * w_halo

            # Slate-taupe mineral veins (~150-174 sRGB)
            w_vein = min(0.92, core1 * 0.86 + core2 * 0.66 + hairline * 0.48)
            vein_r = 152.0 + 16.0 * sc + 4.0 * mg
            vein_g = 148.0 + 15.0 * sc + 4.0 * mg
            vein_b = 144.0 + 15.0 * sc + 4.0 * mg
            col_r = col_r * (1.0 - w_vein) + vein_r * w_vein
            col_g = col_g * (1.0 - w_vein) + vein_g * w_vein
            col_b = col_b * (1.0 - w_vein) + vein_b * w_vein

            # Champagne-gold / warm amber fissures
            if gold_halo > 0.008 or gold_core > 0.008:
                w_gh = min(0.60, gold_halo)
                col_r = col_r * (1.0 - w_gh) + 220.0 * w_gh
                col_g = col_g * (1.0 - w_gh) + 192.0 * w_gh
                col_b = col_b * (1.0 - w_gh) + 134.0 * w_gh

                w_gc = min(0.92, gold_core)
                col_r = col_r * (1.0 - w_gc) + 198.0 * w_gc
                col_g = col_g * (1.0 - w_gc) + 160.0 * w_gc
                col_b = col_b * (1.0 - w_gc) + 96.0 * w_gc

            rb = 0 if col_r <= 0.0 else (255 if col_r >= 255.0 else int(col_r + 0.5))
            gb = 0 if col_g <= 0.0 else (255 if col_g >= 255.0 else int(col_g + 0.5))
            bb = 0 if col_b <= 0.0 else (255 if col_b >= 255.0 else int(col_b + 0.5))

            albedo_buf[idx3] = rb
            albedo_buf[idx3 + 1] = gb
            albedo_buf[idx3 + 2] = bb

            # --- Roughness: Honed/Polished Field (~34-56), Mineral Veins (~85-115) ---
            field_rough = 39.5 + 11.5 * sc + 5.0 * mg + 3.0 * wb
            halo_boost = 22.0 * w_halo

            # Couple primary, secondary, hairline, and gold core cleanly without double-line artifacts
            vein_strength = min(1.0, max(core1, core2 * 0.88, gold_core * 0.92, hairline * 0.65))
            vein_target = 96.0 + 13.0 * sc + 7.5 * mg
            rough_val = (field_rough + halo_boost) * (1.0 - vein_strength) + vein_target * vein_strength
            rough_b = 0 if rough_val <= 0.0 else (255 if rough_val >= 255.0 else int(rough_val + 0.5))
            rough_buf[idx] = rough_b

            if (idx & 63) == 0:
                if vein_strength < 0.08 and w_halo < 0.12:
                    stone_r_vals.append(rb)
                    field_rough_vals.append(rough_b)
                elif vein_strength > 0.55:
                    vein_rough_vals.append(rough_b)

            idx += 1
            idx3 += 3

    t_eval = time.perf_counter()
    print(f"Pixel synthesis completed in {t_eval - t_noise:.2f}s")

    out_dir.mkdir(parents=True, exist_ok=True)
    albedo_path = out_dir / "marble-albedo.webp"
    rough_path = out_dir / "marble-roughness.webp"

    albedo_img = Image.frombytes("RGB", (SIZE, SIZE), bytes(albedo_buf))
    rough_img = Image.frombytes("L", (SIZE, SIZE), bytes(rough_buf))

    albedo_img.save(albedo_path, format="WEBP", lossless=True, method=6)
    rough_img.save(rough_path, format="WEBP", lossless=True, method=6)

    t_save = time.perf_counter()
    print(f"Saved WebP textures in {t_save - t_eval:.2f}s (total {t_save - t0:.2f}s)")

    if stone_r_vals:
        print(
            f"Sampled clean stone field R: min={min(stone_r_vals)}, "
            f"mean={sum(stone_r_vals)/len(stone_r_vals):.1f}, max={max(stone_r_vals)}"
        )
    if field_rough_vals:
        print(
            f"Sampled clean field roughness: min={min(field_rough_vals)}, "
            f"mean={sum(field_rough_vals)/len(field_rough_vals):.1f}, max={max(field_rough_vals)}"
        )
    if vein_rough_vals:
        print(
            f"Sampled mineral vein roughness: min={min(vein_rough_vals)}, "
            f"mean={sum(vein_rough_vals)/len(vein_rough_vals):.1f}, max={max(vein_rough_vals)}"
        )

    return albedo_path, rough_path


def verify_texture(path: Path) -> dict[str, object]:
    """Verify file existence, size, format, dimensions, value range, and seam wrap continuity."""
    assert path.exists(), f"Missing output: {path}"
    byte_size = path.stat().st_size
    assert byte_size > 0, f"Empty file: {path}"

    with Image.open(path) as im:
        assert im.format == "WEBP", f"Expected WEBP, got {im.format}"
        assert im.size == (SIZE, SIZE), f"Expected {(SIZE, SIZE)}, got {im.size}"
        rgb = im.convert("RGB")
        px = rgb.tobytes()

    stride = SIZE * 3
    h_seam_diffs = []
    h_adj_diffs = []
    for y in range(SIZE):
        row_off = y * stride
        for c in range(3):
            p0 = px[row_off + c]
            p1 = px[row_off + 3 + c]
            p_last = px[row_off + (SIZE - 1) * 3 + c]
            h_seam_diffs.append(abs(p0 - p_last))
            h_adj_diffs.append(abs(p0 - p1))

    v_seam_diffs = []
    v_adj_diffs = []
    for x in range(SIZE):
        col_off = x * 3
        for c in range(3):
            p0 = px[col_off + c]
            p1 = px[stride + col_off + c]
            p_last = px[(SIZE - 1) * stride + col_off + c]
            v_seam_diffs.append(abs(p0 - p_last))
            v_adj_diffs.append(abs(p0 - p1))

    vals = px[::3]
    return {
        "path": str(path),
        "bytes": byte_size,
        "format": "WEBP",
        "size": (SIZE, SIZE),
        "r_min": min(vals),
        "r_max": max(vals),
        "r_mean": round(sum(vals) / len(vals), 2),
        "h_seam_mean": round(sum(h_seam_diffs) / len(h_seam_diffs), 3),
        "h_seam_max": max(h_seam_diffs),
        "h_adj_mean": round(sum(h_adj_diffs) / len(h_adj_diffs), 3),
        "h_adj_max": max(h_adj_diffs),
        "v_seam_mean": round(sum(v_seam_diffs) / len(v_seam_diffs), 3),
        "v_seam_max": max(v_seam_diffs),
        "v_adj_mean": round(sum(v_adj_diffs) / len(v_adj_diffs), 3),
        "v_adj_max": max(v_adj_diffs),
    }


def main() -> None:
    repo_root = Path(__file__).resolve().parents[4]
    out_dir = repo_root / "apps" / "web" / "public" / "assets" / "textures"
    albedo_path, rough_path = generate_marble_textures(out_dir)

    print("\n--- Verification ---")
    for path in (albedo_path, rough_path):
        metrics = verify_texture(path)
        print(metrics)


if __name__ == "__main__":
    main()
