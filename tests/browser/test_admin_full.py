# Browser test of the admin panel with realistic sample data. Needs: pip install playwright && playwright install chromium
# Run from the DHENORA-V4 folder:  python3 tests/browser/test_admin_full.py frontend
import re,subprocess,time,json,sys
from playwright.sync_api import sync_playwright
ROOT=sys.argv[1] if len(sys.argv)>1 else 'frontend'
srv=subprocess.Popen(['python3','-m','http.server','8091','--directory',ROOT],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
def order(i,status,paid,pay):
    return {"id":f"DHN12345678{i:02d}","date":f"2026-12-0{i}T10:00:00Z","status":status,"total":798+i,"subtotal":749,"discount":0,"walletUsed":0,"shipping":49,"paid":paid,"payment":pay,"items":[{"id":"p1","name":"A2 Ghee","size":"500 ml","price":749,"qty":1}],"address":{"name":f"Cust {i}","phone":f"98765432{i:02d}","address":"12 MG Road","city":"Mangaluru","pincode":"575001"},"statusHistory":[{"status":status,"date":f"2026-12-0{i}T10:00:00Z"}]}
ORD=[order(1,'Confirmed',False,'COD'),order(2,'Delivered',True,'UPI'),order(3,'Cancelled',False,'COD'),order(4,'Shipped',True,'UPI')]
def state(empty_content):
    return {"products":[{"id":"p1","category":"ghee","name":"A2 Ghee","size":"500 ml","price":749,"mrp":899,"stock":5,"rating":4.9,"img":"","images":[],"labTests":[]}],"store":{"orders":ORD,"withdrawRequests":[{"id":"w1","date":"2026-12-02T10:00:00Z","customerName":"Asha","phone":"9876543210","method":"UPI","upiId":"a@upi","amount":300,"status":"Pending"}]},"coupons":{"WELCOME50":{"type":"flat","value":50,"min":0,"label":"x"}},"giftcards":[{"code":"GC1","balance":500,"expiry":"2027-01-01","created":"2026-12-01T00:00:00Z"}],"collections":[],"preferences":{},"content":{} if empty_content else {}}
def h(r):
    path=r.request.url.split('/api',1)[1].split('?')[0]
    def j(o,s=200): r.fulfill(status=s,content_type='application/json',body=json.dumps(o))
    if path=='/admin/login': return j({"token":"adm","admin":{"email":"a@b.co"}})
    if path=='/admin/state': return j(state(True))
    return j({"orders":[],"items":[],"tickets":[],"logs":[]})
fails=0
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':900}); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.dismiss())
    pg.add_init_script('window.Chart=function(){this.destroy=function(){}}')
    pg.route('**/api/**',h); pg.route(re.compile(r'https://(?!localhost).*'),lambda r:r.abort())
    pg.goto(f'http://localhost:8091/admin.html'); pg.fill('#adminSecret','x'); pg.fill('#adminTotp','123456'); pg.click('#adminLoginBtn'); pg.wait_for_timeout(1500)
    secs=list(dict.fromkeys(pg.eval_on_selector_all('[data-sec]','e=>e.map(x=>x.dataset.sec)')))
    for s in secs:
        try: pg.evaluate(f"switchSection('{s}')"); pg.wait_for_timeout(80)
        except Exception as e: errs.append(f'{s}: {str(e)[:200]}')
    for js in ["openOrderModal('DHN1234567802')","closeModal('orderModal')","openRefundModal('DHN1234567802')","closeModal('refundModal')","openProductModal()","closeModal('productModal')","openCustomerModal('9876543202')","closeModal('customerModal')"]:
        try: pg.evaluate(js); pg.wait_for_timeout(60)
        except Exception as e: errs.append(f'{js}: {str(e)[:200]}')
    print(len(secs),'sections opened with data and an empty (fresh-database) content setting')
    print('ERRORS:',errs or 'none'); fails=len(errs)
    pg.evaluate("switchSection('orders')"); pg.screenshot(path='/tmp/shot_admin_orders.png'); b.close()
srv.terminate(); sys.exit(1 if fails else 0)
