import numpy as np, wave
SR=44100; B=60/128; L=8*B; N=int(7*L*SR); mix=np.zeros(N); rng=np.random.default_rng(7)
def add(t,x,g=1):
    i=int(t*SR); j=min(N,i+len(x))
    if j>i>=0: mix[i:j]+=g*x[:j-i]
def T(d): return np.arange(int(d*SR))/SR
def kick():
    t=T(.35); return np.sin(2*np.pi*(45*t+90*(1-np.exp(-t*30))/30))*np.exp(-t*9)
def noise(d,dec,hp=True):
    x=rng.standard_normal(int(d*SR)); 
    if hp: x=np.diff(x,prepend=0)
    return x*np.exp(-T(d)*dec)
def tone(f,d,dec,h=(1,.4,.2)):
    t=T(d); return sum(a*np.sin(2*np.pi*f*(k+1)*t) for k,a in enumerate(h))*np.exp(-t*dec)*np.minimum(1,t*300)
roots=[55,55,43.65,49,55,55,43.65,49]           # A F G
chords=[[220,261.6,329.6],[220,261.6,329.6],[174.6,220,261.6],[196,246.9,293.7]]
for b in range(56):
    t=b*B; s=b//8
    add(t,kick(),.85)
    add(t+B/2,noise(.08,60),.16)
    if b%2: add(t,noise(.18,25),.17)
    for k in (.5,.75): add(t+k*B,tone(roots[s],.16,14),.3)
    if s not in (0,):
        n=chords[s%4][[0,1,2,1][b%4]]*2
        add(t,tone(n,.3,11,(1,.3)),.10); add(t+B/2,tone(n*1.5,.2,16,(1,.3)),.06)
for s in range(7):
    start=s*L
    add(start,np.sin(2*np.pi*38*T(.8))*np.exp(-T(.8)*4),.6); add(start,noise(.9,5,False),.12)   # impact on the cut
    for f in chords[s%4]: add(start,tone(f,L,.9,(1,.25)),.05)
    if s<6:
        m=start+6*B                                                                               # the $ moment
        add(m,kick(),.7)
        for k,f in enumerate((1318.5,1760,2637)): add(m+k*.045,tone(f,.6,7,(1,.2)),.13)
        add(start+4*B,noise(.03,150),.5)                                                          # click
    if s:
        d=.45; r=np.diff(rng.standard_normal(int(d*SR)),prepend=0)*(T(d)/d)**3; add(start-d,r,.22) # riser
mix=np.tanh(mix*1.1); mix*=.9/np.abs(mix).max()
f=int(.6*SR); mix[-f:]*=np.linspace(1,0,f)
w=wave.open('beat_points.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype(np.int16).tobytes()); w.close()
