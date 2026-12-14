#!/usr/bin/env python3
"""Vendor the browser MQTT bundle (mqtt.js UMD) into www/assets/vendor/.

The brief asks for the library to be downloaded once and bundled, so the APK and
Pages deployment never depend on a CDN at runtime.
"""
import pathlib, urllib.request, sys

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / 'www' / 'assets' / 'vendor' / 'mqtt.min.js'
URLS = [
    'https://unpkg.com/mqtt@5.10.1/dist/mqtt.min.js',
    'https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js',
]

def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    for u in URLS:
        try:
            with urllib.request.urlopen(u, timeout=30) as r:
                data = r.read()
            if len(data) < 100000:
                continue
            OUT.write_bytes(data)
            print(f'downloaded {u} -> {OUT} ({len(data):,} bytes)')
            return
        except Exception as e:
            print('failed', u, e)
    sys.exit('could not fetch mqtt.min.js')

if __name__ == '__main__':
    main()
