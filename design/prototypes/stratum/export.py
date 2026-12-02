"""Export the Stratum prototype as one self-contained HTML file (CD1.5).

Every artboard becomes a section with an anchor; links between artboards become in-page links,
so the clickable flow works from a single file. The stylesheet is inlined. Fonts still load
from Google Fonts for study only; the app bundles its fonts (CLAUDE.md constraint 5).
Run after build.py and details.py: python export.py
"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', '..', 'handoff', 'stratum-prototype.html'))
FONTS = ('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600'
         '&amp;family=JetBrains+Mono:wght@400;500;700&amp;family=Source+Serif+4:opsz,wght@8..60,400;8..60,600&amp;display=swap')


def anchor(file):
    return file.replace('.dc.html', '').replace('.', '-')


def main():
    with open(os.path.join(HERE, 'boards.json'), encoding='utf-8') as f:
        boards = json.load(f)
    with open(os.path.join(HERE, 'details-boards.json'), encoding='utf-8') as f:
        boards += json.load(f)
    with open(os.path.join(HERE, 'stratum.css'), encoding='utf-8') as f:
        css = f.read()
    nav, sections = [], []
    for b in boards:
        with open(os.path.join(HERE, b['file']), encoding='utf-8') as f:
            src = f.read()
        title = re.search(r'<title>(.*?)</title>', src).group(1)
        helmet_style = ''.join(re.findall(r'<helmet>.*?(<style>.*?</style>).*?</helmet>', src, re.S)).replace('<style>body{margin:0}</style>', '')
        body = re.search(r'</helmet>\s*(.*)\s*</x-dc>', src, re.S).group(1)
        body = re.sub(r'href="([A-Za-z0-9.-]+)\.dc\.html"', lambda m: f'href="#{anchor(m.group(1) + ".dc.html")}"', body)
        a = anchor(b['file'])
        # scope each artboard's own rules to its section (CSS nesting), so generic names cannot leak
        body = re.sub(r'<style>(.*?)</style>', lambda m: f'<style>#{a}{{{m.group(1)}}}</style>', helmet_style + body, flags=re.S)
        nav.append(f'<li><a href="#{a}">{a}</a> <span>{title}</span></li>')
        sections.append(f'<section id="{a}" class="board"><h2>{a} · {title}</h2>{body}</section>')
    html = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>Stratum prototype</title>\n'
            f'<link href="{FONTS}" rel="stylesheet">\n<style>\n{css}\n'
            'body{margin:0;background:#8a8378;font:13px/1.4 "IBM Plex Sans",sans-serif}'
            '.idx{padding:24px 32px;background:#fff;color:#000}.idx ul{columns:3;padding:0;list-style:none}.idx li span{color:#555}'
            '.board{padding:32px}.board>h2{font:600 14px/1 "IBM Plex Sans",sans-serif;color:#fff;margin:0 0 12px}\n</style>\n</head>\n<body>\n'
            '<nav class="idx"><h1>Stratum prototype</h1><p>Static export of every artboard (synthetic data). '
            'Links between artboards jump within this file.</p><ul>' + ''.join(nav) + '</ul></nav>\n'
            + '\n'.join(sections) + '\n</body>\n</html>\n')
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)
    print(f'{len(boards)} artboards -> {OUT}')


if __name__ == '__main__':
    main()
