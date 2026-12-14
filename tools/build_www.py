#!/usr/bin/env python3
"""Assemble www/ for the Darkwater co-op web app / APK.

Sources
  ../darkwater-build/{data,art,engine,fx,dice3d,ui}.js, style.css
  ../../mini-apps/warhammer-quest-darkwater/assets/  (all art)
  src/{index.template.html,config.js,coop.js,coop.css}
  www/assets/vendor/mqtt.min.js (already downloaded, kept in repo)

Output
  www/index.html + the js/css files + assets/
"""
import pathlib, shutil, sys, re

HERE = pathlib.Path(__file__).resolve().parent
PROJ = HERE.parent                   # work/darkwater-apk
ROOT = PROJ.parent.parent            # workspace root
BUILD = ROOT / 'work' / 'darkwater-build'
ASSETS = ROOT / 'mini-apps' / 'warhammer-quest-darkwater' / 'assets'
SRC = PROJ / 'src'
WWW = PROJ / 'www'

JS = ['data.js', 'art.js', 'engine.js', 'fx.js', 'dice3d.js', 'ui.js']


def main():
    WWW.mkdir(exist_ok=True)
    (WWW / 'assets').mkdir(exist_ok=True)

    for name in JS + ['style.css']:
        shutil.copy2(BUILD / name, WWW / name)

    for name in ['config.js', 'coop.js', 'coop.css']:
        shutil.copy2(SRC / name, WWW / name)

    # assets: copy art (keep vendor/ and icons already in www)
    for f in ASSETS.rglob('*'):
        if f.is_dir():
            continue
        rel = f.relative_to(ASSETS)
        dst = WWW / 'assets' / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, dst)

    body = (BUILD / 'body.html').read_text(encoding='utf-8')
    tpl = (SRC / 'index.template.html').read_text(encoding='utf-8')
    if '<!-- DW_BODY -->' not in tpl:
        sys.exit('template placeholder missing')
    html = tpl.replace('<!-- DW_BODY -->', body)
    (WWW / 'index.html').write_text(html, encoding='utf-8')

    # GitHub Pages mirror (Settings → Pages → main /docs), so the site can be
    # served without an Actions deployment when the repo app lacks Pages write.
    DOCS = PROJ / 'docs'
    if DOCS.exists():
        shutil.rmtree(DOCS)
    shutil.copytree(WWW, DOCS)
    (DOCS / '.nojekyll').write_text('', encoding='utf-8')

    vendor = WWW / 'assets' / 'vendor' / 'mqtt.min.js'
    if not vendor.exists():
        print('WARNING: assets/vendor/mqtt.min.js missing — run tools/fetch_vendor.sh')
    total = sum(p.stat().st_size for p in WWW.rglob('*') if p.is_file())
    print(f'built www/index.html ({len(html):,} bytes), www total {total/1e6:.2f} MB')
    for name in ['index.html', 'style.css', 'coop.css', 'data.js', 'art.js', 'engine.js',
                 'fx.js', 'dice3d.js', 'ui.js', 'config.js', 'coop.js', 'manifest.json', 'sw.js']:
        p = WWW / name
        print(f'  {"ok " if p.exists() else "MISSING"} {name}')


if __name__ == '__main__':
    main()
