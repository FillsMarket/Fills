D='#17151F';P='#6D43F5';L='#C3AEFF';W='#FFFEFC';G='#66626E'
def card(x,y,w,h,body,bg=W,col='#141219'):
    return f'<div style="position:absolute;left:{x}px;top:{y}px;width:{w}px;height:{h}px;box-sizing:border-box;padding:40px 44px;border-radius:36px;background:{bg};color:{col}">{body}</div>'
def label(t,c=G): return f'<p style="margin:0;font-size:27px;font-weight:700;letter-spacing:.04em;color:{c}">{t}</p>'
def role(x,t,big,text):
    return card(x,450,460,390,label(t)+f'<p style="margin:24px 0 18px;font-size:76px;line-height:1;font-weight:800;color:{P}">{big}</p><p style="margin:0;font-size:31px;line-height:1.35">{text}</p>')
def step(x,t,big,text):
    return f'<div style="position:absolute;left:{x}px;top:968px;width:380px"><p style="margin:0;font-size:26px;font-weight:700;color:{L}">{t}</p><p style="margin:14px 0 10px;font-size:84px;line-height:1;font-weight:800">{big}</p><p style="margin:0;font-size:28px;line-height:1.35">{text}</p></div>'
arrow=lambda x:f'<p style="position:absolute;left:{x}px;top:1012px;margin:0;font-size:64px;color:{L}">&rarr;</p>'
# rate chart: x = pool used 0..100, y = yearly borrow rate 0..150
X=lambda u:90+u*6.8; Y=lambda r:300-r*1.7
chart=(f'<svg width="860" height="345" viewBox="0 0 860 345" style="position:absolute;left:26px;top:122px" font-family="Archivo" font-size="24" fill="#141219">'
 f'<path d="M{X(0)} {Y(0)}H{X(100)}" stroke="#D9D6E0" stroke-width="3"/>'
 f'<path d="M{X(0)} {Y(2)}L{X(80)} {Y(12)}L{X(100)} {Y(150)}" fill="none" stroke="{P}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round"/>'
 + ''.join(f'<circle cx="{X(u)}" cy="{Y(r)}" r="10" fill="{P}"/>' for u,r in ((0,2),(80,12),(100,150)))
 + f'<text x="{X(0)}" y="{Y(2)-22}" text-anchor="middle" font-weight="800" font-size="32">2%</text>'
 f'<text x="{X(80)-44}" y="{Y(12)-30}" text-anchor="middle" font-weight="800" font-size="32">12%</text>'
 f'<text x="{X(100)-24}" y="{Y(150)+10}" text-anchor="end" font-weight="800" font-size="32">150%</text>'
 + ''.join(f'<text x="{X(u)}" y="336" text-anchor="middle" fill="{G}">{u}% used</text>' for u in (0,80,100)) + '</svg>')
body=f'''<svg width="1600" height="2000" viewBox="0 0 1600 2000" style="position:absolute;left:0;top:0" fill="none">
<path d="M0 1880C300 1760 520 1920 860 1810S1280 1620 1600 1650V2000H0Z" fill="{P}" opacity=".6"/>
<path d="M0 1940C340 1840 600 1970 940 1870S1320 1740 1600 1760V2000H0Z" fill="#A98BFF" opacity=".35"/></svg>
<div style="position:absolute;left:90px;top:70px;display:flex;align-items:center;gap:20px"><svg width="80" height="80" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="18" fill="#fff"/><path d="M20 49V15H47V23H29V29H42V37H29V49Z" fill="{D}"/></svg><span style="font-size:44px;font-weight:800;font-stretch:125%">FILLS</span></div>
<h1 style="position:absolute;left:90px;top:180px;margin:0;font-size:92px;line-height:1.06;font-weight:800;font-stretch:112%">When Ink rallies,<br><span style="color:{L}">keep your coins.</span></h1>
{role(90,'COIN HOLDERS','Borrow','Post your coin, borrow WETH and use it elsewhere without selling.')}
{role(570,'WETH LENDERS','Earn','Lend to those borrowers and collect the interest they pay.')}
{role(1050,'LIQUIDATORS','+12%','Repay unsafe debt and take collateral worth 12% more.')}
<p style="position:absolute;left:90px;top:890px;margin:0;font-size:40px;font-weight:800">Example: you hold $500 of PRIM</p>
{step(90,'DEPOSIT','$500','of PRIM as collateral. The coins stay yours.')}{arrow(480)}
{step(600,'BORROW UP TO','$150','of WETH (30%) to use in the rally.')}{arrow(990)}
{step(1110,'THEN','Repay','the loan plus interest, and take your PRIM back.')}
{card(90,1200,940,500,label('BUSIER POOL, HIGHER YEARLY BORROW RATE')+chart)}
{card(1060,1200,450,500,label('THE RISK','#FFFFFF')+'<p style="margin:26px 0 18px;font-size:100px;line-height:1;font-weight:800">&minus;33%</p><p style="margin:0;font-size:31px;line-height:1.4">Borrow the full 30%, and a fall of about a third against WETH gets you liquidated. Interest brings that closer. Meme coins can move that fast.</p>',P,'#fff')}
<p style="position:absolute;left:90px;top:1738px;margin:0;font-size:29px;line-height:1.5">Beta markets on Ink: PRIM, HKT, SENTRY, QUOTRON and WIRED. Each capped at 0.3 WETH.<br>You can only borrow what lenders have deposited.</p>
<p style="position:absolute;left:94px;bottom:80px;margin:0;font-size:48px;font-weight:800">fills.market</p>
<p style="position:absolute;left:94px;bottom:36px;margin:0;font-size:24px">Unaudited contracts, you can lose money. Not financial advice.</p>'''
html=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><title>FILLS rally</title><style>@font-face{{font-family:Archivo;src:url(../../node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2);font-weight:100 900;font-stretch:62% 125%}}body{{margin:0}}</style></head><body><div style="width:1600px;height:2000px;position:relative;overflow:hidden;background:{D};font-family:Archivo,sans-serif;color:#fff">{body}</div></body></html>'''
open('project/rally.html','w').write(html)
