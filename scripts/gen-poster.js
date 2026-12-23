/* Makes the Poster theme's artwork from its font: the status words, each bent
   into its own shape, the weekday letters, the objects and the paper.
   usage: node scripts/gen-poster.js      (reads and writes poster/) */
const fs = require('fs'), path = require('path'), z = require('zlib');
const D = path.join(__dirname, '..', 'poster');
let inkPng = null;

/* ================= words ================= */
const b=fs.readFileSync(path.join(D,'Anton-Regular.ttf')),T={};for(let i=0,n=b.readUInt16BE(4);i<n;i++){const o=12+i*16;T[b.toString('latin1',o,o+4)]=b.readUInt32BE(o+8)}
const lf=b.readInt16BE(T.head+50),nh=b.readUInt16BE(T.hhea+34);let cm;for(let i=0,n=b.readUInt16BE(T.cmap+2);i<n;i++){const o=T.cmap+4+i*8,s=T.cmap+b.readUInt32BE(o+4);if(b.readUInt16BE(o)===3&&b.readUInt16BE(s)===4)cm=s}
const gid=c=>{const n=b.readUInt16BE(cm+6)/2;for(let i=0;i<n;i++){const e=b.readUInt16BE(cm+14+i*2);if(c>e)continue;const s=b.readUInt16BE(cm+16+n*2+i*2),d=b.readInt16BE(cm+16+n*4+i*2),ro=cm+16+n*6+i*2,r=b.readUInt16BE(ro);if(c<s)return 0;return r?(b.readUInt16BE(ro+r+(c-s)*2)+d)&65535:(c+d)&65535}return 0};
const off=g=>T.glyf+(lf?b.readUInt32BE(T.loca+g*4):b.readUInt16BE(T.loca+g*2)*2);
function glyph(ch){const g=gid(ch.charCodeAt(0)),adv=b.readUInt16BE(T.hmtx+Math.min(g,nh-1)*4);let o=off(g);if(off(g+1)===o)return{adv,c:[]};const nc=b.readInt16BE(o);if(nc<0)throw Error('composite '+ch);o+=10;const ends=[];for(let i=0;i<nc;i++,o+=2)ends.push(b.readUInt16BE(o));o+=2+b.readUInt16BE(o);const N=ends[nc-1]+1,f=[];while(f.length<N){const v=b[o++];f.push(v);if(v&8)for(let r=b[o++];r--;)f.push(v)}
const rd=(s,m)=>{let v=0;return f.map(q=>{if(q&s){const d=b[o++];v+=q&m?d:-d}else if(!(q&m)){v+=b.readInt16BE(o);o+=2}return v})},X=rd(2,16),Y=rd(4,32);let s=0;return{adv,c:ends.map(e=>{const p=[];for(let i=s;i<=e;i++)p.push([X[i],Y[i],f[i]&1]);s=e+1;return p})}}
const flat=p=>{const q=[];p.forEach((a,i)=>{const n=p[(i+1)%p.length];q.push(a);if(!a[2]&&!n[2])q.push([(a[0]+n[0])/2,(a[1]+n[1])/2,1])});while(!q[0][2])q.push(q.shift());const out=[];for(let i=0;i<q.length;){const a=q[i],m=q[(i+1)%q.length];if(m[2]){const L=Math.hypot(m[0]-a[0],m[1]-a[1]),k=Math.max(1,Math.ceil(L/260));for(let j=0;j<k;j++)out.push([a[0]+(m[0]-a[0])*j/k,a[1]+(m[1]-a[1])*j/k]);i++}else{const z=q[(i+2)%q.length];for(let j=0;j<5;j++){const t=j/5,u=1-t;out.push([u*u*a[0]+2*u*t*m[0]+t*t*z[0],u*u*a[1]+2*u*t*m[1]+t*t*z[1]])}i+=2}}return out};
const CAP=(()=>{let m=0;glyph('H').c.flat().forEach(p=>m=Math.max(m,p[1]));return m})();
/* map(u,v): u 0..1 along the line, v 0 (top) .. 1 (baseline) */
function line(txt,map){const G=[...txt].map(glyph);let x0=1e9,x1=-1e9,x=0;G.forEach(g=>{g.c.flat().forEach(p=>{x0=Math.min(x0,p[0]+x);x1=Math.max(x1,p[0]+x)});g.x=x;x+=g.adv*(g.c.length?.975:.6)});return G.filter(g=>g.c.length).map(g=>g.c.map(c=>{let l='';return'M'+flat(c).map(p=>{const[a,d]=map((p[0]+g.x-x0)/(x1-x0),1-p[1]/CAP),s=a.toFixed(1)+' '+d.toFixed(1);return s}).filter(s=>s!==l&&(l=s)).join('L')+'Z'}).join(''))}
const box=(x0,y0,x1,y1)=>(u,v)=>[x0+(x1-x0)*u,y0+(y1-y0)*v];
const W={};
W.behind=[line('BEHIND',box(3,6,97,100))];
const sh=(x0,y0,x1,y1,k)=>(u,v)=>[x0+(x1-x0)*u+(1-v)*k,y0+(y1-y0)*v];
W.now=[line('START',sh(3,7,84,43,13)),line('NOW',sh(3,49,80,123,17))];
const hw=y=>15.5+27*Math.pow(Math.abs(y-65)/50,1.15),hg=(y0,y1)=>(u,v)=>{const y=y0+(y1-y0)*v;return[50+(u-.5)*2*hw(y),y]};
W.tight=[line('NO TIME',hg(17,54)),line('TO',hg(57,73)),line('SPARE',hg(76,113))];
W.soon=[line('STARTS',box(4,7,96,36)),...[...'SOON'].map((c,i)=>line(c,box(4+i*23.4,[70,61,53,45][i],25.8+i*23.4,[70,61,53,45][i]+80)))];
const pv=(y0,y1)=>(u,v)=>{const y=y0+(y1-y0)*v,w=19+25*(y/130);return[50+(u-.5)*2*w*.84,y]};
W.ok=[line('ON',pv(6,42)),line('TRACK',pv(49,124))];
const rx=u=>4+92*(1-Math.pow(1-u,1.55)),wd=(a,c)=>(u,v)=>{const x=rx(u),t=(x-4)/92,top=6+t*46,bot=124-t*46,h=bot-top,A=top+h*a,C=top+h*c;return[x,A+(C-A)*v]};
W.later=[line('STARTS',wd(0,.47)),line('LATER',wd(.53,1))];
W.none=[line('NO',box(6,9,94,60)),line('DATES',box(6,69,94,121))];
W.done=[line('DONE',box(13,45,87,85))];
/* pressing towards you: the middle of the line is tallest */
const bulge=(x0,x1,mid,h)=>(u,v)=>{const k=.62+.38*Math.sin(Math.PI*u);return[x0+(x1-x0)*(u-.055*Math.sin(2*Math.PI*u)),mid+(v-.5)*h*k]};
W.today=[line('DO',box(24,7,76,42)),line('TODAY',bulge(3,97,86,82))];
/* two letters still on the ledge, the last one going over the edge */
const tip=(x,y,w,h,px,py,deg)=>(u,v)=>{const a=deg*Math.PI/180,X=x+w*u-px,Y=y+h*v-py;return[px+X*Math.cos(a)-Y*Math.sin(a),py+X*Math.sin(a)+Y*Math.cos(a)]};
W.due=[line('DU',box(5,20,59,106)),line('E',tip(63,20,27,86,66,108,17)),['M0 108H64V130H57V115H0Z']];
W.week=[...'MTWTFSS'].map(c=>line(c,box(2,0,98,100))[0]);

/* ================= objects and paper ================= */
let sd=4711;const R=()=>(sd=sd*16807%2147483647)/2147483647,h2=(x,y,s=0)=>{let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)+Math.imul(s,1274126177)|0;n=Math.imul(n^n>>>13,1274126177);return((n^n>>>16)>>>0)/4294967296},
sm=t=>t*t*(3-2*t),vn=(x,y,s,w=0)=>{const i=Math.floor(x),j=Math.floor(y),a=sm(x-i),b=sm(y-j),m=v=>w?((v%w)+w)%w:v,q=(p,r)=>h2(m(p),m(r),s);return(q(i,j)*(1-a)+q(i+1,j)*a)*(1-b)+(q(i,j+1)*(1-a)+q(i+1,j+1)*a)*b};
const crcT=[...Array(256)].map((_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^n>>>1:n>>>1;return n>>>0}),crc=b=>{let c=~0;for(const v of b)c=crcT[(c^v)&255]^c>>>8;return~c>>>0},ch=(t,d)=>{const h=Buffer.alloc(8);h.writeUInt32BE(d.length);h.write(t,4);const c=Buffer.alloc(4);c.writeUInt32BE(crc(Buffer.concat([h.subarray(4),d])));return Buffer.concat([h,d,c])};
function png(name,w,h,ix,pal){const row=Math.ceil(w/2),raw=Buffer.alloc((row+1)*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)raw[y*(row+1)+1+(x>>1)]|=ix[y*w+x]<<(x&1?0:4);const H=Buffer.alloc(13);H.writeUInt32BE(w);H.writeUInt32BE(h,4);H[8]=4;H[9]=3;const o=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),ch('IHDR',H),ch('PLTE',Buffer.from(pal.flatMap(p=>p.slice(0,3)))),ch('tRNS',Buffer.from(pal.map(p=>p[3]))),ch('IDAT',z.deflateSync(raw,{level:9})),ch('IEND',Buffer.alloc(0))]);if(name==='ink')inkPng=o;else fs.writeFileSync(path.join(D,name+'.png'),o);console.log(name,w+'x'+h,Math.round(o.length/1024)+'KB')}
/* ---- signed distance helpers ---- */
const L=Math.hypot,mn=Math.min,mx=Math.max,ab=Math.abs;
const cyl=(a,r,h,rd=0)=>{const d=a[0]-r+rd,e=ab(a[1])-h+rd;return mn(mx(d,e),0)+L(mx(d,0),mx(e,0))-rd},cap=(x,y,q,ax,ay,az,bx,by,bz,r)=>{const px=x-ax,py=y-ay,pz=q-az,vx=bx-ax,vy=by-ay,vz=bz-az,t=mx(0,mn(1,(px*vx+py*vy+pz*vz)/(vx*vx+vy*vy+vz*vz)));return L(px-vx*t,py-vy*t,pz-vz*t)-r},
bx=(x,y,q,a,b,c,r)=>{const X=ab(x)-a+r,Y=ab(y)-b+r,Z=ab(q)-c+r;return L(mx(X,0),mx(Y,0),mx(Z,0))+mn(mx(X,Y,Z),0)-r};
/* materials: 0 black enamel, 1 chrome, 2 white face, 3 dark wood, 4 matte grey */
const SC={
clock:{w:440,h:520,s:2.6,cx:0,cy:.2,ry:-.34,rx:.16,f(x,y,q){let d=cyl([L(x,y),q],1,.36,.1),m=0;const t=(v,k)=>{if(v<d){d=v;m=k}};t(L(L(x,y)-.99,q-.34)-.085,1);t(cyl([L(x,y),q-.31],.93,.05),2);
for(const s of[-1,1]){const cx=s*.6,cy=1.0,nx=s*.5,ny=.866,X=x-cx,Y=y-cy,k=X*nx+Y*ny;t(mx(ab(L(X,Y,q)-.45)-.03,-k),1);t(L(X-nx*.47,Y-ny*.47,q)-.08,1);t(cap(x,y,q,s*.42,.75,0,cx+nx*.4,cy+ny*.4,0,.05),1);t(cap(x,y,q,s*.55,-.8,0,s*.84,-1.24,.1,.085),1);t(L(x-s*.86,y+1.27,q-.1)-.13,0)}
t(cap(x,y,q,0,.9,0,0,1.36,0,.04),1);t(bx(x,y-1.36,q,.17,.085,.09,.03),0);if(y>1.3)t(L(L(x,y-1.02)-.8,q)-.045,1);return[d,m]},
tex(x,y){const r=L(x,y),a=(Math.atan2(x,y)/Math.PI*180+360)%360,n=a/30,e=ab(n-Math.round(n))*30/180*Math.PI*r;if(r>.7&&r<.86&&e<(Math.round(n)%3?.022:.05))return .03;const m5=ab((a/6)-Math.round(a/6))*6/180*Math.PI*r;if(r>.81&&r<.86&&m5<.008)return .1;
const hand=(ang,len,w)=>{const t=ang/180*Math.PI,k=x*Math.sin(t)+y*Math.cos(t),p=ab(x*Math.cos(t)-y*Math.sin(t));return k>-.16&&k<len&&p<w*(1-.55*mx(0,k)/len)};if(r<.085)return .02;if(hand(33,.74,.05))return -1;if(hand(3,.47,.075))return .02;return .93}},
whistle:{w:560,h:400,s:3.95,cx:.62,cy:.0,ry:.42,rx:.3,f(x,y,q){const ch=cyl([L(x,y),q],.78,.42,.07),mp=bx(x-1.13,y-.53,q,1.17,.25,.36,.05);let d=mn(ch,mp),m=0;
d=mx(d,-bx(x-.72,y-.86,q,.17,.42,.27,.02));d=mx(d,-cyl([L(x,y),q],.62,.3,.03));d=mx(d,-bx(x-1.7,y-.53,q,.95,.1,.24,.02));const t=(v,k)=>{if(v<d){d=v;m=k}};t(L(x-.25,y+.2,q)-.34,4);t(ab(cyl([L(x,y),q-.42],.5,.02,.01)),1);t(L(L(x+.98,y-.12)-.2,q)-.045,1);t(L(L(x-1.52,y-.53),0)>9?9:bx(x-1.56,y-.53,q,.05,.275,.385,.02),1);return[d,m]}},
frame:{w:480,h:560,s:2.62,cx:0,cy:0,ry:.0,rx:.13,f(x,y,q){let d=9,m=3;const t=(v,k)=>{if(v<d){d=v;m=k}},r=L(x,q),Y=ab(y);t(cyl([r,Y-1.36],1.12,.075,.04),0);t(cyl([r,Y-1.235],1.0,.055,.03),1);
for(const[a,c]of[[-.99,.1],[.99,.1]]){const X=L(x-a,q-c);t(mx(X-(.045+.03*Math.cos(y*7.2)*Math.cos(y*7.2)),Y-1.2),1);t(L(x-a,(Y-.55),q-c)-.09,1);t(L(x-a,Y-1.13,q-c)-.1,1)}return[d*.8,m]}},
ball:{w:300,h:300,s:2.3,cx:0,cy:0,ry:0,rx:0,f(x,y,q){return[L(x,y,q)-1,4]}}};
function render(n){const o=SC[n],{w,h}=o,sc=o.s/w,cy=Math.cos(o.ry),sy=Math.sin(o.ry),cx=Math.cos(o.rx),sx=Math.sin(o.rx),rot=(x,y,q)=>{const Y=y*cx-q*sx,Q=y*sx+q*cx;return[x*cy+Q*sy,Y,-x*sy+Q*cy]};
const inv=v=>{const X=v[0]*cy-v[2]*sy,Q=v[0]*sy+v[2]*cy;return[X,v[1]*cx+Q*sx,-v[1]*sx+Q*cx]},f=o.f,g=new Float32Array(w*h).fill(-2),dir=rot(0,0,-1);
for(let j=0;j<h;j++)for(let i=0;i<w;i++){let P=rot((i-w/2)*sc+o.cx,(h/2-j)*sc+o.cy,3.2),t=0,k=0,r;for(;k<90&&t<6.4;k++){r=f(P[0]+dir[0]*t,P[1]+dir[1]*t,P[2]+dir[2]*t);if(r[0]<.0025)break;t+=r[0]*.92}if(k===90&&r[0]>.02||t>=6.4)continue;
const p=[P[0]+dir[0]*t,P[1]+dir[1]*t,P[2]+dir[2]*t],e=.002,q=(a,b,c)=>f(p[0]+a,p[1]+b,p[2]+c)[0];let N=[q(e,0,0)-q(-e,0,0),q(0,e,0)-q(0,-e,0),q(0,0,e)-q(0,0,-e)];const l=L(...N)||1;N=N.map(v=>v/l);const V=inv(N),m=r[1];
let ao=1;for(const a of[.06,.16,.32])ao-=mx(0,a-f(p[0]+N[0]*a,p[1]+N[1]*a,p[2]+N[2]*a)[0])*1.25;ao=mx(.15,ao);const key=mx(0,V[0]*-.5+V[1]*.62+V[2]*.6),rim=Math.pow(1-mx(0,V[2]),3),hf=mx(0,V[0]*-.28+V[1]*.36+V[2]*.89),ry=2*V[2]*V[1],rxx=2*V[2]*V[0];let c;
if(m===2){const x=o.tex(p[0],p[1]);if(x<0){g[j*w+i]=-1;continue}c=x*(.55+.5*key)*mn(1,ao*1.25)}
else if(m===1){const s=ry+.22*rxx,env=s>.62?.95:s>.3?.35+.9*(s-.3):s>.02?.98-.6*(.3-s):s>-.12?.05:s>-.5?.16+.5*(-.12-s):.55;c=env*(.55+.45*ao)+.9*Math.pow(hf,70)}
else if(m===4)c=(.1+.95*key)*ao+.4*Math.pow(hf,40);
else c=(.03+.23*key)*ao+.95*Math.pow(hf,46)+(ry>.45&&ry<.7?.2:0)+.3*rim;g[j*w+i]=mx(0,mn(1,c))}
/* photocopy: contrast, clumpy grain, few greys, and a rough scissor edge in cream */
const ix=new Uint8Array(w*h),S=8;for(let j=0;j<h;j++)for(let i=0;i<w;i++){const v=g[j*w+i];if(v===-1){ix[j*w+i]=R()<.07?1:10;continue}if(v<-1){let near=9;const rr=n==='ball'?0:5;for(let b=-rr;b<=rr;b++)for(let a=-rr;a<=rr;a++){const X=i+a,Y=j+b;if(X>=0&&Y>=0&&X<w&&Y<h&&g[Y*w+X]>-1.5)near=mn(near,L(a,b))}if(near<2.2+2.6*vn(i/9,j/9,5))ix[j*w+i]=R()<.05?6:9;continue}
let c=mx(0,mn(1,(v-.06)*1.12));c=c<.5?2*c*c*.9+c*.1:1-Math.pow(2-2*c,2)/2*.9-(1-c)*.1;const gr=(vn(i/1.7,j/1.7,3)-.5)*.42+(R()-.5)*.3+(vn(i/5,j/5,8)-.5)*.1;c+=gr*(.45+1.1*c*(1.15-c));ix[j*w+i]=1+mx(0,mn(S-1,Math.round(c*(S-1))))}
const K=[20,18,16],C=[236,226,205],pal=[[0,0,0,0]];for(let i=0;i<S;i++)pal.push([...K.map((k,a)=>Math.round(k+(C[a]-k)*i/(S-1))),255]);pal.push([240,231,212,255],[228,48,28,255]);png(n,w,h,ix,pal)}
const cream=a=>[240,231,212,a],inkc=a=>[24,20,16,a];
function paper(){let n=320,ix=new Uint8Array(n*n);const put=(x,y,v)=>{x=((x|0)%n+n)%n;y=((y|0)%n+n)%n;ix[y*n+x]=mx(ix[y*n+x],v)};
/* wear: ink missing from coloured ground */
for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=vn(x/40,y/40,1,8),c=vn(x/3.2,y/3.2,2,100);if(R()<.005+.04*mx(0,a-.5))ix[y*n+x]=1+(R()*3|0);if(c>.95&&a>.56)put(x,y,3)}for(let i=0;i<9;i++){let x=R()*n,y=R()*n,a=R()*6.28;for(let k=0;k<30+R()*70;k++){x+=Math.cos(a);y+=Math.sin(a);a+=(R()-.5)*.12;if(R()<.75)put(x,y,1+(R()*3|0))}}png('wear',n,n,ix,[cream(0),cream(46),cream(90),cream(150)]);
ix=new Uint8Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=vn(x/32,y/32,4,10);if(R()<.03+.09*mx(0,a-.4))ix[y*n+x]=1+(R()*2.3|0)}for(let i=0;i<16;i++){let x=R()*n,y=R()*n,a=R()*6.28;for(let k=0;k<8+R()*20;k++){x+=Math.cos(a);y+=Math.sin(a);a+=(R()-.5)*.5;put(x,y,2)}}png('grime',n,n,ix,[inkc(0),inkc(20),inkc(44),inkc(80)]);
/* holes in big black type */
ix=new Uint8Array(n*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const a=vn(x/20,y/20,6,16),c=vn(x/2.2,y/2.2,7,145);ix[y*n+x]=c>.975-.075*Math.max(0,a-.35)*1.6||R()<.003?0:R()<.03?1:2}png('ink',n,n,ix,[[0,0,0,0],[0,0,0,130],[0,0,0,255]]);
/* worn edges, cut in nine so they never stretch */
for(const[nm,col,s0]of[['edge',cream,20]]){n=180;ix=new Uint8Array(n*n);const E=40;for(let y=0;y<n;y++)for(let x=0;x<n;x++){const dx=mn(x,n-1-x),dy=mn(y,n-1-y),d=mn(dx,dy),cr=mx(0,1-L(dx,dy)/30),u=dx<dy?y:x,sd2=dx<dy?(x<n/2?1:2):(y<n/2?3:4),w=-.35+15*Math.pow(vn(u/3.1,sd2*9,s0),7)*(vn(u/17,sd2*5,s0+4)>.55?1:.04)+7*Math.pow(vn(u/11,sd2*7,s0+1),6)+22*cr*Math.pow(vn(x/3.4,y/3.4,s0+2),1.7);if(d<w)ix[y*n+x]=R()<.1?0:d<w*.55?3:2;else if(d<E&&R()<.05*(1-d/E))ix[y*n+x]=1}png(nm,n,n,ix,[col(0),col(90),col(170),col(235)])}}

/* each picture starts from the same seed, so it comes out the same every time */
for (const name of ['clock', 'whistle', 'frame', 'ball']) { sd = 4711; render(name); }
sd = 4711; paper();
fs.writeFileSync(path.join(D, 'words.js'), "'use strict';\n// made by scripts/gen-poster.js; don't edit\nconst PosterArt = "
  + JSON.stringify({ words: W, ink: 'data:image/png;base64,' + inkPng.toString('base64') }) + ';\n');
