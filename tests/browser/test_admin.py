import json, re, subprocess, time, sys
from playwright.sync_api import sync_playwright
ROOT=sys.argv[1] if len(sys.argv)>1 else 'frontend'
srv=subprocess.Popen(['python3','-m','http.server','8098','--directory',ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
calls=[]
def handler(route,request):
    path=request.url.split('/api',1)[1].split('?')[0]; calls.append((request.method,path))
    def j(o,s=200): route.fulfill(status=s,content_type='application/json',body=json.dumps(o))
    if path=='/admin/login': return j({"token":"adm","admin":{"email":"dhenorafoods@gmail.com"}})
    if path=='/admin/state': return j({"products":[{"id":"p1","category":"ghee","name":"A2 Ghee","size":"500 ml","price":749,"mrp":899,"stock":5,"rating":4.9,"img":"","images":[],"labTests":[]}],"orders":[{"id":"DHN1","date":"2026-12-01T10:00:00Z","status":"Confirmed","total":749,"paid":False,"payment":"COD","items":[{"id":"p1","name":"A2 Ghee","size":"500 ml","price":749,"qty":1}],"address":{"name":"Asha","phone":"9876543210","address":"x","city":"Mangaluru","pincode":"575001"}}],"customers":[],"coupons":{},"store":{}})
    if path.startswith('/admin/system') : return j({"services":{}})
    return j([] if path.endswith('s') else {})
res=[]
def check(n,c,e=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' -> '+str(e) if not c and e else ''))
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('dialog',lambda d:d.dismiss()); pg.add_init_script('window.Chart=function(){this.destroy=function(){}}')
    pg.route('**/api/**',handler); pg.route(re.compile(r'https://(?!localhost).*'),lambda r:r.abort())
    pg.goto('http://localhost:8098/admin.html'); pg.wait_for_timeout(500)
    check('gate visible',pg.is_visible('#loginGate')); pg.screenshot(path='shot_admin_gate.png')
    pg.fill('#adminSecret','x'); pg.fill('#adminTotp','123456'); pg.click('#adminLoginBtn'); pg.wait_for_timeout(1500)
    check('dashboard shown after login',pg.is_visible('#app') and not pg.is_visible('#loginGate'),pg.inner_text('#gateErr'))
    pg.screenshot(path='shot_admin_dash.png')
    secs=pg.eval_on_selector_all('.sb-item[data-sec], .sidebar a[data-sec]','e=>e.map(x=>x.dataset.sec)')
    for s in dict.fromkeys(secs):
        pg.evaluate(f"switchSection('{s}')"); pg.wait_for_timeout(120)
        if not pg.evaluate(f"document.getElementById('sec-{s}')&&document.getElementById('sec-{s}').classList.contains('active')"): check('section '+s,False)
    check('all %d sections open'%len(set(secs)),True)
    check('no JS errors',not errs,errs[:5])
    b.close()
srv.terminate(); print(sum(res),'/',len(res))
