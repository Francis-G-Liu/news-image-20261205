#!/usr/bin/env python3
"""The World in One Day -- Saturday 5 December 2026 (v8).

A clean broadsheet front page summing up one day of world news in a single
1024x1024 image: masthead with the full date, a Ukraine lead story with a
small locator map, a Hormuz/Fort Hood band, a Friday markets strip, six
story cards, a sixteen-item world ticker, sport and culture micro-lines, a
UTC timeline and a date-check footer. 34 stories, each happened or first
reported on 5 December 2026 (any time zone); the outlet named after each
item is the one whose reporting it follows. Market figures are Friday's
close and are labelled as such.

Rendering: drawn deterministically with Pillow when it is importable; in a
standard-library-only runtime the bundled entry.png is copied instead.
Either way the program writes entry.png to MAKEFUN_OUTPUT_DIR or /output.
"""

import os
import shutil
import sys

W = H = 1024
MX = 28                      # page margin
CW = W - 2 * MX              # content width: 968

PAPER = (246, 241, 227)
INK = (20, 24, 31)
RED = (193, 39, 45)
NAVY = (22, 50, 79)
TEAL = (13, 116, 114)
AMBER = (176, 116, 20)
GRAY = (92, 100, 112)
RULE = (198, 188, 162)
BAND = (238, 231, 210)
CARD = (255, 253, 247)
BODY_INK = (40, 46, 58)
LAND = (216, 206, 178)
SEA = (255, 253, 247)

# ------------------------------------------------------------------ content
LEAD_KICKER = "UKRAINE · RUSSIA'S WINTER BARRAGE"
LEAD_HEAD = ["KYIV HIT, GRID BATTERED:", "ANOTHER NIGHT OF FIRE"]
LEAD_BULLETS = [
    "Russian missiles hit Kyiv on Friday evening: 2 dead, at least 11 "
    "wounded. -- Kyiv military administration",
    "Overnight barrage: 123 drones, 25 missiles; 12+ dead nationwide; "
    "Kaniv and the Dnipro dam hit. -- Wisdom digest",
    "EU, E5, NATO, Ukraine: \"fully aligned\" for peace. Moscow: "
    "\"Which Europe?\" -- Reuters",
]

BAND_HEAD = "HORMUZ CLAIMS MOUNT; HASAN EXECUTED IN TEXAS"
BAND_COLS = [
    "HORMUZ: Iran claims tankers mined (unverified); a projectile hits a "
    "tanker off Fujairah, crew safe. U.S. probes the F-16 loss off Oman; "
    "the pilot was rescued. -- UKMTO, CENTCOM",
    "FORT HOOD: Nidal Hasan executed by firing squad, the first U.S. "
    "military execution since 1961; the Supreme Court refused a second "
    "stay. -- AP, Reuters",
]

MARKETS = ("FRI CLOSE: S&P 500 -1.47% · NASDAQ -2.37% · NIKKEI -2.70% · "
           "BRENT $91.63 · GOLD $3,783 · BTC $45,194 (-12.2%) · PAYROLLS -6,000")

CARDS = [
    ("CHINA", "26 DEAD IN FUJIAN TUNNEL FIRE",
     "Truck blaze in the Jikeng Tunnel trapped a bus; most victims died "
     "from smoke. Five detained, incl. both drivers. -- CCTV, Reuters"),
    ("PAKISTAN", "REKO DIQ SIEGE ENDS: 8 HOSTAGES DEAD",
     "Army ends the mine attack: 8 hostages (1 Australian, 2 South "
     "Africans, 5 Pakistanis), 7 gunmen and 1 soldier killed. -- Xinhua, AP"),
    ("GAMBIA", "VOTERS CAST MARBLES FOR PRESIDENT",
     "Barrow seeks a third term against six challengers incl. Darboe; "
     "polls closed 17:00 GMT, result due Sunday. -- AP, Reuters"),
    ("GAZA", "CAMPS FLOOD; HOSPITALS RATION FUEL",
     "Floods swamp the camps and a hospital strike kills six; hospitals "
     "ration fuel and oxygen after deliveries stopped Dec 2. -- AP, Al Jazeera"),
    ("RUSSIA", "BLAST AT SAROV NUCLEAR CENTRE KILLS 5",
     "A gunpowder charge self-detonated in a conventional-arms shop; no "
     "radiation risk indicated. -- AP, CNN"),
    ("SPACE", "TIANWEN-2 SAMPLES AN ASTEROID",
     "First samples from asteroid 2016 HO3 (Kamoalewa), the smallest body "
     "ever sampled; return 2027. -- News Observatory"),
]

TICKER = [
    "NIGERIA: 50+ killed in Plateau -- Wisdom",
    "TUNISIA: 23 migrants dead -- Reuters",
    "YEMEN: Houthi missile hits port -- Wisdom",
    "DOHA: MI6 warns on AI, Russia -- Augerton",
    "UK: 1.6m Russian casualties -- News Obs.",
    "WALTZ named press secretary -- Reuters",
    "BOSTON: refugee policy struck -- Augerton",
    "BELGIUM: De Wever calls talks -- Reuters",
    "AfD bids for state premier -- Reuters",
    "CUBA: leaflets urge elections -- Le Monde",
    "ARGENTINA growth cut to 0.8% -- OECD",
    "BINANCE details $6.3bn heist -- Inf. Clearly",
    "COGNITION raises $3bn+ -- News Obs.",
    "ZAMBIA: $40 HIV shot rolls out -- News Obs.",
    "QWEN4 open model released -- News Obs.",
    "F1: Hadjar maiden pole 1:23.956 -- F1.com",
]

MICRO = [
    "ALSO: Ralph Siegel, Eurovision producer, dies at 81 (Informed Clearly) · "
    "Billie Holiday posthumously pardoned (Wisdom) · Ebola: 12,500+ cases, "
    "6,166 deaths, Africa CDC (Wisdom) · FAA ground stop after copper-to-fibre "
    "upgrade (Informed Clearly)",
    "SPORT: Chelsea 3-0 Liverpool · Brentford 1-1 Man City · Villa 3-3 Palace "
    "· Man Utd 3-1 Coventry (Premier League) · Georgia 34-17 Texas, SEC final "
    "(AP) · Wake Forest 34-31 Miami; Indiana 31-21 UCLA (USA Today)",
]

# (UTC time, short label) -- approximate except Gambia's 17:00 GMT close.
TIMELINE = [
    ("00:30", "Ukraine barrage"),
    ("12:30", "Chelsea 3-0 Liverpool"),
    ("14:00", "Hadjar F1 pole"),
    ("17:00", "Gambia polls close"),
    ("19:00", "Hasan executed"),
    ("21:00", "Georgia-Texas final"),
]

# Locator pins: (number, longitude, latitude, label, dx, dy) -- dx/dy nudge
# clustered pins apart so every number stays readable.
PINS = [
    (1, 30.5, 50.4, "Kyiv", -7, 1), (2, 56.5, 26.5, "Hormuz", 15, -9),
    (3, -97.8, 31.1, "Fort Hood", 0, 0), (4, 120.2, 27.3, "Fujian", 0, 0),
    (5, 61.7, 29.1, "Reko Diq", 17, 7), (6, -16.6, 13.5, "Banjul", 0, 0),
    (7, 34.3, 31.5, "Gaza", -6, 7), (8, 43.3, 54.9, "Sarov", 5, -7),
    (9, 8.9, 9.2, "Plateau", 0, 0), (10, 54.4, 24.4, "Abu Dhabi", -3, 11),
]

# Coarse continent outlines (lon, lat) for the locator map.
CONTINENTS = [
    [(-168, 66), (-140, 70), (-125, 72), (-110, 68), (-95, 69), (-85, 66),
     (-80, 62), (-78, 58), (-65, 50), (-60, 46), (-70, 42), (-74, 39),
     (-76, 35), (-80, 32), (-81, 26), (-84, 30), (-89, 30), (-94, 29),
     (-97, 26), (-97, 22), (-94, 18), (-90, 21), (-87, 21), (-83, 9),
     (-79, 9), (-83, 15), (-90, 14), (-97, 16), (-105, 20), (-110, 24),
     (-114, 29), (-117, 33), (-122, 37), (-124, 46), (-130, 55),
     (-150, 60), (-165, 60)],
    [(-79, 9), (-72, 12), (-64, 10), (-52, 5), (-44, -3), (-35, -8),
     (-39, -13), (-40, -21), (-48, -26), (-53, -33), (-58, -39),
     (-65, -41), (-65, -45), (-67, -50), (-68, -54), (-71, -54),
     (-73, -46), (-73, -37), (-70, -30), (-70, -20), (-75, -15),
     (-77, -12), (-80, -5), (-80, 1), (-77, 4)],
    [(-17, 15), (-10, 5), (3, 6), (9, 4), (13, -1), (12, -10), (14, -17),
     (16, -28), (19, -34), (26, -34), (31, -29), (35, -24), (36, -18),
     (40, -12), (40, -5), (46, -1), (51, 2), (51, 10), (44, 11),
     (40, 15), (38, 20), (35, 24), (32, 31), (22, 33), (11, 34),
     (10, 37), (0, 36), (-6, 35), (-10, 31), (-16, 24), (-17, 20)],
    [(-9, 37), (-9, 43), (-2, 49), (0, 46), (-5, 48), (0, 52), (5, 53),
     (8, 55), (8, 57), (18, 56), (21, 55), (24, 58), (28, 59), (30, 60),
     (28, 66), (32, 70), (45, 68), (60, 69), (75, 72), (90, 75),
     (105, 77), (120, 73), (140, 72), (160, 70), (178, 65), (178, 62),
     (162, 60), (156, 51), (142, 50), (141, 42), (135, 35), (129, 33),
     (122, 31), (120, 26), (114, 22), (108, 16), (109, 11), (104, 8),
     (100, 7), (98, 10), (94, 17), (92, 21), (89, 22), (86, 20),
     (80, 15), (77, 8), (72, 19), (66, 25), (61, 25), (57, 26),
     (52, 28), (50, 29), (48, 30), (44, 29), (43, 12), (40, 15),
     (38, 21), (35, 28), (36, 36), (30, 36), (27, 37), (23, 36),
     (22, 38), (19, 40), (15, 38), (16, 40), (12, 44), (8, 44),
     (3, 43), (0, 39), (-2, 37)],
    [(113, -22), (114, -28), (115, -34), (118, -35), (124, -33),
     (130, -32), (135, -35), (138, -35), (140, -38), (145, -38),
     (150, -37), (153, -30), (153, -25), (150, -22), (146, -19),
     (142, -11), (142, -14), (136, -12), (132, -11), (126, -14),
     (122, -17), (117, -20)],
    [(-45, 60), (-40, 63), (-32, 68), (-22, 70), (-20, 76), (-25, 80),
     (-35, 82), (-50, 80), (-55, 76), (-53, 70), (-50, 64)],
]

STORY_COUNT = 34  # 1 lead + 2 band + 1 markets + 6 cards + 16 ticker + 8 micro

# ------------------------------------------------------------------- helpers
FONT_DIRS = ["/usr/share/fonts/truetype/liberation",
             "/usr/share/fonts/truetype/dejavu"]


def font_file(names):
    for d in FONT_DIRS:
        for n in names:
            p = os.path.join(d, n)
            if os.path.exists(p):
                return p
    return None


def load_fonts(ImageFont):
    serif_b = font_file(["LiberationSerif-Bold.ttf", "DejaVuSerif-Bold.ttf"])
    sans = font_file(["LiberationSans-Regular.ttf", "DejaVuSans.ttf"])
    sans_b = font_file(["LiberationSans-Bold.ttf", "DejaVuSans-Bold.ttf"])
    if not (serif_b and sans and sans_b):
        raise RuntimeError("no usable TrueType fonts found")

    def F(path, size):
        return ImageFont.truetype(path, size)

    return {
        "mast": F(serif_b, 52),
        "head": F(serif_b, 40),
        "band_head": F(serif_b, 22),
        "kicker": F(sans_b, 16),
        "top": F(sans_b, 15),
        "bullet": F(sans, 17),
        "band": F(sans, 16),
        "card_k": F(sans_b, 15),
        "card_t": F(sans_b, 18),
        "card_b": F(sans, 14),
        "markets": F(sans_b, 14),
        "tick": F(sans, 14),
        "micro": F(sans, 13),
        "cap": F(sans, 13),
        "tl_t": F(sans_b, 15),
        "tl_l": F(sans, 13),
        "foot": F(sans, 15),
        "pin": F(sans_b, 11),
    }


def text_w(draw, s, f):
    return draw.textlength(s, font=f)


def fit(draw, s, f, max_w):
    """Shrink by dropping trailing words until the line fits (last resort)."""
    while text_w(draw, s, f) > max_w and " " in s:
        s = s.rsplit(" ", 1)[0]
    return s


def wrap(draw, s, f, max_w, max_lines=None):
    words, lines, cur = s.split(), [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if text_w(draw, trial, f) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    if max_lines and len(lines) > max_lines:
        lines = lines[:max_lines]
        lines[-1] = fit(draw, lines[-1] + " ...", f, max_w)
    return lines


def draw_para(draw, x, y, s, f, fill, max_w, lh, max_lines=None):
    for line in wrap(draw, s, f, max_w, max_lines):
        draw.text((x, y), line, font=f, fill=fill)
        y += lh
    return y


def draw_centered(draw, cx, y, s, f, fill):
    draw.text((cx - text_w(draw, s, f) / 2, y), s, font=f, fill=fill)


def draw_right(draw, rx, y, s, f, fill):
    draw.text((rx - text_w(draw, s, f), y), s, font=f, fill=fill)


# -------------------------------------------------------------------- render
def render():
    from PIL import Image, ImageDraw, ImageFont

    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)
    ft = load_fonts(ImageFont)

    # ---- masthead
    d.text((MX, 10), "MAKE.FUN DAILY", font=ft["top"], fill=GRAY)
    draw_centered(d, W / 2, 10, "THE WORLD IN ONE DAY", ft["top"], INK)
    draw_right(d, MX + CW, 10, "34 STORIES · SIX CONTINENTS", ft["top"], GRAY)
    draw_centered(d, W / 2, 28, "SATURDAY 5 DECEMBER 2026", ft["mast"], INK)
    d.rectangle([MX, 90, MX + CW, 95], fill=RED)
    d.rectangle([MX, 98, MX + CW, 100], fill=INK)

    # ---- lead story
    d.text((MX, 107), LEAD_KICKER, font=ft["kicker"], fill=RED)
    draw_right(d, MX + CW, 107, "LEAD STORY", ft["top"], GRAY)
    y = 127
    for line in LEAD_HEAD:
        d.text((MX, y), line, font=ft["head"], fill=INK)
        y += 43

    lead_top = y + 3                      # ~216
    bullet_w = 552
    by = lead_top
    for b in LEAD_BULLETS:
        d.rectangle([MX, by + 6, MX + 7, by + 13], fill=RED)
        by = draw_para(d, MX + 16, by, b, ft["bullet"], BODY_INK,
                       bullet_w - 16, 20, 3)
        by += 5

    # locator map panel (right of the bullets)
    map_x = MX + 572
    map_w = CW - 572
    map_h = 104
    d.rectangle([map_x, lead_top, map_x + map_w, lead_top + map_h],
                fill=SEA, outline=INK, width=2)
    pad = 6

    def proj(lon, lat):
        x = map_x + pad + (lon + 180) / 360 * (map_w - 2 * pad)
        yy = lead_top + pad + (84 - lat) / 144 * (map_h - 2 * pad)
        return (x, yy)

    for poly in CONTINENTS:
        d.polygon([proj(lon, lat) for lon, lat in poly], fill=LAND)
    for num, lon, lat, _label, dx, dy in PINS:
        px, py = proj(lon, lat)
        px, py = px + dx, py + dy
        r = 7
        d.ellipse([px - r, py - r, px + r, py + r], fill=RED,
                  outline=CARD, width=1)
        s = str(num)
        d.text((px - text_w(d, s, ft["pin"]) / 2, py - 6), s,
               font=ft["pin"], fill=CARD)
    caption = " · ".join(f"{n} {lab}" for n, _lo, _la, lab, _dx, _dy in PINS)
    cap_end = draw_para(d, map_x, lead_top + map_h + 4, caption, ft["cap"],
                        GRAY, map_w, 15, 3)

    # ---- Hormuz / Fort Hood band (two columns)
    band_y = max(by, cap_end) + 5
    band_h = 90
    d.rectangle([MX, band_y, MX + CW, band_y + band_h], fill=BAND)
    d.rectangle([MX, band_y, MX + 6, band_y + band_h], fill=RED)
    d.text((MX + 16, band_y + 6), BAND_HEAD, font=ft["band_head"], fill=INK)
    col_w = (CW - 48) // 2
    for j, col in enumerate(BAND_COLS):
        draw_para(d, MX + 16 + j * (col_w + 16), band_y + 34, col,
                  ft["band"], BODY_INK, col_w, 18, 3)

    # ---- markets strip
    my = band_y + band_h + 6
    d.line([MX, my, MX + CW, my], fill=RULE, width=1)
    draw_centered(d, W / 2, my + 4, MARKETS, ft["markets"], NAVY)
    d.line([MX, my + 24, MX + CW, my + 24], fill=RULE, width=1)

    # ---- story cards (3 x 2)
    cards_y = my + 31
    card_w = (CW - 20) // 3
    card_h = 112
    accents = [RED, NAVY, TEAL, AMBER]
    for i, (kicker, title, body) in enumerate(CARDS):
        cx = MX + (i % 3) * (card_w + 10)
        cy = cards_y + (i // 3) * (card_h + 8)
        accent = accents[i % len(accents)]
        d.rectangle([cx, cy, cx + card_w, cy + card_h], fill=CARD,
                    outline=RULE, width=1)
        d.rectangle([cx, cy, cx + card_w, cy + 5], fill=accent)
        d.text((cx + 10, cy + 9), kicker, font=ft["card_k"], fill=accent)
        draw_para(d, cx + 10, cy + 27, title, ft["card_t"], INK,
                  card_w - 20, 19, 2)
        draw_para(d, cx + 10, cy + 65, body, ft["card_b"], BODY_INK,
                  card_w - 20, 15, 3)

    # ---- ticker (3 columns x 6 rows)
    ty = cards_y + 2 * card_h + 8 + 9
    d.text((MX, ty), "AROUND THE WORLD IN 60 SECONDS", font=ft["kicker"],
           fill=RED)
    draw_right(d, MX + CW, ty, "EVERY STORY: 5 DECEMBER 2026", ft["top"], GRAY)
    tcol_w = CW // 3
    for i, item in enumerate(TICKER):
        tx = MX + (i % 3) * tcol_w
        tyy = ty + 22 + (i // 3) * 17
        d.rectangle([tx, tyy + 4, tx + 6, tyy + 10], fill=NAVY)
        d.text((tx + 12, tyy), fit(d, item, ft["tick"], tcol_w - 18),
               font=ft["tick"], fill=BODY_INK)

    # ---- micro lines (wrapped, two lines each)
    micro_y = ty + 22 + 6 * 17 + 3
    for line in MICRO:
        micro_y = draw_para(d, MX, micro_y, line, ft["micro"], GRAY,
                            CW, 15, 2)

    # ---- UTC timeline
    tl_y = micro_y + 4
    d.line([MX, tl_y, MX + CW, tl_y], fill=RULE, width=1)
    draw_right(d, MX + CW, tl_y + 3, "SATURDAY IN UTC", ft["card_k"], NAVY)
    slot_w = CW / len(TIMELINE)
    for i, (tm, label) in enumerate(TIMELINE):
        sx = MX + i * slot_w
        d.rectangle([sx, tl_y + 23, sx + 6, tl_y + 29], fill=RED)
        d.text((sx + 10, tl_y + 18), tm, font=ft["tl_t"], fill=INK)
        d.text((sx + 10, tl_y + 35),
               fit(d, label, ft["tl_l"], slot_w - 14),
               font=ft["tl_l"], fill=BODY_INK)

    # ---- footer: date check
    foot_y = tl_y + 52
    d.line([MX, foot_y, MX + CW, foot_y], fill=RULE, width=1)
    draw_centered(
        d, W / 2, foot_y + 5,
        "Date check: every story happened or was first reported on "
        "5 December 2026 · Times UTC, approximate except Gambia 17:00 GMT",
        ft["foot"], GRAY)
    draw_centered(
        d, W / 2, foot_y + 23,
        "The outlet named follows each story · Market figures are Friday's "
        "close · 34 stories, six continents, one day",
        ft["foot"], GRAY)

    assert foot_y + 42 <= H - 4, f"layout overflows: footer ends {foot_y + 42}"
    return img


def gate_notes(path):
    """Return a list of gate problems (empty means the image passes)."""
    notes = []
    with open(path, "rb") as fh:
        head = fh.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        notes.append("not a PNG")
        return notes
    width = int.from_bytes(head[16:20], "big")
    height = int.from_bytes(head[20:24], "big")
    if width > 1024 or height > 1024:
        notes.append(f"dimensions {width}x{height} exceed 1024x1024")
    size = os.path.getsize(path)
    if size > 1048576:
        notes.append(f"{size} bytes exceeds the 1 MiB gate limit")
    return notes


def main():
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "entry.png")

    try:
        img = render()
        img.save(out_path, format="PNG", compress_level=9)
        how = "drawn with Pillow"
    except Exception as exc:  # stdlib-only runtime: ship the bundled image
        bundled = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                               "entry.png")
        if not os.path.exists(bundled):
            print(f"main.py: cannot render ({exc}) and no bundled entry.png",
                  file=sys.stderr)
            return 1
        shutil.copyfile(bundled, out_path)
        how = f"copied bundled entry.png (render unavailable: {exc})"

    notes = gate_notes(out_path)
    size = os.path.getsize(out_path)
    if notes:
        print(f"main.py: GATE FAIL {notes} ({size} bytes, {how})",
              file=sys.stderr)
        return 1
    print(f"main.py: wrote entry.png ({size} bytes, {W}x{H}, {how})",
          file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
