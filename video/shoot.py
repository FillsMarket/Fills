import sys,subprocess,functools,threading,http.server,base64
from playwright.sync_api import sync_playwright
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory='.');H.log_message=lambda *a:None
s=http.server.ThreadingHTTPServer(('127.0.0.1',8767),H);threading.Thread(target=s.serve_forever,daemon=True).start()
FPS=30;L=8*60/128
with sync_playwright() as p:
    b=p.chromium.launch();pg=b.new_page(viewport={'width':1920,'height':1080});errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://127.0.0.1:8767/promo.html');pg.evaluate('document.fonts.load("800 50px A").then(()=>document.fonts.load("500 20px M")).then(()=>document.fonts.ready)')
    if sys.argv[1]=='stills':
        for i in range(8):
            [(pg.evaluate(f'render({i*L+t})'),pg.screenshot(path=f'still{2*i+n}.jpg',type='jpeg',quality=80)) for n,t in enumerate((2.45,3.3))]
    else:
        ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate','30','-i','-','-c:v','libx264','-crf','18','-preset','veryfast','-pix_fmt','yuv420p','video.tmp.mp4'],stdin=subprocess.PIPE)
        for f in range(int(8*L*FPS)):
            pg.evaluate(f'render({f/FPS})');ff.stdin.write(pg.screenshot(type='jpeg',quality=92))
        ff.stdin.close();assert ff.wait()==0
        subprocess.run(['mv','video.tmp.mp4','video.mp4'])
    print('errors',errs);b.close()
s.shutdown()
