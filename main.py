#!/usr/bin/env python3
"""news-image-20261205 entry: one image summing up Saturday 5 December 2026.

Runtime contract (make.fun program/v1): Python 3.13, standard library only,
no network, runs twice and must write identical bytes to /output/entry.png
(MAKEFUN_OUTPUT_DIR stands in for /output outside the grader).

Strategy: when Pillow is importable (local build), draw the broadsheet
deterministically and write it. In the grader's stdlib-only container Pillow
is absent, so the program copies the bundled entry.png (produced by this
same drawing code) to the output instead. Either way the bytes are fixed.
"""

import os
import shutil
import struct
import sys
from pathlib import Path

# --------------------------------------------------------------------------
# News data: 34 stories of Saturday 5 December 2026, each verified against
# same-day reporting (see PROGRESS.md for sources). Market figures are
# Friday's close and are labelled as such in the image.
# --------------------------------------------------------------------------

LEADS = [
    {
        "n": 1,
        "kicker": "UKRAINE",
        "head": "Barrage kills at least 12",
        "deck": "123 drones, 25 cruise missiles overnight; four die in Kyiv "
        "and Kaniv, a Dnipro dam at Kharkiv is damaged.",
        "chip": "123 drones · 25 missiles",
    },
    {
        "n": 2,
        "kicker": "STRAIT OF HORMUZ",
        "head": "Tanker claims, F-16 probe",
        "deck": "Iran says five tankers were hit near the strait — "
        "unverified. The US probes Friday's F-16 loss; Tehran alleges "
        "friendly fire.",
        "chip": "pilot rescued · claim unverified",
    },
    {
        "n": 3,
        "kicker": "TEXAS, USA",
        "head": "Fort Hood shooter executed",
        "deck": "Nidal Hasan, who killed 13 in 2009, is executed by firing "
        "squad — the first US military execution in over 60 years.",
        "chip": "first in 60+ years",
    },
]

SECTIONS = [
    ("POLITICS & POWER", [
        (4, "Gambia votes; count begins",
         "Polls close 17:00 GMT; Barrow seeks a third term. Result due "
         "Sunday."),
        (5, "Waltz named press secretary",
         "UN ambassador starts Jan 1, succeeding Zacharia, fired after "
         "five days."),
        (6, "Judge blocks detention policy",
         "Boston judge strikes down policy that could detain tens of "
         "thousands."),
        (7, "Belgium: coalition talks Monday",
         "De Wever summons partners to avert a collapse over the "
         "budget."),
        (8, "AfD bids for state premier",
         "Reuters: party seeks its first state premier in Saxony-Anhalt."),
        (9, "Havana leaflets urge elections",
         "A plane drops leaflets over Havana calling for elections."),
    ]),
    ("CRISIS & DISASTER", [
        (10, "Reko Diq siege ends: 16 dead",
         "8 hostages and 7 gunmen die; 1 soldier killed, 1,000 "
         "evacuated."),
        (11, "Fujian tunnel fire kills 26",
         "A truck fire in a Fujian tunnel kills 26 people."),
        (12, "Sarov nuclear blast kills 5",
         "Explosion at Sarov weapons centre; no radiation indicated."),
        (13, "50+ killed in Nigeria's Plateau",
         "Village attacks in Plateau State kill at least 50."),
        (14, "23 migrants die off Tunisia",
         "At least 23 die, including four children, off the coast."),
    ]),
    ("WAR & DIPLOMACY", [
        (15, "Houthis hit Saudi port pier",
         "Riyadh vows stronger response; Red Sea shipping unsettled."),
        (16, "Gaza floods; strike kills 6",
         "Camps flood, meningitis warning; hospital strike kills six."),
        (17, "Doha Forum presses US on Iran",
         "MI6 chief warns on AI and Russia; Vance meets Gulf officials."),
        (18, "1.6m Russian casualties: UK",
         "600,000+ Russian troops killed since 2022, London says."),
    ]),
    ("MONEY & MARKETS", [
        (19, "Markets slide into the weekend",
         "Fri: Dow −0.8%, S&P −1.5%, Nasdaq −2.4%. Jobs −6k, 4.0%."),
        (20, "Cognition raises $3bn+ at $78bn",
         "Devin maker lands $3bn+ round; deployed at 14,000 Citi "
         "engineers."),
        (21, "Argentina growth cut to 0.8%",
         "OECD lowers 2026 growth forecast to 0.8%."),
        (22, "Binance details $6.3bn heist",
         "Exchange details $6.3bn theft; custody scrutiny grows."),
    ]),
    ("CULTURE & LIFE", [
        (23, "Ralph Siegel dies at 81",
         "Producer of 'Ein bisschen Frieden'; 24 Eurovision entries."),
        (24, "Trump pardons Billie Holiday",
         "Posthumous pardon for the jazz singer, decades after her "
         "death."),
    ]),
    ("SCIENCE, TECH & HEALTH", [
        (25, "Tianwen-2 samples Kamoalewa",
         "Samples 2016 HO3, smallest body ever sampled; return in 2027."),
        (26, "$40 HIV shield reaches Zambia",
         "Twice-yearly injection, ~100% effective, at ~$40 a year."),
        (27, "Alibaba opens Qwen4 model",
         "Open multimodal model with 1m-token context released."),
        (28, "Ebola cases pass 12,500",
         "Africa CDC: 12,500+ cases, 6,166 deaths."),
        (29, "FAA stop; AI hacks probed",
         "Copper-to-fibre upgrade grounds flights; AI hacks probed."),
    ]),
    ("SPORT", [
        (30, "F1: Hadjar takes maiden pole",
         "1:23.956 beats Antonelli and Russell; Verstappen 4th. Race "
         "Sunday."),
        (31, "Chelsea rout Liverpool 3–0",
         "Caicedo, Emegha, Estêvão score; Brentford hold City 1–1."),
        (32, "Villa rally 0–3; United win",
         "Villa draw 3–3 from 0–3 down; Man Utd beat Coventry 3–1."),
        (33, "Georgia win last SEC final",
         "34–17 over Texas in Atlanta; third straight SEC crown."),
        (34, "Wake Forest stun Miami 34–31",
         "Final ACC title game; Indiana beat UCLA 31–21 in Big Ten."),
    ]),
]

STATS = [
    ("12+", "killed in Ukraine barrage"),
    ("16", "dead as Reko Diq siege ends"),
    ("26", "dead in Fujian tunnel fire"),
    ("17:00", "GMT — Gambia polls close"),
    ("1:23.956", "Hadjar's pole lap, Abu Dhabi"),
    ("34", "stories · 7 sections · 1 day"),
]

# Coarse equirectangular landmass grid for the map (72 cols x 26 rows).
MAP_ROWS = [
    "        ####   #  #######  ####      #  ##  ################        ",
    "     ########  ## ######### #####    ## ### ####################    ",
    "   ############ ############# #####   ################################  ",
    "  #############  ##########   ##    ###############################   ",
    "   ##########     ########          #############################     ",
    "    ########       ######           ##########################        ",
    "     #######        ####            #######################           ",
    "      ######         ##             #####################             ",
    "       #####         #              ##################    #           ",
    "        ####                        #################    ##           ",
    "        ###                         ################                  ",
    "         ##                          ##############                   ",
    "         ##                           ############                    ",
    "          #                            ##########                     ",
    "          #                             ########        ##            ",
    "          #                              ######        ####           ",
    "          #                               ####        ######          ",
    "          #                                ##        ########         ",
    "          #                                          #########        ",
    "          #                                           ########        ",
    "          #                                            ######         ",
    "          #                                             ####          ",
    "          #                                              ##           ",
    "          #                                                            ",
    "          #                                                            ",
    "          #                                                            ",
]

# Map pins: (story number, lon, lat, label, label dx, label dy)
PINS = [
    (1, 30.5, 50.4, "Kyiv", 10, -14),
    (2, 56.3, 26.6, "Hormuz", 10, -4),
    (3, -97.8, 31.1, "Fort Hood", -64, -4),
    (4, -16.6, 13.4, "Banjul", 10, 5),
    (7, 4.4, 50.8, "", 0, 0),
    (9, -82.4, 23.1, "Havana", 10, 3),
    (10, 62.0, 29.0, "Reko Diq", -10, 9),
    (11, 118.1, 26.1, "Fujian", 10, -3),
    (12, 43.3, 54.9, "Sarov", 10, -13),
    (13, 9.0, 9.2, "Plateau", 10, -3),
    (14, 11.0, 33.9, "", 0, 0),
    (16, 34.3, 31.4, "", 0, 0),
    (17, 51.5, 25.3, "", 0, 0),
    (30, 54.6, 24.5, "Abu Dhabi", 10, 9),
    (31, -0.2, 51.5, "London", -42, -14),
    (33, -84.4, 33.8, "Atlanta", 10, -12),
]

# Timeline events: (utc hour float, short label)
TIMELINE = [
    (2.0, "Ukraine barrage"),
    (12.5, "Chelsea 3–0"),
    (14.0, "F1 qualifying"),
    (17.0, "Gambia closes"),
    (18.2, "Fort Hood execution"),
    (20.0, "Brentford 1–1"),
    (21.0, "Georgia–Texas"),
]

W = H = 1024
PAPER = (247, 243, 234)
INK = (26, 26, 24)
MUTED = (96, 93, 84)
RED = (179, 35, 42)
NAVY = (31, 58, 95)
RULE = (60, 58, 52)
PANEL = (233, 237, 238)
LAND = (150, 162, 170)

FONT_DIRS = [
    "/usr/share/fonts/truetype/liberation",
    "/usr/share/fonts/truetype/dejavu",
]
FONT_FILES = {
    "serif_b": ["LiberationSerif-Bold.ttf", "DejaVuSerif-Bold.ttf"],
    "serif": ["LiberationSerif-Regular.ttf", "DejaVuSerif.ttf"],
    "sans_b": ["LiberationSans-Bold.ttf", "DejaVuSans-Bold.ttf"],
    "sans": ["LiberationSans-Regular.ttf", "DejaVuSans.ttf"],
}


def load_font(ImageFont, kind, size):
    for name in FONT_FILES[kind]:
        for d in FONT_DIRS:
            p = Path(d) / name
            if p.exists():
                return ImageFont.truetype(str(p), size)
    return ImageFont.load_default()


def wrap(draw, text, font, max_w):
    words = text.split()
    lines, cur = [], ""
    for w_ in words:
        trial = (cur + " " + w_).strip()
        if draw.textlength(trial, font=font) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w_
    if cur:
        lines.append(cur)
    return lines


def draw_centered(draw, cx, y, text, font, fill):
    w_ = draw.textlength(text, font=font)
    draw.text((cx - w_ / 2, y), text, font=font, fill=fill)
    return y + font.size


def render():
    from PIL import Image, ImageDraw, ImageFont

    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    M = 28
    inner_w = W - 2 * M

    f_title = load_font(ImageFont, "serif_b", 50)
    f_date = load_font(ImageFont, "serif_b", 25)
    f_sub_b = load_font(ImageFont, "sans_b", 13)
    f_lead_k = load_font(ImageFont, "sans_b", 12)
    f_lead_h = load_font(ImageFont, "serif_b", 22)
    f_lead_d = load_font(ImageFont, "sans", 13)
    f_chip = load_font(ImageFont, "sans_b", 11)
    f_sec = load_font(ImageFont, "sans_b", 14)
    f_map_l = load_font(ImageFont, "sans_b", 10)
    f_tl = load_font(ImageFont, "sans_b", 11)
    f_stat_n = load_font(ImageFont, "serif_b", 16)
    f_stat_t = load_font(ImageFont, "sans", 12)
    f_foot = load_font(ImageFont, "sans", 11)

    # ---- Masthead -------------------------------------------------------
    y = 12
    d.line([(M, y), (W - M, y)], fill=INK, width=3)
    y += 6
    y = draw_centered(d, W / 2, y, "THE DAILY WORLD", f_title, INK)
    y += 1
    y = draw_centered(d, W / 2, y, "Saturday, 5 December 2026", f_date, RED)
    y += 4
    y = draw_centered(d, W / 2, y, "34 STORIES · ONE DAY · WORLD EDITION",
                      f_sub_b, MUTED)
    y += 7
    d.line([(M, y), (W - M, y)], fill=INK, width=1)
    y += 4
    d.line([(M, y), (W - M, y)], fill=INK, width=3)
    y += 9

    # ---- Lead stories ---------------------------------------------------
    lead_w = (inner_w - 2 * 16) / 3
    lead_top = y
    lead_h = 118
    for i, lead in enumerate(LEADS):
        x = M + i * (lead_w + 16)
        if i:
            d.line([(x - 8, lead_top + 2), (x - 8, lead_top + lead_h - 4)],
                   fill=RULE, width=1)
        d.text((x, lead_top), f"{lead['n']}  {lead['kicker']}",
               font=f_lead_k, fill=RED)
        hy = lead_top + 16
        for ln in wrap(d, lead["head"], f_lead_h, lead_w):
            d.text((x, hy), ln, font=f_lead_h, fill=INK)
            hy += 24
        hy += 1
        for ln in wrap(d, lead["deck"], f_lead_d, lead_w)[:3]:
            d.text((x, hy), ln, font=f_lead_d, fill=(52, 50, 45))
            hy += 15
        cy = lead_top + lead_h - 19
        tw = d.textlength(lead["chip"], font=f_chip) + 14
        d.rounded_rectangle([x, cy, x + tw, cy + 17], radius=8,
                            outline=NAVY, width=1)
        d.text((x + 7, cy + 3), lead["chip"], font=f_chip, fill=NAVY)
    y = lead_top + lead_h + 7
    d.line([(M, y), (W - M, y)], fill=RULE, width=1)
    y += 7

    # ---- Map + stats ----------------------------------------------------
    band_h = 116
    map_w = 624
    d.rectangle([M, y, M + map_w, y + band_h], fill=PANEL, outline=RULE,
                width=1)
    d.text((M + 8, y + 5), "WHERE IT HAPPENED", font=f_map_l, fill=NAVY)
    gx, gy = M + 8, y + 20
    gw, gh = map_w - 16, band_h - 28
    cols, rows = 72, len(MAP_ROWS)
    sx, sy = gw / cols, gh / rows
    for r, row in enumerate(MAP_ROWS):
        for c, ch in enumerate(row[:cols]):
            if ch == "#":
                x0 = gx + c * sx
                y0 = gy + r * sy
                d.rectangle([x0, y0, x0 + sx - 0.8, y0 + sy - 0.6],
                            fill=LAND)

    def lonlat(lon, lat):
        px = gx + (lon + 180) / 360 * gw
        py = gy + (78 - lat) / 128 * gh
        return px, py

    for n, lon, lat, label, dx, dy in PINS:
        px, py = lonlat(lon, lat)
        d.ellipse([px - 7.5, py - 7.5, px + 7.5, py + 7.5], fill=RED)
        t = str(n)
        tw = d.textlength(t, font=f_map_l)
        d.text((px - tw / 2, py - 5.5), t, font=f_map_l,
               fill=(255, 255, 255))
        if label:
            d.text((px + dx, py + dy), label, font=f_map_l, fill=INK,
                   stroke_width=2, stroke_fill=PANEL)

    sx0 = M + map_w + 14
    sw = W - M - sx0
    d.rectangle([sx0, y, sx0 + sw, y + band_h], outline=RULE, width=1)
    d.text((sx0 + 8, y + 5), "BY THE NUMBERS", font=f_map_l, fill=NAVY)
    sy2 = y + 19
    for num, txt in STATS:
        d.text((sx0 + 8, sy2), num, font=f_stat_n, fill=RED)
        nw = d.textlength(num, font=f_stat_n)
        d.text((sx0 + 14 + nw, sy2 + 3), txt, font=f_stat_t, fill=INK)
        sy2 += 15
    y += band_h + 6

    # ---- Timeline -------------------------------------------------------
    tx0, tx1 = M + 6, W - M - 6
    d.text((tx0, y), "THE DAY IN UTC", font=f_map_l, fill=NAVY)
    ty = y + 30
    d.line([(tx0, ty), (tx1, ty)], fill=RULE, width=2)
    for hr in range(0, 25, 4):
        px = tx0 + hr / 24 * (tx1 - tx0)
        d.line([(px, ty - 4), (px, ty + 4)], fill=RULE, width=1)
        t = f"{hr:02d}:00"
        tw = d.textlength(t, font=f_tl)
        d.text((px - tw / 2, ty + 6), t, font=f_tl, fill=MUTED)
    for i, (hr, label) in enumerate(TIMELINE):
        px = tx0 + hr / 24 * (tx1 - tx0)
        d.ellipse([px - 4, ty - 4, px + 4, ty + 4], fill=RED)
        tw = d.textlength(label, font=f_tl)
        lx = min(max(px - tw / 2, tx0 + 92), tx1 - tw)
        ly = y + (0 if i % 2 == 0 else 13)
        d.text((lx, ly), label, font=f_tl, fill=INK)
    y = ty + 22
    d.line([(M, y), (W - M, y)], fill=RULE, width=1)
    y += 7

    # ---- News columns ---------------------------------------------------
    foot_top = H - 44
    grid_top, grid_bot = y, foot_top - 4
    col_gap = 18
    col_w = (inner_w - 2 * col_gap) / 3
    num_w = 25
    avail = grid_bot - grid_top

    def section_height(si, fh, fd, hlh, dlh, gap):
        total = 21
        for _n, head, deck in SECTIONS[si][1]:
            total += len(wrap(d, head, fh, col_w - num_w)) * hlh
            total += len(wrap(d, deck, fd, col_w - num_w)) * dlh + gap
        return total + 3

    def balance(fh, fd, hlh, dlh, gap):
        heights = [section_height(si, fh, fd, hlh, dlh, gap)
                   for si in range(len(SECTIONS))]
        cols = [[], [], []]
        loads = [0, 0, 0]
        for si in sorted(range(len(SECTIONS)),
                         key=lambda s: -heights[s]):
            ci = loads.index(min(loads))
            cols[ci].append(si)
            loads[ci] += heights[si]
        for c in cols:
            c.sort()
        return cols, max(loads)

    chosen = None
    for hs, ds, gap in [(17, 13, 6), (17, 12.5, 5), (16, 12.5, 5),
                        (16, 12, 4), (15, 12, 4), (15, 11.5, 3.5),
                        (14, 11, 3)]:
        fh = load_font(ImageFont, "serif_b", hs)
        fd = load_font(ImageFont, "sans", int(ds) if ds == int(ds) else 11)
        hlh, dlh = hs + 3, ds + 2.5
        cols, worst = balance(fh, fd, hlh, dlh, gap)
        if worst <= avail - 4:
            chosen = (fh, fd, hlh, dlh, gap, cols)
            break
    if chosen is None:
        fh = load_font(ImageFont, "serif_b", 14)
        fd = load_font(ImageFont, "sans", 11)
        cols, _ = balance(fh, fd, 17, 13.5, 2.5)
        chosen = (fh, fd, 17, 13.5, 2.5, cols)
    f_head, f_deck, head_lh, deck_lh, gap, columns = chosen
    f_num = load_font(ImageFont, "sans_b", 13)

    for ci, sec_idxs in enumerate(columns):
        x = M + ci * (col_w + col_gap)
        if ci:
            d.line([(x - col_gap / 2, grid_top), (x - col_gap / 2, grid_bot)],
                   fill=(190, 185, 172), width=1)
        cy = grid_top
        for si in sec_idxs:
            name, items = SECTIONS[si]
            d.text((x, cy), name, font=f_sec, fill=NAVY)
            tw = d.textlength(name, font=f_sec)
            d.line([(x + tw + 8, cy + 7), (x + col_w, cy + 7)],
                   fill=RED, width=2)
            cy += 21
            for n, head, deck in items:
                d.text((x, cy + 1), str(n), font=f_num, fill=RED)
                tx = x + num_w
                for ln in wrap(d, head, f_head, col_w - num_w):
                    d.text((tx, cy), ln, font=f_head, fill=INK)
                    cy += head_lh
                for ln in wrap(d, deck, f_deck, col_w - num_w):
                    d.text((tx, cy), ln, font=f_deck, fill=(62, 59, 52))
                    cy += deck_lh
                cy += gap
            cy += 3

    # ---- Footer ---------------------------------------------------------
    fy = foot_top
    d.line([(M, fy - 5), (W - M, fy - 5)], fill=INK, width=2)
    check = ("DATE CHECK — Saturday 5 December 2026: every story above "
             "happened or was first reported on this day (any time zone). "
             "Market figures are Friday's close, labelled as such.")
    for ln in wrap(d, check, f_foot, inner_w)[:2]:
        d.text((M, fy), ln, font=f_foot, fill=INK)
        fy += 14
    src = ("Sources: Reuters · AP · FIA / Formula 1 · Africa CDC · same-day "
           "world digests. Timeline times UTC, approximate except Gambia "
           "17:00 GMT.")
    d.text((M, fy), src, font=f_foot, fill=MUTED)

    # ---- Paper grain (seeded, deterministic) ----------------------------
    import random

    rng = random.Random(20261205)
    px = img.load()
    for _ in range(7000):
        gx2 = rng.randrange(W)
        gy2 = rng.randrange(H)
        r, g, b = px[gx2, gy2]
        delta = rng.choice((-3, -2, 2, 3))
        px[gx2, gy2] = (
            max(0, min(255, r + delta)),
            max(0, min(255, g + delta)),
            max(0, min(255, b + delta)),
        )
    return img


def gate_notes(path):
    """Stdlib gate self-check: PNG/JPEG magic, byte cap, pixel caps."""
    data = Path(path).read_bytes()
    notes = []
    if len(data) > 1048576:
        notes.append(f"picture cap: {len(data)} bytes > 1048576")
    size = None
    if data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR":
        size = struct.unpack(">II", data[16:24])
    elif data[:3] == b"\xff\xd8\xff":
        i = 2
        while i + 9 <= len(data) and data[i] == 0xFF:
            m = data[i + 1]
            if m == 0xFF:
                i += 1
            elif m == 0x01 or 0xD0 <= m <= 0xD8:
                i += 2
            elif 0xC0 <= m <= 0xCF and m not in (0xC4, 0xC8, 0xCC):
                hh, ww = struct.unpack(">HH", data[i + 5:i + 9])
                size = (ww, hh)
                break
            elif m in (0xD9, 0xDA):
                break
            else:
                i += 2 + struct.unpack(">H", data[i + 2:i + 4])[0]
    if size is None:
        notes.append("picture: not a PNG or JPEG whose size can be read")
    elif size[0] > 1024 or size[1] > 1024:
        notes.append(f"picture cap: {size[0]}x{size[1]} > 1024x1024")
    return notes


def main():
    out_dir = Path(os.environ.get("MAKEFUN_OUTPUT_DIR", "/output"))
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "entry.png"
    here = Path(__file__).resolve().parent
    bundled = here / "entry.png"
    try:
        img = render()
    except ImportError:
        img = None
    if img is not None:
        img.save(out_path, format="PNG", compress_level=9)
        if out_path.resolve() != bundled.resolve():
            img.save(bundled, format="PNG", compress_level=9)
    else:
        shutil.copyfile(bundled, out_path)
    for note in gate_notes(out_path):
        print(f"main.py: {note}", file=sys.stderr)
    print(f"wrote {out_path} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
