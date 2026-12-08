import json, re, subprocess, time, sys
from playwright.sync_api import sync_playwright

ROOT = sys.argv[1] if len(sys.argv) > 1 else 'frontend'
srv = subprocess.Popen(['python3','-m','http.server','8099','--directory',ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
time.sleep(1)
PRODUCTS=[{"id":"p1","category":"ghee","name":"A2 Bilona Cow Ghee","size":"500 ml","price":749,"mrp":899,"stock":48,"badge":"Bestseller","rating":4.9,"img":"/assets/og-image.jpg","desc":"d","batch":"B1","labTests":[{"name":"Butterfat","value":"99.7%"}]},
          {"id":"p2","category":"ghee","name":"A2 Bilona Cow Ghee","size":"1 Litre","price":1399,"mrp":1699,"stock":30,"badge":"","rating":4.9,"img":"/assets/og-image.jpg","desc":"d","batch":"B2","labTests":[]}]
calls=[]; USER={"id":"u1","name":"Asha Rao","phone":"9876543210","email":"asha@example.com","referralCode":"RAO123","isPlus":False}
ORDERS=[]
def handler(route, request):
    url=request.url; path=url.split('/api',1)[1].split('?')[0]; method=request.method
    body=None
    try: body=json.loads(request.post_data) if request.post_data else None
    except Exception: pass
    calls.append((method,path,body,request.headers.get('authorization')))
    def j(obj,status=200): route.fulfill(status=status,content_type='application/json',body=json.dumps(obj))
    if path=='/public/storefront': return j({"products":PRODUCTS,"coupons":{"WELCOME50":{"type":"flat","value":50,"min":0,"label":"Flat 50 off"}},"content":{},"preferences":{},"cashfreeMode":"sandbox","deliveryConfig":{"localDeliveryConfigured":False}})
    if path=='/auth/register':
        if body.get('phone')=='9999999999': return j({"error":"This phone number or email is already registered. Please sign in."},409)
        return j({"token":"tok123","user":USER},201)
    if path=='/auth/login':
        if body.get('password')!='Good@1234': return j({"error":"Incorrect phone/email or password"},401)
        return j({"token":"tok123","user":USER})
    if path=='/auth/me': return j({"user":USER}) if request.headers.get('authorization')=='Bearer tok123' else j({"error":"x"},401)
    if path=='/auth/logout': return j({"ok":True})
    if path=='/wallet/me': return j({"balance":350,"earned":400,"used":50,"withdrawn":0,"referralCode":"RAO123","isPlus":False,"transactions":[]})
    if path=='/wallet/referrals': return j({"referralCode":"RAO123","orders":[{"id":"DHN1","date":"2026-12-01","status":"Delivered","total":1000,"referrerRewardAmount":50,"referralCredited":True,"friendName":"Priya ••21","friendId":"abc"}],"monthly":{}})
    if path=='/wallet/withdraw': return j({"ok":True,"withdrawal":{"id":"w1"}},201)
    if path=='/orders/mine': return j({"orders":ORDERS})
    if path=='/orders/create':
        o=dict(body); o.update({"status":"Confirmed","date":"2026-12-07T10:00:00Z","paid":body['payment']!='COD'}); o["items"]=[{"id":i["id"],"name":"A2 Bilona Cow Ghee","size":"500 ml","price":749,"qty":i["qty"]} for i in body["items"]]; ORDERS.insert(0,o); return j({"ok":True,"order":o},201)
    if path=='/payments/create-order': return j({"paymentSessionId":"sess_1","orderId":body["orderId"],"amount":body["amount"],"mode":"sandbox"})
    if path=='/payments/verify':
        o={"id":body["orderId"],"status":"Confirmed","date":"2026-12-07T10:00:00Z","total":749,"paid":True,"payment":"PREPAID","items":[{"id":"p1","name":"A2 Bilona Cow Ghee","size":"500 ml","price":749,"qty":1}],"address":{}}; ORDERS.insert(0,o); return j({"verified":True,"status":"PAID","order":o})
    return j({"error":"unmocked "+path},404)

results=[]
def check(name,cond,extra=''):
    results.append((name,bool(cond))); print(('PASS ' if cond else 'FAIL ')+name+(' -> '+str(extra) if (extra and not cond) else ''))

with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}); pg=ctx.new_page()
    errors=[]; pg.on('pageerror',lambda e:errors.append('PAGEERROR '+str(e))); pg.on('console',lambda m: errors.append('CONSOLE '+m.text) if m.type=='error' and 'ERR_' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.route('**/api/**',handler)
    pg.route(re.compile(r'https://(?!localhost).*'),lambda r:r.abort())
    pg.add_init_script("window.Cashfree=function(){return {checkout:async()=>({paymentDetails:{paymentId:'p'}})}}")
    pg.goto('http://localhost:8099/index.html'); pg.wait_for_selector('#shop-products .product-card, #home-products .product-card',timeout=8000)
    check('no JS errors on load',not errors,errors)
    check('header logo images',pg.eval_on_selector_all('header img','els=>els.map(e=>e.getAttribute("src"))')==['/assets/logo.png','/assets/logo-wordmark.png'])
    check('header is green',pg.evaluate('getComputedStyle(document.querySelector("header")).backgroundImage').find('linear-gradient')>=0)
    ft=pg.inner_text('footer')
    check('footer present with copyright 2026','© Dhenora 2026' in ft and pg.is_visible('footer'),ft[-120:])
    check('footer has contact + legal','dhenorafoods@gmail.com' in ft and 'Privacy Policy' in ft and 'Terms' in ft)
    check('products from API rendered',pg.locator('#home-products .product-card').count()==2,pg.locator('#home-products .product-card').count())
    # signup form
    pg.evaluate("openAuth('signup')")
    modal=pg.inner_text('#auth-modal').lower()
    check('no username wording in signup',('username' not in modal),modal[:300])
    check('phone input has Indian pattern',pg.get_attribute('#auth-phone','pattern')=='[6-9][0-9]{9}')
    def toast(): return pg.inner_text('#toast') if pg.locator('#toast').count() else ''
    def fill(name,phone,email,pw,pw2,terms=True):
        pg.fill('#auth-name',name); pg.fill('#auth-phone',phone); pg.fill('#auth-email',email); pg.fill('#auth-password',pw); pg.fill('#auth-password2',pw2)
        pg.set_checked('#auth-terms',terms)
    fill('Asha Rao','5123456789','asha@example.com','Good@1234','Good@1234'); pg.click('#auth-submit-btn'); check('rejects phone starting with 5','10-digit Indian mobile' in toast(),toast())
    fill('Asha Rao','9876543210','asha@@example','Good@1234','Good@1234'); pg.click('#auth-submit-btn'); check('rejects bad email','valid email' in toast(),toast())
    fill('Asha Rao','9876543210','asha@example.com','weak','weak'); pg.click('#auth-submit-btn'); check('rejects weak password','weak' in toast().lower(),toast())
    fill('Asha Rao','9876543210','asha@example.com','Good@1234','Good@1234',terms=False); pg.click('#auth-submit-btn'); check('requires terms','Terms' in toast(),toast())
    n=len([c for c in calls if c[1]=='/auth/register']); check('no register call for invalid forms',n==0,n)
    fill('Asha Rao','9999999999','asha@example.com','Good@1234','Good@1234'); pg.click('#auth-submit-btn'); pg.wait_for_timeout(300); check('server error shown (duplicate)','already registered' in toast(),toast())
    fill('Asha Rao','9876543210','asha@example.com','Good@1234','Good@1234'); pg.click('#auth-submit-btn'); pg.wait_for_timeout(600)
    reg=[c for c in calls if c[1]=='/auth/register' and c[2]['phone']=='9876543210'][0][2]
    check('register payload clean (no username)',set(reg)=={'name','phone','email','password','acceptedTerms','referralCode'} and reg['acceptedTerms'] is True,reg)
    check('token stored',pg.evaluate("localStorage.getItem('dhenora_auth_token')")=='tok123')
    check('modal closed after signup',not pg.evaluate("document.getElementById('auth-modal').classList.contains('show')"))
    pg.evaluate("showPage('account')"); pg.wait_for_timeout(200)
    acc=pg.inner_text('#account-content'); check('account shows name + wallet from server','Asha Rao' in acc and '350' in acc,acc[:200])
    pg.evaluate("showPage('refer')"); pg.wait_for_timeout(200)
    check('referral dashboard from server','RAO123' in pg.inner_text('#page-refer') and 'credited' in pg.inner_text('#refer-dashboard').lower())
    # order COD
    pg.evaluate("showPage('shop')"); pg.locator('#shop-products .product-card').first.locator('button').filter(has_text=re.compile('add',re.I)).first.click(); pg.wait_for_timeout(300)
    check('cart has item',pg.evaluate("state.cart.length")==1,pg.evaluate("JSON.stringify(state.cart)"))
    pg.evaluate("openCheckout()"); pg.wait_for_timeout(300)
    pg.evaluate("""()=>{document.getElementById('co-name').value='Asha Rao';document.getElementById('co-phone').value='9876543210';document.getElementById('co-address').value='12 MG Road';document.getElementById('co-city').value='Mangaluru';document.getElementById('co-pincode').value='575001';}""")
    pg.evaluate("goToPayment()"); pg.wait_for_timeout(200)
    pg.evaluate("selectPayment(document.querySelector('.pay-opt[data-pay=\"COD\"]'))"); pg.evaluate("payNow()"); pg.wait_for_timeout(800)
    oc=[c for c in calls if c[1]=='/orders/create']; check('COD order sent to API with auth',len(oc)==1 and oc[0][3]=='Bearer tok123' and oc[0][2]['payment']=='COD',oc)
    if oc: check('order body has items/address, no price fields trusted',oc[0][2]['items']==[{"id":"p1","qty":1}] and oc[0][2]['address']['pincode']=='575001',oc[0][2])
    check('success modal opened',pg.evaluate("document.getElementById('success-modal').classList.contains('show')"))
    check('cart emptied',pg.evaluate("state.cart.length")==0)
    pg.evaluate("closeModal('success-modal')")
    # online payment
    pg.evaluate("addToCart('p1',1)"); pg.evaluate("openCheckout()"); pg.evaluate("goToPayment()"); pg.wait_for_timeout(200)
    pg.evaluate("selectPayment(document.querySelector('.pay-opt[data-pay=\"UPI\"]'))"); pg.evaluate("payNow()"); pg.wait_for_timeout(900)
    co=[c for c in calls if c[1]=='/payments/create-order']; vr=[c for c in calls if c[1]=='/payments/verify']
    check('online: create-order then verify called',len(co)==1 and len(vr)==1,[c[1] for c in calls[-6:]])
    if co: check('online: payload has items+address',co[0][2]['items']==[{"id":"p1","qty":1}] and co[0][2]['amount']>0,co[0][2])
    check('online: success modal',pg.evaluate("document.getElementById('success-modal').classList.contains('show')"))
    pg.evaluate("closeModal('success-modal')")
    # withdraw
    pg.evaluate("openWithdrawModal()"); pg.fill('#withdraw-amount','250'); pg.fill('#withdraw-upi','asha@upi'); pg.evaluate("submitWithdraw()"); pg.wait_for_timeout(500)
    wd=[c for c in calls if c[1]=='/wallet/withdraw']; check('withdraw posted',len(wd)==1 and wd[0][2]=={'amount':250,'method':'UPI','upiId':'asha@upi'},wd)
    # logout/login
    pg.evaluate("signOut()"); pg.wait_for_timeout(300); check('signed out clears token',pg.evaluate("localStorage.getItem('dhenora_auth_token')") in (None,''))
    pg.evaluate("openAuth('login')"); pg.fill('#auth-identifier','9876543210'); pg.fill('#auth-password','Wrong@123'); pg.click('#auth-submit-btn'); pg.wait_for_timeout(300); check('wrong password shows server error','Incorrect' in toast(),toast())
    pg.fill('#auth-password','Good@1234'); pg.click('#auth-submit-btn'); pg.wait_for_timeout(600); check('login works by phone',pg.evaluate("state.user && state.user.name")=='Asha Rao')
    check('no JS errors during flow',not errors,errors)
    pg.screenshot(path='shot_desktop.png',full_page=False)
    pg.goto('http://localhost:8099/index.html'); pg.wait_for_timeout(800); check('session restored after reload',pg.evaluate("state.user && state.user.email")=='asha@example.com')
    m=ctx.new_page(); m.set_viewport_size({'width':390,'height':844}); m.route('**/api/**',handler); m.route(re.compile(r'https://(?!localhost).*'),lambda r:r.abort()); m.goto('http://localhost:8099/index.html'); m.wait_for_timeout(900); m.screenshot(path='shot_mobile.png')
    m.evaluate("window.scrollTo(0,document.body.scrollHeight)"); m.wait_for_timeout(300); m.screenshot(path='shot_mobile_footer.png')
    pg.evaluate("window.scrollTo(0,document.body.scrollHeight)"); pg.wait_for_timeout(300); pg.screenshot(path='shot_desktop_footer.png')
    b.close()
srv.terminate()
bad=[n for n,ok in results if not ok]; print('\n%d checks, %d failed'%(len(results),len(bad)))
