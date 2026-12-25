"""Original 18 s track, 96 BPM, on the same beat grid as config.js. Needs numpy + ffmpeg. Writes music.m4a; copy it to assets/."""
import numpy as np, subprocess, wave
SR=44100; D=18.0; N=int(SR*D); B=60/96; L=np.zeros(N+SR*4); Rr=np.zeros(N+SR*4); rs=np.random.RandomState(3)
f=lambda m:440*2**((m-69)/12)
def add(x,t,g=1,pan=0):
    i=int(t*SR); x=x[:max(0,len(L)-i)]; L[i:i+len(x)]+=x*g*np.cos((pan+1)*np.pi/4); Rr[i:i+len(x)]+=x*g*np.sin((pan+1)*np.pi/4)
def bell(m,d=2.2):
    t=np.arange(int(SR*d))/SR; F=f(m); return (np.sin(2*np.pi*F*t+1.6*np.exp(-t*7)*np.sin(2*np.pi*F*2*t))*np.exp(-t*2.6)+.25*np.sin(2*np.pi*F*3*t)*np.exp(-t*6))*np.minimum(1,t/.004)
def pad(m,d,bright):
    t=np.arange(int(SR*d))/SR; x=0
    for det in(-.07,0,.07):
        for h in range(1,7): x=x+np.sin(2*np.pi*f(m+det)*h*t+rs.rand()*6)/h**(2.4-bright)
    return x*np.clip(np.minimum(t/.35,(d-t)/.45),0,1)/3
def bass(m,d):
    t=np.arange(int(SR*d))/SR; return np.tanh(1.5*np.sin(2*np.pi*f(m)*t)+.35*np.sin(4*np.pi*f(m)*t))*np.clip(np.minimum(t/.01,(d-t)/.08),0,1)
def kick():
    t=np.arange(int(SR*.38))/SR; return np.sin(2*np.pi*(46*t+7.5*(1-np.exp(-t*28))/1.0))*np.exp(-t*9)
def noise(d,lo,hi):
    X=np.fft.rfft(rs.randn(int(SR*d))); q=np.fft.rfftfreq(int(SR*d),1/SR); X[(q<lo)|(q>hi)]=0; x=np.fft.irfft(X,int(SR*d)); return x/np.abs(x).max()
CH=[(53,[65,69,72,76]),(55,[67,71,74,79]),(52,[64,67,71,76]),(57,[64,69,72,76]),(53,[65,69,72,79]),(55,[67,71,74,79]),(48,[64,67,72,76]),(48,[64,67,72,76])]
bar=4*B
for b,(root,ch) in enumerate(CH):
    t0=b*bar
    if t0>=D: break
    full=b>=3
    for m in ch: add(pad(m-12,bar+.4,.35 if full else 0),t0,.05 if full else .034,rs.rand()*1.2-.6)
    pat=[0,2,1,3,2,1,3,2] if full else [0,None,2,None,3,None,1,None]
    for k,p in enumerate(pat):
        t=t0+k*B/2
        if p is None or t>D-.6: continue
        add(bell(ch[p]+(12 if full else 0)),t,.15 if full else .2,(k%4-1.5)*.3)
        add(bell(ch[p]+(12 if full else 0),1.4),t+B*.75,.05,(1.5-k%4)*.5)
    if full and b<7:
        for k in range(4):
            add(kick(),t0+k*B,.5); add(bass(root-12,B*.42),t0+(k+.5)*B,.17)
            add(noise(.06,6000,15000)*np.exp(-np.arange(int(SR*.06))/SR*60),t0+(k+.5)*B,.06,.3)
            if k%2: add(noise(.2,900,7000)*np.exp(-np.arange(int(SR*.2))/SR*22),t0+k*B,.11)
    elif not full: add(kick(),t0,.22)
r=noise(2.4,400,9000)*np.linspace(0,1,int(SR*2.4))**2.6; add(r,5.1,.22)                       # riser
imp=noise(2.2,60,5000)*np.exp(-np.arange(int(SR*2.2))/SR*3); add(imp,7.5,.28)                   # drop
for i,m in enumerate([72,76,79,84,88,91,96]): add(bell(m,2.6),13.75+i*.055,.11,i/4-.8)          # eyes open
def verb(x):
    ir=rs.randn(int(SR*2))*np.exp(-np.arange(int(SR*2))/SR*3.2); n=len(x)+len(ir); y=np.fft.irfft(np.fft.rfft(x,n)*np.fft.rfft(ir,n),n)[:len(x)]; return y/np.sqrt((ir**2).sum())
o=np.stack([L+.32*verb(L),Rr+.32*verb(Rr)],1)[:N]; e=np.ones(N); k=int(SR*.9); e[-k:]=np.linspace(1,0,k)**1.5; o*=e[:,None]; o=np.tanh(o/np.abs(o).max()*1.7); o*=.89/np.abs(o).max()
w=wave.open('music.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((o*32767).astype('<i2').tobytes()); w.close()
subprocess.run('ffmpeg -v error -y -i music.wav -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 44100 -c:a aac -b:a 192k music.m4a',shell=True,check=True)
