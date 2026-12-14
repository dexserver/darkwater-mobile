#!/usr/bin/env python3
"""
End-to-end verification for the Darkwater co-op build.

  · local static server for www/            (port 8877)
  · local MQTT-over-WebSocket broker        (port 8765, see mqtt_ws_broker.py)
  · two Chromium contexts @390x844: host + guest invited through ?room=CODE
  · checks: room create/join, hero assignment, campaign/battle screen follow,
            host-authoritative state, guest ACTION -> host dice -> state, FX replay,
            console/page errors, failed images, horizontal scroll

Run:  python3 tools/verify_coop.py
"""
import asyncio, json, pathlib, subprocess, sys, time, socket, os, signal
from playwright.async_api import async_playwright

PROJ = pathlib.Path(__file__).resolve().parent.parent
WWW = PROJ / 'www'
SHOTS = PROJ / 'shots'
BROKER_PORT = 8765
HTTP_PORT = 8877
BROKER_URL = f'ws://127.0.0.1:{BROKER_PORT}/mqtt'
BASE = f'http://127.0.0.1:{HTTP_PORT}/'

SHOTS.mkdir(exist_ok=True)


def port_open(port, host='127.0.0.1'):
    s = socket.socket()
    s.settimeout(0.3)
    try:
        s.connect((host, port))
        return True
    except Exception:
        return False
    finally:
        s.close()


async def wait_port(port, timeout=10):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if port_open(port):
            return True
        await asyncio.sleep(0.15)
    return False


def js_error_collector(page, bucket, tag):
    page.on('pageerror', lambda e: bucket.append(f'{tag}:pageerror:{e}'))
    page.on('console', lambda m: bucket.append(f'{tag}:console:{m.text}') if m.type == 'error' else None)
    page.on('requestfailed', lambda r: bucket.append(f'{tag}:reqfail:{r.url}'))


async def img_check(page):
    return await page.evaluate("""() => {
      const bad = [...document.images].filter(i => i.currentSrc && (!i.complete || i.naturalWidth === 0));
      return bad.map(i => i.currentSrc || i.src);
    }""")


async def scroll_check(page):
    return await page.evaluate("""() => ({
      sw: document.documentElement.scrollWidth, iw: window.innerWidth,
      bw: document.body.scrollWidth, over: document.documentElement.scrollWidth - window.innerWidth
    })""")


async def main():
    report = {'ok': False, 'steps': [], 'errors': [], 'screens': {}, 'shots': []}

    def step(name, ok, detail=''):
        report['steps'].append({'step': name, 'ok': bool(ok), 'detail': detail})
        print(f'[{"PASS" if ok else "FAIL"}] {name}' + (f' — {detail}' if detail else ''))

    broker = subprocess.Popen([sys.executable, str(PROJ / 'tools' / 'mqtt_ws_broker.py'), '--port', str(BROKER_PORT)],
                              stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    http = subprocess.Popen([sys.executable, '-m', 'http.server', str(HTTP_PORT), '--bind', '127.0.0.1',
                             '--directory', str(WWW)], stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    try:
        if not await wait_port(BROKER_PORT) or not await wait_port(HTTP_PORT):
            step('servers up', False, 'local broker / http server did not start')
            return report
        step('servers up', True, f'broker :{BROKER_PORT}, http :{HTTP_PORT}')

        async with async_playwright() as p:
            browser = await p.chromium.launch(args=['--no-sandbox', '--disable-dev-shm-usage'])
            dev = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2,
                       is_mobile=True, has_touch=True)
            host_ctx = await browser.new_context(**dev)
            guest_ctx = await browser.new_context(**dev)
            solo_ctx = await browser.new_context(**dev)
            errs = []

            host = await host_ctx.new_page(); js_error_collector(host, errs, 'host')
            guest = await guest_ctx.new_page(); js_error_collector(guest, errs, 'guest')
            solo = await solo_ctx.new_page(); js_error_collector(solo, errs, 'solo')

            # dice/fx instrumentation ------------------------------------------------
            hook = """() => {
              window.__dice = 0; window.__fx = 0;
              const od = Dice3D.open;
              Dice3D.open = function(o){ window.__dice++; return od.call(Dice3D, o); };
              const of = FX.moveTok;
              FX.moveTok = function(...a){ window.__fx++; return of.apply(FX, a); };
            }"""

            # ---------------- host: create room ----------------
            await host.goto(BASE + f'?broker={BROKER_URL}', wait_until='load')
            await host.wait_for_selector('#btn-coop', timeout=15000)
            await host.evaluate(hook)
            await host.click('#btn-coop')
            await host.wait_for_selector('#cw-nick')
            await host.fill('#cw-nick', '효신')
            await host.click('[data-cw="create"]')
            await host.wait_for_selector('.cw-room .code', timeout=20000)
            code = (await host.inner_text('.cw-room .code')).strip()
            step('host creates room', bool(code.startswith('DW-')), code)
            report['room'] = code
            await host.screenshot(path=str(SHOTS / '01-host-lobby.png'))
            report['shots'].append(str(SHOTS / '01-host-lobby.png'))

            invite = await host.evaluate("Coop.invite()")
            report['invite'] = invite
            step('invite url built', 'room=' + code in invite and 'dexserver.github.io/darkwater-mobile' in invite, invite)

            # ---------------- guest: invite link ----------------
            guest_url = BASE + f'?room={code}&broker={BROKER_URL}'
            await guest.goto(guest_url, wait_until='load')
            await guest.wait_for_selector('#cw-code', timeout=15000)
            await guest.evaluate(hook)
            pref = await guest.input_value('#cw-code')
            step('invite link prefills code', pref.strip().upper() == code, pref)
            await guest.fill('#cw-nick', '지훈')
            await guest.click('[data-cw="join"]')
            await guest.wait_for_selector('.cw-room .code', timeout=20000)
            gcode = (await guest.inner_text('.cw-room .code')).strip()
            step('guest joins room', gcode == code, gcode)
            await guest.wait_for_function("document.querySelectorAll('.cw-mrow').length>=2", timeout=10000)
            await guest.screenshot(path=str(SHOTS / '02-guest-lobby.png'))
            report['shots'].append(str(SHOTS / '02-guest-lobby.png'))

            # host sees two members
            await host.wait_for_function("document.querySelectorAll('.cw-mrow').length>=2", timeout=10000)
            names = await host.evaluate("[...document.querySelectorAll('.cw-mrow b')].map(b=>b.textContent)")
            step('host sees both members', len(names) >= 2 and any('지훈' in n for n in names), str(names))

            # ---------------- hero assignment ----------------
            await guest.click('.cw-party [data-cw="claim"][data-idx="1"]')
            await host.wait_for_timeout(900)
            hs = await host.evaluate("Coop.state()")
            host_state_claims = hs['claims']
            gs = await guest.evaluate("Coop.state()")
            step('guest claims hero #2', hs['claims'].get('1') == gs['myId'] and gs['myId'] != hs['myId'],
                 f"host claims {host_state_claims}")
            await host.screenshot(path=str(SHOTS / '03-host-lobby-assigned.png'))
            report['shots'].append(str(SHOTS / '03-host-lobby-assigned.png'))

            # ---------------- start campaign ----------------
            await host.click('[data-cw="start"]')
            await host.wait_for_selector('#scr-campaign.on', timeout=10000)
            await guest.wait_for_function("document.querySelector('.screen.on') && document.querySelector('.screen.on').id==='scr-campaign'", timeout=12000)
            step('guest follows host to campaign', True)
            await guest.screenshot(path=str(SHOTS / '04-guest-campaign.png'))
            report['shots'].append(str(SHOTS / '04-guest-campaign.png'))

            await host.click('[data-node="0"]')
            await host.wait_for_selector('[data-start]', timeout=8000)
            await host.click('[data-start]')
            await host.wait_for_selector('#scr-battle.on', timeout=10000)
            await guest.wait_for_function("document.querySelector('.screen.on') && document.querySelector('.screen.on').id==='scr-battle'", timeout=12000)
            await guest.wait_for_function("typeof S!=='undefined' && S && S.heroes && S.heroes.length===4", timeout=12000)
            hS = await host.evaluate("({heroes:S.heroes.length, enc:S.enc, turn:S.turnIdx, phase:S.phase})")
            gS = await guest.evaluate("({heroes:S.heroes.length, enc:S.enc, turn:S.turnIdx, phase:S.phase, map:S.map.length})")
            step('battle state mirrored', hS['enc'] == gS['enc'] == 0 and gS['heroes'] == 4 and gS['map'] == 10,
                 f'host {hS} / guest {gS}')
            await host.wait_for_timeout(600)
            dice_base = await guest.evaluate("window.__dice")
            await host.screenshot(path=str(SHOTS / '05-host-battle.png'))
            await guest.screenshot(path=str(SHOTS / '06-guest-battle.png'))
            report['shots'] += [str(SHOTS / '05-host-battle.png'), str(SHOTS / '06-guest-battle.png')]

            # ---------------- host plays hero 1 ----------------
            await host.click('#actbar [data-expend="move"]')
            await host.wait_for_timeout(350)
            await host.click('#actbar [data-act="move"]')
            await host.wait_for_selector('.d3btns [data-skip]', timeout=8000)
            await host.click('.d3btns [data-skip]')
            await host.wait_for_function("typeof S!=='undefined' && S.pending && S.pending.type==='move'", timeout=8000)
            await guest.wait_for_function("typeof S!=='undefined' && S.pending && S.pending.type==='move'", timeout=8000)
            step('move highlights mirrored to guest', True)
            d_after_host = await guest.evaluate("window.__dice")
            step('host dice replayed on guest', d_after_host > dice_base, f'{dice_base} -> {d_after_host}')

            before = await host.evaluate("({c:S.heroes[0].c,r:S.heroes[0].r})")
            clicked = await host.evaluate("""() => {
              const el = document.querySelector('#map polygon.mv');
              if(!el) return null;
              el.dispatchEvent(new MouseEvent('click', {bubbles:true}));
              return el.getAttribute('data-hex');
            }""")
            await host.wait_for_function("!S.pending", timeout=8000)
            await host.wait_for_timeout(900)
            after_h = await host.evaluate("({c:S.heroes[0].c,r:S.heroes[0].r})")
            await guest.wait_for_function(f"() => S.heroes[0].c==={after_h['c']} && S.heroes[0].r==={after_h['r']}", timeout=10000)
            after_g = await guest.evaluate("({c:S.heroes[0].c,r:S.heroes[0].r})")
            step('host move applied + mirrored', after_h != before and after_h == after_g,
                 f'hex {clicked} {before}->{after_h} guest {after_g}')

            # ---------------- end turn -> enemy phase -> guest turn ----------------
            await host.click('#actbar [data-act="end"]')
            await host.wait_for_function("typeof S!=='undefined' && S && !S.busy && S.phase==='hero' && S.turnIdx===1", timeout=60000)
            await guest.wait_for_function("typeof S!=='undefined' && S && !S.busy && S.phase==='hero' && S.turnIdx===1", timeout=20000)
            step('turn passes to guest hero', True)
            await guest.wait_for_function("!document.body.classList.contains('cw-locked')", timeout=10000)
            locked = await guest.evaluate("document.body.classList.contains('cw-locked')")
            banner = await guest.evaluate("document.getElementById('cw-turnbar').classList.contains('on')")
            step('guest turn: controls unlocked, no lock banner', (not locked) and (not banner))
            await guest.screenshot(path=str(SHOTS / '07-guest-turn.png'))
            report['shots'].append(str(SHOTS / '07-guest-turn.png'))

            # host is locked out of the guest's turn
            host_locked = await host.evaluate("document.body.classList.contains('cw-locked')")
            host_banner = await host.evaluate("document.getElementById('cw-turnbar').textContent")
            members = await host.evaluate("Coop.state().members.length")
            step('host locked during guest turn', host_locked and '턴' in host_banner, host_banner.strip())
            step('guest stays a member (heartbeat)', members == 2, f'members={members}')

            # ---------------- guest acts -> host rolls -> both move ----------------
            await guest.click('#actbar [data-expend="move"]')
            await guest.wait_for_timeout(300)
            await guest.click('#actbar [data-act="move"]')
            await host.wait_for_function("typeof S!=='undefined' && S.pending && S.pending.type==='move'", timeout=30000)
            await guest.wait_for_function("typeof S!=='undefined' && S.pending && S.pending.type==='move'", timeout=30000)
            hp = await host.evaluate("({e:S.heroes[1].energy, pending:S.pending.type, card:S.heroes[1].cards.move.used})")
            step('guest ACTION -> host resolved it', hp['pending'] == 'move' and hp['card'] is True, json.dumps(hp))

            gbefore = await guest.evaluate("({c:S.heroes[1].c,r:S.heroes[1].r})")
            gclick = await guest.evaluate("""() => {
              const el = document.querySelector('#map polygon.mv');
              if(!el) return null;
              el.dispatchEvent(new MouseEvent('click', {bubbles:true}));
              return el.getAttribute('data-hex');
            }""")
            await guest.wait_for_function("!S.pending", timeout=20000)
            await host.wait_for_timeout(900)
            hafter = await host.evaluate("({c:S.heroes[1].c,r:S.heroes[1].r})")
            await guest.wait_for_function(f"() => S.heroes[1].c==={hafter['c']} && S.heroes[1].r==={hafter['r']}", timeout=10000)
            gafter = await guest.evaluate("({c:S.heroes[1].c,r:S.heroes[1].r})")
            step('guest move applied on host + guest', gafter != gbefore and gafter == hafter,
                 f'hex {gclick} {gbefore}->{gafter} host {hafter}')
            fx = await guest.evaluate("window.__fx")
            step('guest replays FX', fx > 0, f'FX.moveTok replays {fx}')
            await guest.screenshot(path=str(SHOTS / '08-guest-after-move.png'))
            await host.screenshot(path=str(SHOTS / '09-host-after-guest-move.png'))
            report['shots'] += [str(SHOTS / '08-guest-after-move.png'), str(SHOTS / '09-host-after-guest-move.png')]

            # ---------------- leave room -> solo continues ----------------
            await guest.evaluate("Coop.leave()")
            await guest.wait_for_timeout(800)
            gleft = await guest.evaluate("Coop.state().enabled")
            step('guest can leave to solo', gleft is False)
            await host.wait_for_function("Coop.state().members.length===1", timeout=6000)
            await host.wait_for_timeout(400)
            hs2 = await host.evaluate("Coop.state()")
            step('host drops guest heroes back to host', all(v == hs2['hostId'] for v in hs2['claims'].values()),
                 json.dumps(hs2['claims']))

            # ---------------- solo mode unchanged ----------------
            await solo.goto(BASE, wait_until='load')
            await solo.wait_for_selector('#btn-new')
            await solo.click('#btn-new')
            await solo.click('#btn-begin')
            await solo.click('[data-node="0"]')
            await solo.wait_for_selector('[data-start]')
            await solo.click('[data-start]')
            await solo.wait_for_selector('#scr-battle.on')
            solo_ok = await solo.evaluate("({S:!!S, heroes:S.heroes.length, pill:document.getElementById('cw-pill').className, tb:document.getElementById('cw-turnbar').className})")
            step('solo offline play unchanged', solo_ok['S'] and solo_ok['heroes'] == 4 and 'on' not in solo_ok['pill'] and 'on' not in solo_ok['tb'], json.dumps(solo_ok))
            await solo.screenshot(path=str(SHOTS / '10-solo-battle.png'))
            report['shots'].append(str(SHOTS / '10-solo-battle.png'))

            # ---------------- health checks ----------------
            for tag, pg in (('host', host), ('guest', guest), ('solo', solo)):
                imgs = await img_check(pg)
                sc = await scroll_check(pg)
                step(f'{tag}: images loaded', len(imgs) == 0, str(imgs[:4]))
                step(f'{tag}: no horizontal scroll', sc['over'] <= 1, json.dumps(sc))

            filt = [e for e in errs if 'favicon' not in e and 'net::ERR_ABORTED' not in e]
            step('console/page errors == 0', len(filt) == 0, ' | '.join(filt[:6]))
            report['errors'] = filt

            report['ok'] = all(s['ok'] for s in report['steps'])
            await browser.close()
    finally:
        for proc in (broker, http):
            try:
                proc.terminate()
            except Exception:
                pass
        await asyncio.sleep(0.3)
        for proc in (broker, http):
            try:
                proc.kill()
            except Exception:
                pass

    (SHOTS / 'verify-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print('\nRESULT:', 'OK' if report['ok'] else 'FAILED',
          f"({sum(1 for s in report['steps'] if s['ok'])}/{len(report['steps'])} steps)")
    return report


if __name__ == '__main__':
    rep = asyncio.run(main())
    sys.exit(0 if rep.get('ok') else 1)
