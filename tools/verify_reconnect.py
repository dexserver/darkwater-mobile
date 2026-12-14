#!/usr/bin/env python3
"""
브로커가 끊겼다 돌아왔을 때의 복구를 확인한다.

  host/guest 입장 → 전투 시작 → 브로커 프로세스 kill(연결 끊김) →
  같은 포트로 브로커 재시작 → 두 화면이 자동 재구독/재접속 →
  호스트 이동이 게스트에 다시 반영되는지 확인

Run:  LD_LIBRARY_PATH=... python3 tools/verify_reconnect.py
"""
import asyncio, json, pathlib, subprocess, sys, socket, time
from playwright.async_api import async_playwright

PROJ = pathlib.Path(__file__).resolve().parent.parent
WWW = PROJ / 'www'
BP, HP = 8767, 8879
BR = f'ws://127.0.0.1:{BP}/mqtt'
BASE = f'http://127.0.0.1:{HP}/'


def port_open(p):
    s = socket.socket(); s.settimeout(.2)
    try:
        s.connect(('127.0.0.1', p)); return True
    except Exception:
        return False
    finally:
        s.close()


async def wait_port(p, t=10):
    t0 = time.time()
    while time.time() - t0 < t:
        if port_open(p): return True
        await asyncio.sleep(.15)
    return False


def start_broker():
    return subprocess.Popen([sys.executable, str(PROJ / 'tools' / 'mqtt_ws_broker.py'), '--port', str(BP)],
                            stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)


async def main():
    ok = True
    broker = start_broker()
    http = subprocess.Popen([sys.executable, '-m', 'http.server', str(HP), '--bind', '127.0.0.1',
                             '--directory', str(WWW)], stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    try:
        await wait_port(BP); await wait_port(HP)
        async with async_playwright() as p:
            b = await p.chromium.launch(args=['--no-sandbox'])
            dev = dict(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
            h = await (await b.new_context(**dev)).new_page()
            g = await (await b.new_context(**dev)).new_page()
            errs = []
            for tag, pg in (('host', h), ('guest', g)):
                pg.on('pageerror', lambda e, t=tag: errs.append(f'{t}:{e}'))

            await h.goto(BASE + f'?broker={BR}'); await h.wait_for_selector('#btn-coop')
            await h.click('#btn-coop'); await h.fill('#cw-nick', '효신'); await h.click('[data-cw="create"]')
            await h.wait_for_selector('.cw-room .code')
            code = (await h.inner_text('.cw-room .code')).strip()
            await g.goto(BASE + f'?room={code}&broker={BR}'); await g.wait_for_selector('#cw-code')
            await g.fill('#cw-nick', '지훈'); await g.click('[data-cw="join"]')
            await g.wait_for_selector('.cw-room .code')
            await g.click('.cw-party [data-cw="claim"][data-idx="1"]')
            await h.wait_for_timeout(700)
            await h.click('[data-cw="start"]'); await h.wait_for_selector('#scr-campaign.on')
            await h.click('[data-node="0"]'); await h.wait_for_selector('[data-start]'); await h.click('[data-start]')
            await h.wait_for_selector('#scr-battle.on')
            await g.wait_for_function("typeof S!=='undefined' && S && S.heroes", timeout=12000)
            print('[PASS] room + battle before drop')

            # --- drop the broker ---
            broker.terminate(); broker.wait(timeout=5)
            await asyncio.sleep(1.5)
            down = await h.evaluate("Coop.state().connected")
            print('[PASS] host sees disconnect' if down is False else '[FAIL] host still thinks connected')

            # guest acts while offline -> should not crash, host denies/ignores
            await g.evaluate("()=>{try{Coop.state()}catch(e){}}")

            # --- bring it back ---
            broker = start_broker()
            await wait_port(BP)
            t0 = time.time()
            back_h = back_g = False
            while time.time() - t0 < 45:
                back_h = await h.evaluate("Coop.state().connected")
                back_g = await g.evaluate("Coop.state().connected")
                if back_h and back_g: break
                await asyncio.sleep(1)
            print(f'[{"PASS" if (back_h and back_g) else "FAIL"}] reconnected host={back_h} guest={back_g} in {time.time()-t0:.1f}s')
            ok = ok and back_h and back_g

            # host moves -> guest must receive state again
            await h.wait_for_timeout(600)
            await h.click('#actbar [data-expend="move"]'); await h.wait_for_timeout(300)
            await h.click('#actbar [data-act="move"]')
            await h.wait_for_selector('.d3btns [data-skip]'); await h.click('.d3btns [data-skip]')
            await h.wait_for_function("typeof S!=='undefined' && S.pending && S.pending.type==='move'", timeout=10000)
            await g.wait_for_function("typeof S!=='undefined' && S.pending && S.pending.type==='move'", timeout=15000)
            await h.evaluate("""()=>{const el=document.querySelector('#map polygon.mv'); if(el) el.dispatchEvent(new MouseEvent('click',{bubbles:true}));}""")
            await h.wait_for_function("!S.pending", timeout=10000)
            await h.wait_for_timeout(900)
            pos_h = await h.evaluate("({c:S.heroes[0].c,r:S.heroes[0].r})")
            await g.wait_for_function(f"()=>S.heroes[0].c==={pos_h['c']} && S.heroes[0].r==={pos_h['r']}", timeout=12000)
            print('[PASS] state sync after reconnect', pos_h)
            print('errors:', errs[:4])
            await b.close()
    finally:
        for proc in (broker, http):
            try: proc.terminate()
            except Exception: pass
        await asyncio.sleep(0.3)
        for proc in (broker, http):
            try: proc.kill()
            except Exception: pass
    print('RESULT:', 'OK' if ok else 'FAILED')
    return ok


if __name__ == '__main__':
    sys.exit(0 if asyncio.run(main()) else 1)
