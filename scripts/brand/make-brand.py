"""Writes the Bao logo as SVG sources (apps/mobile/assets/brand/).

The mark is a carved wooden board, two rows of four pits with cream seeds, and a seed in
mid-air hopping to the next pit: sowing, the heart of every mancala game.

    python3 scripts/brand/make-brand.py         # then render: scripts/brand/README.md
"""
import os
import sys

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '../../apps/mobile/assets/brand')
os.makedirs(OUT, exist_ok=True)

ESPRESSO = '#3A2414'
CREAM = '#F3E2C0'

DEFS = """
  <linearGradient id="wood" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#A9652C"/><stop offset="0.55" stop-color="#8A4A1D"/><stop offset="1" stop-color="#6B3513"/>
  </linearGradient>
  <linearGradient id="woodEdge" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#C27A3A"/><stop offset="1" stop-color="#4A230C"/>
  </linearGradient>
  <radialGradient id="pit" cx="0.5" cy="0.42" r="0.6">
    <stop offset="0" stop-color="#24110A"/><stop offset="0.7" stop-color="#3A1C0D"/><stop offset="1" stop-color="#5A2C12"/>
  </radialGradient>
  <radialGradient id="seed" cx="0.38" cy="0.32" r="0.75">
    <stop offset="0" stop-color="#FFF8E6"/><stop offset="0.6" stop-color="#F0DDB4"/><stop offset="1" stop-color="#C9AE80"/>
  </radialGradient>
  <radialGradient id="sky" cx="0.5" cy="0.38" r="0.75">
    <stop offset="0" stop-color="#F0B460"/><stop offset="0.55" stop-color="#D08333"/><stop offset="1" stop-color="#9A4C17"/>
  </radialGradient>
  <filter id="shadow" x="-20%" y="-20%" width="140%" height="160%">
    <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#2A1206" flood-opacity="0.45"/>
  </filter>
  <filter id="seedShadow" x="-50%" y="-50%" width="200%" height="200%">
    <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#120804" flood-opacity="0.6"/>
  </filter>
"""

# Board geometry (in a 1024 canvas, before any scaling).
BX, BY, BW, BH = 152, 372, 720, 392
COLS = [242, 422, 602, 782]
ROWS = [478, 658]
PIT_R = 70
# Seeds per pit, top row then bottom row (a mid-game look, not the starting position).
COUNTS = [[2, 3, 1, 4], [4, 0, 2, 3]]
CLUSTERS = {
    1: [(0, 0)],
    2: [(-17, 0), (17, 0)],
    3: [(-17, 10), (17, 10), (0, -18)],
    4: [(-17, -17), (17, -17), (-17, 17), (17, 17)],
}


def seed(x, y, r=21):
    return f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{r}" ry="{r * 0.86:.1f}" fill="url(#seed)" filter="url(#seedShadow)"/>'


def hop():
    """Start, control and end points of the seed's arc between the first two top pits."""
    return (COLS[0], ROWS[0] - 40), ((COLS[0] + COLS[1]) / 2, BY - 230), (COLS[1], ROWS[0] - 40)


def bez(p0, c, p1, t):
    u = 1 - t
    return (u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1])


def board(mono=False):
    """The board, pits and seeds. `mono`: one flat colour with the pits cut out (themed icons)."""
    if mono:
        holes = ''.join(f'<circle cx="{x}" cy="{y}" r="{PIT_R}" fill="black"/>' for y in ROWS for x in COLS)
        return f"""
  <mask id="cut"><rect width="1024" height="1024" fill="white"/>{holes}</mask>
  <rect x="{BX}" y="{BY}" width="{BW}" height="{BH}" rx="120" fill="white" mask="url(#cut)"/>
  <circle cx="{bez(*hop(), 0.58)[0]:.1f}" cy="{bez(*hop(), 0.58)[1]:.1f}" r="30" fill="white"/>"""
    parts = [
        f'<g filter="url(#shadow)"><rect x="{BX}" y="{BY}" width="{BW}" height="{BH}" rx="120" fill="url(#woodEdge)"/></g>',
        f'<rect x="{BX + 12}" y="{BY + 12}" width="{BW - 24}" height="{BH - 24}" rx="108" fill="url(#wood)"/>',
        # A soft sheen along the top of the wood.
        f'<rect x="{BX + 70}" y="{BY + 20}" width="{BW - 140}" height="14" rx="7" fill="#FFFFFF" opacity="0.12"/>',
    ]
    for r, y in enumerate(ROWS):
        for c, x in enumerate(COLS):
            parts.append(f'<circle cx="{x}" cy="{y + 4}" r="{PIT_R}" fill="#C98B4E" opacity="0.55"/>')  # lit lower rim
            parts.append(f'<circle cx="{x}" cy="{y}" r="{PIT_R}" fill="url(#pit)"/>')
            for dx, dy in CLUSTERS.get(COUNTS[r][c], []):
                parts.append(seed(x + dx, y + dy + 6))
    # Sowing: a seed hops from the first pit towards the second, its path dotted behind it.
    (p0, c, p1) = hop()
    t = 0.58
    seed_at = bez(p0, c, p1, t)
    ctrl = (p0[0] + t * (c[0] - p0[0]), p0[1] + t * (c[1] - p0[1]))  # first part of the curve
    parts.append(
        f'<path d="M {p0[0]} {p0[1]} Q {ctrl[0]:.1f} {ctrl[1]:.1f} {seed_at[0]:.1f} {seed_at[1]:.1f}" fill="none" '
        f'stroke="{CREAM}" stroke-width="13" stroke-linecap="round" stroke-dasharray="1 30" opacity="0.85"/>'
    )
    parts.append(seed(seed_at[0], seed_at[1], 27))
    return '\n  '.join(parts)


def svg(body, bg=None, scale=1.0, dy=0):
    """`scale` shrinks the mark about the canvas centre (Android safe zone, splash padding)."""
    t = f'translate({512 * (1 - scale):.1f} {512 * (1 - scale) + dy:.1f}) scale({scale})'
    back = f'<rect width="1024" height="1024" fill="{bg}"/>' if bg else ''
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
<defs>{DEFS}</defs>
{back}
<g transform="{t}">
  {body}
</g>
</svg>
"""


def wordmark(color):
    return (
        f'<text x="512" y="820" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="800" '
        f'font-size="200" letter-spacing="6" fill="{color}">Bao</text>'
    )


files = {
    # App icon: the mark on warm amber, filling the square (iOS adds its own rounded corners).
    'icon.svg': svg(board(), bg='url(#sky)', dy=-20),
    # Android adaptive icon: background layer, and the mark inside the ~61% safe circle.
    'adaptive-background.svg': svg('', bg='url(#sky)'),
    'adaptive-foreground.svg': svg(board(), scale=0.72, dy=-14),
    'adaptive-monochrome.svg': svg(board(mono=True), scale=0.72, dy=-14),
    # Splash: the mark with the name under it, on a transparent background.
    'splash.svg': svg(board(), scale=0.72, dy=-100).replace('</svg>', wordmark(ESPRESSO) + '\n</svg>'),
    'splash-dark.svg': svg(board(), scale=0.72, dy=-100).replace('</svg>', wordmark(CREAM) + '\n</svg>'),
}
# Each file gets its own ids, so they can share a page (a hidden SVG's gradients don't paint).
for name in files:
    pre = name[:-4]
    files[name] = files[name].replace('id="', f'id="{pre}-').replace('url(#', f'url(#{pre}-')
for name, text in files.items():
    with open(os.path.join(OUT, name), 'w') as f:
        f.write(text)

# A page that shows them all (rendered to PNG by scripts/brand/README.md).
with open(os.path.join(OUT, 'preview.html'), 'w') as f:
    f.write(
        '<!doctype html><meta charset="utf-8"><link rel="stylesheet" '
        'href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,800&display=block">'
        '<style>html,body{margin:0;overflow:hidden;background:transparent}div{display:none;width:1024px;height:1024px}'
        'div:target{display:block}</style>'
        + ''.join(f'<div id="{n[:-4]}">{t}</div>' for n, t in files.items())
    )
print('wrote', ', '.join(files), 'to', os.path.abspath(OUT))
