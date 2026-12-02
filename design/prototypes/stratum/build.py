"""Build the Stratum design artboards (CD1.2).

One source for every artboard so the title bar, sidebar, grammar and data stay identical.
Writes static prototypes next to this file and, given a canvas root, the Claude Design
canvas files (project/*.dc.html, project/stratum.css, project/canvas.json).
All data is synthetic (api.example.test). Run: python build.py [canvas_root]
"""
import json
import math
import os
import shutil
import sys
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
CANVAS_CSS = sys.argv[2] if len(sys.argv) > 2 else None  # canvas stylesheet asset url (/_blob/...)
FONTS = ('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600'
         '&amp;family=JetBrains+Mono:wght@400;500;700&amp;family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&amp;display=swap')

# ---------------------------------------------------------------- data (synthetic)
CAPTURE = 'checkout-session.har'
ENTRIES = '6,431'
EPS = [  # method, path html, count, [2xx,3xx,4xx,5xx], indicator
    ('GET', '/users', '120', [120, 0, 0, 0], 'obs'),
    ('GET', '/users/{id}', '5,000', [4871, 96, 31, 2], 'inf'),
    ('PATCH', '/users/{id}', '64', [60, 0, 4, 0], 'inf'),
    ('GET', '/users/{id}/orders', '210', [210, 0, 0, 0], 'inf'),
    ('POST', '/orders', '88', [85, 0, 3, 0], 'obs'),
    ('GET', '/orders/{id}', '171', [168, 0, 3, 0], 'inf'),
    ('DELETE', '/carts/{id}/items/{id2}', '30', [30, 0, 0, 0], 'inf'),
    ('GET', '/products', '302', [302, 0, 0, 0], 'obs'),
    ('GET', '/products/{id}', '251', [247, 0, 4, 0], 'inf'),
    ('POST', '/auth/token', '4', [3, 0, 1, 0], 'obs'),
    ('GET', '/search', '1', [1, 0, 0, 0], 'once'),
    ('GET', '/feature-flags', '1', [1, 0, 0, 0], 'once'),
]
IND_TEXT = {'obs': 'Observed multiple times', 'once': 'Observed once', 'inf': 'Inferred from multiple samples', 'unc': 'Uncertain'}
TABS = [('overview', 'Overview', ''), ('parameters', 'Parameters', '6'), ('headers', 'Headers', '9'),
        ('request', 'Request', ''), ('response', 'Response', '4'), ('schema', 'Schema', ''), ('evidence', 'Evidence', '5,000')]


# ---------------------------------------------------------------- small drawings
def path_html(p):
    out = ''
    for part in p.split('/')[1:]:
        out += '/' + (f'<span class="g-inf">{part}</span>' if part.startswith('{') else part)
    return out


def line(style, w=18, h=8):
    dash = {'obs': '', 'once': '', 'inf': ' stroke-dasharray="4 3"', 'unc': ' stroke-dasharray="1 2"'}[style]
    x1 = 0
    return (f'<svg width="{w}" height="{h}" role="img" aria-label="{IND_TEXT.get(style, style)}">'
            f'<line x1="{x1}" y1="{h // 2 + 0.5}" x2="{w}" y2="{h // 2 + 0.5}" stroke="currentColor" stroke-width="1"{dash}></line></svg>')


def hatch(w=40, h=10):
    return f'<span class="g-hatch b-obs" style="display: inline-block; width: {w}px; height: {h}px"></span>'


def pie(k, n, unc=False):
    f = k / n
    ring = ' stroke-dasharray="1 2"' if unc else ''
    label = f'present in {k:,} of {n:,}'
    if f >= 1:
        body = '<circle cx="7" cy="7" r="6" fill="currentColor" stroke="currentColor" vector-effect="non-scaling-stroke"></circle>'
    else:
        a = 2 * math.pi * min(max(f, 0.012), 0.94)  # a pie draws full only when k == n
        x, y = 7 + 6 * math.sin(a), 7 - 6 * math.cos(a)
        large = 1 if f > 0.5 else 0
        body = (f'<circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke"{ring}></circle>'
                f'<path d="M7 7 L7 1 A6 6 0 {large} 1 {x:.2f} {y:.2f} Z" fill="currentColor"></path>')
    return f'<svg class="pie" viewBox="0 0 14 14" role="img" aria-label="{label}">{body}</svg>'


def presence(k, n, note='', unc=False):
    extra = f' <span class="{"g-unc" if unc else "g-inf"} muted">{note}</span>' if note else ''
    return f'<span style="display: inline-flex; gap: 7px; align-items: center">{pie(k, n, unc)}<span class="data">{k:,}/{n:,}</span>{extra}</span>'


def dist(counts, cls='dist'):
    total = sum(counts)
    segs = ''.join(f'<i class="c{i + 2}" style="flex: {c}"></i>' for i, c in enumerate(counts) if c)
    return f'<span class="{cls}" role="img" aria-label="status classes {" ".join(f"{i + 2}xx {c}" for i, c in enumerate(counts) if c)}">{segs}</span>'


def ring(frac=0.58, size=16):
    c = 2 * math.pi * 6.5
    return (f'<svg class="ring" width="{size}" height="{size}" viewBox="0 0 16 16" role="img" aria-label="holding, {int(frac * 600)} of 600 ms">'
            '<circle cx="8" cy="8" r="6.5" fill="none" stroke="var(--rule)" stroke-width="1.5"></circle>'
            f'<circle cx="8" cy="8" r="6.5" fill="none" stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="{c * frac:.2f} {c:.2f}" transform="rotate(-90 8 8)"></circle></svg>')


def red(label='[REDACTED]', href=None, cls=''):
    inner = f'<span class="h"></span><span class="t">{label}</span>'
    if 'holding' in cls:
        return f'<span class="red {cls}" role="img" aria-label="Value withheld, holding to reveal"><span class="h">{ring(size=14)}</span><span class="t">{label}</span></span>'
    if href:
        return f'<a class="red {cls}" href="{href}" aria-label="Reveal original value (press and hold)">{inner}</a>'
    return f'<span class="red {cls}" role="img" aria-label="Value withheld">{inner}</span>'


def regmarks():
    return '<i class="rm tl"></i><i class="rm tr"></i><i class="rm bl"></i><i class="rm br"></i>'


ICONS = {
    'search': '<circle cx="5.5" cy="5.5" r="4"></circle><path d="M8.5 8.5 L12.5 12.5"></path>',
    'theme': '<circle cx="7" cy="7" r="5.5"></circle><path d="M7 1.5 A5.5 5.5 0 0 1 7 12.5 Z" fill="currentColor" stroke="none"></path>',
    'min': '<path d="M2.5 7.5 H11.5"></path>',
    'max': '<rect x="2.5" y="2.5" width="9" height="9"></rect>',
    'close': '<path d="M2.5 2.5 L11.5 11.5 M11.5 2.5 L2.5 11.5"></path>',
    'x': '<path d="M3.5 3.5 L10.5 10.5 M10.5 3.5 L3.5 10.5"></path>',
    'check': '<path d="M2.5 7.5 L5.5 10.5 L11.5 3.5"></path>',
    'lock': '<rect x="3.5" y="6.5" width="7" height="6"></rect><path d="M5.5 6.5 V4.5 A1.5 1.5 0 0 1 8.5 4.5 V6.5"></path>',
    'folder': '<path d="M1.5 3.5 H5.5 L6.5 5 H12.5 V11.5 H1.5 Z"></path>',
    'file': '<path d="M3.5 1.5 H8.5 L10.5 3.5 V12.5 H3.5 Z M8.5 1.5 V3.5 H10.5"></path>',
    'play': '<path d="M4.5 2.5 L11 7 L4.5 11.5 Z"></path>',
    'pause': '<path d="M5.5 3 V11 M8.5 3 V11"></path>',
    'chev': '<path d="M4.5 5.5 L7 8 L9.5 5.5"></path>',
    'copy': '<rect x="4.5" y="4.5" width="7" height="7"></rect><path d="M2.5 9.5 V2.5 H9.5"></path>',
    'sort': '<path d="M4.5 2.5 V11.5 M2.5 9.5 L4.5 11.5 L6.5 9.5 M9.5 11.5 V2.5 M7.5 4.5 L9.5 2.5 L11.5 4.5"></path>',
    'filter': '<path d="M1.5 2.5 H12.5 L8.5 7.5 V11.5 L5.5 12.5 V7.5 Z"></path>',
    'import': '<path d="M6.5 1.5 V8.5 M4 6 L6.5 8.5 L9 6 M2.5 9.5 V12.5 H11.5 V9.5"></path>',
    'export': '<path d="M6.5 8.5 V1.5 M4 4 L6.5 1.5 L9 4 M2.5 9.5 V12.5 H11.5 V9.5"></path>',
    'key': '<rect x="1.5" y="2.5" width="11" height="9"></rect><path d="M3.5 5.5 H10.5"></path><path d="M3.5 8.5 H10.5"></path>',
    'warning': '<path d="M6.5 1.5 L12 11.5 H1 Z"></path><rect x="6" y="5" width="1" height="3.5" fill="currentColor" stroke="none"></rect><rect x="6" y="9.5" width="1" height="1" fill="currentColor" stroke="none"></rect>',
    'info': '<circle cx="7" cy="7" r="5.5"></circle><rect x="6.5" y="6" width="1" height="4" fill="currentColor" stroke="none"></rect><rect x="6.5" y="4" width="1" height="1" fill="currentColor" stroke="none"></rect>',
    'mark': '',
}
MARK16 = ('<rect x="0.5" y="0.5" width="15" height="15"></rect><path d="M0.5 6.5 H6.5 V9.5 H15.5"></path>'
          '<path d="M1 15.5 V12.5 H9.5 V11 H15" fill="none"></path><path d="M1 15.5 H15 V11 H9.5 V12.5 H1 Z" fill="currentColor" stroke="none"></path>')


def mark(size=16):
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" '
            f'stroke-width="{1 if size <= 32 else size / 32:g}" vector-effect="non-scaling-stroke">{MARK16.replace("<path ", "<path vector-effect=" + chr(34) + "non-scaling-stroke" + chr(34) + " ").replace("<rect ", "<rect vector-effect=" + chr(34) + "non-scaling-stroke" + chr(34) + " ")}</svg>')


def ico(name, size=14):
    if name == 'mark':
        return mark(16)
    return (f'<svg width="{size}" height="{size}" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" '
            f'stroke-width="1" stroke-linecap="square" stroke-linejoin="miter">{ICONS[name]}</svg>')


# ---------------------------------------------------------------- document shell
class Board:
    def __init__(self, key, title, w=1280, h=800, theme='light', page='flow'):
        self.key, self.title, self.w, self.h, self.theme, self.page = key, title, w, h, theme, page

    @property
    def file(self):
        return f'{self.key}.dc.html' if self.theme == 'light' else f'{self.key}.dark.dc.html'


def link(key, theme):
    return f'{key}.dc.html' if theme == 'light' else f'{key}.dark.dc.html'


def document(board, body, canvas):
    support = '<script src="./support.js"></script>\n' if canvas else ''
    css = CANVAS_CSS if canvas and CANVAS_CSS else 'stratum.css'
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{board.title}</title>
{support}<link rel="stylesheet" href="{css}">
</head>
<body>
<x-dc>
<helmet>
<link href="{FONTS}" rel="stylesheet">
<style>body{{margin:0}}</style>
</helmet>
<div class="st" data-theme="{board.theme}" style="width: {board.w}px; height: {board.h}px; display: flex; flex-direction: column">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{board.w},"height":{board.h}}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''


# ---------------------------------------------------------------- app frame parts
def titlebar(t, key, capture=True, export_on=True, key_open=False, native=False, hover=None):
    other = 'dark' if t == 'light' else 'light'
    cap = (f'<span class="muted">/</span><span class="display" style="font-size: 16px">{CAPTURE}</span>'
           f'<span class="data muted">{ENTRIES} entries</span>') if capture else ''
    exp = (f'<a class="btn btn-primary btn-sm" href="{link("S04a-export", t)}">Export <span class="kbd">Ctrl E</span></a>' if export_on
           else '<button class="btn btn-primary btn-sm is-disabled" type="button" disabled>Export</button>')
    keyb = f'<a class="btn btn-sm{" is-open" if key_open else ""}" href="{link("S05a-key-popover" if not key_open else "S03a-overview", t)}" aria-expanded="{"true" if key_open else "false"}">Key <span class="kbd">Ctrl L</span></a>'
    tools = (f'<a class="btn btn-sm" href="{link("S02-import", t)}">Import <span class="kbd">Ctrl O</span></a>{exp}'
             f'<a class="btn btn-ghost btn-icon btn-sm" href="{link(key, other)}" aria-label="Switch to {other} theme">{ico("theme")}</a>{keyb}')
    if native:
        return (f'<div class="native">{ico("mark")}<span>API Archaeologist — {CAPTURE}</span><span style="flex: 1"></span>'
                f'<span class="winbtn" style="height: 32px">{ico("min")}</span><span class="winbtn" style="height: 32px">{ico("max")}</span><span class="winbtn" style="height: 32px">{ico("close")}</span></div>'
                f'<header class="tbar" style="padding-right: 12px">{cap}<span style="flex: 1"></span>{tools}</header>')
    wb = ''.join(f'<span class="winbtn{" close" if n == "close" else ""}{" is-hover" if hover == n else ""}" role="button" aria-label="{lbl}">{ico(n)}</span>'
                 for n, lbl in (('min', 'Minimize'), ('max', 'Maximize'), ('close', 'Close')))
    return (f'<header class="tbar"><span style="display: inline-flex; gap: 8px; align-items: center">{ico("mark")}<span class="brand">API Archaeologist</span></span>'
            f'{cap}<span style="flex: 1"></span><span style="display: inline-flex; gap: 8px; align-items: center">{tools}</span>'
            f'<span style="display: inline-flex; margin-left: 4px">{wb}</span></header>')


def keystrip():
    items = [(line('obs', 26), 'Observed'), (line('inf', 26), 'Inferred'), (hatch(26, 9), 'Withheld'),
             (line('unc', 26), 'Uncertain'), (pie(3, 4), 'Present in k/n samples'), ('<span class="data">№</span>', 'Find number: entry position')]
    its = ''.join(f'<span class="it">{g}<span>{t}</span></span>' for g, t in items)
    return f'<footer class="keystrip" aria-label="Key"><span class="display" style="font-size: 15px">Key</span>{its}<span style="flex: 1"></span><span class="muted">Ctrl L hides</span></footer>'


def sidebar(t, sel=1, query='', focus=False, rows=None, empty=None, width=None):
    rows = EPS if rows is None else rows
    w = f' style="width: {width}px"' if width else ''
    q = (f'<label class="field{" is-focus" if focus else ""}">{ico("search")}<input aria-label="Filter endpoints" placeholder="Filter endpoints" value="{query}"><span class="kbd">Ctrl K</span></label>')
    meth = ''.join(f'<span class="chip toggle{" pressed" if m != "PUT" else ""}" role="button" aria-pressed="{"true" if m != "PUT" else "false"}">{m}</span>' for m in ('GET', 'POST', 'PATCH', 'DELETE', 'PUT'))
    head = (f'<div style="padding: 12px 14px 10px; display: flex; flex-direction: column; gap: 8px; border-bottom: 1px solid var(--ink)">{q}'
            f'<div style="display: flex; gap: 8px; align-items: center"><span class="cap" style="width: 48px">Origin</span><span class="field select data" style="flex: 1; height: 24px">api.example.test</span></div>'
            f'<div style="display: flex; gap: 4px; align-items: center" role="group" aria-label="Method filter">{"" if width else "<span class=" + chr(34) + "cap" + chr(34) + " style=" + chr(34) + "width: 52px" + chr(34) + ">Method</span>"}{meth}</div></div>')
    sub = (f'<div style="display: flex; justify-content: space-between; padding: 7px 16px 7px 14px; border-bottom: 1px solid var(--rule)">'
           f'<span class="cap">{len(rows)} endpoints</span><span class="cap">req · classes · ev</span></div>')
    body = ''
    for i, (m, p, n, c, ind) in enumerate(rows):
        cls = ' sel' if i == sel else ''
        href = link('S03a-overview', t) if (m, p) == ('GET', '/users/{id}') else '#'
        bar = '<span class="stc" title="status classes seen">' + ''.join(f'<span class="t{i + 2}">{i + 2}</span>' for i, v in enumerate(c) if v) + '</span>'
        shown = p
        parts = p.split('/')[1:]
        if len(p) > (13 if width else 14) and len(parts) > 2:
            shown = '/' + parts[0] + '/…/' + parts[-1]  # middle truncation keeps the first and last segments
        body += (f'<a class="lrow{cls}{" compact" if width else ""}" href="{href}"><span class="m m-{m.lower()}">{m}</span><span class="p" title="{p}">{path_html(shown)}</span>'
                 f'<span class="n">{n}</span>{bar}<span title="{IND_TEXT[ind]}">{line(ind)}</span></a>')
    if empty:
        body = empty
    hidden = ('<div style="margin-top: auto; padding: 8px 14px; border-top: 1px solid var(--rule); display: flex; justify-content: space-between; align-items: center">'
              '<span class="muted" style="font-size: 12px">Hidden: 171 static assets, 12 preflights</span><a class="btn btn-ghost btn-sm" href="#">Show</a></div>')
    return f'<aside class="side"{w}>{head}{sub}<div style="display: flex; flex-direction: column">{body}</div>{hidden}</aside>'


def chain():
    return ('<div style="display: flex; align-items: center" role="group" aria-label="GET /users/{id} on api.example.test">'
            '<span class="b-obs" style="padding: 4px 9px; background-color: var(--surface)"><span class="cap" style="display: block; font-size: 11px">origin</span><span class="data">api.example.test</span></span>'
            '<span class="link-obs" style="width: 18px"></span>'
            '<span class="b-obs" style="padding: 4px 9px; background-color: var(--surface)"><span class="cap" style="display: block; font-size: 11px">segment</span><span class="data">users</span></span>'
            '<span class="link-inf" style="width: 18px"></span>'
            '<span class="b-inf" style="padding: 4px 9px; background-color: var(--surface)"><span class="cap" style="display: block; font-size: 11px">parameter</span><span class="data">{id}</span></span>'
            '<span class="link-obs" style="width: 18px"></span>'
            '<span class="b-obs" style="padding: 4px 9px; background-color: var(--surface)"><span class="cap" style="display: block; font-size: 11px">method</span><span class="data">GET</span></span></div>')


def detail_head(compact=False):
    title = ('<div style="display: flex; align-items: baseline; gap: 12px">'
             '<span class="m m-get" style="font-size: 13px; color: var(--ink)">GET</span>'
             '<h1 class="display" style="margin: 0; font-size: 30px; line-height: 1.1"><span class="g-obs">/users/</span><span class="g-inf">{id}</span></h1>'
             f'<span style="margin-left: auto">{chain()}</span></div>'
             f'<div class="evline">{line("inf", 22)}<b>Inferred from multiple samples</b><span>5,000 requests</span><span>4,212 original paths</span>'
             '<span>{id} from 4,212 distinct segments</span></div>')
    readouts = (
        '<div class="reg" style="display: grid; grid-template-columns: 1fr 2.2fr 0.8fr; border: 1px solid var(--rule); background: var(--surface)">' + regmarks() +
        '<div style="padding: 8px 12px; border-right: 1px solid var(--rule)"><div class="cap">Requests</div><div class="data">5,000 <span class="fn">№ 0017–6398</span></div></div>'
        f'<div style="padding: 8px 12px; border-right: 1px solid var(--rule)"><div class="cap">Status</div><div style="display: flex; gap: 10px; align-items: center"><span style="width: 120px; flex: none; display: block">{dist([4871, 96, 31, 2], "dist lg")}</span>'
        '<span class="data" style="white-space: nowrap"><span class="t2">200</span>×4,871 <span class="t3">304</span>×96 <span class="t4">404</span>×31 <span class="t5">500</span>×2</span></div></div>'
        '<div style="padding: 8px 12px"><div class="cap">Mean HAR time</div><div class="data">142 ms <span class="muted" style="font-family: var(--font-ui); font-size: 11px">incl. queueing</span></div></div></div>')
    if compact:
        title = title.replace('<span style="margin-left: auto">' + chain() + '</span>', '')
    return f'<section style="padding: 16px 24px 14px; display: flex; flex-direction: column; gap: 12px">{title}{readouts}</section>'


def tabs(t, cur):
    out = ''
    for i, (k, lbl, n) in enumerate(TABS, 1):
        key = {'overview': 'S03a-overview', 'parameters': 'S03b-parameters', 'headers': 'S03c-headers', 'request': 'S03d-request',
               'response': 'S03f-response', 'schema': 'S03h-schema', 'evidence': 'S03i-evidence'}[k]
        nn = f'<span class="n">{n}</span>' if n else ''
        out += f'<a class="tab{" on" if k == cur else ""}" href="{link(key, t)}" aria-keyshortcuts="Alt+{i}"{" aria-current=\"page\"" if k == cur else ""}><span class="tn">{i}</span>{lbl}{nn}</a>'
    return f'<nav class="tabs" aria-label="Endpoint detail">{out}</nav>'


def explorer(t, key, cur, content, overlay='', key_open=False, sidebar_html=None, compact=False, side_w=None, keystrip_on=True, detail=None):
    sb = sidebar_html if sidebar_html is not None else sidebar(t, width=side_w)
    main = detail if detail is not None else (detail_head(compact) + tabs(t, cur) +
                                              f'<div style="flex: 1; min-height: 0; overflow: hidden; padding: 10px 24px 0">{content}</div>')
    ks = keystrip() if keystrip_on else ''
    return (titlebar(t, key, key_open=key_open) +
            f'<div style="display: flex; flex: 1; min-height: 0">{sb}<main class="{"compact" if compact else ""}" style="flex: 1; min-width: 0; display: flex; flex-direction: column">{main}</main></div>'
            + ks + overlay)


# ---------------------------------------------------------------- tab contents
def claim(text, ind, n=''):
    chipcls = {'obs': '', 'once': '', 'inf': ' inf', 'unc': ' unc'}[ind]
    return (f'<div style="display: grid; grid-template-columns: 1fr 250px; gap: 16px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--rule)">'
            f'<span>{text}</span><span class="chip{chipcls}" style="justify-self: start">{line(ind, 14)} {IND_TEXT[ind]}{n}</span></div>')


def tab_overview():
    return ('<div style="display: grid; grid-template-columns: 1fr; max-width: 860px">'
            '<div class="cap" style="padding-bottom: 4px">What the capture shows</div>'
            + claim('Seen 5,000 times, from <span class="fn">№ 0017</span> to <span class="fn">№ 6398</span>', 'obs')
            + claim('<span class="g-inf">{id}</span> replaces one varying segment across 4,212 original paths', 'inf', ' · 4,212')
            + claim('Responses <span class="t2 data">200</span> 4,871 · <span class="t3 data">304</span> 96 · <span class="t4 data">404</span> 31 · <span class="t5 data">500</span> 2', 'obs')
            + claim('Response 200 is <span class="data">application/json</span>; schema built from 100 of 4,871 bodies (sample limit)', 'unc', ' · limit')
            + claim('<span class="data">Authorization</span> header observed on 5,000 of 5,000 requests; value withheld', 'obs')
            + claim('Query parameters <span class="data">include</span>, <span class="data">fields</span>, <span class="data">debug</span>; no request body observed', 'obs')
            + '<div class="banner" style="margin-top: 14px"><span class="glyph">i</span><span>Grouping is an analysis, not a replacement: every original URL stays in Evidence.</span></div></div>')


def tab_parameters():
    rows = [
        ('path', '<span class="g-inf">id</span>', '<span class="g-inf">integer</span>', presence(5000, 5000, 'in every sample'), '<span class="data">1042 · 2210 · 77 <span class="muted">+4,209</span></span>', '0017', 'inf'),
        ('query', 'include', '<span class="g-inf">string</span>', presence(3112, 5000), '<span class="data">orders · profile</span>', '0019', 'inf'),
        ('query', 'fields', '<span class="g-inf">string</span>', presence(911, 5000), '<span class="data">name,email</span>', '0044', 'inf'),
        ('query', '<span class="g-unc">debug</span>', '<span class="g-unc">string</span>', presence(1, 5000, 'seen once', True), '<span class="data">1</span>', '0391', 'unc'),
        ('header', 'If-None-Match', '<span class="g-inf">string</span>', presence(1204, 5000), '<span class="data">W/"a1f0…" <span class="muted">+1,203</span></span>', '0102', 'inf'),
        ('header', 'Accept-Language', '<span class="g-inf">string</span>', presence(4988, 5000), '<span class="data">en-GB · de-DE</span>', '0017', 'inf'),
    ]
    out = ('<div class="note-row"><span class="glyph" style="font: 600 12px/18px var(--font-data)">i</span><span><span class="data">Authorization</span> header observed on 5,000 of 5,000 requests. '
           'Reported, not modelled as a parameter; its value and scheme stay withheld (see Headers).</span></div>')  # CD1.5: no hatch without [REDACTED]
    out += '<table class="tbl"><thead><tr><th>In</th><th>Name</th><th>Type</th><th>Presence</th><th>Values seen</th><th class="first">First</th><th class="ev">Evidence</th></tr></thead><tbody>'
    for loc, name, typ, pres, vals, fn, ind in rows:
        out += (f'<tr><td class="muted">{loc}</td><td class="data">{name}</td><td class="data">{typ}</td><td>{pres}</td><td>{vals}</td>'
                f'<td class="first"><span class="fn">№ {fn}</span></td><td class="ev"><span class="muted" style="display: inline-flex; gap: 6px; align-items: center">{line(ind, 14)}<span class="ev-t">{IND_TEXT[ind].split(" ")[0]}</span></span></td></tr>')
    return out + '</tbody></table>'


def tab_headers():
    def tbl(title, rows):
        o = f'<div class="cap" style="padding: 6px 0">{title}</div><table class="tbl" style="table-layout: fixed"><colgroup><col style="width: 27%"><col style="width: 27%"><col style="width: 30%"><col style="width: 16%"></colgroup><thead><tr><th>Name</th><th>Presence</th><th>Values seen</th><th>First</th></tr></thead><tbody>'
        for name, k, vals, fn in rows:
            o += f'<tr><td class="data" style="overflow: hidden; text-overflow: ellipsis">{name}</td><td>{presence(k, 5000)}</td><td style="overflow: hidden; text-overflow: ellipsis">{vals}</td><td><span class="fn">№ {fn}</span></td></tr>'
        return o + '</tbody></table>'
    req = [('Authorization', 5000, red(), '0017'), ('Cookie', 4998, red(), '0017'), ('Accept', 5000, '<span class="data">application/json</span>', '0017'),
           ('If-None-Match', 1204, '<span class="data">W/"a1f0…" <span class="muted">+1,203</span></span>', '0102')]
    res = [('Content-Type', 4871, '<span class="data">application/json; charset=utf-8</span> <span class="muted">+1</span>', '0017'),
           ('Cache-Control', 4967, '<span class="data">private, max-age=0</span>', '0017'), ('ETag', 4871, '<span class="data">W/"a1f0…" <span class="muted">+4,612</span></span>', '0017'),
           ('Set-Cookie', 212, red(), '0018'), ('X-Request-Id', 5000, '<span class="data">5,000 distinct values</span>', '0017')]
    return f'<div style="display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 24px">{"<div>" + tbl("Request headers", req) + "</div>"}{"<div>" + tbl("Response headers", res) + "</div>"}</div>'


def sample_bar(t, kind):
    sel = {'request': 'Request', 'response': 'Response'}[kind]
    status = ('<span class="field select data" style="width: 150px; height: 26px"><span class="sq c2"></span>200 · 4,871</span>'
              '<span class="field select data" style="width: 200px; height: 26px">application/json · 4,871</span>') if kind == 'response' else ''
    return (f'<div style="display: flex; gap: 8px; align-items: center; margin-bottom: 10px"><span class="cap">{sel} sample</span>{status}'
            '<span class="field select data" style="width: 170px; height: 26px">№ 0017 · 1 of 5,000</span>'
            + ('<span class="muted" style="font-size: 12px">Reconstructed from the entry&#39;s method, URL and headers: a HAR keeps no raw request text.</span>' if kind == 'request'
               else '<span class="muted" style="font-size: 12px">Captured text, re-indented.</span>') + '</div>')


def tab_request(t, state='idle'):
    rv = f'<a class="btn btn-ghost btn-sm" href="{link("S03e-request-reveal", t)}" aria-label="Reveal original value of Authorization">Reveal original value</a>'
    rv2 = '<span class="btn btn-ghost btn-sm" role="button" tabindex="0" aria-label="Reveal original value of Cookie">Reveal original value</span>'
    if state == 'idle':
        val = red(href=link('S03e-request-reveal', t)) + ' ' + rv
        note = 'Hold a value for 600 ms to reveal it, or focus it and press Enter, then confirm. One value at a time.'
    elif state == 'holding':
        val = (red(cls='holding is-focus') +
               f' <a class="muted" href="{link("S03e2-request-revealed", t)}" style="font-family: var(--font-ui); font-size: 12px">holding 350 / 600 ms</a>')
        note = 'Releasing early cancels. Keyboard and screen readers: Enter opens a confirm step instead of a hold.'
    else:
        val = (f'<span class="revealed">Bearer test-token-0017</span> <span class="muted" style="font-family: var(--font-ui); font-size: 12px">hides in 8 s</span>'
               f' <span class="btn btn-ghost btn-sm" role="button" tabindex="0">Keep shown</span> <a class="btn btn-ghost btn-sm" href="{link("S03d-request", t)}">Hide</a>')
        note = ('Only this value is shown. The timer pauses while the value is hovered or focused; Keep shown holds it until you leave this endpoint. '
                'It is never stored or exported.')
    act = f'<span class="muted" style="font-size: 12px">{note}</span>'
    lines = [
        ('<span class="k">GET</span> <span class="pn">/users/1042?include=orders</span>'),
        ('<span class="k">Host</span><span class="pn">:</span> api.example.test'),
        ('<span class="k">Accept</span><span class="pn">:</span> application/json'),
        ('<span class="k">Accept-Language</span><span class="pn">:</span> en-GB'),
        (f'<span class="k">Authorization</span><span class="pn">:</span> {val}'),
        (f'<span class="k">Cookie</span><span class="pn">:</span> {red()} {rv2}'),
        ('<span class="k">If-None-Match</span><span class="pn">:</span> W/"a1f0c2"'),
    ]
    code = (f'<div class="code"><div class="ln">{chr(10).join(str(i) for i in range(1, len(lines) + 1))}</div>'
            f'<div class="src">{chr(10).join(lines)}</div></div>')
    return (sample_bar(t, 'request') +
            '<div style="display: flex; gap: 10px; align-items: baseline; margin-bottom: 8px"><span class="cap">Original URL</span>'
            '<span class="data g-obs" title="Not a link: captured URLs are never opened">https://api.example.test/users/1042?include=orders</span></div>'
            + code +
            f'<div style="display: flex; gap: 10px; align-items: center; margin-top: 10px">{act}</div>'
            '<div class="banner" style="margin-top: 12px"><span class="glyph">i</span><span>No request body: none of the 5,000 GET requests carried one.</span></div>')


def tab_response(t, nonjson=False):
    if nonjson:
        bar = ('<div style="display: flex; gap: 8px; align-items: center; margin-bottom: 10px"><span class="cap">Response sample</span>'
               '<span class="field select data" style="width: 150px; height: 26px"><span class="sq c4"></span>404 · 31</span>'
               '<span class="field select data" style="width: 230px; height: 26px">text/html · 31</span>'
               '<span class="field select data" style="width: 170px; height: 26px">№ 2290 · 1 of 31</span></div>')
        return (bar + '<div class="banner warn" style="margin-bottom: 10px"><span class="glyph">!</span><span><b>Not JSON.</b> This body is <span class="data">text/html</span>. '
                'It is shown as plain text and never rendered. No schema is inferred from it.</span></div>'
                '<div class="code"><div class="ln">1\n2\n3\n4\n5</div><div class="src">&lt;!doctype html&gt;\n&lt;html&gt;&lt;head&gt;&lt;title&gt;Not found&lt;/title&gt;&lt;/head&gt;\n&lt;body&gt;\n&lt;p&gt;User not found.&lt;/p&gt;\n&lt;/body&gt;&lt;/html&gt;</div></div>')
    js = [
        '<span class="pn">{</span>',
        '  <span class="k">"id"</span><span class="pn">:</span> <span class="n">1042</span><span class="pn">,</span>',
        '  <span class="k">"email"</span><span class="pn">:</span> <span class="s">"ada@example.test"</span><span class="pn">,</span>',
        '  <span class="k">"name"</span><span class="pn">:</span> <span class="s">"Ada Example"</span><span class="pn">,</span>',
        '  <span class="k">"created_at"</span><span class="pn">:</span> <span class="s">"2025-03-14T09:12:00Z"</span><span class="pn">,</span>',
        '  <span class="k">"roles"</span><span class="pn">:</span> <span class="pn">[</span><span class="s">"buyer"</span><span class="pn">],</span>',
        '  <span class="k">"loyalty_points"</span><span class="pn">:</span> <span class="n">320</span><span class="pn">,</span>',
        '  <span class="k">"address"</span><span class="pn">:</span> <span class="pn">{</span>',
        '    <span class="k">"city"</span><span class="pn">:</span> <span class="s">"Leeds"</span><span class="pn">,</span>',
        '    <span class="k">"postcode"</span><span class="pn">:</span> <span class="s">"LS1 4AP"</span>',
        '  <span class="pn">},</span>',
        f'  <span class="k">"session_token"</span><span class="pn">:</span> {red(href=link("S03e-request-reveal", t))}<span class="pn">,</span>',
        '  <span class="k">"preferences"</span><span class="pn">:</span> <span class="l">null</span>',
        '<span class="pn">}</span>',
    ]
    return (sample_bar(t, 'response') +
            f'<div class="code"><div class="ln">{chr(10).join(str(i) for i in range(1, len(js) + 1))}</div><div class="src">{chr(10).join(js)}</div></div>'
            f'<div style="margin-top: 8px; display: flex; gap: 12px; align-items: center"><a class="btn btn-ghost btn-sm" href="{link("S03g-response-text", t)}">See 404 · text/html</a>'
            '<span class="muted" style="font-size: 12px">4 response kinds: 200 json, 304 empty, 404 text/html, 500 text/html</span></div>')


def srow(levels, name, typ, k, n, ind='obs', note='', last=False):
    br = ''
    for lv in levels:
        br += f'<span class="tb-l {lv}"></span>'
    unc = ind == 'unc'
    nm = f'<span class="g-unc">{name}</span>' if unc else name
    return (f'<div class="trow" style="border-bottom: 1px solid var(--rule); display: grid; grid-template-columns: 268px 230px 150px 1fr"><span style="display: flex; align-items: center">{br}<span style="margin-left: 8px">{nm}</span></span>'
            f'<span>{typ}</span><span>{presence(k, n, "", unc) if n else ""}</span><span class="muted" style="font-family: var(--font-ui)">{note}</span></div>')


U = '<span class="g-unc">'


def tab_schema(t, failed=False):
    if failed:
        return ('<div style="display: flex; gap: 8px; align-items: center; margin-bottom: 12px"><span class="cap">Schema for</span>'
                '<span class="field select data" style="width: 230px; height: 26px"><span class="sq c5"></span>500 · text/html · 2</span></div>'
                '<div class="empty reg" style="border: 1px solid var(--rule); padding: 24px; max-width: 640px">' + regmarks() +
                '<h2 class="h-title">No schema inferred</h2><p class="muted" style="margin: 0">Both observed 500 responses are <span class="data">text/html</span> '
                '(<span class="fn">№ 3301</span>, <span class="fn">№ 5877</span>). A schema is only inferred from JSON samples.</p>'
                f'<a class="btn btn-sm" href="{link("S03g-response-text", t)}">See the bodies</a></div>')
    I, V, E = 'inf', 'v', 'e'
    rows = (
        '<div class="trow" style="border-bottom: 1px solid var(--rule); display: grid; grid-template-columns: 268px 230px 150px 1fr"><span class="cap" style="color: var(--ink)">response 200</span>'
        '<span><span class="g-unc">object</span></span><span>' + presence(100, 100) + '</span><span class="muted" style="font-family: var(--font-ui)">root</span></div>'
        + srow(['e'], 'id', U + 'integer</span>', 100, 100, note=U + 'required</span>')
        + srow(['e'], 'email', U + 'string</span>', 100, 100, note=U + 'required</span>')
        + srow(['e'], 'name', U + 'string</span>', 97, 100)
        + srow(['e'], 'created_at', U + 'string</span>', 100, 100, note=U + 'required</span>')
        + srow(['e'], 'roles', U + 'array</span>', 100, 100, note=U + 'required</span>')
        + srow(['v', 'e inf last'], '[items]', U + 'string</span>', 0, 0, note='from 118 elements')
        + srow(['e'], 'loyalty_points', U + 'integer</span>', 100, 100, note=U + 'required</span>')
        + srow(['e'], 'address', U + 'object</span>', 64, 100)
        + srow(['v', 'e'], 'city', U + 'string</span>', 64, 64, note=U + 'required</span> in address')
        + srow(['v', 'e unc last'], 'postcode', U + 'string | integer</span> <span class="chip unc" style="height: 18px">oneOf</span>', 64, 64, 'unc', 'conflicting types: string 61, integer 3')
        + srow(['e'], 'session_token', U + 'string</span> ' + red(), 100, 100, note=U + 'required</span> · type only')
        + srow(['e'], 'preferences', U + 'null</span>', 9, 100)
        + srow(['e unc last'], 'beta_flag', '<span class="g-unc">boolean</span>', 1, 100, 'unc', 'seen once')
    )
    return ('<div style="display: flex; gap: 8px; align-items: center; margin-bottom: 10px"><span class="cap">Schema for</span>'
            '<span class="field select data" style="width: 150px; height: 26px"><span class="sq c2"></span>200 · 4,871</span>'
            '<span class="field select data" style="width: 210px; height: 26px">application/json</span><span style="flex: 1"></span>'
            '<span class="seg" role="group" aria-label="Schema view"><span class="on">Tree</span><span>JSON Schema</span></span></div>'
            '<div class="banner edge-unc" style="margin-bottom: 8px"><span class="glyph">' + line('unc', 14) + '</span>'
            '<span><b>Uncertain: sampled 100 of 4,871 bodies.</b> The sample limit was reached, so every type and &quot;required&quot; here is Uncertain (dotted); keys stay observed (solid connectors). '
            'Samples are spread across the capture, not the first 100.</span></div>' + rows)


def tab_evidence(t):
    strata = [('6398', '14:07:51.902', 200, '131 ms', '/users/77?include=orders'), ('6391', '14:07:49.114', 304, '18 ms', '/users/2210'),
              ('6377', '14:07:40.560', 200, '154 ms', '/users/2210?fields=name,email'), ('5877', '13:58:02.033', 500, '2,104 ms', '/users/9001'),
              ('5121', '13:41:17.410', 200, '612 ms', '/users/1042'), ('2290', '12:20:44.871', 404, '41 ms', '/users/31337'),
              ('0391', '11:02:10.007', 200, '128 ms', '/users/1042?debug=1'), ('0019', '10:58:31.650', 200, '139 ms', '/users/1042?include=profile'),
              ('0017', '10:58:30.118', 200, '147 ms', '/users/1042?include=orders')]
    rows = ''
    for i, (fn, tm, st, d, url) in enumerate(strata):
        bg = 'var(--surface)' if i % 2 == 0 else 'var(--sunken)'
        rows += (f'<div style="display: grid; grid-template-columns: 74px 110px 54px 74px 1fr; gap: 10px; align-items: center; height: 28px; padding: 0 10px; background: {bg}; border-top: 1px solid var(--rule)">'
                 f'<span class="fn">№ {fn}</span><span class="data muted">{tm}</span><span class="data t{str(st)[0]}"><span class="sq c{str(st)[0]}"></span> {st}</span>'
                 f'<span class="data" style="text-align: right">{d}</span><span class="data" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{url}</span></div>')
    rows += ('<div class="muted" style="padding: 6px 10px; border-top: 1px solid var(--ink); font-size: 12px; display: flex; justify-content: space-between">'
             '<span>Oldest at the bottom, newest on top. Rows 1–9 of 5,000; the list is virtual and scrolls through all of them.</span>'
             '<span style="display: inline-flex; gap: 6px; align-items: center"><span>Jump to</span><span class="field data" style="height: 22px; width: 92px">№ </span></span></div>')
    diags = [('5121', 'Body 12.4 MB is over the 10 MB limit; not parsed, not displayed.'), ('2210', 'Response body not captured in the HAR (content.text missing).'),
             ('0391', 'Query parameter debug seen once; its type is Uncertain.')]
    dl = ''.join(f'<div style="display: grid; grid-template-columns: 70px 1fr; gap: 8px; padding: 6px 0; border-bottom: 1px solid var(--rule)"><span class="fn">№ {fn}</span><span>{tx}</span></div>' for fn, tx in diags)
    paths = ''.join(f'<div class="data" style="padding: 3px 0">/users/{v}</div>' for v in ('1042', '2210', '77', '31337', '9001'))
    return ('<div style="display: grid; grid-template-columns: 1fr 300px; gap: 24px">'
            '<div><div style="padding-bottom: 6px"><span class="cap">Captured requests in time order · origin</span> <span class="data">https://api.example.test</span></div>'
            f'<div style="border: 1px solid var(--ink)">{rows}</div></div>'
            f'<div><div class="cap" style="padding-bottom: 6px">Original paths · 4,212</div>{paths}<div class="muted" style="font-size: 12px; padding: 2px 0 12px">+4,207 more</div>'
            f'<div class="cap" style="padding-bottom: 4px">Diagnostics for this endpoint · 3</div>{dl}</div></div>')


# ---------------------------------------------------------------- screens
def screen_empty(t, key, error=None, dragover=False):
    err = ''
    if error == 'invalid':
        err = ('<div class="banner error" role="alert" style="max-width: 640px"><span class="glyph">×</span><div><b>This file is not a HAR document.</b> '
               '<span class="data">orders-export.json</span> is valid JSON and has a <span class="data">log</span> object, but no <span class="data">log.entries</span> array.<br>'
               'Re-export the capture from your browser\'s Network panel with "Save all as HAR", then import it again.</div></div>')
    if error == 'large':
        err = ('<div class="banner error" role="alert" style="max-width: 640px"><span class="glyph">×</span><div><b>File refused: 612 MB is over the 500 MB limit.</b> '
               '<span class="data">checkout-full.har</span> was not opened, so nothing was read from it.<br>Record a shorter session, or filter the Network panel before saving.</div></div>')
    drop = (f'<a href="{link("S02-import", t)}" class="reg{" dragover" if dragover else ""}" style="display: flex; flex-direction: column; gap: 12px; align-items: flex-start; justify-content: center; '
            'height: 250px; padding: 32px; border: 1px solid var(--ink); background: var(--surface); text-decoration: none">' + regmarks() +
            ('<span class="display" style="font-size: 22px">Release to import checkout-session.har</span>' if dragover else '<span class="display" style="font-size: 22px">Drop a .har file here</span>') +
            '<span class="muted">One capture at a time. Up to 500 MB; files over 100 MB ask before they are read.</span>'
            '<span style="display: flex; gap: 8px"><span class="btn btn-primary">Choose file… <span class="kbd">Ctrl O</span></span></span></a>')
    demo = ('<figure style="margin: 0; display: flex; flex-direction: column; gap: 10px">'
            '<div class="reg" style="aspect-ratio: 16 / 10; border: 1px solid var(--ink); background: var(--sunken); position: relative; display: grid; place-items: center">' + regmarks() +
            '<div style="position: absolute; inset: 16px 16px 52px; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px">'
            '<div class="demo-step"><span class="data dim">1</span><span class="kbd" style="font-size: 14px; padding: 6px 10px; align-self: center; margin-top: 18px">F12</span><span class="demo-cap">open DevTools</span></div>'
            '<div class="demo-step"><span class="data dim">2</span><span style="display: flex; flex-direction: column; gap: 4px; margin-top: 10px">'
            + ''.join(f'<span style="height: 6px; width: {w}%; background: var(--ink-2)"></span>' for w in (90, 70, 84, 60, 76)) +
            '</span><span class="demo-cap">reload; requests appear</span></div>'
            '<div class="demo-step"><span class="data dim">3</span><span style="margin-top: 14px; border: 1px solid var(--ink); background: var(--surface); padding: 4px 6px; font-size: 11px">Save all as HAR</span><span class="demo-cap">save the log</span></div></div>'
            '<span class="muted" style="position: absolute; left: 16px; bottom: 16px; font-size: 11px">Schematic loop, 12 s · drawn in the app\'s own style, not a screenshot</span>'
            '<span class="btn btn-sm btn-icon" style="position: absolute; right: 10px; bottom: 10px" role="button" aria-label="Pause demo">' + ico('pause') + '</span></div>'
            '<figcaption style="display: flex; flex-direction: column; gap: 4px">'
            '<b style="font-weight: 600">Save a HAR from your browser</b>'
            '<span class="muted"><span class="data">1</span> Open DevTools (F12) and the Network panel.</span>'
            '<span class="muted"><span class="data">2</span> Reload the page and use the site as usual.</span>'
            '<span class="muted"><span class="data">3</span> Choose "Save all as HAR" in the Network panel.</span></figcaption></figure>')
    body = (titlebar(t, key, capture=False, export_on=False) +
            '<main style="flex: 1; display: grid; grid-template-columns: 1.15fr 1fr; gap: 48px; padding: 56px 64px; align-content: start">'
            '<div style="display: flex; flex-direction: column; gap: 18px">'
            '<h1 class="display" style="margin: 0; font-size: 30px">Reconstruct an API from captured traffic</h1>'
            '<p class="muted" style="margin: 0; max-width: 520px">A HAR file is the network log your browser saves. The app reads it, groups the requests into endpoints, '
            'and marks what it observed apart from what it inferred.</p>' + err + drop +
            '<p style="margin: 0; display: flex; gap: 8px; align-items: center">' + ico('lock') + '<b style="font-weight: 600">Nothing leaves this computer.</b>'
            '<span class="muted">No network, no account, no telemetry.</span></p></div>' + demo + '</main>')
    return body


def screen_import(t, key, failed=False):
    phases = [('done', 'Reading', '64.2 MB read', 'in 0.8 s', 100), ('done', 'Parsing', '6,431 entries', 'in 1.9 s', 100),
              ('run', 'Normalizing', '1,240 of 3,400 distinct URLs', '36 %', 36), ('wait', 'Analysing', 'parameters, bodies, schemas', 'waiting', 0)]
    rows = ''
    for st, name, detail, right, pct in phases:
        mark = {'done': ico('check'), 'run': '<span class="pole-mini" style="color: var(--accent)"></span>', 'wait': '<span class="dim">–</span>'}[st]
        bar = f'<span class="pole" style="height: 8px"><b style="width: {pct}%"></b></span>' if st == 'run' else (
            '<span class="pole" style="height: 8px"><b class="done" style="width: 100%"></b></span>' if st == 'done' else '<span class="pole" style="height: 8px; border-color: var(--rule)"></span>')
        color = '' if st != 'wait' else ' muted'
        rows += (f'<div style="display: grid; grid-template-columns: 22px 120px 1fr 90px; gap: 12px; align-items: center; padding: 12px 0; border-bottom: 1px solid var(--rule)" class="{color}">'
                 f'<span>{mark}</span><b style="font-weight: 600">{name}</b><span style="display: flex; flex-direction: column; gap: 6px"><span class="data">{detail}</span>{bar}</span>'
                 f'<span class="data" style="text-align: right">{right}</span></div>')
    return (titlebar(t, key, capture=True, export_on=False) +
            f'<a href="{link("S01-empty" if failed else "S03-none", t)}" style="flex: 1; display: grid; grid-template-columns: 1fr 340px; gap: 48px; padding: 48px 64px; text-decoration: none; align-content: start">'
            '<div><div class="cap">Importing</div><h1 class="display" style="margin: 4px 0 18px; font-size: 26px">checkout-session.har</h1>'
            f'<div role="progressbar" aria-valuenow="36" aria-valuemin="0" aria-valuemax="100" aria-label="Normalizing">{rows}</div>'
            + ('<div class="banner error" role="alert" style="margin-top: 18px"><span class="glyph">×</span><div><b>Import stopped while normalizing.</b> The analysis worker ran out of memory at '
               'URL 1,240 of 3,400. Nothing was kept and the app is still responsive. Close other large captures or record a shorter session, then import again.</div></div>'
               '<div style="display: flex; gap: 8px; margin-top: 12px"><span class="btn btn-primary">Choose another file</span><span class="btn">Show diagnostics</span></div></div>'
               if failed else '<div style="display: flex; gap: 8px; margin-top: 18px"><span class="btn">Cancel import</span></div></div>') +
            '<aside class="reg" style="border: 1px solid var(--rule); background: var(--surface); padding: 16px; align-self: start">' + regmarks() +
            '<div class="cap">Diagnostics so far</div><div class="data" style="font-size: 28px; margin: 4px 0 10px">9</div>'
            '<div style="display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; font-size: 12.5px">'
            '<span>Entries skipped: no response</span><span class="data">4</span><span>Bodies not JSON</span><span class="data">3</span>'
            '<span>Bodies over 10 MB</span><span class="data">1</span><span>Unsupported: WebSocket</span><span class="data">1</span></div>'
            '<p class="muted" style="font-size: 12px; margin: 12px 0 0">Counts update as entries are read. Each one names its find number in the Diagnostics panel.</p></aside></a>')


def screen_none(t, key, query='', variant=None):
    if variant == 'nomatch':
        sb = sidebar(t, sel=-1, query=query, focus=True, rows=[], empty=(
            '<div class="empty" style="padding: 20px 16px"><b style="font-weight: 600">No endpoint matches “invoice”</b>'
            '<span class="muted" style="font-size: 12.5px">Search looks at methods and paths, including original paths.</span>'
            '<span class="btn btn-sm">Clear search <span class="kbd">Esc</span></span></div>'))
    elif variant == 'noendpoints':
        sb = sidebar(t, sel=-1, rows=[], empty='<div class="muted" style="padding: 20px 16px">No endpoints.</div>')
    elif variant == 'origins':
        other = [('GET', '/v2/catalog', '44', [44, 0, 0, 0], 'obs'), ('GET', '/v2/catalog/{id}', '19', [19, 0, 0, 0], 'inf')]
        grp = lambda o, n: f'<div class="origin-head"><span class="data">{o}</span><span class="muted">{n}</span></div>'
        sb = sidebar(t, sel=-1, rows=[], empty=grp('api.example.test', '12 endpoints') + sidebar(t, sel=-1).split('<div style="display: flex; flex-direction: column">', 1)[1].split('</div><div style="margin-top: auto', 1)[0]
                     + grp('search.example.test', '2 endpoints') + sidebar(t, sel=-1, rows=other).split('<div style="display: flex; flex-direction: column">', 1)[1].split('</div><div style="margin-top: auto', 1)[0])
        sb = sb.replace('<span class="field select data" style="flex: 1; height: 24px">api.example.test</span>', '<span class="field select data" style="flex: 1; height: 24px">All origins · 2</span>')
        sb = sb.replace('<span class="cap">0 endpoints</span>', '<span class="cap">14 endpoints · 2 origins</span>')
    else:
        sb = sidebar(t, sel=-1)
    if variant == 'noendpoints':
        detail = ('<div style="padding: 48px"><div class="empty"><h1 class="display" style="margin: 0; font-size: 24px">No endpoints discovered</h1>'
                  '<p class="muted" style="margin: 0"><span class="data">empty-session.har</span> was read, but none of its 3 entries could be used.</p>'
                  '<div style="width: 440px; border-top: 1px solid var(--ink)">'
                  + ''.join(f'<div style="display: grid; grid-template-columns: 70px 1fr; padding: 6px 0; border-bottom: 1px solid var(--rule)"><span class="fn">№ {fn}</span><span>{r}</span></div>'
                            for fn, r in (('0001', 'Skipped: request URL is not http or https (chrome-extension:)'), ('0002', 'Skipped: no response (status 0)'), ('0003', 'Skipped: request has no URL')))
                  + f'</div><a class="btn btn-primary" href="{link("S01-empty", t)}">Import another file</a></div></div>')
    else:
        unsupported = ''
        if variant == 'unsupported':
            unsupported = ('<div class="banner warn" style="margin-bottom: 18px"><span class="glyph">!</span><div><b>2 requests use traffic this version does not analyse.</b> '
                           '1 WebSocket upgrade (<span class="fn">№ 4410</span>) and 1 GraphQL request (<span class="fn">№ 5102</span>). They stay in the capture, are listed in Diagnostics and are not exported.</div></div>')
        detail = ('<div style="padding: 40px 48px">' + unsupported +
                  '<div class="empty"><h1 class="display" style="margin: 0; font-size: 24px">Choose an endpoint</h1>'
                  '<p class="muted" style="margin: 0">Pick one from the list, or press <span class="kbd">↓</span> to move into it. Its parameters, bodies, schema and evidence open here.</p></div>'
                  '<p class="context-line"><span class="data">12</span> endpoints on <span class="data">api.example.test</span> · <span class="data">6,242</span> API requests of <span class="data">6,431</span> entries · '
                  '2 origins (static.example.test holds assets only) · <span class="data">183</span> hidden · <a href="#" class="data">14</a> diagnostics</p>'
                  + capture_section(t) + '</div>')
    return explorer(t, key, None, '', sidebar_html=sb, detail=detail)


def capture_section(t):
    rows = ''
    for m, p, n, c, ind in EPS:
        v = int(n.replace(',', ''))
        w = max(2, round(math.log10(v + 1) / math.log10(5001) * 100))
        href = link('S03a-overview', t) if (m, p) == ('GET', '/users/{id}') else '#'
        rows += (f'<a class="stratum" href="{href}"><span class="m m-{m.lower()}">{m}</span><span class="data" style="overflow: hidden; text-overflow: ellipsis; white-space: nowrap">{path_html(p)}</span>'
                 f'<span class="band"><i style="width: {w}%"></i></span><span class="data" style="text-align: right">{n}</span></a>')
    return ('<div style="margin-top: 28px; max-width: 760px"><div style="display: flex; justify-content: space-between; align-items: baseline">'
            '<span class="cap">Section of the capture</span><span class="muted" style="font-size: 12px">one layer per endpoint · length = requests, log scale</span></div>'
            f'<div style="border-top: 1px solid var(--ink); margin-top: 6px">{rows}</div></div>')


def screen_tab(t, key, tab, content, compact=False, side_w=None):
    return explorer(t, key, tab, content, compact=compact, side_w=side_w)


def screen_diagnostics(t, key):
    diags = [('warn', 'Body over limit', '5121', 'GET /users/{id}', 'Response body 12.4 MB is over the 10 MB limit; not parsed.'),
             ('info', 'Not captured', '2210', 'GET /users/{id}', 'Response body not captured in the HAR (content.text missing).'),
             ('warn', 'Unsupported', '4410', 'GET /live', 'WebSocket upgrade (status 101); reported, not analysed.'),
             ('warn', 'Unsupported', '5102', 'POST /graphql', 'GraphQL request; reported, not analysed.'),
             ('info', 'No response', '0003', 'GET /cart', 'Status 0: the browser recorded no response; kept, not analysed.'),
             ('info', 'Not JSON', '0144', 'POST /orders', 'Declared application/json, body is not valid JSON at line 1, column 18.')]
    rows = ''.join(f'<tr><td><span class="chip">{"<b class=t4>!</b> " if k == "warn" else ""}{lvl}</span></td><td><span class="fn">№ {fn}</span></td><td class="data">{ep.replace("{id}", "<span class=g-inf>{id}</span>")}</td><td>{tx}</td></tr>'
                   for k, lvl, fn, ep, tx in diags)
    panel = ('<section aria-label="Diagnostics" style="height: 250px; border-top: 1px solid var(--ink); background: var(--surface); display: flex; flex-direction: column">'
             '<div style="display: flex; align-items: center; gap: 12px; padding: 6px 12px; border-bottom: 1px solid var(--rule)"><b style="font-weight: 600">Diagnostics</b><span class="data muted">14</span>'
             '<span class="seg"><span class="on">All 14</span><span>No response 4</span><span>Limits 2</span><span>Not JSON 3</span><span>Not captured 3</span><span>Unsupported 2</span></span><span style="flex: 1"></span>'
             '<span class="btn btn-ghost btn-sm btn-icon" role="button" aria-label="Close diagnostics">' + ico('x') + '</span></div>'
             f'<div style="overflow: hidden; padding: 0 12px"><table class="tbl" style="table-layout: fixed"><colgroup><col style="width: 150px"><col style="width: 90px"><col style="width: 200px"><col></colgroup><thead><tr><th>Kind</th><th>Entry</th><th>Endpoint</th><th>What happened</th></tr></thead><tbody>{rows}</tbody></table></div></section>')
    body = explorer(t, key, 'overview', tab_overview(), keystrip_on=False)
    return body + panel + keystrip()


def overlay_export(t, success=False, state=None):
    if state in ('writing', 'failed'):
        files = [('checkout-session.openapi.json', 'written · 212 KB', 'done'), ('checkout-session.openapi.yaml', 'writing…' if state == 'writing' else 'not written', 'run' if state == 'writing' else 'fail'),
                 ('checkout-session.md', 'waiting' if state == 'writing' else 'not written', 'wait')]
        mark = {'done': ico('check'), 'run': '<span class="pole-mini"></span>', 'fail': '<b class="t5">×</b>', 'wait': '<span class="muted">–</span>'}
        fl = ''.join(f'<div style="display: grid; grid-template-columns: 22px 1fr auto; gap: 8px; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--rule)">{mark[k]}<span class="data">{n}</span><span class="muted" style="font-size: 12px">{s}</span></div>' for n, s, k in files)
        if state == 'writing':
            inner = ('<header><h2 class="h-title">Writing 3 files</h2><span class="muted">1 of 3 done</span></header>'
                     f'<div style="padding: 14px 20px">{fl}</div><footer><span class="btn">Cancel</span><span class="btn btn-primary is-disabled" aria-busy="true"><span class="pole-mini"></span><span class="lbl">Writing…</span></span></footer>')
        else:
            inner = ('<header><h2 class="h-title">Export stopped</h2><span class="muted">1 of 3 files written</span></header>'
                     f'<div style="padding: 14px 20px; display: flex; flex-direction: column; gap: 10px">{fl}'
                     '<div class="banner error" role="alert"><span class="glyph">×</span><span><b>Could not write checkout-session.openapi.yaml:</b> access to the folder was denied. '
                     'Nothing was overwritten; the JSON file stays.</span></div></div>'
                     '<footer><span class="btn">Close</span><span class="btn">Choose folder…</span><span class="btn btn-primary">Retry 2 files</span></footer>')
        return (f'<div class="scrim"></div><div role="dialog" aria-modal="true" aria-label="Export" class="dialog reg" style="position: absolute; left: 50%; top: 64px; transform: translateX(-50%); width: 560px">'
                + regmarks() + inner + '</div>')
    if success:
        files = [('checkout-session.openapi.json', '212 KB'), ('checkout-session.openapi.yaml', '168 KB'), ('checkout-session.md', '96 KB')]
        fl = ''.join(f'<div style="display: grid; grid-template-columns: 18px 1fr auto; gap: 8px; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--rule)">{ico("file")}<span class="data">{n}</span><span class="data muted">{s}</span></div>' for n, s in files)
        inner = ('<header><h2 class="h-title">3 files written</h2><span class="muted">C:\\Users\\you\\Documents\\Exports\\checkout-session</span></header>'
                 f'<div style="padding: 14px 20px; display: flex; flex-direction: column; gap: 10px">{fl}'
                 '<p class="muted" style="margin: 0; font-size: 12.5px">Observed values were not included. 6 kinds of secret were written as <span class="data">[REDACTED]</span>. '
                 '"Include observed values" is off again.</p></div>'
                 f'<footer><span class="btn">{ico("folder")} Open folder</span><a class="btn btn-primary" href="{link("S03a-overview", t)}">Done</a></footer>')
        w = 560
    else:
        inner = ('<header><h2 class="h-title">Export</h2><span class="muted">OpenAPI 3.1 and Markdown; every claim keeps its evidence label</span></header>'
                 '<div style="padding: 14px 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 18px 28px">'
                 '<fieldset style="border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px"><legend class="cap" style="padding-bottom: 6px">Origins</legend>'
                 '<label class="chk on"><i></i><span><span class="data">api.example.test</span> <span class="muted">12 endpoints · 6,242 requests</span></span></label>'
                 '<label class="chk"><i></i><span><span class="data">static.example.test</span> <span class="muted">static assets only · 171</span></span></label></fieldset>'
                 '<fieldset style="border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px"><legend class="cap" style="padding-bottom: 6px">Formats</legend>'
                 '<label class="chk on is-focus"><i></i>OpenAPI 3.1 · JSON</label><label class="chk on"><i></i>OpenAPI 3.1 · YAML</label><label class="chk on"><i></i>Markdown</label></fieldset>'
                 '<div style="grid-column: 1 / -1; display: flex; flex-direction: column; gap: 8px; border-top: 1px solid var(--rule); padding-top: 12px">'
                 '<label class="sw"><i></i><b style="font-weight: 600">Include observed values</b><span class="muted">off</span></label>'
                 '<div class="banner warn" style="margin-left: 38px"><span class="glyph">!</span><span>Adds example bodies and parameter values from your capture. They can contain names, emails and addresses. '
                 'Secrets stay <span class="data">[REDACTED]</span>. Turns itself off after this export.</span></div>'
                 '<label class="sw is-disabled"><i></i>Include original secret values <span style="font-size: 12px">needs observed values on</span></label></div>'
                 '<div style="grid-column: 1 / -1; border-top: 1px solid var(--rule); padding-top: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 16px">'
                 '<div><div class="cap" style="padding-bottom: 4px">Will be redacted</div><div style="font-size: 12.5px; display: flex; flex-direction: column; gap: 4px">'
                 '<span>Header values: <span class="data">Authorization, Cookie, Set-Cookie, X-Csrf-Token</span></span><span>Body property: <span class="data">session_token</span></span>'
                 '<span>Each is written as ' + red() + '</span></div></div>'
                 '<div><div class="cap" style="padding-bottom: 4px">Will be omitted</div><div style="font-size: 12.5px">171 static assets · 12 preflights · 2 unsupported (WebSocket, GraphQL) · 4 with no response</div></div></div>'
                 '<div style="grid-column: 1 / -1; border-top: 1px solid var(--rule); padding-top: 12px; display: flex; flex-direction: column; gap: 6px"><span class="cap">Destination</span>'
                 '<div style="display: flex; gap: 8px"><span class="field data" style="flex: 1">C:\\Users\\you\\Documents\\Exports\\checkout-session</span><span class="btn">Choose folder…</span></div>'
                 '<span class="muted" style="font-size: 12px">Writes checkout-session.openapi.json, .openapi.yaml and .md. Existing files are not overwritten without asking.</span></div></div>'
                 f'<footer><a class="btn" href="{link("S03a-overview", t)}">Cancel</a><a class="btn btn-primary" href="{link("S04b-export-done", t)}">Write 3 files <span class="kbd">Ctrl ↵</span></a></footer>')
        w = 720
    return (f'<div class="scrim"></div><div role="dialog" aria-modal="true" aria-label="Export" class="dialog reg" style="position: absolute; left: 50%; top: 64px; transform: translateX(-50%); width: {w}px">'
            + regmarks() + inner + '</div>')


def key_body(full=False):
    rows = [(line('obs', 40), 'Observed', 'Seen in the capture: methods, literal path segments, status codes, header names, original URLs.', '<span class="data g-obs">/users/</span>'),
            (line('inf', 40), 'Inferred', 'Worked out by the tool from two or more samples: path parameters, types, schemas, "in every sample".', '<span class="data g-inf">{id}</span>'),
            (hatch(40, 10), 'Withheld', 'A secret, hidden by default. Reveal one value with a press and hold; it never reaches an export by default.', red()),
            (line('unc', 40), 'Uncertain', 'One sample, conflicting types or a limit reached. Treat as a lead, not a fact.', '<span class="data g-unc">debug</span>')]
    if not full:
        return ''.join(f'<div style="display: grid; grid-template-columns: 44px 1fr; gap: 10px; align-items: center; padding: 4px 0">{g}<span><b style="font-weight: 600">{n}</b> <span class="muted">{d.split(":")[0].split(".")[0]}</span></span></div>' for g, n, d, e in rows) + (
            f'<div style="display: grid; grid-template-columns: 44px 1fr; gap: 10px; align-items: center; padding: 4px 0; border-top: 1px solid var(--rule); margin-top: 4px">{pie(3, 4)}<span>Present in <span class="data">k/n</span> samples</span></div>'
            '<div style="display: grid; grid-template-columns: 44px 1fr; gap: 10px; align-items: center; padding: 4px 0"><span class="data">№</span><span>Find number: the entry\'s place in the file</span></div>')
    out = ''.join(f'<div style="display: grid; grid-template-columns: 70px 140px 1fr 170px; gap: 18px; align-items: center; padding: 14px 0; border-bottom: 1px solid var(--rule)">{g}<b style="font-weight: 600; font-size: 15px">{n}</b><span class="muted">{d}</span><span>{e}</span></div>' for g, n, d, e in rows)
    return out


def overlay_key(t):
    return ('<div role="dialog" aria-label="Key" class="pop reg" style="position: absolute; top: 44px; right: 152px; width: 330px">' + regmarks() +
            '<div style="display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 6px"><span class="display" style="font-size: 18px">Key</span>'
            f'<a class="muted" href="{link("S05b-key-page", t)}" style="font-size: 12px">Full reference</a></div>' + key_body() + '</div>')


def screen_key_page(t, key):
    ev = ''.join(f'<tr><td>{line(s, 22)}</td><td><b style="font-weight: 600">{IND_TEXT[s]}</b></td><td class="muted">{d}</td></tr>' for s, d in (
        ('once', 'An observed fact seen in exactly one entry.'), ('obs', 'An observed fact seen in two or more entries.'),
        ('inf', 'An inference from two or more samples, no conflict, no limit reached.'), ('unc', 'An inference from one sample, from conflicting types, or with a limit reached.')))
    meth = ' '.join(f'<span class="m m-{m.lower()}" style="font-size: 13px; margin-right: 14px">{m}</span>' for m in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'))
    st = ' '.join(f'<span class="chip"><span class="sq c{i}"></span>{i}xx</span>' for i in (2, 3, 4, 5))
    tc = ' '.join(f'<span class="chip inf">{c}</span>' for c in ('api', 'static asset', 'preflight', 'unsupported', 'no response', 'other'))
    return (titlebar(t, key, key_open=True) +
            '<main style="flex: 1; overflow: hidden; padding: 28px 64px; display: grid; grid-template-columns: 1fr 360px; gap: 48px">'
            '<div><h1 class="display" style="margin: 0 0 4px; font-size: 30px">Key</h1><p class="muted" style="margin: 0 0 12px">One rule everywhere: the line says how the app knows.</p>'
            + key_body(full=True) +
            f'<h2 class="h-title" style="margin-top: 20px">Evidence levels</h2><table class="tbl" style="margin-top: 6px"><tbody>{ev}</tbody></table></div>'
            '<aside style="display: flex; flex-direction: column; gap: 18px">'
            f'<div><div class="cap">Presence</div><div style="display: flex; gap: 14px; align-items: center; margin-top: 6px">{pie(1, 4)}{pie(2, 4)}{pie(3, 4)}{pie(4, 4)}{pie(1, 100, True)}</div>'
            '<p class="muted" style="font-size: 12.5px; margin: 6px 0 0">Share of samples a property or parameter appeared in. A dotted ring means one sample.</p></div>'
            '<div><div class="cap">Find number</div><div style="margin-top: 6px"><span class="fn tag">№ 0142</span></div><p class="muted" style="font-size: 12.5px; margin: 6px 0 0">The entry\'s position in the HAR file, counted from 1. The same number appears in exports and diagnostics.</p></div>'
            f'<div><div class="cap">Methods</div><div style="margin-top: 6px">{meth}</div><p class="muted" style="font-size: 12.5px; margin: 6px 0 0">The method is always its word. Weight marks writes (POST, PUT, PATCH, DELETE bold; GET, HEAD, OPTIONS regular), slant marks partial or meta methods (PATCH, HEAD, OPTIONS), DELETE is letter-spaced; tint is never needed.</p></div>'
            f'<div><div class="cap">Status classes</div><div style="margin-top: 6px; display: flex; gap: 6px">{st}</div></div>'
            f'<div><div class="cap">Traffic class (inferred label)</div><div style="margin-top: 6px; display: flex; gap: 6px; flex-wrap: wrap">{tc}</div></div>'
            '</aside></main>')


def screen_titlebars(t, key):
    def frame(label, html):
        return f'<div style="display: flex; flex-direction: column; gap: 8px"><span class="cap">{label}</span><div style="border: 1px solid var(--ink)">{html}</div></div>'
    return ('<main style="padding: 32px; display: flex; flex-direction: column; gap: 28px">'
            '<h1 class="display" style="margin: 0; font-size: 24px">Title bar</h1>'
            + frame('Custom title bar · default', titlebar(t, key))
            + frame('Custom title bar · close hovered (Windows red #C42B1C)', titlebar(t, key, hover='close'))
            + frame('Custom title bar · no capture yet', titlebar(t, key, capture=False, export_on=False))
            + frame('Under the native Windows title bar (fallback, safe-to-cut 3)', titlebar(t, key, native=True))
            + '<p class="muted" style="margin: 0; max-width: 760px">Custom bar: 36 px, drag region is every empty pixel; window buttons are 46 × 36 with Windows glyphs and Snap layouts on maximize hover. '
            'Native: the app toolbar sits below the system bar and keeps the same order.</p></main>')


# ---------------------------------------------------------------- system sheets
def state_cols(cells, label_w=150):
    head = ''.join(f'<span class="cap">{c}</span>' for c in ('', 'default', 'hover', 'active', 'focus-visible', 'disabled', 'loading'))
    out = f'<div style="display: grid; grid-template-columns: {label_w}px repeat(6, minmax(0, 1fr)); gap: 14px 12px; align-items: center">{head}'
    for name, row in cells:
        out += f'<span style="font-weight: 600">{name}</span>' + ''.join(f'<span>{c}</span>' for c in row)
    return out + '</div>'


def sheet_tokens(t, key):
    colors = [('ground', '--ground'), ('surface', '--surface'), ('sunken', '--sunken'), ('ink', '--ink'), ('ink-2', '--ink-2'), ('ink-3 (disabled)', '--ink-3'),
              ('ink-border', '--ink-border'), ('rule', '--rule'), ('accent', '--accent'), ('accent-hover', '--accent-hover'), ('accent-wash', '--accent-wash'),
              ('2xx', '--s2'), ('3xx', '--s3'), ('4xx', '--s4'), ('5xx', '--s5'), ('warn-wash', '--warn-wash'), ('error-wash', '--error-wash'), ('info-wash', '--info-wash')]
    sw = ''.join(f'<div style="display: flex; flex-direction: column; gap: 4px"><span style="height: 40px; border: 1px solid var(--rule); background: var({v})"></span><span style="font-size: 12px">{n}</span><span class="data muted" style="font-size: 11px">{v}</span></div>' for n, v in colors)
    types = [('Display', 'display', 28, 'Source Serif 4 · 28/1.1 · 3 places only'), ('Display small', 'display', 20, 'Source Serif 4 · 20'), ('Title', '', 15, 'Plex Sans 600 · 15'),
             ('UI', '', 13, 'Plex Sans 400/500/600 · 13/1.4'), ('Data', 'data', 12, 'JetBrains Mono 400 · 12 · tabular'), ('Caption', 'cap', 11, 'Plex Sans 500 · 11 caps +6%')]
    ty = ''.join(f'<div style="display: grid; grid-template-columns: 140px 1fr 280px; gap: 12px; align-items: baseline; padding: 6px 0; border-bottom: 1px solid var(--rule)"><span class="muted">{n}</span>'
                 f'<span class="{c}" style="font-size: {s}px">{"№ 0142 · 0O 1lI {} / [ ]" if c == "data" else "Reconstruct the API"}</span><span class="data muted" style="font-size: 11px">{d}</span></div>' for n, c, s, d in types)
    sp = ''.join(f'<div style="display: flex; flex-direction: column; gap: 4px; align-items: flex-start"><span style="width: {v}px; height: 12px; background: var(--ink)"></span><span class="data muted" style="font-size: 11px">{v}</span></div>' for v in (2, 4, 6, 8, 12, 16, 24, 32, 48))
    grammar = ''.join(f'<div style="display: grid; grid-template-columns: 120px 220px 1fr; gap: 12px; align-items: center; padding: 8px 0; border-bottom: 1px solid var(--rule)"><b style="font-weight: 600">{n}</b><span>{g}</span><span class="data muted" style="font-size: 11.5px">{d}</span></div>' for n, g, d in (
        ('Observed', line('obs', 200), 'solid 1 px ink (SVG glyphs 1 px on half-pixels); underline, border, connector'),
        ('Inferred', line('inf', 200), 'dash 4 on / 3 off, 1 px ink; never on controls or focus'),
        ('Withheld', hatch(200, 12), 'hatch 1 px ink every 4 px at 135°, inside a 1 px ink frame; never for disabled'),
        ('Uncertain', line('unc', 200), 'dot 1 on / 2 off, 1 px ink, butt caps (3 px period)')))
    motion = ''.join(f'<div style="display: grid; grid-template-columns: 160px 120px 1fr; gap: 12px; padding: 6px 0; border-bottom: 1px solid var(--rule)"><span>{a}</span><span class="data">{b}</span><span class="muted">{c}</span></div>' for a, b, c in (
        ('micro', '140 ms', 'hover, press, toggle; ease-out cubic-bezier(0.23, 1, 0.32, 1)'), ('short', '180 ms', 'tab underline, popover in; exit 120 ms'),
        ('signature', '560 ms', 'import phases, schema strata settling; ease-in-out (0.77, 0, 0.175, 1)'), ('hold', '600 ms', 'press-and-hold reveal; linear fill, 200 ms snap back'),
        ('reduced motion', '0 ms', 'no movement; opacity changes stay at 120 ms; progress shows numbers')))
    other = ('<div style="display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px">'
             '<div><div class="cap">Radius</div><div style="display: flex; gap: 12px; margin-top: 6px"><span class="b-obs" style="width: 48px; height: 28px; border-radius: 2px"></span><span class="b-obs" style="width: 48px; height: 28px"></span></div><div class="data muted" style="font-size: 11px; margin-top: 4px">2 px controls · 0 data</div></div>'
             '<div><div class="cap">Borders</div><div style="display: flex; gap: 12px; margin-top: 6px"><span style="width: 48px; height: 28px; border: 1px solid var(--ink)"></span><span class="is-focus-ring" style="width: 48px; height: 28px; border: 1px solid var(--ink)"></span></div><div class="data muted" style="font-size: 11px; margin-top: 4px">1 px hairline · 2 px focus, offset 2</div></div>'
             '<div><div class="cap">Elevation</div><div class="reg" style="margin-top: 6px; width: 120px; height: 28px; border: 1px solid var(--ink); background: var(--surface)">' + regmarks() + '</div><div class="data muted" style="font-size: 11px; margin-top: 4px">none: border + corner marks; scrim for dialogs</div></div>'
             '<div><div class="cap">Sizes</div><div class="data" style="font-size: 11.5px; margin-top: 6px">title bar 36 · row 30 (dense 26) · key strip 32 · sidebar 320 (280 at 1024)</div></div></div>')
    return ('<main style="padding: 28px 32px; display: flex; flex-direction: column; gap: 22px">'
            f'<h1 class="display" style="margin: 0; font-size: 26px">Tokens · {t}</h1>'
            f'<section><div class="cap" style="padding-bottom: 8px">Colour</div><div style="display: grid; grid-template-columns: repeat(9, minmax(0, 1fr)); gap: 12px">{sw}</div></section>'
            f'<section><div class="cap" style="padding-bottom: 4px">Line grammar</div>{grammar}</section>'
            f'<section><div class="cap" style="padding-bottom: 4px">Type</div>{ty}</section>'
            f'<section style="display: grid; grid-template-columns: 1fr 1fr; gap: 32px"><div><div class="cap" style="padding-bottom: 8px">Spacing</div><div style="display: flex; gap: 14px; align-items: flex-end">{sp}</div></div>{"<div>" + other + "</div>"}</section>'
            f'<section><div class="cap" style="padding-bottom: 4px">Motion</div>{motion}</section></main>')


def sheet_controls(t, key):
    S = ['', ' is-hover', ' is-active', ' is-focus', ' is-disabled', ' is-loading']

    def btns(cls, label, icon=False):
        row = []
        for i, s in enumerate(S):
            lab = ico('theme') if icon else label
            if i == 5:
                lab = ('<span class="pole-mini"></span>' if icon else f'<span class="pole-mini"></span><span class="lbl">{label}</span>')
            row.append(f'<span class="btn {cls}{s}"{" aria-busy=\"true\"" if i == 5 else ""}>{lab}</span>')
        return row
    seg = [f'<span class="seg{" is-disabled" if s == " is-disabled" else ""}"><span class="on">Tree</span><span class="{s.strip() if s in (" is-hover",) else ""}">JSON Schema</span></span>' for s in S[:5]] + ['<span class="muted">n/a</span>']
    seg[3] = '<span class="seg"><span class="on is-focus-ring">Tree</span><span>JSON Schema</span></span>'
    tabs_r = ['<span class="tab">Headers</span>', '<span class="tab is-hover">Headers</span>', '<span class="tab on">Headers</span>', '<span class="tab is-focus-ring">Headers</span>', '<span class="tab is-disabled">Headers</span>', '<span class="tab">Headers <span class="pole-mini"></span></span>']
    fld = [f'<span class="field{s}" style="width: 130px">{ico("search")}<span class="{"dim" if s == " is-disabled" else "muted"}">Filter</span></span>' for s in S[:5]] + [f'<span class="field" style="width: 130px">{ico("search")}<span class="data">users</span><span class="pole-mini" style="margin-left: auto"></span></span>']
    fld[2] = f'<span class="field is-focus" style="width: 130px">{ico("search")}<span class="data">use</span></span>'
    chk = ['<label class="chk"><i></i>Origin</label>', '<label class="chk is-hover"><i></i>Origin</label>', '<label class="chk on"><i></i>Origin</label>', '<label class="chk on is-focus"><i></i>Origin</label>', '<label class="chk is-disabled"><i></i>Origin</label>', '<label class="chk mixed"><i></i>Mixed</label>']
    sw = ['<label class="sw"><i></i>Off</label>', '<label class="sw is-hover"><i></i>Off</label>', '<label class="sw on"><i></i>On</label>', '<label class="sw is-focus"><i></i>Off</label>', '<label class="sw is-disabled"><i></i>Off</label>', '<label class="sw"><i></i><span class="pole-mini"></span></label>']
    cells = [('Primary', btns('btn-primary', 'Export')), ('Secondary', btns('', 'Import')), ('Ghost', btns('btn-ghost', 'Show')), ('Icon', btns('btn-icon', '', True)),
             ('Open (toggle)', ['<span class="btn is-open">Key</span>', '<span class="btn is-open">Key</span>', '<span class="btn is-open is-active">Key</span>', '<span class="btn is-open is-focus">Key</span>', '<span class="btn is-open is-disabled">Key</span>', '<span class="muted">n/a</span>']),
             ('Segmented', seg), ('Tab', tabs_r), ('Search field', fld), ('Checkbox', chk), ('Switch', sw)]
    return ('<main style="padding: 28px 32px; display: flex; flex-direction: column; gap: 18px">'
            f'<h1 class="display" style="margin: 0; font-size: 26px">Components · controls · {t}</h1>'
            '<p class="muted" style="margin: 0">Loading never hides the label: a small solid progress fill runs beside it. Disabled is lower contrast only, never hatched. '
            'Focus is always the solid 2 px accent ring, offset 2 px.</p>' + state_cols(cells) + '</main>')


def sheet_overlays(t, key):
    return ('<main style="padding: 28px 32px; display: grid; grid-template-columns: 1fr 1fr; gap: 26px 40px; align-content: start">'
            f'<h1 class="display" style="margin: 0; font-size: 26px; grid-column: 1 / -1">Components · overlays and feedback · {t}</h1>'
            '<section><div class="cap" style="padding-bottom: 8px">Tooltip · 400 ms delay, then instant for neighbours</div><span class="tip">Inferred from 4,212 original paths</span></section>'
            '<section><div class="cap" style="padding-bottom: 8px">Toast · bottom left, 4 s, pauses on hover</div><span class="toast">3 files written <span class="btn btn-sm">Open folder</span></span></section>'
            '<section><div class="cap" style="padding-bottom: 8px">Popover · 1 px ink frame, corner marks</div><div class="pop reg" style="width: 320px">' + regmarks() + key_body() + '</div></section>'
            '<section style="display: flex; flex-direction: column; gap: 8px"><div class="cap">Banners</div>'
            '<div class="banner"><span class="glyph">i</span><span>Grouping is an analysis: every original URL stays in Evidence.</span></div>'
            '<div class="banner warn"><span class="glyph">!</span><span><b>2 requests</b> use WebSocket or GraphQL; reported, not analysed.</span></div>'
            '<div class="banner error"><span class="glyph">×</span><span><b>File refused:</b> 612 MB is over the 500 MB limit.</span></div>'
            '<div class="banner edge-unc"><span class="glyph">' + line('unc', 14) + '</span><span><b>Uncertain:</b> sample limit reached (100 of 4,871).</span></div></section>'
            '<section style="grid-column: 1 / -1"><div class="cap" style="padding-bottom: 8px">Dialog · scrim, 1 px ink frame; enters 180 ms opacity + 4 px rise, exits 120 ms</div>'
            '<div style="position: relative; height: 210px; border: 1px solid var(--rule); background: var(--ground)"><div class="scrim"></div>'
            '<div class="dialog reg" style="position: absolute; left: 50%; top: 24px; transform: translateX(-50%); width: 460px">' + regmarks() +
            '<header><h2 class="h-title">Continue with a large file?</h2></header><div style="padding: 12px 20px" class="muted">checkout-long.har is 340 MB. Files over 100 MB can take minutes and several GB of memory. Nothing is sent anywhere.</div>'
            '<footer><span class="btn">Cancel</span><span class="btn btn-primary">Read the file</span></footer></div></div></section></main>')


def sheet_data(t, key):
    lrows = ''.join(f'<div style="display: grid; grid-template-columns: 120px 1fr; align-items: center"><span class="muted">{lbl}</span>'
                    f'<a class="lrow{cls}" href="#"><span class="m m-get">GET</span><span class="p">{path_html("/users/{id}")}</span><span class="n">5,000</span>{dist([4871, 96, 31, 2])}<span>{line("inf")}</span></a></div>'
                    for lbl, cls in (('default', ''), ('hover', ' is-hover'), ('selected', ' sel'), ('keyboard focus', ' is-kbd'), ('selected + focus', ' sel is-kbd')))
    trows = ('<table class="tbl"><thead><tr><th>State</th><th>Name</th><th>Type</th><th>Presence</th></tr></thead><tbody>'
             + ''.join(f'<tr class="{c}"><td class="muted">{l}</td><td class="data">include</td><td class="data"><span class="g-inf">string</span></td><td>{presence(3112, 5000)}</td></tr>'
                       for l, c in (('default', ''), ('hover', 'is-hover'), ('selected', 'sel'), ('keyboard focus', 'is-kbd'))) + '</tbody></table>')
    tree = (srow(['e'], 'address', '<span class="g-inf">object</span>', 64, 100, note='solid: key observed')
            + srow(['v', 'e inf'], '[items]', '<span class="g-inf">string</span>', 0, 0, note='dashed: inferred')
            + srow(['v', 'e unc last'], 'beta_flag', '<span class="g-unc">boolean</span>', 1, 100, 'unc', 'dotted: once'))
    chips_m = ' '.join(f'<span class="chip"><span class="m m-{m.lower()}">{m}</span></span>' for m in ('GET', 'POST', 'PUT', 'PATCH', 'DELETE'))
    chips_s = ' '.join(f'<span class="chip"><span class="sq c{i}"></span>{i}xx</span>' for i in (2, 3, 4, 5))
    chips_e = ' '.join(f'<span class="chip{c}">{line(s, 14)} {IND_TEXT[s]}</span>' for s, c in (('once', ''), ('obs', ''), ('inf', ' inf'), ('unc', ' unc')))
    chips_t = ' '.join(f'<span class="chip inf">{c}</span>' for c in ('api', 'static asset', 'preflight', 'unsupported', 'no response', 'other'))
    code = ('<div class="code" style="width: 100%"><div class="ln">1\n2\n3\n4</div><div class="src"><span class="pn">{</span>\n  <span class="k">"id"</span><span class="pn">:</span> <span class="n">1042</span><span class="pn">,</span>\n'
            f'  <span class="k">"session_token"</span><span class="pn">:</span> {red()}\n<span class="pn">}}</span></div></div>')
    reds = f'<span style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap">{red()} {red(cls="is-hover")} {red(cls="is-focus")} {red(cls="holding is-focus")} <span class="revealed">Bearer test-token-0017</span></span>'
    sbar = ('<span style="display: flex; gap: 12px; height: 80px"><span class="sbar"><i style="top: 10px; height: 30px"></i></span><span class="sbar is-hover"><i style="top: 30px; height: 30px"></i></span>'
            '<span class="rh"></span><span class="rh grip"></span><span class="rh is-hover"></span><span class="rh is-focus"></span></span>')
    return ('<main style="padding: 24px 32px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px 40px; align-content: start">'
            f'<h1 class="display" style="margin: 0; font-size: 26px; grid-column: 1 / -1">Components · data · {t}</h1>'
            f'<section><div class="cap" style="padding-bottom: 6px">Chips · method (weight, slant, tint)</div>{chips_m}</section>'
            f'<section><div class="cap" style="padding-bottom: 6px">Chips · status class</div>{chips_s}</section>'
            f'<section style="grid-column: 1 / -1"><div class="cap" style="padding-bottom: 6px">Chips · evidence level (border follows the grammar)</div>{chips_e}</section>'
            f'<section style="grid-column: 1 / -1"><div class="cap" style="padding-bottom: 6px">Chips · traffic class (an inferred label: dashed)</div>{chips_t}</section>'
            f'<section><div class="cap" style="padding-bottom: 6px">List row</div><div style="display: flex; flex-direction: column; gap: 4px">{lrows}</div></section>'
            f'<section><div class="cap" style="padding-bottom: 6px">Table row</div>{trows}</section>'
            f'<section style="grid-column: 1 / -1"><div class="cap" style="padding-bottom: 6px">Tree row</div>{tree}</section>'
            f'<section><div class="cap" style="padding-bottom: 6px">Code viewer</div>{code}</section>'
            '<section><div class="cap" style="padding-bottom: 6px">Progress · solid fill, determinate</div><span class="pole" style="width: 320px"><b style="width: 36%"></b></span>'
            '<div class="data muted" style="font-size: 11.5px; margin-top: 4px">1,240 of 3,400 · the fill moves only with real progress</div></section>'
            f'<section><div class="cap" style="padding-bottom: 6px">Presence pie and status distribution</div><span style="display: flex; gap: 16px; align-items: center">{presence(3112, 5000)}{presence(1, 5000, "seen once", True)}<span style="width: 160px; display: block">{dist([4871, 96, 31, 2], "dist lg")}</span></span></section>'
            f'<section><div class="cap" style="padding-bottom: 6px">Redaction bar · default, hover, focus, holding, revealed</div>{reds}</section>'
            '<section><div class="cap" style="padding-bottom: 6px">Find-number tag</div><span class="fn tag">№ 0142</span> <span class="fn">№ 0017–6398</span></section>'
            f'<section><div class="cap" style="padding-bottom: 6px">Scrollbar · resize handle (default, grip, hover, focus)</div>{sbar}</section>'
            '<section><div class="cap" style="padding-bottom: 6px">Empty-state block</div><div class="empty"><b style="font-weight: 600">Choose an endpoint</b><span class="muted">Pick one from the list, or press ↓.</span><span class="btn btn-sm">Import another file</span></div></section>'
            f'<section style="grid-column: 1 / -1"><div class="cap" style="padding-bottom: 6px">The Key · docked strip</div><div style="border: 1px solid var(--rule)">{keystrip()}</div></section></main>')


# ---------------------------------------------------------------- the board list
def boards():
    B = []
    for t in ('light', 'dark'):
        pg = 'flow-' + t
        B += [
            (Board('S01-empty', 'Screen 01 · Empty', theme=t, page=pg), lambda t, k: screen_empty(t, k)),
            (Board('S02-import', 'Screen 02 · Import in progress', theme=t, page=pg), lambda t, k: screen_import(t, k)),
            (Board('S02b-import-failed', 'Screen 02b · Import · stopped (error)', theme=t, page='states-' + t), lambda t, k: screen_import(t, k, failed=True)),
            (Board('S03-none', 'Screen 03 · Explorer · no endpoint selected', theme=t, page=pg), lambda t, k: screen_none(t, k)),
            (Board('S03a-overview', 'Screen 03a · Explorer · Overview', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'overview', tab_overview())),
            (Board('S03b-parameters', 'Screen 03b · Explorer · Parameters', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'parameters', tab_parameters())),
            (Board('S03c-headers', 'Screen 03c · Explorer · Headers', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'headers', tab_headers())),
            (Board('S03d-request', 'Screen 03d · Explorer · Request', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'request', tab_request(t))),
            (Board('S03e-request-reveal', 'Screen 03e · Request · press and hold to reveal', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'request', tab_request(t, 'holding'))),
            (Board('S03e2-request-revealed', 'Screen 03e2 · Request · value revealed', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'request', tab_request(t, 'revealed'))),
            (Board('S03f-response', 'Screen 03f · Explorer · Response (JSON)', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'response', tab_response(t))),
            (Board('S03g-response-text', 'Screen 03g · Response · non-JSON body notice', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'response', tab_response(t, True))),
            (Board('S03h-schema', 'Screen 03h · Explorer · Schema', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'schema', tab_schema(t))),
            (Board('S03i-evidence', 'Screen 03i · Explorer · Evidence', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'evidence', tab_evidence(t))),
            (Board('S04a-export', 'Screen 04a · Export dialog', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'overview', tab_overview()) + overlay_export(t)),
            (Board('S04b-export-done', 'Screen 04b · Export · files written', theme=t, page=pg), lambda t, k: screen_tab(t, k, 'overview', tab_overview()) + overlay_export(t, True)),
            (Board('S04c-export-writing', 'Screen 04c · Export · writing (loading)', theme=t, page='states-' + t), lambda t, k: screen_tab(t, k, 'overview', tab_overview()) + overlay_export(t, state='writing')),
            (Board('S04d-export-failed', 'Screen 04d · Export · write failed (error)', theme=t, page='states-' + t), lambda t, k: screen_tab(t, k, 'overview', tab_overview()) + overlay_export(t, state='failed')),
            (Board('S05a-key-popover', 'Screen 05a · Key · popover', theme=t, page=pg), lambda t, k: explorer(t, k, 'parameters', tab_parameters(), key_open=True, keystrip_on=False) + overlay_key(t)),
            (Board('S05b-key-page', 'Screen 05b · Key · reference page', theme=t, page=pg), lambda t, k: screen_key_page(t, k)),
            (Board('S01b-drop-over', 'State 01b · File dragged over the drop zone', theme=t, page='states-' + t), lambda t, k: screen_empty(t, k, dragover=True)),
            (Board('S06j-several-origins', 'State 06j · Several origins (all shown, grouped)', theme=t, page='states-' + t), lambda t, k: screen_none(t, k, variant='origins')),
            (Board('S06a-invalid-file', 'State 06a · Invalid file', theme=t, page='states-' + t), lambda t, k: screen_empty(t, k, 'invalid')),
            (Board('S06b-file-too-large', 'State 06b · File too large', theme=t, page='states-' + t), lambda t, k: screen_empty(t, k, 'large')),
            (Board('S06c-no-endpoints', 'State 06c · No endpoints discovered', theme=t, page='states-' + t), lambda t, k: screen_none(t, k, variant='noendpoints')),
            (Board('S06d-no-json-body', 'State 06d · No JSON body (non-JSON response)', theme=t, page='states-' + t), lambda t, k: screen_tab(t, k, 'response', tab_response(t, True))),
            (Board('S06e-schema-not-inferred', 'State 06e · Schema could not be inferred', theme=t, page='states-' + t), lambda t, k: screen_tab(t, k, 'schema', tab_schema(t, failed=True))),
            (Board('S06f-no-selection', 'State 06f · No endpoint selected', theme=t, page='states-' + t), lambda t, k: screen_none(t, k)),
            (Board('S06g-search-no-matches', 'State 06g · Search with no matches', theme=t, page='states-' + t), lambda t, k: screen_none(t, k, query='invoice', variant='nomatch')),
            (Board('S06h-unsupported-traffic', 'State 06h · Unsupported traffic noticed', theme=t, page='states-' + t), lambda t, k: screen_none(t, k, variant='unsupported')),
            (Board('S06i-diagnostics', 'State 06i · Diagnostics panel', theme=t, page='states-' + t), lambda t, k: screen_diagnostics(t, k)),
            (Board('S07-title-bars', 'Screen 07 · Title bar: custom and native', h=560, theme=t, page='system-' + t), lambda t, k: screen_titlebars(t, k)),
            (Board('T01-tokens', 'Tokens', h=1180, theme=t, page='system-' + t), lambda t, k: sheet_tokens(t, k)),
            (Board('C01-controls', 'Components · controls (all states)', h=700, theme=t, page='system-' + t), lambda t, k: sheet_controls(t, k)),
            (Board('C02-overlays', 'Components · overlays and feedback', h=780, theme=t, page='system-' + t), lambda t, k: sheet_overlays(t, k)),
            (Board('C03-data', 'Components · data', h=1180, theme=t, page='system-' + t), lambda t, k: sheet_data(t, k)),
            (Board('M01-min-parameters', 'Min window 1024x640 · Parameters', w=1024, h=640, theme=t, page='min-' + t), lambda t, k: screen_tab(t, k, 'parameters', tab_parameters(), compact=True, side_w=280)),
            (Board('M02-min-request', 'Min window 1024x640 · Request', w=1024, h=640, theme=t, page='min-' + t), lambda t, k: screen_tab(t, k, 'request', tab_request(t), compact=True, side_w=280)),
        ]
    return B


PAGES = [('flow-light', 'Flow · light'), ('flow-dark', 'Flow · dark'), ('states-light', 'States · light'), ('states-dark', 'States · dark'),
         ('system-light', 'System · light'), ('system-dark', 'System · dark'), ('min-light', 'Min window · light'), ('min-dark', 'Min window · dark')]


def main():
    canvas_root = sys.argv[1] if len(sys.argv) > 1 else None
    bl = boards()
    index = {'v': 3, 'createdOnFiles': {'v': 1, 'at': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')},
             'title': 'Stratum System', 'launch': {'view': 'canvas', 'page': 'flow-light'},
             'pages': [{'id': i, 'name': n} for i, n in PAGES], 'boards': {}, 'order': [], 'notes': {}, 'designSystems': []}
    pos = {}
    for b, fn in bl:
        x, y, rowh = pos.get(b.page, (0, 0, 0))
        if x + b.w > 4 * 1360:
            x, y, rowh = 0, y + rowh + 120, 0
        index['boards'][b.file] = {'x': x, 'y': y, 'w': b.w, 'h': b.h, 'title': b.title + (' · dark' if b.theme == 'dark' else ''), 'page': b.page}
        if b.page.startswith('flow'):
            index['boards'][b.file]['is_interactive'] = True
        index['order'].append(b.file)
        pos[b.page] = (x + b.w + 80, y, max(rowh, b.h))
        body = fn(b.theme, b.key)
        with open(os.path.join(HERE, b.file), 'w', encoding='utf-8', newline='\n') as f:
            f.write(document(b, body, canvas=False))
        if canvas_root:
            os.makedirs(os.path.join(canvas_root, 'project'), exist_ok=True)
            with open(os.path.join(canvas_root, 'project', b.file), 'w', encoding='utf-8', newline='\n') as f:
                f.write(document(b, body, canvas=True))
    index['notes']['flow'] = {'x': 0, 'y': -300, 'text': 'Stratum · clickable flow: Empty → Import → Explorer → GET /users/{id} → tabs → reveal → Export', 'kind': 'title1', 'maxW': 5400, 'page': 'flow-light'}
    index['notes']['flowd'] = dict(index['notes']['flow'], page='flow-dark')
    if canvas_root:
        shutil.copy(os.path.join(HERE, 'stratum.css'), os.path.join(canvas_root, 'project', 'stratum.css'))
        with open(os.path.join(canvas_root, 'project', 'canvas.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(index, f, ensure_ascii=False)
    with open(os.path.join(HERE, 'boards.json'), 'w', encoding='utf-8', newline='\n') as f:
        json.dump([{'file': b.file, 'title': b.title, 'w': b.w, 'h': b.h, 'theme': b.theme, 'page': b.page} for b, _ in bl], f, ensure_ascii=False, indent=1)
    print(f'{len(bl)} boards')


if __name__ == '__main__':
    main()
