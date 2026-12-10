import re, subprocess, time
from playwright.sync_api import sync_playwright
srv=subprocess.Popen(['python3','-m','http.server','8097','--directory','frontend'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route(re.compile(r'https://(?!localhost).*'),lambda r:r.abort())
    for f in ['track','contact','support','reset-password','legal/terms','legal/privacy']:
        errs.clear(); pg.goto(f'http://localhost:8097/{f}.html'); pg.wait_for_timeout(400)
        ft=pg.locator('footer').count() and pg.inner_text('footer')
        print(f, 'ERR' if errs else 'ok', errs[:2], '| footer©2026' if ft and '© Dhenora 2026' in ft else '| no-footer')
    pg.goto('http://localhost:8097/index.html#policy-shipping'); pg.wait_for_timeout(800); print('policy via hash:', pg.evaluate("document.getElementById('policy-modal').classList.contains('show')"))
    b.close()
srv.terminate()
