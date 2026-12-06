#!/usr/bin/env python3
"""The World in One Day -- Saturday 5 December 2026.

Draws a 1024x1024 news front page pixel by pixel with the Python
standard library only: a hand-built 5x7 bitmap font, flat-colour
shapes, and a deterministic palette PNG encoder (zlib). Both runs
write identical bytes. No network, no randomness, no clock.
"""
import os
import struct
import zlib

W = H = 1024

# ---------------------------------------------------------------- font
# 5x7 bitmap glyphs, rows joined by "/". Written for this entry.
_RAW = {
    "A": ".###./#...#/#...#/#####/#...#/#...#/#...#",
    "B": "####./#...#/#...#/####./#...#/#...#/####.",
    "C": ".####/#..../#..../#..../#..../#..../.####",
    "D": "####./#...#/#...#/#...#/#...#/#...#/####.",
    "E": "#####/#..../#..../####./#..../#..../#####",
    "F": "#####/#..../#..../####./#..../#..../#....",
    "G": ".####/#..../#..../#.###/#...#/#...#/.###.",
    "H": "#...#/#...#/#...#/#####/#...#/#...#/#...#",
    "I": ".###./..#../..#../..#../..#../..#../.###.",
    "J": "..###/...#./...#./...#./...#./#..#./.##..",
    "K": "#...#/#..#./#.#../##.../#.#../#..#./#...#",
    "L": "#..../#..../#..../#..../#..../#..../#####",
    "M": "#...#/##.##/#.#.#/#.#.#/#...#/#...#/#...#",
    "N": "#...#/##..#/##..#/#.#.#/#..##/#..##/#...#",
    "O": ".###./#...#/#...#/#...#/#...#/#...#/.###.",
    "P": "####./#...#/#...#/####./#..../#..../#....",
    "Q": ".###./#...#/#...#/#...#/#.#.#/#..#./.##.#",
    "R": "####./#...#/#...#/####./#.#../#..#./#...#",
    "S": ".####/#..../#..../.###./....#/....#/####.",
    "T": "#####/..#../..#../..#../..#../..#../..#..",
    "U": "#...#/#...#/#...#/#...#/#...#/#...#/.###.",
    "V": "#...#/#...#/#...#/#...#/#...#/.#.#./..#..",
    "W": "#...#/#...#/#...#/#.#.#/#.#.#/##.##/#...#",
    "X": "#...#/.#.#./..#../..#../..#../.#.#./#...#",
    "Y": "#...#/#...#/.#.#./..#../..#../..#../..#..",
    "Z": "#####/....#/...#./..#../.#.../#..../#####",
    "a": "...../...../.###./....#/.####/#...#/.####",
    "b": "#..../#..../####./#...#/#...#/#...#/####.",
    "c": "...../...../.####/#..../#..../#..../.####",
    "d": "....#/....#/.####/#...#/#...#/#...#/.####",
    "e": "...../...../.###./#...#/#####/#..../.###.",
    "f": "..##./.#.../.#.../####./.#.../.#.../.#...",
    "g": "...../.###./#...#/.####/....#/#...#/.###.",
    "h": "#..../#..../####./#...#/#...#/#...#/#...#",
    "i": "..#../...../.##../..#../..#../..#../.###.",
    "j": "...#./...../..##./...#./...#./#..#./.##..",
    "k": "#..../#..../#..#./#.#../##.../#.#../#..#.",
    "l": ".##../..#../..#../..#../..#../..#../.###.",
    "m": "...../...../##.#./#.#.#/#.#.#/#.#.#/#.#.#",
    "n": "...../...../####./#...#/#...#/#...#/#...#",
    "o": "...../...../.###./#...#/#...#/#...#/.###.",
    "p": "...../...../####./#...#/#...#/####./#....",
    "q": "...../...../.####/#...#/#...#/.####/....#",
    "r": "...../...../#.##./##..#/#..../#..../#....",
    "s": "...../...../.####/#..../.###./....#/####.",
    "t": ".#.../.#.../####./.#.../.#.../.#.../..##.",
    "u": "...../...../#...#/#...#/#...#/#..##/.##.#",
    "v": "...../...../#...#/#...#/#...#/.#.#./..#..",
    "w": "...../...../#...#/#.#.#/#.#.#/#.#.#/.#.#.",
    "x": "...../...../#...#/.#.#./..#../.#.#./#...#",
    "y": "...../#...#/#...#/#...#/.####/....#/.###.",
    "z": "...../...../#####/...#./..#../.#.../#####",
    "0": ".###./#..##/#.#.#/##..#/#...#/#...#/.###.",
    "1": "..#../.##../..#../..#../..#../..#../.###.",
    "2": ".###./#...#/....#/...#./..#../.#.../#####",
    "3": "#####/...#./..#../...#./....#/#...#/.###.",
    "4": "...#./..##./.#.#./#..#./#####/...#./...#.",
    "5": "#####/#..../####./....#/....#/#...#/.###.",
    "6": "..#../.#.../#..../####./#...#/#...#/.###.",
    "7": "#####/....#/...#./..#../.#.../.#.../.#...",
    "8": ".###./#...#/#...#/.###./#...#/#...#/.###.",
    "9": ".###./#...#/#...#/.####/....#/...#./..#..",
    " ": "...../...../...../...../...../...../.....",
    ".": "...../...../...../...../...../.##../.##..",
    ",": "...../...../...../...../.##../.##../.#...",
    ":": "...../.##../.##../...../.##../.##../.....",
    ";": "...../.##../.##../...../.##../.##../.#...",
    "'": ".##../.##../.#.../...../...../...../.....",
    '"': "#.#.#/#.#.#/...../...../...../...../.....",
    "-": "...../...../...../#####/...../...../.....",
    "/": "....#/....#/...#./..#../.#.../#..../#....",
    "(": "...#./..#../.#.../.#.../.#.../..#../...#.",
    ")": ".#.../..#../...#./...#./...#./..#../.#...",
    "%": "##..#/##.#./...#./..#../.#.../.#.#./#..##",
    "$": "..#../.####/#.#../.###./..#.#/####./..#..",
    "+": "...../..#../..#../#####/..#../..#../.....",
    "=": "...../...../#####/...../#####/...../.....",
    "&": ".##../#..#./#.#../.#.../#.#.#/#..#./.##.#",
    "!": "..#../..#../..#../..#../..#../...../..#..",
    "?": ".###./#...#/....#/...#./..#../...../..#..",
    ">": "#..../.#.../..#../...#./..#../.#.../#....",
    "<": "....#/...#./..#../.#.../..#../...#./....#",
    "*": "...../#.#.#/.###./#####/.###./#.#.#/.....",
    "#": ".#.#./.#.#./#####/.#.#./#####/.#.#./.#.#.",
    "_": "...../...../...../...../...../...../#####",
    "|": "..#../..#../..#../..#../..#../..#../..#..",
    "\u00b7": "...../...../...../.##../.##../...../.....",
    "\u00b0": ".##../#..#./.##../...../...../...../.....",
    "\u2014": "...../...../...../#####/...../...../.....",
    "\u2013": "...../...../...../.###./...../...../.....",
    "\u2022": "...../...../.###./.###./.###./...../.....",
    "\u00d7": "...../#...#/.#.#./..#../.#.#./#...#/.....",
}
FONT = {}
GWIDTH = {}
for _ch, _rows in _RAW.items():
    _lines = _rows.split("/")
    FONT[_ch] = _lines
    if _ch == " ":
        GWIDTH[_ch] = 3
    else:
        _w = 1
        for _ln in _lines:
            _idx = _ln.rfind("#")
            if _idx + 1 > _w:
                _w = _idx + 1
        GWIDTH[_ch] = _w


def glyph(ch):
    return FONT.get(ch, FONT["?"])


def gwidth(ch):
    return GWIDTH.get(ch, 5)


# ---------------------------------------------------------------- canvas
BG = (243, 234, 211)
INK = (26, 25, 22)
RED = (180, 35, 24)
TEAL = (15, 107, 107)
NAVY = (29, 53, 87)
GOLD = (166, 106, 20)
GRAY = (90, 85, 72)
SHADE = (233, 220, 190)
PAPER = (250, 244, 224)
SEA = (46, 110, 142)
SEA_D = (32, 84, 112)
LAND = (217, 192, 138)
LAND_D = (198, 166, 102)
WHITE = (255, 253, 245)
GREEN = (46, 110, 62)
ORANGE = (214, 116, 28)

px = bytearray(W * H * 3)


def set_px(x, y, color):
    if 0 <= x < W and 0 <= y < H:
        i = (y * W + x) * 3
        px[i] = color[0]
        px[i + 1] = color[1]
        px[i + 2] = color[2]


def rect(x, y, w, h, color):
    for yy in range(y, y + h):
        if 0 <= yy < H:
            base = (yy * W + x) * 3
            for xx in range(w):
                if 0 <= x + xx < W:
                    i = base + xx * 3
                    px[i] = color[0]
                    px[i + 1] = color[1]
                    px[i + 2] = color[2]


def frame(x, y, w, h, color, t=2):
    rect(x, y, w, t, color)
    rect(x, y + h - t, w, t, color)
    rect(x, y, t, h, color)
    rect(x + w - t, y, t, h, color)


def line(x0, y0, x1, y1, color, t=1):
    dx = abs(x1 - x0)
    dy = -abs(y1 - y0)
    sx = 1 if x0 < x1 else -1
    sy = 1 if y0 < y1 else -1
    err = dx + dy
    x, y = x0, y0
    while True:
        rect(x, y, t, t, color)
        if x == x1 and y == y1:
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy
            x += sx
        if e2 <= dx:
            err += dx
            y += sy


def poly(points, color):
    ys = [p[1] for p in points]
    y0, y1 = min(ys), max(ys)
    n = len(points)
    for y in range(y0, y1 + 1):
        nodes = []
        for i in range(n):
            x1, yy1 = points[i]
            x2, yy2 = points[(i + 1) % n]
            if yy1 == yy2:
                continue
            if min(yy1, yy2) <= y < max(yy1, yy2):
                nodes.append(x1 + (y - yy1) * (x2 - x1) / (yy2 - yy1))
        nodes.sort()
        for i in range(0, len(nodes) - 1, 2):
            xa, xb = int(round(nodes[i])), int(round(nodes[i + 1]))
            rect(xa, y, max(0, xb - xa + 1), 1, color)


def circle(cx, cy, r, color):
    for yy in range(cy - r, cy + r + 1):
        for xx in range(cx - r, cx + r + 1):
            if (xx - cx) * (xx - cx) + (yy - cy) * (yy - cy) <= r * r:
                set_px(xx, yy, color)


# ---------------------------------------------------------------- text
def text_width(s, scale, bold=False, track=1):
    w = 0
    for ch in s:
        w += gwidth(ch) * scale + track
    if s:
        w -= track
    if bold:
        w += 1 if scale <= 2 else 2
    return w


def draw_text(x, y, s, scale, color, bold=False, track=1):
    cx = x
    off = (1 if scale <= 2 else 2) if bold else 0
    for ch in s:
        rows = glyph(ch)
        for ry, row in enumerate(rows):
            for rx, c in enumerate(row):
                if c == "#":
                    rect(cx + rx * scale, y + ry * scale, scale, scale, color)
                    if bold:
                        rect(cx + rx * scale + off, y + ry * scale, scale, scale, color)
        cx += gwidth(ch) * scale + track
    return cx


def wrap(s, max_w, scale, bold=False, track=1):
    words = s.split()
    lines = []
    cur = ""
    for wd in words:
        trial = wd if not cur else cur + " " + wd
        if text_width(trial, scale, bold, track) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = wd
    if cur:
        lines.append(cur)
    return lines


def draw_wrapped(x, y, s, max_w, scale, color, line_h, bold=False, track=1, max_lines=None):
    lines = wrap(s, max_w, scale, bold, track)
    if max_lines is not None:
        lines = lines[:max_lines]
    for i, ln in enumerate(lines):
        draw_text(x, y + i * line_h, ln, scale, color, bold, track)
    return y + len(lines) * line_h, len(lines)


def draw_bullet(x, y, s, max_w, scale, color, line_h, marker=RED):
    rect(x, y + 4, 6, 6, marker)
    end_y, _ = draw_wrapped(x + 14, y, s, max_w - 14, scale, color, line_h)
    return end_y


# ---------------------------------------------------------------- map
def draw_map(x, y, w, h):
    """Locator map: Strait of Hormuz, Fujairah, Oman. Flat shapes only."""
    rect(x, y, w, h, SEA)
    # Iran: top landmass with a jagged southern coast
    poly([(x, y), (x + w, y), (x + w, y + 34), (x + w - 70, y + 52),
          (x + w - 150, y + 44), (x + w - 215, y + 66), (x + 90, y + 58),
          (x + 40, y + 40), (x, y + 48)], LAND)
    # Oman / Musandam: bottom-right landmass
    poly([(x + w, y + h), (x + w, y + 78), (x + w - 60, y + 96),
          (x + w - 120, y + 88), (x + w - 165, y + 108), (x + w - 190, y + h)], LAND_D)
    # UAE coast bottom-left (Fujairah side)
    poly([(x, y + h), (x, y + h - 42), (x + 70, y + h - 52),
          (x + 120, y + h - 34), (x + 150, y + h)], LAND_D)
    # shipping lane through the strait
    line(x + 30, y + 86, x + w - 120, y + 62, WHITE, 2)
    line(x + 30, y + 96, x + w - 110, y + 74, WHITE, 1)
    # tankers: hull + flame
    for (tx, ty) in [(x + 120, y + 78), (x + 238, y + 60)]:
        rect(tx, ty, 34, 6, INK)
        rect(tx + 4, ty - 5, 8, 5, INK)
        poly([(tx + 22, ty - 4), (tx + 27, ty - 14), (tx + 32, ty - 4)], ORANGE)
        poly([(tx + 24, ty - 4), (tx + 27, ty - 10), (tx + 30, ty - 4)], RED)
    # Fujairah strike marker: red X east of the port
    mx, my = x + 96, y + h - 62
    line(mx - 6, my - 6, mx + 6, my + 6, RED, 3)
    line(mx - 6, my + 6, mx + 6, my - 6, RED, 3)
    circle(x + 62, y + h - 44, 4, RED)
    # downed jet marker near Oman coast
    jx, jy = x + w - 126, y + 100
    line(jx - 8, jy, jx + 8, jy, WHITE, 2)
    line(jx, jy - 6, jx, jy + 6, WHITE, 2)
    # labels
    draw_text(x + 10, y + 8, "IRAN", 2, INK, bold=True)
    draw_text(x + w - 62, y + h - 22, "OMAN", 2, INK, bold=True)
    draw_text(x + 8, y + h - 20, "FUJAIRAH", 2, INK, bold=True)
    draw_text(x + 148, y + 64, "STRAIT OF HORMUZ", 1, WHITE, bold=True)
    draw_text(jx - 30, jy + 12, "F-16 DOWN (FRI)", 1, WHITE, bold=True)
    # north arrow
    line(x + w - 18, y + 26, x + w - 18, y + 10, INK, 2)
    poly([(x + w - 23, y + 12), (x + w - 13, y + 12), (x + w - 18, y + 4)], INK)
    draw_text(x + w - 22, y + 28, "N", 1, INK, bold=True)
    frame(x, y, w, h, INK, 2)


# ---------------------------------------------------------------- page
def build_page():
    rect(0, 0, W, H, BG)
    M = 26
    CW = W - 2 * M

    # masthead
    y = 14
    draw_text(M, y, "MAKE.FUN DAILY", 2, RED, bold=True)
    mid = "THE WORLD IN ONE DAY"
    draw_text((W - text_width(mid, 2, True)) // 2, y, mid, 2, INK, bold=True)
    right = "32 STORIES \u00b7 SIX CONTINENTS"
    draw_text(W - M - text_width(right, 2, True), y, right, 2, GRAY, bold=True)
    y = 30
    title = "SATURDAY 5 DECEMBER 2026"
    draw_text((W - text_width(title, 6, True, 4)) // 2, y, title, 6, INK, bold=True, track=4)
    y = 80
    rect(M, y, CW, 4, RED)
    rect(M, y + 6, CW, 2, INK)

    # lead
    y = 94
    draw_text(M, y, "STRAIT OF HORMUZ \u00b7 U.S.-IRAN WAR, MONTH TEN", 2, RED, bold=True)
    lab = "LEAD STORY"
    draw_text(W - M - text_width(lab, 2, True), y, lab, 2, GRAY, bold=True)
    y = 112
    draw_text(M, y, "TANKERS BURN, JET DOWN:", 5, INK, bold=True, track=4)
    y = 148
    draw_text(M, y, "HORMUZ WAR WIDENS AGAIN", 5, INK, bold=True, track=4)

    y = 188
    lead_w = 640
    bullets = [
        "IRGC says five tankers exploded in the eastern strait Saturday; AP could not "
        "verify it. UKMTO: a projectile hit a tanker 18 nm east of Fujairah at 04:56 GMT; "
        "crew safe. \u2014 AP",
        "A U.S. F-16 went down near the strait Friday; a drone boat rescued the pilot. "
        "Iran claims friendly fire; U.S. officials say an Iranian missile is likely. "
        "\u2014 CENTCOM",
        "Doha, Saturday: Araghchi says Tehran is ready for a negotiated deal but offers "
        "no exceptions on reopening the strait. Traffic: 40% of normal (1 Dec). "
        "\u2014 Al Jazeera",
    ]
    by = y
    for b in bullets:
        by = draw_bullet(M, by, b, lead_w, 2, INK, 15) + 4
    map_x = M + lead_w + 16
    map_w = W - M - map_x
    draw_map(map_x, y, map_w, 124)
    cy = y + 130
    cy, _ = draw_wrapped(map_x, cy,
                         "Red X: tanker hit 18 nm east of Fujairah, Sat 04:56 GMT. "
                         "Flames: IRGC's five-tanker claim, unverified.",
                         map_w, 1, GRAY, 11)
    y = max(by, cy) + 6

    # Ukraine banner (height follows the wrapped body)
    uk_body = ("At least 12 killed overnight and on Saturday (Reuters). Russia fired 25 cruise "
               "missiles, all shot down, and 123 drones; ballistic missiles hit Kyiv and Kaniv, "
               "closing the Kaniv dam road. Zaporizhzhia: an afternoon strike kills 4. France "
               "and Britain denounce a fake Macron-Burnham transcript Moscow cites.")
    uk_lines = wrap(uk_body, CW - 28, 2)
    uk_h = 36 + len(uk_lines) * 16 + 6
    rect(M, y, CW, uk_h, SHADE)
    rect(M, y, 6, uk_h, RED)
    draw_text(M + 16, y + 8, "UKRAINE: 12 KILLED; KYIV AND KANIV DAM TARGETED", 3, INK, bold=True)
    for i, ln in enumerate(uk_lines):
        draw_text(M + 16, y + 36 + i * 16, ln, 2, INK)
    y += uk_h + 6

    # markets strip (first candidate that fits the column)
    strips = [
        "FRIDAY CLOSE, KNOWN SATURDAY: S&P 7,297 -1.47% \u00b7 NASDAQ -2.37% \u00b7 NIKKEI -2.70% \u00b7 BRENT $91.63 \u00b7 GOLD $3,783 \u00b7 BTC $45,194",
        "FRIDAY CLOSE: S&P -1.47% \u00b7 NASDAQ -2.37% \u00b7 NIKKEI -2.70% \u00b7 BRENT $91.63 \u00b7 BTC $45,194",
        "FRIDAY CLOSE: S&P -1.47% \u00b7 NASDAQ -2.37% \u00b7 BRENT $91.63 \u00b7 BTC $45,194",
    ]
    strip = strips[-1]
    for cand in strips:
        if text_width(cand, 2, True) <= CW:
            strip = cand
            break
    draw_text((W - text_width(strip, 2, True)) // 2, y, strip, 2, TEAL, bold=True)
    y += 20

    # six boxes
    boxes = [
        ("CHINA", RED, "FUJIAN TUNNEL FIRE KILLS 26",
         "A truck's burning tyres ignited plastic cargo in the Jikeng tunnel, trapping a bus. "
         "22 died at the scene, 4 in hospital; five detained. \u2014 CCTV, AP"),
        ("PAKISTAN", TEAL, "SIEGE ENDS: 8 HOSTAGES DEAD",
         "BLF separatists stormed Barrick's Reko Diq camp; troops ended the siege Saturday. "
         "Dead: 8 hostages (1 Australian, 2 South Africans), 7 gunmen, 1 soldier. \u2014 AP"),
        ("UNITED STATES", GOLD, "HASAN DIES BY FIRING SQUAD",
         "Fort Hood shooter Hasan died at 1:17 p.m. CT Saturday, after the Supreme Court "
         "rejected his last appeal. First U.S. military execution since 1961. \u2014 CNN"),
        ("RUSSIA", TEAL, "SAROV BLAST KILLS 5",
         "Fire and an explosion at the Sarov nuclear centre killed five. Officials say "
         "radiation is normal; the blast hit a non-nuclear site. \u2014 AP, DW"),
        ("GAZA", RED, "FLOODS SWAMP TENT CAMPS",
         "Rain flooded 11,130 tents; disaster declared Saturday. 1.4m displaced live "
         "in tents; hospitals ration fuel (deliveries stopped 2 Dec). \u2014 Al Jazeera"),
        ("MARKETS", NAVY, "JOBS FALL; NVIDIA SLIDES",
         "Payrolls fell 6,000 in November vs +86,000 expected. Nvidia fell 8%; CEO Huang "
         "said 'don't recall/know' 260 times. Bitcoin fell below $50,000. \u2014 Reuters"),
    ]
    bw = (CW - 20) // 3
    bh = 134
    for i, (kick, kc, head, body) in enumerate(boxes):
        bx = M + (i % 3) * (bw + 10)
        byy = y + (i // 3) * (bh + 6)
        rect(bx, byy, bw, bh, PAPER)
        frame(bx, byy, bw, bh, INK, 2)
        rect(bx, byy, bw, 5, kc)
        draw_text(bx + 10, byy + 10, kick, 2, kc, bold=True)
        hy, _ = draw_wrapped(bx + 10, byy + 27, head, bw - 20, 2, INK, 16, bold=True)
        draw_wrapped(bx + 10, hy + 1, body, bw - 20, 2, INK, 14)
    y += 2 * bh + 6 + 8

    # around the world
    draw_text(M, y, "AROUND THE WORLD IN 60 SECONDS", 2, RED, bold=True)
    lab2 = "EVERY STORY: 5 DECEMBER 2026"
    draw_text(W - M - text_width(lab2, 2, True), y, lab2, 2, GRAY, bold=True)
    y += 18
    col_w = (CW - 24) // 2
    left = [
        "GAMBIA: votes for president; Barrow seeks a 3rd term against Darboe. \u2014 Reuters",
        "NIGERIA: gunmen kill at least 50 in Plateau villages; thousands flee. \u2014 Al Jazeera",
        "TUNISIA: 23 migrants dead, incl. 4 children, off the coast; 15 rescued. \u2014 Reuters",
        "SAUDI ARABIA: Houthis threaten Riyadh landmarks; drones intercepted. \u2014 Fox, MEE",
    ]
    right = [
        "DOHA: MI6 chief warns of AI cyber disruption and Russian sabotage. \u2014 Guardian",
        "SOUTH KOREA: court cuts ex-president Yoon's sentence to 23 years. \u2014 AFP",
        "SPORT: Hadjar takes his first F1 pole at Abu Dhabi; Piastri starts 5th. \u2014 Guardian",
        "SPORT: Ireland beat Poland 2-0 to reach the 2027 Women's World Cup. \u2014 Sky Sports",
    ]
    ly = y
    for b in left:
        ly = draw_bullet(M, ly, b, col_w, 2, INK, 15) + 3
    ry = y
    for b in right:
        ry = draw_bullet(M + col_w + 24, ry, b, col_w, 2, INK, 15) + 3
    y = max(ly, ry) + 3

    # also line
    also = ("ALSO ON SATURDAY: Bolton jailed 6 months (BBC) \u00b7 Billie Holiday pardoned (BBC) \u00b7 "
            "Hezbollah campaign (BBC) \u00b7 Abiy to 2039 (France 24) \u00b7 Senkaku jet scramble "
            "(Japan Times) \u00b7 China satellite test (Straits Times) \u00b7 Papua toll 62 (RNZ) \u00b7 "
            "Duterte testimony (Asahi) \u00b7 Gaia: 2bn stars (Phys.org) \u00b7 Shiveluch erupts "
            "(Guardian) \u00b7 Argentina 0.8% (OECD)")
    y, _ = draw_wrapped(M, y, also, CW, 2, GRAY, 15)
    y += 3

    # date-verification footer
    rect(M, y, CW, 2, INK)
    y += 6
    draw_wrapped(M, y,
                 "DATE CHECK: every headline event happened or was first reported on Sat 5 Dec 2026. "
                 "Earlier background (Fri F-16 and close, 2 Dec fuel, 1 Dec traffic) is date-labelled.",
                 CW, 2, INK, 14)
    return y


# ---------------------------------------------------------------- png out
def _chunk(tag, data):
    return (struct.pack(">I", len(data)) + tag + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))


def write_png(path):
    # palette in first-use order (row-major scan): deterministic
    palette = []
    index = {}
    rows = []
    for yy in range(H):
        row = bytearray()
        base = yy * W * 3
        for xx in range(W):
            i = base + xx * 3
            c = (px[i], px[i + 1], px[i + 2])
            j = index.get(c)
            if j is None:
                j = len(palette)
                index[c] = j
                palette.append(c)
            row.append(j)
        rows.append(bytes(row))
    raw = b"".join(b"\x00" + r for r in rows)
    plte = b"".join(bytes(c) for c in palette)
    png = (b"\x89PNG\r\n\x1a\n"
           + _chunk(b"IHDR", struct.pack(">IIBBBBB", W, H, 8, 3, 0, 0, 0))
           + _chunk(b"PLTE", plte)
           + _chunk(b"IDAT", zlib.compress(raw, 9))
           + _chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(png)
    return len(png)


def main():
    build_page()
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    os.makedirs(out_dir, exist_ok=True)
    write_png(os.path.join(out_dir, "entry.png"))


if __name__ == "__main__":
    main()
