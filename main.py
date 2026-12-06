#!/usr/bin/env python3
"""The World in One Day -- Saturday 5 December 2026 (v10).

A 1024x1024 news front page in the clean broadsheet layout of the
counting v2 entry: masthead with the full date, a Hormuz lead story
with a locator map, a Ukraine band, a Friday markets strip, six story
cards, a twelve-item world ticker and a date-check footer. Content is
the full-day final: 33 stories that happened, or were first reported,
on 5 December 2026, each with its source outlet named in the image.

Rendering: with Pillow importable the page is drawn from flat colours
and system serif/sans faces (no randomness, no clock, no network), so
two runs write identical bytes. In a standard-library-only runtime
the bundled entry.png -- the same drawing -- is copied instead. A
gate self-check (PNG magic, <=1 MiB, <=1024x1024) runs either way.
"""
import os
import shutil
import struct
import sys

W = H = 1024
MX = 28
CW = W - 2 * MX

PAPER = (246, 241, 227)
INK = (20, 24, 31)
RED = (193, 39, 45)
NAVY = (22, 50, 79)
TEAL = (13, 116, 114)
AMBER = (176, 116, 20)
GRAY = (92, 100, 112)
RULE = (198, 188, 162)
BAND = (238, 231, 210)
WHITE = (255, 253, 247)
BODY_INK = (40, 46, 58)
SEA = (24, 84, 110)
SEA_LIGHT = (110, 180, 200)
LAND = (58, 52, 44)
HULL = (26, 34, 48)
FLAME = (235, 110, 30)
FLAME_CORE = (250, 195, 70)
SMOKE = (128, 130, 136)
SUN = (240, 160, 60)

FONT_DIR = "/usr/share/fonts/truetype/liberation"
SERIF_B = FONT_DIR + "/LiberationSerif-Bold.ttf"
SERIF = FONT_DIR + "/LiberationSerif-Regular.ttf"
SANS_B = FONT_DIR + "/LiberationSans-Bold.ttf"
SANS = FONT_DIR + "/LiberationSans-Regular.ttf"


def draw_map(d, x, y, w, h, f_chip, f_small):
    """Strait of Hormuz locator: Iran above, Oman below, Fujairah west."""
    d.rectangle([x, y, x + w, y + h], fill=(248, 205, 140))
    sea_y = y + int(h * 0.42)
    d.rectangle([x, sea_y, x + w, y + h], fill=SEA)
    d.ellipse([x + w * 0.72 - 15, y + h * 0.20 - 15,
               x + w * 0.72 + 15, y + h * 0.20 + 15], fill=SUN)
    # Iran, north shore
    d.polygon([(x, y), (x + w * 0.42, y), (x + w * 0.52, y + h * 0.30),
               (x + w * 0.36, y + h * 0.50), (x + w * 0.14, y + h * 0.44),
               (x, y + h * 0.36)], fill=LAND)
    # Oman, south shore
    d.polygon([(x + w * 0.56, y + h), (x + w, y + h),
               (x + w, y + h * 0.62), (x + w * 0.80, y + h * 0.46),
               (x + w * 0.64, y + h * 0.70)], fill=LAND)
    # shipping lane
    d.line([(x + 26, y + h * 0.62), (x + w - 110, y + h * 0.50)],
           fill=WHITE, width=2)
    d.line([(x + 26, y + h * 0.70), (x + w - 100, y + h * 0.58)],
           fill=SEA_LIGHT, width=1)
    # waves
    for r in range(3):
        wy = y + h * (0.60 + r * 0.14)
        for s in range(5):
            wx = x + 14 + s * (w / 5) + (r % 2) * 12
            d.line([(wx, wy), (wx + 22, wy)], fill=SEA_LIGHT, width=2)
    # tanker ablaze
    tx, ty = x + w * 0.24, y + h * 0.74
    d.polygon([(tx, ty), (tx + 118, ty), (tx + 106, ty + 14),
               (tx + 12, ty + 14)], fill=HULL)
    d.rectangle([tx + 92, ty - 16, tx + 110, ty], fill=(232, 230, 222))
    d.rectangle([tx + 8, ty - 6, tx + 78, ty], fill=(44, 58, 78))
    d.ellipse([tx + 24, ty - 23, tx + 52, ty + 5], fill=FLAME)
    d.ellipse([tx + 30, ty - 20, tx + 46, ty - 4], fill=FLAME_CORE)
    d.ellipse([tx + 21, ty - 37, tx + 39, ty - 19], fill=SMOKE)
    d.ellipse([tx + 8, ty - 54, tx + 32, ty - 30], fill=SMOKE)
    # mines
    for mx_, my_ in [(x + w * 0.52, y + h * 0.86), (x + w * 0.62, y + h * 0.68)]:
        d.ellipse([mx_ - 5, my_ - 5, mx_ + 5, my_ + 5], fill=INK)
        d.line([(mx_ - 8, my_), (mx_ + 8, my_)], fill=INK, width=2)
        d.line([(mx_, my_ - 8), (mx_, my_ + 8)], fill=INK, width=2)
    # Fujairah strike marker
    fx, fy = x + 64, y + h - 40
    d.line([(fx - 7, fy - 7), (fx + 7, fy + 7)], fill=RED, width=3)
    d.line([(fx - 7, fy + 7), (fx + 7, fy - 7)], fill=RED, width=3)
    # jet silhouette
    jx, jy = x + w * 0.66, y + h * 0.14
    d.polygon([(jx, jy + 8), (jx + 42, jy), (jx + 32, jy + 10),
               (jx + 50, jy + 13), (jx + 27, jy + 16), (jx + 13, jy + 15)],
              fill=HULL)
    d.line([(jx - 22, jy + 13), (jx, jy + 10)], fill=(255, 250, 238), width=3)
    # labels
    def chip(lx, ly, s):
        tw = d.textlength(s, font=f_chip)
        d.rectangle([lx - 4, ly - 2, lx + tw + 4, ly + 20], fill=INK)
        d.text((lx, ly), s, font=f_chip, fill=WHITE)
    chip(x + 10, y + 8, "IRAN")
    chip(x + w - 64, y + h - 28, "OMAN")
    chip(x + 10, y + h - 28, "FUJAIRAH")
    chip(x + w * 0.38, y + h * 0.52, "STRAIT OF HORMUZ")
    # north arrow
    ax = x + w - 18
    d.line([(ax, y + 28), (ax, y + 12)], fill=INK, width=2)
    d.polygon([(ax - 5, y + 14), (ax + 5, y + 14), (ax, y + 5)], fill=INK)
    d.text((ax - 4, y + 30), "N", font=f_small, fill=INK)
    d.rectangle([x, y, x + w - 1, y + h - 1], outline=INK, width=2)


def build_page():
    from PIL import Image, ImageDraw, ImageFont

    def F(path, size):
        return ImageFont.truetype(path, size)

    img = Image.new("RGB", (W, H), PAPER)
    d = ImageDraw.Draw(img)

    f_top = F(SANS_B, 15)
    f_date = F(SERIF_B, 47)
    f_kick = F(SANS_B, 15)
    f_head = F(SERIF_B, 38)
    f_bullet = F(SANS, 16)
    f_band_t = F(SERIF_B, 21)
    f_band = F(SANS, 15)
    f_strip = F(SANS_B, 14)
    f_card_k = F(SANS_B, 14)
    f_card_t = F(SERIF_B, 18)
    f_card_b = F(SANS, 14)
    f_tick = F(SANS, 14)
    f_micro = F(SANS, 13)
    f_foot = F(SANS, 13)
    f_chip = F(SANS_B, 13)
    f_small = F(SANS_B, 11)

    def tw(s, f):
        return d.textlength(s, font=f)

    def centered(cx, y, s, f, fill):
        d.text((cx - tw(s, f) / 2, y), s, font=f, fill=fill)

    def right(rx, y, s, f, fill):
        d.text((rx - tw(s, f), y), s, font=f, fill=fill)

    def wrap(s, f, max_w):
        lines, cur = [], ""
        for wd in s.split():
            trial = wd if not cur else cur + " " + wd
            if tw(trial, f) <= max_w or not cur:
                cur = trial
            else:
                lines.append(cur)
                cur = wd
        if cur:
            lines.append(cur)
        return lines

    def para(x, y, s, f, fill, max_w, lh, max_lines=99):
        lines = wrap(s, f, max_w)[:max_lines]
        for i, ln in enumerate(lines):
            d.text((x, y + i * lh), ln, font=f, fill=fill)
        return y + len(lines) * lh

    def bullet(x, y, s, max_w, lh=21):
        d.rectangle([x, y + 5, x + 7, y + 12], fill=RED)
        return para(x + 16, y, s, f_bullet, BODY_INK, max_w - 16, lh, 3)

    # ---- masthead (v2 geometry)
    d.text((MX, 10), "MAKE.FUN DAILY", font=f_top, fill=GRAY)
    centered(W / 2, 10, "THE WORLD IN ONE DAY", f_top, INK)
    right(MX + CW, 10, "33 STORIES · SIX CONTINENTS", f_top, GRAY)
    centered(W / 2, 30, "SATURDAY 5 DECEMBER 2026", f_date, INK)
    d.rectangle([MX, 96, MX + CW, 100], fill=RED)
    d.rectangle([MX, 104, MX + CW, 106], fill=INK)

    # ---- lead story: Strait of Hormuz
    d.text((MX, 114), "STRAIT OF HORMUZ · U.S.-IRAN WAR, MONTH TEN",
           font=f_kick, fill=RED)
    right(MX + CW, 114, "LEAD STORY", f_kick, GRAY)
    d.text((MX, 134), "JET DOWN, TANKERS HIT:", font=f_head, fill=INK)
    d.text((MX, 178), "HORMUZ MINE WAR ESCALATES", font=f_head, fill=INK)

    art_x = MX + 588
    art_w = CW - 588
    draw_map(d, art_x, 232, art_w, 128, f_chip, f_small)
    para(art_x, 366,
         "Red X: tanker hit east of Fujairah, Sat 04:56 GMT. "
         "Hormuz traffic at 40% of normal (1 Dec). — Global Fishing Watch",
         f_micro, GRAY, art_w, 17, 3)

    by = 232
    by = bullet(MX, by,
                "A projectile hit a tanker 18 nm east of Fujairah at "
                "04:56 GMT on Saturday; the fire is out and all crew "
                "are safe. — UKMTO via Reuters", 572) + 8
    by = bullet(MX, by,
                "Iran's Revolutionary Guards claim five tankers exploded "
                "in the eastern strait; Reuters and AP could not verify "
                "the claim. — Reuters, AP", 572) + 8
    by = bullet(MX, by,
                "A U.S. F-16 went down off Oman on Friday; a drone boat "
                "rescued the pilot. Iran claims friendly fire; the cause "
                "is still unknown. — CENTCOM, Reuters", 572)

    # ---- Ukraine band
    uy = 422
    d.rectangle([MX, uy, MX + CW, uy + 96], fill=BAND)
    d.rectangle([MX, uy, MX + 6, uy + 96], fill=RED)
    d.text((MX + 16, uy + 8),
           "UKRAINE: 12 KILLED AS MISSILES TARGET KYIV AND KANIV DAM",
           font=f_band_t, fill=INK)
    d.text((MX + 16, uy + 40),
           "25 cruise missiles all shot down, 123 drones mostly neutralised; "
           "ballistic missiles hit Kyiv and Kaniv, dam road closed.",
           font=f_band, fill=BODY_INK)
    d.text((MX + 16, uy + 62),
           "Zaporizhzhia strike kills 4. EU, E5, NATO and Ukraine 'fully "
           "aligned'; Moscow replies: 'which Europe?' — Reuters",
           font=f_band, fill=BODY_INK)

    # ---- markets strip (Friday close, labelled)
    d.rectangle([MX, 526, MX + CW, 527], fill=RULE)
    centered(W / 2, 533,
             "FRIDAY CLOSE: S&P 500 -1.47% · NASDAQ -2.37% · NIKKEI -2.70% · "
             "BRENT $91.63 · GOLD $3,783 · BTC $45,194 · PAYROLLS -6,000",
             f_strip, NAVY)
    d.rectangle([MX, 557, MX + CW, 558], fill=RULE)

    # ---- story cards (3 x 2)
    cards = [
        ("CHINA", "26 DEAD IN FUJIAN TUNNEL FIRE",
         "A truck blaze in the Jikeng tunnel spread to other vehicles; "
         "most victims died from smoke. Five detained. — CCTV, Reuters"),
        ("PAKISTAN", "SIEGE ENDS: 8 HOSTAGES DEAD",
         "BLF gunmen stormed Barrick's Reko Diq mine. Dead: 8 hostages "
         "(1 Australian, 2 South Africans), 7 gunmen, 1 soldier. — AP"),
        ("UNITED STATES", "HASAN EXECUTED BY FIRING SQUAD",
         "The Fort Hood shooter died at 1:17 p.m. CT Saturday after "
         "courts denied last stays. First U.S. military execution "
         "since 1961. — AP, CNN"),
        ("GAMBIA", "MARBLE VOTE: BARROW SEEKS 3RD TERM",
         "Polls closed 17:00 GMT; 1.15m voters dropped marbles into "
         "drums. Barrow faces Darboe and five others; result due "
         "Sunday. — AP, Reuters"),
        ("GAZA", "FLOODS SWAMP TENT CAMPS",
         "Rain flooded 11,130 tents; a disaster was declared Saturday. "
         "Hospitals ration fuel after deliveries stopped 2 Dec. "
         "— Al Jazeera, AP"),
        ("RUSSIA", "SAROV BLAST KILLS 5",
         "An explosion in a conventional-arms shop at the Sarov nuclear "
         "centre; officials say radiation is normal. — AP, CNN"),
    ]
    accents = [RED, NAVY, TEAL, AMBER]
    card_w = (CW - 20) // 3
    card_h = 130
    cards_y = 566
    for i, (kick, title, body) in enumerate(cards):
        cx = MX + (i % 3) * (card_w + 10)
        cy = cards_y + (i // 3) * (card_h + 6)
        acc = accents[i % len(accents)]
        d.rectangle([cx, cy, cx + card_w, cy + card_h], fill=WHITE,
                    outline=RULE, width=1)
        d.rectangle([cx, cy, cx + card_w, cy + 5], fill=acc)
        d.text((cx + 10, cy + 10), kick, font=f_card_k, fill=acc)
        ty = para(cx + 10, cy + 29, title, f_card_t, INK, card_w - 20, 20, 2)
        para(cx + 10, ty + 2, body, f_card_b, BODY_INK, card_w - 20, 17, 3)

    # ---- ticker
    ty = cards_y + 2 * card_h + 6 + 10
    d.text((MX, ty), "AROUND THE WORLD IN 60 SECONDS", font=f_kick, fill=RED)
    right(MX + CW, ty, "EVERY STORY: 5 DECEMBER 2026", f_kick, GRAY)
    ticker = [
        "TUNISIA: 23 migrants dead incl. 4 children — Reuters",
        "NIGERIA: gunmen kill 50+ in Plateau villages — Al Jazeera",
        "SAUDI ARABIA: Houthi missile hits port pier — Reuters",
        "DOHA: MI6 chief warns on AI cyber threat — Guardian",
        "CUBA: leaflets over Havana urge elections — Le Monde",
        "ARGENTINA: OECD cuts 2026 growth to 0.8% — OECD",
        "CHINA: Tianwen-2 samples asteroid 2016 HO3 — News Observatory",
        "SPORT: Hadjar takes first F1 pole, 1:23.956 — Formula1.com",
        "TECH: Cognition raises $3bn+ at $78bn value — News Observatory",
        "HEALTH: Zambia starts lenacapavir rollout — News Observatory",
        "TECH: Qwen4 open model released — News Observatory",
        "ENERGY: Saudi Aramco cuts Asia oil price $1 — Reuters",
    ]
    col_w = CW // 2
    for i, item in enumerate(ticker):
        col, row = i % 2, i // 2
        x = MX + col * col_w
        y = ty + 22 + row * 17
        d.rectangle([x, y + 4, x + 6, y + 10], fill=NAVY)
        d.text((x + 13, y), item, font=f_tick, fill=BODY_INK)

    micro_y = ty + 22 + 6 * 17 + 4
    d.text((MX, micro_y),
           "ALSO: Bolton jailed 6 months (WSJ) · Billie Holiday pardoned "
           "(BBC) · Waltz named press secretary (Reuters) · Senkaku scramble "
           "(Japan Times)",
           font=f_micro, fill=GRAY)
    d.text((MX, micro_y + 16),
           "Hezbollah protests in Beirut (The National) · Ralph Siegel "
           "dies at 81 (dpa) · Ebola: 12,500+ cases (Africa CDC) · Binance "
           "$6.3bn heist (Reuters)",
           font=f_micro, fill=GRAY)

    # ---- date-check footer
    centered(W / 2, micro_y + 36,
             "DATE CHECK: every story happened or was first reported on "
             "Saturday 5 December 2026 · Friday items are labelled · "
             "Outlet named after each story",
             f_foot, GRAY)
    return img


def gate_check(path):
    with open(path, "rb") as fh:
        head = fh.read(24)
    size = os.path.getsize(path)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit("main.py: entry.png is not a PNG")
    w, h = struct.unpack(">II", head[16:24])
    if size > 1048576 or w > 1024 or h > 1024:
        raise SystemExit(f"main.py: gate fail, {size} bytes {w}x{h}")
    print(f"main.py: wrote entry.png ({size} bytes, {w}x{h})", file=sys.stderr)


def main():
    out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, "entry.png")
    try:
        img = build_page()
    except ImportError:
        bundled = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                               "entry.png")
        shutil.copyfile(bundled, out_path)
    else:
        from PIL import Image

        # Flat-colour page: a 256-colour palette with no dithering keeps
        # the drawing byte-clean and lands the file in the 60-160 KB band.
        img.quantize(colors=256, method=Image.MEDIANCUT,
                     dither=Image.NONE).save(out_path, format="PNG",
                                             optimize=True)
    gate_check(out_path)


if __name__ == "__main__":
    main()
