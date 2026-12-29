"""End-to-end checks using the local Firebase Suite only. No emails leave the emulator."""
from playwright.sync_api import sync_playwright, expect
import os, re, time, json, urllib.request, urllib.parse, pathlib
site='http://127.0.0.1:4173/'
auth='http://127.0.0.1:9099/emulator/v1/projects/demo-vyapardwar/'
store='http://127.0.0.1:8080/v1/projects/demo-vyapardwar/databases/(default)/documents/'
unique=str(time.time_ns())
password='Private-test-'+unique
def fetch(url, data=None, method='GET'):
    req=urllib.request.Request(url,method=method,data=json.dumps(data).encode() if data else None,
         headers={'Content-Type':'application/json','Authorization':'Bearer owner'})
    return json.load(urllib.request.urlopen(req,timeout=10))
def action(email,kind):
    codes=fetch(auth+'oobCodes')['oobCodes']
    code=[c for c in codes if c['email']==email and c['requestType']==kind][-1]
    return site+'?'+urllib.parse.urlparse(code['oobLink']).query
def fill(page, **values):
    for key,value in values.items():page.fill(f'[name="{key}"]',value)
def click(page,text):
    page.locator('main').get_by_text(text,exact=True).filter(visible=True).last.click()
def header(page,text):
    expect(page.locator("main h1")).to_have_text(text,timeout=12000)
def submit(page):
    page.locator('main form .btn.primary').first.click()
def open_page(mobile=False):
    page=browser.new_context(viewport={'width':390 if mobile else 1366,'height':844}).new_page()
    page.set_default_timeout(7000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda e:print('Browser error',e.text[:230]) if e.type=='error' and 'Failed to load' not in e.text else None)
    return page
def signup(role,admin=False):
    page=open_page(role=='buyer')
    email=role+('admin' if admin else '')+unique+'@example.com'
    page.goto(site+'#register/'+role)
    header(page,'Create an account')
    fill(page,name='Test '+role,email=email,phone='9876543210',password=password,repeat='wrong repeat')
    page.check('[name=terms]')
    submit(page)
    expect(page.locator('[role=alert]')).to_contain_text('don’t match')
    fill(page,repeat=password)
    submit(page)
    header(page,'Check your email')
    account=next(u for u in fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-vyapardwar/accounts:batchGet?maxResults=1000')['users'] if u['email']==email)
    uid=account['localId']
    profile=fetch(store+'users/'+uid)['fields']
    assert profile['role']['stringValue']==role and profile['phone']['stringValue']=='+919876543210'
    assert 'password' not in profile and 'repeat' not in profile
    if admin: fetch(store+'admins/'+uid,{'fields':{'reviewer':{'booleanValue':True}}},'PATCH')
    click(page,'I’ve verified my email')
    expect(page.locator('main [role=alert]')).to_contain_text('Open the link')
    verify=page.context.new_page()
    verify.goto(action(email,'VERIFY_EMAIL'))
    click(verify,'Verify my email')
    header(verify,'Email verified')
    verify.close()
    click(page,'I’ve verified my email')
    header(page,'Profile' if role=='buyer' else 'My listings')
    page.reload()
    header(page,'Profile' if role=='buyer' else 'My listings')
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print('PASS registration, stored profile, verification and session persistence',role)
    return page,email
def login(page,email,pw,role='buyer'):
    page.goto(site+'#login/'+role)
    header(page,'Log in')
    fill(page,email=email,password=pw)
    submit(page)
def tests():
    buyer,email=signup('buyer')
    fill(buyer,name='Changed Buyer')
    click(buyer,'Save profile')
    expect(buyer.locator('.toast')).to_contain_text('updated')
    buyer.reload()
    expect(buyer.locator('[name=name]')).to_have_value('Changed Buyer')
    buyer.goto(site+'#admin')
    header(buyer,'Access restricted')
    buyer.goto(site+'#profile')
    click(buyer,'Log out')
    buyer.wait_for_url('**/#home')
    login(buyer,email,password,'seller')
    expect(buyer.locator('main [role=alert]')).to_contain_text('registered as a buyer')
    click(buyer,'Forgot password?')
    unknown='missing'+unique+'@example.com'
    fill(buyer,email=unknown)
    submit(buyer)
    header(buyer,'Check your inbox')
    assert not any(c['email']==unknown for c in fetch(auth+'oobCodes')['oobCodes'])
    click(buyer,'Try another email')
    fill(buyer,email=email)
    submit(buyer)
    header(buyer,'Check your inbox')
    reset=action(email,'PASSWORD_RESET')
    buyer.goto(reset)
    header(buyer,'Choose a new password')
    newpw=password+'-updated'
    fill(buyer,password=newpw,repeat=newpw)
    submit(buyer)
    header(buyer,'Password updated')
    buyer.goto(reset)
    expect(buyer.locator('main [role=alert]')).to_contain_text('expired')
    login(buyer,email,password)
    expect(buyer.locator('main [role=alert]')).to_contain_text('Check your email')
    login(buyer,email,newpw)
    header(buyer,'Profile')
    print('PASS unknown email protection')
    print('PASS updated profile, role check, admin restriction, single-use reset, old and new passwords')
    seller,_=signup('seller')
    click(seller,'Add listing')
    seller.locator('main select').first.select_option('2')
    seller.locator('main input').nth(0).fill('4')
    title='Salon '+unique
    seller.locator('main input').nth(1).fill(title)
    seller.locator('main textarea').fill('A small salon with four chairs.')
    seller.locator('input[type=file]').set_input_files('assets/handover.webp')
    seller.locator('button[aria-label="Remove photo 1"]').wait_for()
    click(seller,'Save draft')
    header(seller,'My listings')
    click(seller,'Edit')
    expect(seller.locator('main input').nth(1)).to_have_value(title)
    click(seller,'Continue')
    seller.locator('main select').first.select_option(label='Uttarakhand')
    for i,value in enumerate(['Dehradun','Rajpur','248001','Clock tower']):
        seller.locator('main input').nth(i).fill(value)
    seller.locator('main input').last.fill('Private address')
    click(seller,'Continue')
    for i,value in enumerate(['300000','10000','50000','15000']):
        seller.locator('main input').nth(i).fill(value)
    click(seller,'Continue')
    seller.locator('main textarea').fill('Four chairs')
    seller.locator('main input').first.fill('Moving')
    click(seller,'Continue')
    click(seller,'Submit for review')
    header(seller,'My listings')
    expect(seller.locator('.status')).to_have_text('In review')
    buyer.goto(site+'#browse')
    expect(buyer.locator('.results')).not_to_contain_text(title)
    reviewer,_=signup('buyer',True)
    click(reviewer,'Review queue')
    header(reviewer,'Review queue')
    row=reviewer.locator('.desk-row').filter(has_text=title)
    row.get_by_text('Review',exact=True).click()
    expect(reviewer.locator('dialog')).to_contain_text('Private address')
    reviewer.locator('dialog').get_by_text('Approve',exact=True).click()
    expect(row).to_have_count(0)
    print('PASS seller photo, draft, edit, submit and manual approval')
    buyer.goto(site+'#home')
    expect(buyer.locator('.latest')).to_contain_text(title)
    click(buyer,title)
    expect(buyer.locator('main')).not_to_contain_text('Private address')
    click(buyer,'Show seller details')
    expect(buyer.locator('main')).to_contain_text('Private address')
    assert buyer.locator('a[href^="tel:"]').get_attribute('href')=='tel:+919876543210'
    buyer.locator('main .save').click()
    expect(buyer.locator('.toast')).to_contain_text('Saved')
    buyer.goto(site+'#saved')
    expect(buyer.locator('main')).to_contain_text(title)
    # A removed business should not prevent an active bookmark from loading.
    accounts=fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-vyapardwar/accounts:batchGet?maxResults=1000')
    buyer_uid=next(u['localId'] for u in accounts['users'] if u['email']==email)
    fetch(store+'users/'+buyer_uid+'/saved/verifyEmptyBookmark1',{'fields':{'createdAt':{'timestampValue':'2026-01-01T00:00:00Z'}}},'PATCH')
    buyer.reload()
    expect(buyer.locator('main')).to_contain_text(title)
    expect(buyer.locator('main')).to_contain_text('Unavailable listing')
    click(buyer,'Remove from saved')
    expect(buyer.locator('main')).not_to_contain_text('Unavailable listing')
    expect(buyer.locator('main')).to_contain_text(title)
    print('PASS deleted and live bookmarks coexist, unavailable bookmark removed')
    seller.reload()
    click(seller,'Pause')
    expect(seller.locator('.status')).to_have_text('Paused')
    buyer.reload()
    expect(buyer.locator('main')).to_contain_text('Unavailable listing')
    expect(buyer.locator('main')).not_to_contain_text(title)
    click(seller,'Resume')
    expect(seller.locator('.status')).to_have_text('Listed')
    click(seller,'Mark as sold')
    seller.locator('dialog .btn.primary').click()
    expect(seller.locator('.status')).to_have_text('Sold')
    click(seller,'Delete')
    seller.locator('dialog .btn.primary').click()
    expect(seller.locator('.desk-row')).to_have_count(0)
    print('PASS buyer contact, saved businesses, pause, resume, sale and delete')
with sync_playwright() as pw:
    errors=[]
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
    try:
        tests()
        assert not errors,errors
    except Exception:
        for ctx in browser.contexts:
            for page in ctx.pages:
                print(page.url.split('?')[0],page.locator('body').inner_text()[-600:])
        print(errors)
        raise
    finally:
        browser.close()
