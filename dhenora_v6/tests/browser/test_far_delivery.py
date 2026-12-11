# Browser test: sign-in wording, Indian number checking, 15 km rule at checkout and the admin confirmation call.
import re, json, subprocess, time, sys
from playwright.sync_api import sync_playwright
ROOT = sys.argv[1] if len(sys.argv) > 1 else 'frontend'
srv = subprocess.Popen(['python3','-m','http.server','8090','--directory',ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
P=[{"id":"p1","category":"ghee","name":"A2 Ghee","size":"500 ml","price":749,"mrp":899,"stock":9,"rating":4.9,"img":"/assets/og-image.jpg","images":[],"labTests":[]}]
calls=[]; res=[]
def check(n,c,e=''): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+n+(' -> '+str(e) if not c and e else ''))
AWAIT={"id":"DHNFAR000001","date":"2026-12-08T10:00:00Z","status":"Awaiting Confirmation","total":798,"subtotal":749,"shipping":49,"paid":False,"payment":"COD","shippingMode":"SHADOWFAX","distanceKm":None,"requiresCallConfirmation":True,"callConfirmation":{"status":"PENDING"},
 "items":[{"id":"p1","name":"A2 Ghee","size":"500 ml","price":749,"qty":1}],"address":{"name":"Ravi","phone":"9876543211","address":"5 MG Road","city":"Bengaluru","pincode":"560001"},"statusHistory":[]}
CUR=[dict(AWAIT)]
def h(r):
    req=r.request; path=req.url.split('/api',1)[1].split('?')[0]; body=None
    try: body=json.loads(req.post_data) if req.post_data else None
    except Exception: pass
    calls.append((req.method,path,body))
    j=lambda o,s=200: r.fulfill(status=s,content_type='application/json',body=json.dumps(o))
    if path=='/public/storefront': return j({"products":P,"coupons":{},"deliveryConfig":{"localDeliveryConfigured":True,"lat":12.8171,"lng":74.8606,"radiusKm":15,"localPincodes":"575001-575030"},"googleClientId":""})
    if path=='/orders/create':
        o=dict(AWAIT) if body['payment']=='COD' and not re.match(r'575',body['address']['pincode']) else dict(AWAIT,status='Confirmed',requiresCallConfirmation=False,callConfirmation=None)
        o['id']=body['id']; return j({"ok":True,"order":o},201)
    if path=='/admin/login': return j({"token":"adm","admin":{"email":"a@b.co"}})
    if path=='/admin/state': return j({"products":P,"store":{"orders":CUR},"coupons":{},"preferences":{},"content":{}})
    if path.endswith('/call-confirmation'):
        o=dict(AWAIT,status='Confirmed' if body['decision']=='CONFIRM' else 'Cancelled',callConfirmation={"status":"CONFIRMED" if body['decision']=='CONFIRM' else "REJECTED","at":"2026-12-08T11:00:00Z","by":"a@b.co","note":body.get('note','')}); CUR[0]=o; return j({"ok":True,"order":o})
    return j({})
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1300,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.route('**/api/**',h); pg.route(re.compile(r'https://(?!localhost).*'),lambda r:r.abort())
    pg.add_init_script("window.Chart=function(){this.destroy=function(){}}")
    pg.goto('http://localhost:8090/index.html'); pg.wait_for_timeout(900)
    # wording
    pg.evaluate("openAuth('signup')"); t=lambda i: pg.inner_text('#'+i)
    check('signup title/button/link', t('auth-title')=='Sign Up' and t('auth-submit-btn').lower()=='sign up' and t('auth-switch-link')=='Sign In', (t('auth-title'),t('auth-submit-btn'),t('auth-switch-link')))
    check('no raw keys or WhatsApp wording', 'auth_' not in pg.inner_text('#auth-modal').lower() and 'whatsapp' not in pg.inner_text('#auth-modal').lower())
    pg.evaluate("toggleAuthMode()"); check('login title/button/link', t('auth-title')=='Sign In' and t('auth-submit-btn').lower()=='sign in' and t('auth-switch-link')=='Sign Up')
    check('google button hidden until client id exists', not pg.is_visible('#google-block'))
    # phone checking
    pg.evaluate("openAuth('signup')")
    pg.fill('#auth-phone','5123'); check('hint: must start 6-9', 'start with 6' in t('auth-phone-hint') and 'bad' in pg.get_attribute('#auth-phone-hint','class'))
    pg.fill('#auth-phone','9876'); check('hint: digits needed', '6 more digits' in t('auth-phone-hint'))
    pg.fill('#auth-phone','+91 98765 43210'); pg.dispatch_event('#auth-phone','input'); check('+91 paste normalised and valid', pg.input_value('#auth-phone')=='9876543210' and 'Valid Indian mobile' in t('auth-phone-hint') and 'ok' in pg.get_attribute('#auth-phone-hint','class'), pg.input_value('#auth-phone'))
    pg.evaluate("closeModal('auth-modal')")
    # checkout: far address
    def to_payment(pin):
        pg.evaluate("state.cart=[{id:'p1',qty:1}]; saveState(); openCheckout()"); pg.wait_for_timeout(200)
        pg.evaluate("(pin)=>{document.getElementById('co-saved-address')?.classList.remove('show');window.__customerCoords=null;document.getElementById('co-name').value='Ravi';document.getElementById('co-phone').value='9876543211';document.getElementById('co-address').value='5 MG Road';document.getElementById('co-city').value='City';document.getElementById('co-pincode').value=pin;}",pin)
        pg.evaluate("goToPayment()"); pg.wait_for_timeout(200)
    to_payment('560001')
    check('far: note shown, UPI/Card hidden', pg.is_visible('#far-delivery-note') and not pg.is_visible('.pay-opt[data-pay="UPI"]') and not pg.is_visible('.pay-opt[data-pay="CARD"]') and pg.is_visible('.pay-opt[data-pay="COD"]'))
    pg.evaluate("payNow()"); pg.wait_for_timeout(700)
    oc=[c for c in calls if c[1]=='/orders/create'][-1][2]
    check('far: sends COD, no wallet', oc['payment']=='COD' and oc['walletUsed']==0, oc)
    check('far: success says order request / call', 'Order Request Received' in t('success-title') and 'call you' in t('success-text'), t('success-title'))
    pg.evaluate("closeModal('success-modal')")
    to_payment('575001')
    check('local pincode: online payment options visible', pg.is_visible('.pay-opt[data-pay="UPI"]') and not pg.is_visible('#far-delivery-note'))
    check('storefront no JS errors', not errs, errs)
    # admin
    ad=b.new_page(viewport={'width':1400,'height':900}); aerrs=[]; ad.on('pageerror',lambda e:aerrs.append(str(e))); ad.on('dialog',lambda d:d.accept())
    ad.route('**/api/**',h); ad.route(re.compile(r'https://(?!localhost).*'),lambda r:r.abort()); ad.add_init_script("window.Chart=function(){this.destroy=function(){}}")
    ad.goto('http://localhost:8090/admin.html'); ad.fill('#adminSecret','x'); ad.fill('#adminTotp','123456'); ad.click('#adminLoginBtn'); ad.wait_for_timeout(1400)
    ad.evaluate("switchSection('orders')"); ad.wait_for_timeout(200)
    check('admin: queue banner counts 1 waiting order', ad.is_visible('#callQueueBanner') and '1 order' in ad.inner_text('#callQueueBanner'), ad.inner_text('#callQueueBanner') if ad.locator('#callQueueBanner').count() else 'none')
    ad.evaluate("openOrderModal('DHNFAR000001')"); ad.wait_for_timeout(200)
    m=ad.inner_text('#orderModal').lower()
    check('admin: call panel, number, no courier/cancel buttons yet', 'confirmation call' in m and '+91 9876543211' in m and 'book s' not in m and 'mark packed' not in m and 'waiting for the confirmation call' in m, m[:300])
    ad.fill('#callNote','Spoke to Ravi, address ok'); ad.evaluate("resolveCallConfirmation('DHNFAR000001','CONFIRM')"); ad.wait_for_timeout(700)
    cc=[c for c in calls if c[1].endswith('/call-confirmation')][-1]
    check('admin: confirm posts decision and note', cc[2]=={'decision':'CONFIRM','note':'Spoke to Ravi, address ok'}, cc)
    m2=ad.inner_text('#orderModal').lower(); check('admin: after confirm shows confirmed + Mark Packed', 'confirmed by phone' in m2 and 'mark packed' in m2, m2[:200])
    check('admin no JS errors', not aerrs, aerrs)
    b.close()
srv.terminate(); print(sum(res),'/',len(res),'passed'); sys.exit(0 if all(res) else 1)
