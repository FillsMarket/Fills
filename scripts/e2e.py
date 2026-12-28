import json,subprocess,time,os
from playwright.sync_api import sync_playwright
os.chdir(os.path.join(os.path.dirname(__file__),'..'))
node=subprocess.Popen(['node','scripts/devnode.js'],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
web=subprocess.Popen(['python3','-m','http.server','8765','-d','site'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    for line in node.stdout:
        if line.startswith('{'): env=json.loads(line); break
    real=open('site/config.js').read()
    state={'factory':''}
    def cfg(route):
        o={'rpc':'http://127.0.0.1:8546','factory':state['factory'],'betaFactory':state.get('beta',''),'betaCoins':env['coins'],'uniV3Factory':env['v3f'],'uniV2Factory':env['v2f'],
           'tokens':{'USDC':{'address':env['usd'],'decimals':6},'WETH':{'address':env['weth'],'decimals':18}}}
        route.fulfill(body=real+'\nObject.assign(window.CFG,%s)'%json.dumps(o),content_type='application/javascript')
    wallet="""window.ethereum={on(){},async request({method,params}){
      if(method.startsWith('wallet_'))return null;
      if(method==='eth_requestAccounts')method='eth_accounts';
      const r=await(await fetch('http://127.0.0.1:8546',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:params||[]})})).json();
      if(r.error)throw r.error; return method==='eth_accounts'?[r.result[0]]:r.result;}};"""
    with sync_playwright() as p:
        b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':850})
        errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.route('**/config.js*',cfg)
        pg.route('https://api.geckoterminal.com/**',lambda r:r.abort())
        pg.add_init_script(wallet)
        base='http://127.0.0.1:8765/'
        pg.goto(base+'deploy.html'); pg.fill('#inky',''); pg.click('#go'); pg.wait_for_selector('text=Done. Open config.js',timeout=90000)
        state['factory']=pg.inner_text('#log').split('factory: "')[1].split('"')[0]; print('deploy page ok')
        pg.goto(base+'app.html'); pg.click('#connect'); pg.wait_for_selector('#cSrc option',state='attached')
        pg.fill('#cToken',env['meme']); pg.select_option('#cSrc',label='Uniswap v3 · 0.3% fee'); pg.click('#create')
        pg.wait_for_selector('.card .act',timeout=60000); print('market created')
        def do(kind,amt=None):
            pg.select_option('.act',kind)
            if amt: pg.fill('.amt',amt)
            pg.evaluate("document.querySelector('#msg').textContent=''")
            old=pg.query_selector('.act')
            pg.click('.go')
            pg.wait_for_function("e=>!e.isConnected||/error|revert|unhealthy|enough/i.test(document.querySelector('#msg').textContent)",arg=old,timeout=60000)
            assert not old.evaluate('e=>e.isConnected'),kind+': '+pg.inner_text('#msg')
            print(kind,'ok')
        do('supply','5000'); do('supplyCollateral','100000'); do('borrow','250')
        pg.select_option('.act','borrow'); pg.fill('.amt','500'); pg.click('.go'); pg.wait_for_timeout(4000); print('over-borrow refused:',pg.inner_text('#msg')[:60])
        pg.screenshot(path='shot-app.png',full_page=False)
        do('repayAll'); do('withdrawCollateral','100000'); do('withdraw')
        # beta markets
        pg.goto(base+'deploy-beta.html'); pg.fill('#bot',env['bot']); pg.click('#go'); pg.wait_for_selector('text=ORACLE=',timeout=90000)
        log=pg.inner_text('#log'); state['beta']=log.split('betaFactory: "')[1].split('"')[0]; oracle=log.split('ORACLE=')[1].strip()
        subprocess.run(['node','scripts/post.js',oracle]+env['coins'],check=True); print('beta deployed, prices posted')
        pg.goto(base+'markets.html'); pg.click('#connect'); pg.wait_for_function("document.querySelectorAll('#list .card').length>=5",timeout=90000)
        card=pg.locator('#list .card',has_text='HKT')
        def act(kind,amt):
            card.locator('.act').select_option(kind); card.locator('.amt').fill(amt); old=card.element_handle(); card.locator('.go').click()
            pg.wait_for_function("e=>!e.isConnected||/error|revert|unhealthy|enough|cap/i.test(document.querySelector('#msg').textContent)",arg=old,timeout=60000)
            return old.evaluate('e=>e.isConnected'),pg.inner_text('#msg')
        for k,v in [('supply','1'),('supplyCollateral','1000000'),('borrow','0.2')]:
            stuck,m=act(k,v); assert not stuck,k+': '+m; print('beta',k,'ok')
        stuck,m=act('borrow','0.15'); assert stuck and 'cap' in m,m; print('beta cap refused:',m[:60])
        pg.evaluate("document.querySelector('#msg').textContent=''"); pg.wait_for_timeout(1500)
        pg.screenshot(path='shot-beta.png'); pg.screenshot(path='shot-beta-full.png',full_page=True)
        pg.goto(base+'index.html'); pg.wait_for_timeout(800)
        pg.fill('#tok','0x123'); pg.click('#check-btn'); assert 'Enter a token' in pg.inner_text('#ansNote')
        state['factory']=''
        pg.goto(base+'index.html'); pg.wait_for_timeout(1000)
        pg.screenshot(path='shot-home.png'); pg.screenshot(path='shot-full.png',full_page=True)
        m=b.new_page(viewport={'width':390,'height':844}); m.route('https://api.geckoterminal.com/**',lambda r:r.abort())
        for f in ['index.html','app.html','markets.html','docs.html','deploy.html','deploy-beta.html']:
            m.goto(base+f); m.wait_for_timeout(500); print(f,'mobile width',m.evaluate('document.documentElement.scrollWidth'))
        m.goto(base+'index.html'); m.wait_for_timeout(500); m.screenshot(path='shot-mobile.png')
        print('page errors:',errs)
finally:
    node.kill(); web.kill()
