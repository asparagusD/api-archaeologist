"""Build the CD1.3 artboards: "Details" (craft at large scale, with measurements) and "Motion"
(storyboards). Reuses the system's own parts from build.py so the sheets show the real thing.
Measurement lines use a spec-only blue that never appears in the product.
Run: python details.py [canvas_root] [canvas_css_url]
"""
import json
import os
import sys
from datetime import datetime, timezone

import build as B

HERE = B.HERE
MEASURE = '#2F6FB0'
THEME = 'light'


def css():
    return ('<style>'
            '.sec{display:flex;flex-direction:column;gap:14px;padding:28px 0;border-top:1px solid var(--ink)}'
            '.sec>h2{margin:0;font:400 22px/1.2 var(--font-display)}'
            '.lab{font:400 11px/1.3 var(--font-data);color:' + MEASURE + '}'
            '.note{font-size:12.5px;color:var(--ink-2);max-width:760px;margin:0}'
            '.spec{position:relative;flex:none}'
            '.spec>.in{position:absolute;left:0;top:0;transform-origin:0 0}'
            '.grid8{background-image:linear-gradient(90deg,rgba(47,111,176,.16) 1px,transparent 1px),linear-gradient(180deg,rgba(47,111,176,.16) 1px,transparent 1px)}'
            '.dm{position:absolute;pointer-events:none}'
            '.frame{display:flex;flex-direction:column;gap:6px;width:236px;flex:none}'
            '.fb{position:relative;width:236px;height:148px;border:1px solid var(--ink);background:var(--ground);overflow:hidden}'
            '.t{font:600 11px/1.2 var(--font-data);color:var(--ink)}'
            '.e{font:400 11px/1.35 var(--font-data);color:var(--ink-2)}'
            '.mt{border-collapse:collapse;width:100%}.mt td,.mt th{border-bottom:1px solid var(--rule);padding:6px 10px;text-align:left;vertical-align:top;font-size:12.5px}'
            '.mt th{font:500 11px/1.2 var(--font-ui);letter-spacing:.06em;text-transform:uppercase;color:var(--ink-2);border-bottom:1px solid var(--ink)}'
            '.mt td.d{font-family:var(--font-data);font-size:12px;white-space:nowrap}'
            '</style>')


def spec(scale, w, h, inner, dims=(), grid=False, pad=0):
    """A specimen drawn at `scale`, with dimension lines given in unscaled px."""
    W, H = (w + 2 * pad) * scale, (h + 2 * pad) * scale
    g = ' grid8' if grid else ''
    bgs = f' background-size: {scale}px {scale}px;' if grid else ''
    out = (f'<div class="spec{g}" style="width: {W}px; height: {H}px;{bgs}">'
           f'<div class="in" style="transform: scale({scale}); left: {pad * scale}px; top: {pad * scale}px; width: {w}px; height: {h}px">{inner}</div>')
    for d in dims:
        out += dim(scale, pad, *d)
    return out + '</div>'


def dim(s, pad, x1, y1, x2, y2, label, side='top'):
    """Dimension line from (x1,y1) to (x2,y2) in unscaled px, with end ticks and a label."""
    X1, Y1, X2, Y2 = (x1 + pad) * s, (y1 + pad) * s, (x2 + pad) * s, (y2 + pad) * s
    c = MEASURE
    if Y1 == Y2:  # horizontal
        lab_y = Y1 - 16 if side == 'top' else Y1 + 4
        return (f'<span class="dm" style="left: {X1}px; top: {Y1}px; width: {X2 - X1}px; border-top: 1px solid {c}"></span>'
                f'<span class="dm" style="left: {X1}px; top: {Y1 - 4}px; height: 9px; border-left: 1px solid {c}"></span>'
                f'<span class="dm" style="left: {X2 - 1}px; top: {Y1 - 4}px; height: 9px; border-left: 1px solid {c}"></span>'
                f'<span class="dm lab" style="left: {X1}px; top: {lab_y}px; width: {max(X2 - X1, 60)}px; text-align: center; white-space: nowrap">{label}</span>')
    lab_x = X1 + 6 if side != 'left' else X1 - 6
    align = 'left' if side != 'left' else 'right'
    tx = '' if side != 'left' else ' transform: translateX(-100%);'
    return (f'<span class="dm" style="left: {X1}px; top: {Y1}px; height: {Y2 - Y1}px; border-left: 1px solid {c}"></span>'
            f'<span class="dm" style="left: {X1 - 4}px; top: {Y1}px; width: 9px; border-top: 1px solid {c}"></span>'
            f'<span class="dm" style="left: {X1 - 4}px; top: {Y2 - 1}px; width: 9px; border-top: 1px solid {c}"></span>'
            f'<span class="dm lab" style="left: {lab_x}px; top: {(Y1 + Y2) / 2 - 7}px; text-align: {align}; white-space: nowrap;{tx}">{label}</span>')


def labelled(title, body, note=''):
    n = f'<span class="lab">{note}</span>' if note else ''
    return f'<div style="display: flex; flex-direction: column; gap: 6px"><span class="cap">{title}</span>{body}{n}</div>'


def row(*items, gap=36):
    return f'<div style="display: flex; gap: {gap}px; align-items: flex-start; flex-wrap: wrap">{"".join(items)}</div>'


def themed(theme, html, padding=0):
    return f'<div class="st" data-theme="{theme}" style="overflow: visible; padding: {padding}px; display: block; min-width: 100%; min-height: 100%; width: max-content">{html}</div>'


# ---------------------------------------------------------------- Details
def details():
    out = ['<main style="padding: 40px 48px; display: flex; flex-direction: column">', css(),
           '<header style="display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 18px">'
           '<h1 class="display" style="margin: 0; font-size: 32px">Details</h1>'
           f'<span class="lab">Measurements in CSS px at 1x. Blue lines are spec annotations only ({MEASURE}); they never appear in the app.</span></header>']

    # A. Buttons
    btn = lambda cls, lab: f'<span class="btn {cls}" style="position: absolute; left: 8px; top: 8px">{lab}</span>'
    a_dims = [(8, 6, 75, 6, 'width = 12 + text + 12'), (78, 8, 78, 36, '28', 'right'), (8, 40, 20, 40, '12 pad', 'bottom')]
    out.append('<section class="sec"><h2>Button edges</h2>'
               '<p class="note">1 px border (ink-border, ink on hover and press), radius 2 px. Pressed: translateY(1 px) and the border darkens to ink; no scale. '
               'Focus: solid 2 px accent ring, 2 px offset, so it sits 4 px outside the border. Dark theme only: a 1 px inner highlight on the top edge '
               '(ink at 7 %, accent-ink at 22 % on primary); never a drop shadow.</p>'
               + row(labelled('Light · default · 400 %', spec(4, 92, 44, themed('light', btn('', 'Import')), a_dims)),
                     labelled('Light · pressed · 400 %', spec(4, 92, 44, themed('light', btn('is-active', 'Import')), [(78, 8, 78, 9, '1 px shift', 'right')])),
                     labelled('Light · focus-visible · 400 %', spec(4, 92, 44, themed('light', btn('is-focus', 'Import')), [(4, 40, 8, 40, '2+2', 'bottom')])))
               + row(labelled('Dark · default · 400 %', spec(4, 92, 44, themed('dark', '<div style="position: absolute; inset: 0; background: var(--ground)"></div>' + btn('', 'Import')), [(78, 9, 78, 10, '1 px', 'right')])),
                     labelled('Dark · primary · 400 %', spec(4, 92, 44, themed('dark', '<div style="position: absolute; inset: 0; background: var(--ground)"></div>' + btn('btn-primary', 'Export')))),
                     labelled('Dark · disabled · 400 %', spec(4, 92, 44, themed('dark', '<div style="position: absolute; inset: 0; background: var(--ground)"></div>' + btn('is-disabled', 'Export')))))
               + '<table class="mt" style="max-width: 980px"><thead><tr><th>From → to</th><th>Properties</th><th>Duration</th><th>Easing</th></tr></thead><tbody>'
               '<tr><td>default → hover</td><td>background-color, border-color</td><td class="d">140 ms</td><td class="d">cubic-bezier(0.23, 1, 0.32, 1)</td></tr>'
               '<tr><td>hover → pressed</td><td>transform translateY(1px), border-color</td><td class="d">140 ms</td><td class="d">same ease-out</td></tr>'
               '<tr><td>pressed → release</td><td>transform back to 0</td><td class="d">140 ms</td><td class="d">same ease-out</td></tr>'
               '<tr><td>any → focus-visible</td><td>outline appears</td><td class="d">0 ms</td><td class="d">never animated: focus must be instant</td></tr>'
               '<tr><td>any → disabled</td><td>colour, border</td><td class="d">0 ms</td><td class="d">state, not interaction</td></tr></tbody></table></section>')

    # B. Line styles
    pat = {
        'obs': ('Observed', 'solid, 1 px', 'background: var(--ink)'),
        'inf': ('Inferred', 'dash 4 on, 3 off, 1 px', 'background: linear-gradient(90deg, var(--ink) 0 4px, transparent 4px 7px) 0 0 / 7px 1px repeat-x'),
        'unc': ('Uncertain', 'dot 1 on, 2 off, 1 px', 'background: linear-gradient(90deg, var(--ink) 0 1px, transparent 1px 3px) 0 0 / 3px 1px repeat-x'),
    }
    rows = ''
    for k, (name, desc, bg) in pat.items():
        under = {'obs': '<span class="data g-obs">/users/</span>', 'inf': '<span class="data g-inf">integer</span>', 'unc': '<span class="data g-unc">debug</span>'}[k]
        chip = {'obs': f'<span class="chip">{B.line("obs", 14)} Observed</span>', 'inf': f'<span class="chip inf">{B.line("inf", 14)} Inferred</span>', 'unc': f'<span class="chip unc">{B.line("unc", 14)} Uncertain</span>'}[k]
        conn = {'obs': 'e', 'inf': 'e inf', 'unc': 'e unc'}[k]
        tree = f'<div style="display: flex; align-items: center; height: 26px"><span class="tb-l v"></span><span class="tb-l {conn} last"></span><span class="data" style="margin-left: 8px">key</span></div>'
        swatch = spec(8, 28, 1, f'<div style="width: 28px; height: 1px; {bg}"></div>', grid=True, pad=1)
        rows += (f'<tr><td><b style="font-weight: 600">{name}</b><div class="lab">{desc}</div></td>'
                 f'<td>{swatch}</td><td>{themed("light", under, 4)}</td><td>{spec(2, 70, 22, themed("light", under, 4))}</td>'
                 f'<td>{themed("light", chip, 4)}</td><td>{spec(2, 120, 28, themed("light", chip, 4))}</td><td>{spec(2, 70, 26, themed("light", tree))}</td></tr>')
    hatch_sw = spec(8, 28, 12, f'<div class="g-hatch" style="width: 28px; height: 12px; border: 1px solid var(--ink)"></div>', grid=True, pad=1)
    rows += (f'<tr><td><b style="font-weight: 600">Withheld</b><div class="lab">1 px ink lines, 4 px pitch<br>across the lines, 135°,<br>inside a 1 px ink frame</div></td>'
             f'<td>{hatch_sw}</td><td>{themed("light", B.red(), 4)}</td><td>{spec(2, 100, 28, themed("light", B.red(), 4))}</td>'
             f'<td colspan="3"><span class="lab">Never on an underline, chip border or connector: withheld is always an area with the word [REDACTED].</span></td></tr>')
    out.append('<section class="sec"><h2>The four line styles</h2>'
               '<p class="note">Patterns start at the left edge of each element (background-position 0), so a dash never begins cut. Edges are drawn with gradients or SVG, '
               'never CSS dashed or dotted (Chromium draws those at 2:1 or 1:1 and they collapse together at 125 %). SVG glyphs use 1 px strokes on half-pixels, dasharray "4 3" and "1 2".</p>'
               '<table class="mt"><thead><tr><th>Style</th><th>Pattern at 800 % (1 px grid)</th><th>Underline 1x</th><th>2x</th><th>Chip 1x</th><th>2x</th><th>Tree connector 2x</th></tr></thead>'
               f'<tbody>{rows}</tbody></table></section>')

    # C. Small parts
    pies = ''.join(labelled(f'{sz} px', spec(4, sz, sz, f'<span style="color: var(--ink)">{B.pie(31, 48).replace("class=\"pie\"", f"class=\"pie\" style=\"width: {sz}px; height: {sz}px\"")}</span>')) for sz in (12, 14, 16))
    pies1 = ''.join(f'<span style="display: inline-flex; gap: 6px; align-items: center">{B.pie(k, n).replace("class=\"pie\"", f"class=\"pie\" style=\"width: {sz}px; height: {sz}px\"")}<span class="data">{k}/{n}</span></span>'
                    for sz, (k, n) in zip((12, 14, 16), ((48, 48), (31, 48), (1, 48))))
    chips = ' '.join(f'<span class="chip"><span class="m m-{m.lower()}">{m}</span></span>' for m in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE'))
    stat = ' '.join(f'<span class="chip"><span class="sq c{i}"></span>{i}xx</span>' for i in (2, 3, 4, 5))
    out.append('<section class="sec"><h2>Pie, find number, chips, redaction</h2>'
               '<p class="note">Pie: r = size/2 − 1, a 1 px ring at every size (non-scaling stroke), wedge from 12 o\'clock clockwise; a pie is full only when k = n (otherwise at most 94 %); a dotted ring for one sample. '
               '14 px is the default; 12 px only in dense tables; 16 px in the Key. The number always sits beside it.</p>'
               + row(pies, labelled('1x', f'<div style="display: flex; flex-direction: column; gap: 10px">{pies1}</div>'))
               + row(labelled('Find-number tag · 400 %', spec(4, 64, 22, themed('light', '<span class="fn tag">№ 0142</span>', 2), [(2, 21, 60, 21, '№ · space · digits padded to the capture max (min 4)', 'bottom')])),
                     labelled('Method chips · 1x and 300 %', '<div>' + themed('light', chips, 4) + '</div>' + spec(3, 250, 28, themed('light', chips, 4))),
                     labelled('Status chips · 300 %', spec(3, 250, 28, themed('light', stat, 4))))
               + row(labelled('Redaction · idle · 300 %', spec(3, 124, 30, themed('light', B.red(), 5))),
                     labelled('Holding 350 / 600 ms · 300 %', spec(3, 160, 30, themed('light', B.red(cls='holding'), 5))),
                     labelled('Revealed · 300 %', spec(3, 166, 30, themed('light', '<span class="revealed">Bearer test-token-0017</span>', 5)),
                              'a 1 px ink rule under the value shortens over 10 s, then the hatch returns'))
               + '</section>')

    # D. List row anatomy
    rowhtml = lambda cls, path, n, cs, ind: (
        f'<a class="lrow{cls}" href="#" style="width: 320px"><span class="m m-get">GET</span><span class="p">{B.path_html(path)}</span><span class="n">{n}</span>'
        f'<span class="stc">' + ''.join(f'<span class="t{c}">{c}</span>' for c in cs) + f'</span><span>{B.line(ind)}</span></a>')
    anatomy = themed('light', rowhtml(' sel', '/users/{id}', '5,000', (2, 3, 4, 5), 'inf') + rowhtml('', '/users', '120', (2,), 'obs') + rowhtml(' is-kbd', '/carts/…/{id2}', '30', (2,), 'inf'))
    d_dims = [(16, -6, 66, -6, 'method 50'), (74, -6, 178, -6, 'path 1fr'), (186, -6, 228, -6, 'count 42'), (236, -6, 276, -6, 'class 40'),
              (284, -6, 302, -6, '18'), (322, 0, 322, 30, '30', 'right'), (0, 98, 16, 98, '2 bar + 14 pad', 'bottom')]
    out.append('<section class="sec"><h2>List row anatomy</h2>'
               '<p class="note">Selected: accent wash and a 2 px accent bar inside the row. Keyboard focus: a 2 px accent ring inset by 2 px, so it never overlaps the neighbour. '
               'Counts are right-aligned in JetBrains Mono with tabular figures, so 5,000 and 120 share a units column. Long paths truncate in the middle '
               '(<span class="data">/carts/…/{id2}</span>), computed by measuring, to keep the first segment and the last; CSS ellipsis is only a fallback; never a fade. '
               'The full path is the row\'s title and accessible name.</p>'
               + spec(2, 340, 104, anatomy, d_dims, pad=12) + '</section>')

    # E. Icons and mark
    names = [n for n in B.ICONS if n != 'mark']
    icons1 = ''.join(f'<span style="display: inline-flex; flex-direction: column; align-items: center; gap: 4px; width: 56px">{B.ico(n)}<span class="lab" style="color: var(--ink-2)">{n}</span></span>' for n in names)
    icons4 = ''.join(spec(4, 14, 14, B.ico(n), grid=True) for n in ('search', 'check', 'import', 'key', 'warning', 'sort'))
    marks = ''.join(labelled(f'{s} px', f'<span style="color: var(--ink)">{B.mark(s)}</span>') for s in (16, 32, 64, 128))
    out.append('<section class="sec"><h2>Icons and the app mark</h2>'
               '<p class="note">One family on a 14 px grid: 1 px strokes (the hairline), square caps, mitred joins, every straight stroke on a half-pixel so it lands on one device pixel at 100 %. '
               'Fills only for state dots and the theme half. No icon tiles, no emoji.</p>'
               f'<div style="display: flex; flex-wrap: wrap; gap: 12px 4px; color: var(--ink)">{icons1}</div>'
               f'<div style="display: flex; gap: 20px; color: var(--ink)">{icons4}</div>'
               '<p class="note"><b style="color: var(--ink)">Section mark.</b> A square cut into three strata, drawn in the line grammar itself: an observed layer (solid rule), an inferred layer '
               '(dashed rule) and a withheld layer (hatched). It is the app\'s idea in one glyph: not a trowel, a magnifying glass or a pair of braces. '
               'At 16 px the hatch is three short strokes clear of the rules and the dashed rule starts and ends on a dash. The stroke is held at 1 px up to 32 px '
               '(non-scaling) and is size/32 above.</p>'
               f'<div style="display: flex; gap: 28px; align-items: flex-end">{marks}{labelled("16 px at 800 %", spec(8, 16, 16, B.mark(16), grid=True))}</div></section>')

    # F. Type
    base = ('<div style="position: relative; display: flex; align-items: baseline; gap: 12px; padding: 6px 0">'
            '<span class="m m-get" style="font-size: 13px; color: var(--ink)">GET</span>'
            '<span class="display" style="font-size: 26px; line-height: 1.1"><span class="g-obs">/users/</span><span class="g-inf">{id}</span></span>'
            f'<span class="dm" style="left: 0; right: 0; top: 31px; border-top: 1px solid {MEASURE}"></span></div>')
    tab = ''.join(f'<div style="display: flex; justify-content: space-between; width: 120px"><span>{a}</span><span class="data">{b}</span></div>' for a, b in (('/users/{id}', '5,000'), ('/products', '302'), ('/search', '1')))
    prop = ''.join(f'<div style="display: flex; justify-content: space-between; width: 120px"><span>{a}</span><span style="font-variant-numeric: proportional-nums">{b}</span></div>' for a, b in (('/users/{id}', '5,000'), ('/products', '302'), ('/search', '1')))
    iconal = (f'<span style="display: inline-flex; align-items: center; gap: 6px">{B.ico("lock")}<b style="font-weight: 600">Nothing leaves this computer.</b></span>')
    out.append('<section class="sec"><h2>Optical alignment and figures</h2>'
               '<p class="note">The mono method and the serif endpoint title share a baseline, not a centre line. Icons sit on the text\'s x-height centre and are nudged 0.5 px down '
               'next to 13 px text. Every number in data is tabular. The smallest text anywhere is 11 px (captions, keyboard hints, chain labels, chips); '
               'table and code data is 12 px; the find number is 11.5 px.</p>'
               + row(labelled('Shared baseline · 200 %', spec(2, 300, 40, themed('light', base))),
                     labelled('Tabular (left) vs proportional (right) · 200 %', spec(2, 260, 66, themed('light', f'<div style="display: flex; gap: 20px">{"<div>" + tab + "</div>"}{"<div>" + prop + "</div>"}</div>', 2))),
                     labelled('Icon and label · 300 %', spec(3, 230, 20, themed('light', iconal, 2))))
               + row(*(labelled(lab, themed('light', f'<span style="font: {f}">{t}</span>', 2)) for lab, f, t in (
                   ('11 px caption · minimum', "500 11px var(--font-ui); letter-spacing: .06em; text-transform: uppercase", 'Requests'),
                   ('12 px data', "400 12px var(--font-data)", '№ 0017 · 0O 1lI {} /'),
                   ('13 px UI', "400 13px var(--font-ui)", 'Choose an endpoint')))) + '</section>')
    out.append('</main>')
    return ''.join(out)


# ---------------------------------------------------------------- Motion
def frame(t, title, body, timing):
    return (f'<div class="frame"><div class="fb">{body}</div><span class="t">{t}</span><span style="font-size: 12px">{title}</span><span class="e">{timing}</span></div>')


def board_lines(n=4, start=26):
    return ''.join(f'<span style="position: absolute; left: 14px; right: 14px; top: {start + i * 18}px; height: 8px; background: var(--sunken)"></span>' for i in range(n))


def layer(top, h, label, cls=''):
    return (f'<span style="position: absolute; left: 0; right: 0; top: {top}px; height: {h}px; background: var(--surface); border-bottom: 1px solid var(--ink); {cls}">'
            f'<span class="e" style="position: absolute; left: 10px; top: {h / 2 - 7}px; color: var(--ink)">{label}</span></span>')


def storyboard(num, title, purpose, frames, timeline):
    return (f'<section class="sec"><h2>{num}. {title}</h2><p class="note">{purpose}</p>'
            f'<div style="display: flex; gap: 14px">{"".join(frames)}</div>'
            f'<div style="position: relative; height: 26px; border-top: 1px solid var(--ink); margin-top: 4px">'
            + ''.join(f'<span style="position: absolute; left: {x}px; top: -5px; height: 9px; border-left: 1px solid var(--ink)"></span><span class="e" style="position: absolute; left: {x + 4}px; top: 6px">{lbl}</span>' for x, lbl in timeline)
            + '</div></section>')


def motion():
    out = ['<main style="padding: 40px 48px; display: flex; flex-direction: column">', css(),
           '<header style="display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 18px">'
           '<h1 class="display" style="margin: 0; font-size: 32px">Motion</h1>'
           '<span class="lab">ease-out = cubic-bezier(0.23, 1, 0.32, 1) · ease-in-out = cubic-bezier(0.77, 0, 0.175, 1) · transform and opacity only · every animation shows real state</span></header>']

    # 1 Excavation
    L = [('Reading · 64.2 MB', 0), ('Parsing · 6,431 entries', 37), ('Normalizing · 1,240 / 3,400', 74), ('Analysing', 111)]
    def strata(gone=0, shift=0, op=1.0, counter=None):
        h = ''.join(layer(top - shift if i < gone + 1 else top, 37, lab if counter is None or i != gone else counter,
                          f'opacity: {op if i == gone else 1};') for i, (lab, top) in enumerate(L) if i >= gone)
        return board_lines(7, 12) + h
    f1 = [frame('phase event: Reading', 'All four layers cover the window; the top one carries a live counter.', strata(0, 0, 1, 'Reading · 18.4 / 64.2 MB'), 'counter: text swap per event, ≤ 4 per s; no tween on bytes'),
          frame('Reading done', 'The top layer lifts away and uncovers Parsing.', strata(0, 18, 0.5), 'translateY(−100 %) + opacity 1→0 · 400 ms ease-in-out'),
          frame('Parsing done', 'The entry count is set on the next layer.', strata(1, 0, 1, 'Parsing · 6,431 entries'), 'text change only; numbers never tween'),
          frame('Normalizing', 'Bands advance only on progress events.', strata(2, 0, 1, 'Normalizing · 1,240 / 3,400') + '<span class="pole" style="position: absolute; left: 10px; right: 10px; top: 100px; height: 6px"><b style="width: 36%"></b></span>', 'solid fill, scaleX to the reported fraction · 180 ms ease-out per event'),
          frame('Analysis finished · t = 0', 'The last layer lifts; the Explorer is already drawn underneath.', layer(111 - 30, 37, 'Analysing · done', 'opacity: .4;') + board_lines(7, 12), 't 0–400 ms · ease-in-out'),
          frame('t = 400–720 ms', 'Rows settle: opacity and a 4 px rise, 30 ms apart, first 8 rows only.', ''.join(f'<span style="position: absolute; left: 14px; right: 14px; top: {12 + i * 18}px; height: 8px; background: var(--ink); opacity: {max(0.15, 1 - i * 0.12)}"></span>' for i in range(7)), 'each 240 ms ease-out · done ≤ 1,200 ms · any key or click skips to the end')]
    out.append(storyboard(1, 'Excavation · importing a file', 'Layers are uncovered from the top as the real phases complete. Phase timing comes from the worker, not from the animation; '
               'the only fixed-time part is the finish, under 1.2 s after analysis ends, and Esc, a click or any key jumps straight to the Explorer.',
               f1, [(0, 'event'), (250, 'event'), (500, 'event'), (750, 'events…'), (1000, '0 ms'), (1250, '400 → 1,200 ms')]))

    # 2 Reconstruction
    def urls(y=(30, 60, 90), segs=('123', '456', '789'), op=1, box=0):
        h = ''
        for yy, sg in zip(y, segs):
            h += f'<span class="data" style="position: absolute; left: 30px; top: {yy}px; font-size: 13px">/users/<span style="opacity: {op}">{sg}</span></span>'
        return h
    def tmpl(outline=1.0, count=False):
        return ('<span class="data" style="position: absolute; left: 30px; top: 60px; font-size: 13px">/users/<span style="position: relative">{id}'
                f'<span class="b-inf" style="position: absolute; left: -4px; right: -4px; top: -3px; bottom: -3px; clip-path: inset(0 {100 - outline * 100:.0f}% 0 0)"></span></span></span>'
                + ('<span class="e" style="position: absolute; left: 30px; top: 92px">3 original paths · kept in Evidence</span>' if count else ''))
    f2 = [frame('0 ms', 'Three captured paths share a literal prefix.', urls(), 'static'),
          frame('0–320 ms', 'Rows converge on the middle row.', urls((48, 60, 72)), 'translateY · 320 ms ease-in-out'),
          frame('320–500 ms', 'The three segments fade out as {id} fades in.', '<span class="data" style="position: absolute; left: 30px; top: 60px; font-size: 13px">/users/<span style="opacity: .3">123</span></span>'
                '<span class="data" style="position: absolute; left: 30px; top: 84px; font-size: 13px; opacity: .55"><span style="visibility: hidden">/users/</span>{id}</span>'
                '<span class="e" style="position: absolute; left: 30px; top: 108px">456 and 789 under 123, same fade</span>', 'opacity crossfade · 180 ms ease-out'),
          frame('500–1,060 ms', 'A dashed outline draws itself around {id}; the 4/3 pattern is revealed, never stretched.', tmpl(0.55), 'four edges grow in turn (scaleX, scaleY) · 560 ms ease-in-out'),
          frame('1,060–1,200 ms', 'The count of original paths fades in.', tmpl(1, True), 'opacity · 140 ms ease-out')]
    out.append(storyboard(2, 'Reconstruction · concrete paths become a template', 'Plays only when the user switches "Group original paths" back on in Evidence, '
               'using the first three original paths of that endpoint by find number, as they arrive in the Safe view-model (already redacted). Never during import, never sample data. '
               'The end state matches the header chain: {id} inside a dashed 1 px frame.',
               f2, [(0, '0'), (250, '320'), (500, '500'), (750, '1,060'), (1000, '1,200 ms')]))

    # 3 Reveal
    red_at = lambda inner: f'<span style="position: absolute; left: 24px; top: 58px">{inner}</span>'
    f3 = [frame('idle', 'A hatched bar with its word.', themed(THEME, red_at(B.red())), 'no motion'),
          frame('pointer down · 0–600 ms', 'A ring inside the bar fills; release early and it drains.', themed(THEME, red_at(B.red(cls='holding'))), 'two half-rings rotate · 600 ms linear (time made visible) · drain 200 ms ease-out'),
          frame('600 ms + worker reply', 'The hatch wipes away left to right; the value is underneath.', themed(THEME, red_at('<span style="position: relative; display: inline-block"><span class="revealed">Bearer test-token-0017</span>'
                '<span class="red" style="position: absolute; left: 0; top: 0; right: 0; bottom: 0; height: auto; clip-path: inset(0 0 0 55%)"><span class="h" style="flex: 1"></span></span></span>')), 'a hatched cover slides out: translateX(0 → 100%) in an overflow-hidden box · 200 ms ease-out'),
          frame('revealed · auto-hide', 'Time left as text; pauses on hover or focus; Keep shown holds it.', themed(THEME, red_at('<span style="display: inline-flex; flex-direction: column; gap: 6px"><span class="revealed">Bearer test-token-0017</span><span class="e">hides in 8 s · Keep shown</span></span>')), 'policy reveal.autoHideSeconds (10) · text updates once a second'),
          frame('10 s, or leaving the endpoint', 'The hatch wipes back right to left.', themed(THEME, red_at(B.red())), 'the cover slides back: translateX(100% → 0) · 160 ms ease-out · value dropped')]
    out.append(storyboard(3, 'Reveal · press and hold', 'One value at a time (SPEC 5.3, A13). Keyboard and screen readers: Enter on the focused value opens a one-line confirm '
               '("Reveal the original Authorization value?") and the same wipe follows, with no hold. The value is never shown before the hold completes. '
               'Pending: if the worker has not replied after 150 ms the bar reads "[REDACTED] · fetching". Failed: the bar stays hatched and says "Could not reveal this value". '
               'Changing endpoint mid-hold cancels at once (0 ms) and nothing is requested.',
               f3, [(0, '0'), (250, '0–600'), (500, '600'), (750, '+10 s'), (1000, 'end')]))

    # 4 Selection
    f4 = [frame('hover', 'Row background only; hover is never animated.', '<span style="position: absolute; left: 10px; right: 10px; top: 60px; height: 22px; background: var(--sunken)"></span><span class="data" style="position: absolute; left: 16px; top: 64px">GET /users/{id}</span>', '0 ms'),
          frame('click · t = 0', 'The row text is measured; the header slot is empty.', '<span style="position: absolute; left: 10px; right: 10px; top: 60px; height: 22px; background: var(--accent-wash); border-left: 2px solid var(--accent)"></span><span class="data" style="position: absolute; left: 16px; top: 64px">GET /users/{id}</span><span style="position: absolute; left: 120px; top: 12px; width: 100px; height: 16px; border: 1px solid var(--rule)"></span>', 'FLIP: first and last rects'),
          frame('0–260 ms', 'The text travels to the header and grows; mono crossfades to serif at mid-flight.', '<span class="data" style="position: absolute; left: 70px; top: 38px; opacity: .5">GET /users/{id}</span><span class="display" style="position: absolute; left: 90px; top: 30px; font-size: 18px; opacity: .5">/users/{id}</span>', 'transform · 260 ms ease-in-out · crossfade 120 ms at 40–60 %'),
          frame('200–380 ms', 'Readouts and tabs fade in under the settled title.', '<span class="display" style="position: absolute; left: 120px; top: 12px; font-size: 18px">/users/{id}</span>' + ''.join(f'<span style="position: absolute; left: {120 + i * 36}px; top: 44px; width: 30px; height: 10px; background: var(--sunken)"></span>' for i in range(3)), 'opacity + 4 px rise · 180 ms ease-out')]
    out.append(storyboard(4, 'Selection · the row becomes the header', 'Only on a pointer click into a new endpoint. Moving through the list with the arrow keys swaps the detail instantly, with no shared element.',
                          f4, [(0, '0'), (250, '0'), (500, '0–260'), (750, '200–380 ms')]))

    # 5 Micro-interactions
    micro = [('Button press', 'translateY(1 px) + border to ink', '140 ms ease-out in and out', 'none (colour only)'),
             ('Tab change', 'accent underline slides: translateX + scaleX; the panel swaps instantly', '180 ms ease-out', 'underline jumps; no slide'),
             ('Tooltip', 'opacity + scale 0.97→1 from the trigger edge; neighbours open instantly once one is open', '400 ms delay, then 125 ms ease-out; exit 80 ms', 'opacity only, 80 ms'),
             ('Toast', 'opacity + 8 px rise from bottom left; pauses on hover and while the window is hidden', 'in 180 ms ease-out, 4 s, out 120 ms', 'opacity only, 120 ms'),
             ('Copy confirmation', 'copy icon crossfades to check; label reads "Copied" for 1.5 s', '140 ms ease-out each way', 'swap with no fade'),
             ('Filter toggle', 'chip fill changes; the list re-filters at once', 'chip 140 ms; list 0 ms', 'same (no movement)'),
             ('List reorder on sort', 'rows move to new places (FLIP); sort arrow turns', '200 ms ease-in-out, only if ≤ 40 visible rows move; else instant', 'instant reorder')]
    out.append('<section class="sec"><h2>5. Micro-interactions</h2><table class="mt"><thead><tr><th>Interaction</th><th>What moves</th><th>Timing</th><th>Reduced motion</th></tr></thead><tbody>'
               + ''.join(f'<tr><td><b style="font-weight: 600">{a}</b></td><td>{b}</td><td class="d">{c}</td><td>{d}</td></tr>' for a, b, c, d in micro) + '</tbody></table></section>')

    # Not animated, and reduced motion
    never = ['Arrow keys, Home, End and Page keys in the endpoint list, tables and trees', 'Typing in search or any field; the result list updates instantly',
             'Hover on list, table and tree rows', 'Keyboard toggles: Ctrl L (Key), Ctrl K (search), theme switch', 'Focus rings: they appear at once',
             'Scrolling, pane resizing, window resizing', 'Status, counts and numbers inside tables (they are text, not tweens)', 'Anything repeated hundreds of times a day']
    reduced = [('Excavation', 'layers swap with a 120 ms crossfade; counters update without a tween; the Explorer appears at once'),
               ('Reconstruction', 'a 120 ms crossfade from the three paths to the template, outline already drawn'),
               ('Reveal', 'the ring still fills (it is a timer, not movement); the hatch crossfades out in 120 ms; the time-left rule becomes "hides in 10 s" text'),
               ('Selection', 'the detail crossfades in 120 ms; no travel'),
               ('Micro-interactions', 'see the table: colour and opacity only, no transforms')]
    out.append('<section class="sec" style="display: grid; grid-template-columns: 1fr 1fr; gap: 40px"><div><h2 style="margin: 0 0 10px; font: 400 22px/1.2 var(--font-display)">Not animated</h2>'
               + ''.join(f'<div style="padding: 6px 0; border-bottom: 1px solid var(--rule)">{x}</div>' for x in never)
               + '</div><div><h2 style="margin: 0 0 10px; font: 400 22px/1.2 var(--font-display)">prefers-reduced-motion</h2>'
               + ''.join(f'<div style="display: grid; grid-template-columns: 140px 1fr; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--rule)"><b style="font-weight: 600">{a}</b><span>{b}</span></div>' for a, b in reduced)
               + '</div></section></main>')
    return ''.join(out)


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else None
    boards = [(B.Board('D01-details', 'Details · craft at large scale', w=1600, h=3560, page='details'), details),
              (B.Board('D02-motion', 'Motion · storyboards', w=1600, h=2640, page='motion'), motion),
              (B.Board('D02-motion', 'Motion · storyboards · dark', w=1600, h=2640, theme='dark', page='motion'), motion)]
    index = {'v': 3, 'createdOnFiles': {'v': 1, 'at': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}, 'title': 'Stratum Details and Motion',
             'launch': {'view': 'canvas'}, 'pages': [], 'boards': {}, 'order': [], 'notes': {}, 'designSystems': []}
    x = 0
    global THEME
    for b, fn in boards:
        THEME = b.theme
        body = fn()
        with open(os.path.join(HERE, b.file), 'w', encoding='utf-8', newline='\n') as f:
            f.write(B.document(b, body, canvas=False))
        if root:
            os.makedirs(os.path.join(root, 'project'), exist_ok=True)
            with open(os.path.join(root, 'project', b.file), 'w', encoding='utf-8', newline='\n') as f:
                f.write(B.document(b, body, canvas=True))
        index['boards'][b.file] = {'x': x, 'y': 0, 'w': b.w, 'h': b.h, 'title': b.title}
        index['order'].append(b.file)
        x += b.w + 80
    if root:
        with open(os.path.join(root, 'project', 'canvas.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(index, f, ensure_ascii=False)
    with open(os.path.join(HERE, 'details-boards.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump([{'file': b.file, 'w': b.w, 'h': b.h} for b, _ in boards], f)
    print('2 boards')


if __name__ == '__main__':
    main()
