// Phần chuyển động của landing Robot An: robot xoay theo chuột, kéo xoay 360 độ, bấm thử nhắc thuốc / SOS / trò chuyện.
// Ảnh xoay dựng từ bản CAD có màu (00_Robot_An_v3_Mau_Lap_Rap.3mf); turntable.json ghi vị trí màn hình ở từng góc.
import data from "./turntable.json";

/**
 * @param {HTMLElement} root
 * @param {() => boolean} onLogin trả về true nếu đã tự mở màn đăng nhập
 * @returns {() => void} hàm dọn dẹp
 */
export function mountLanding(root, onLogin) {
const TT = { w: data.robot.w, h: data.robot.h, f: data.robot.f.map((f) => ({ ...f, im: null })) };
const HEAD = data.head;
let dead = false;
const obs = [], ivs = [], offs = [];
const $ = (s, e = root) => e.querySelector(s), $$ = (s, e = root) => [...e.querySelectorAll(s)];
const every = (f, ms) => ivs.push(setInterval(f, ms));
const on = (t, f, o) => { window.addEventListener(t, f, o); offs.push(() => window.removeEventListener(t, f, o)); };

const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const pos=(el,f)=>el.style.backgroundPosition=`${-(f%6)*320}px ${-Math.floor(f/6)*240}px`;
$$('.card i').forEach(i=>pos(i,+i.dataset.f));
// maps the 320x240 screen onto the projected quad of the real LCD
function quad(q){const[[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q,dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,
 D=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/D,h=(dx1*dy3-dx3*dy1)/D,a=x1-x0+g*x1,b=x3-x0+h*x3,d=y1-y0+g*y1,e=y3-y0+h*y3,W=320,H=240;
 return `matrix3d(${[a/W,d/W,0,g/W,b/H,e/H,0,h/H,0,0,1,0,x0,y0,0,1].map(v=>+v.toFixed(7)).join()})`}
const IM={};
const load=f=>IM[f.a]??=new Promise(r=>{const m=new Image;m.onload=()=>{f.im=m;r(1)};m.onerror=()=>r(0);m.src=`/an/r/a${String(f.a+180).padStart(3,'0')}.webp`});
const norm=a=>((a+180)%360+360)%360-180;
class Bot{
 constructor(el,k){this.el=el;this.c=$('canvas',el);this.f=$('.face',el);this.a=this.t=0;this.k=k;this.last=null;this.set(0);
  const ro=new ResizeObserver(()=>this.size());ro.observe(el);obs.push(ro);
  const go=()=>{if(dead)return;requestAnimationFrame(go);const d=this.t-this.a;if(Math.abs(d)>.05){this.a+=d*(calm?1:this.k);this.draw()}};go()}
 size(){const r=Math.min(devicePixelRatio||1,2),w=this.el.clientWidth;this.s=w/TT.w;this.c.width=Math.min(w*r,900);this.c.height=this.c.width*TT.h/TT.w;this.last=null;this.draw()}
 draw(){if(!this.s)return;const n=norm(this.a);let b=null,bd=1e9;for(const f of TT.f){const d=Math.abs(norm(f.a-n));if(f.im&&d<bd){bd=d;b=f}}
  if(b&&b!==this.last){this.last=b;const x=this.c.getContext('2d');x.clearRect(0,0,this.c.width,this.c.height);x.drawImage(b.im,0,0,this.c.width,this.c.height);
   const o=Math.max(0,Math.min(1,(66-Math.abs(b.a))/14));this.f.style.opacity=o;if(o)this.f.style.transform=quad(b.q.map(p=>p.map(v=>v*this.s)))}}
 set(f){this.m=f;pos(this.f,f)}
 blink(){if([0,1,3].includes(this.m)){this.f.classList.remove('blink');void this.f.offsetWidth;this.f.classList.add('blink')}}
}
const b1=new Bot($('#b1'),.12),b2=new Bot($('#b2'),.1);
load(TT.f.find(f=>f.a===0)).then(()=>{if(dead)return;b1.size();b2.size();$('#stage').classList.remove('fold');b1.set(11);
 TT.f.filter(f=>Math.abs(f.a)<=30).forEach(load);
 const io=new IntersectionObserver(e=>{if(e[0].isIntersecting){io.disconnect();TT.f.forEach(f=>load(f).then(()=>{b2.last=null;b2.draw()}))}},{root,rootMargin:'1200px'});obs.push(io);io.observe($('#xoay'))});
setTimeout(()=>{if(b1.m===11)b1.set(0)},2600);
on('pointermove',e=>{if(e.pointerType==='touch')return;const r=$('#b1').getBoundingClientRect();if(r.bottom<0)return;b1.t=Math.max(-30,Math.min(30,(e.clientX-r.left-r.width/2)/innerWidth*74))},{passive:true});
if(matchMedia('(hover:none)').matches&&!calm){let n=0;every(()=>{b1.t=[0,18,0,-18][++n%4]},2400)}
const Q=[[13,'Ơ, ai chọc An đó?'],[8,'Nhột nha!'],[12,'Chọc nữa An mách bà đó.'],[16,'Rảnh vậy, gọi cho ông bà chưa?'],[19,'Thôi mà, An ngại.'],[9,'Rồi rồi, thương bạn luôn.']];let qi=0,qt,night=false;const idle=()=>night?20:0;
const poke=()=>{const[f,t]=Q[qi++%Q.length],q=$('.quip');b1.set(f);q.textContent=t;q.classList.add('on');clearTimeout(qt);qt=setTimeout(()=>{q.classList.remove('on');b1.set(idle())},2600);
 if(!calm)$('#b1').animate([{transform:'none'},{transform:'scale(1.03,.96) translateY(2%)'},{transform:'scale(.985,1.02) translateY(-1%)'},{transform:'none'}],{duration:420,easing:'ease-out'})};
$('#sw').onclick=()=>{night=!night;$('#sw').setAttribute('aria-checked',night);$('#dau').classList.toggle('night',night);const q=$('.quip');b1.set(night?17:11);q.textContent=night?'Khuya rồi, bà ngủ ngon nha.':'Sáng rồi! Dậy uống thuốc nào.';q.classList.add('on');clearTimeout(qt);qt=setTimeout(()=>{q.classList.remove('on');b1.set(idle())},2600)};
$('#b1').onclick=poke;$('#b1').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();poke()}};

const lamp=(l,b)=>{l.style.left=b.offsetLeft+'px';l.style.width=b.offsetWidth+'px';l.style.opacity=1};
const nl=$('nav .lamp');$$('nav a:not(.go)').forEach(a=>a.onpointerenter=()=>lamp(nl,a));$('nav').onpointerleave=()=>nl.style.opacity=0;

// try-it demo: timings follow the real robot (remind again at 10 min, message family at 25 min, SOS hold 3 s, 30 s countdown, double tap cancels)
const hf=$('#head .face'),hb=$('b',hf);
const hd={m:0,f:hf,set(f){this.m=f;pos(hf,f);hb.style.display='none'},blink:Bot.prototype.blink};
const hro=new ResizeObserver(()=>{const s=$('#head').clientWidth/HEAD.w;hf.style.transform=quad(HEAD.q.map(p=>p.map(v=>v*s)))});hro.observe($('#head'));obs.push(hro);
const pf=$('#pk .face'),pk={m:0,f:pf,blink:Bot.prototype.blink};pos(pf,0);let ps=1,px=0,py=0;
const lay=()=>{pf.style.transform=quad(HEAD.q.map(([x,y])=>[x*ps+px,y*ps+py]))};
const pro=new ResizeObserver(()=>{ps=$('#pk').clientWidth/HEAD.w;lay()});pro.observe($('#pk'));obs.push(pro);
on('pointermove',e=>{const r=$('#pk').getBoundingClientRect();if(r.top>innerHeight)return;px=Math.max(-1,Math.min(1,(e.clientX-r.left-r.width/2)/400))*ps*70;py=Math.max(-1,Math.min(1,(e.clientY-r.top-r.height/2)/400))*ps*50;lay()},{passive:true});
const pio=new IntersectionObserver(e=>$('#pk').classList.toggle('up',e[0].isIntersecting),{threshold:.35});pio.observe($('.wm'));obs.push(pio);
every(()=>{pk.blink();b1.blink();b2.blink();hd.blink()},3300);
let run=0,tap=null,sayT,cur;
const T=(f,ms)=>{const r=run;setTimeout(()=>!dead&&r===run&&f(),ms)};
const say=t=>{const e=$('#say');clearInterval(sayT);if(calm){e.textContent=t;return}let n=0;e.textContent='';sayT=setInterval(()=>{e.textContent=t.slice(0,n+=2);if(n>=t.length)clearInterval(sayT)},22)};
const clock=t=>$('#clock').textContent=t;
const notify=(w,t,m)=>{$('#none').style.display='none';const d=document.createElement('div');d.className='nt';const s=document.createElement('strong');s.textContent=w;const e=document.createElement('em');e.textContent=t;s.append(e);const p=document.createElement('div');p.textContent=m;d.append(s,p);$('#nts').prepend(d)};
const ctl=(...b)=>$('#ctl').replaceChildren(...b.map(([t,f,c=''])=>{const e=document.createElement('button');e.className='btn '+c;const s=document.createElement('span');s.textContent=t;e.append(s);if(f)e.onclick=f;return e}));
const hot=v=>{$('#room').classList.toggle('hot',v>0);$('#scr').classList.toggle('hot',v>1)};
const again=()=>ctl(['Thử lại',()=>start(cur)]);
const S={
 med(){clock('08:00');hd.set(5);say('Bà ơi, 8 giờ rồi. Uống viên huyết áp rồi hẵng xem phim nha!');
  const ok=t=>()=>{tap=null;run++;hd.set(18);clock(t);say('Giỏi quá! An ghi vào sổ rồi đó.');notify('App Robot An',t,'Đã xác nhận uống thuốc huyết áp.');$('#scr').classList.add('ok');again()};
  const giveUp=()=>{tap=null;clock('08:25');hd.set(14);say('Vậy An nhắn cho người nhà nha, để có người gọi hỏi bà.');notify('Zalo, Robot An','08:25','Ông/bà CHƯA xác nhận "Uống thuốc huyết áp" lúc 08:00 (đã nhắc 2 lần, 25 phút). Gia đình hãy gọi điện hỏi thăm.');again()};
  const forget=()=>{clock('08:10');hd.set(5);say('Mười phút rồi bà ơi. Viên thuốc vẫn nằm đó chờ bà kìa.');tap=ok('08:11');ctl(['Bà uống rồi',ok('08:11'),'k'],['Vẫn quên',giveUp])};
  tap=ok('08:01');ctl(['Bà uống rồi',ok('08:01'),'k'],['Giả vờ quên',forget])},
 sos(){clock('14:20');hd.set(0);say('Giữ nút đỏ đủ 3 giây, y như giữ nút sau lưng An.');ctl(['Giữ 3 giây để báo',null,'r hold']);
  const b=$('#ctl .hold');let h;
  const send=()=>{run++;tap=null;hd.set(23);hot(2);clock('14:21');say('An báo người nhà rồi. Bà ngồi yên, đừng cố đứng dậy nha.');notify('Zalo, Robot An','14:21','SOS! Ông/bà vừa bấm nút khẩn cấp. Gọi về nhà ngay.');notify('App Robot An','14:21','Báo động khẩn cấp, chuông đang reo.');again()};
  const no=()=>{run++;tap=null;hot(0);hd.set(11);say('Không sao là An mừng rồi. Làm An hết hồn!');again()};
  const cd=()=>{let n=30,l=-9999;run++;hd.set(6);hb.style.display='block';hb.textContent='GỌI SAU 30s';hot(1);say('An sắp báo người nhà. Không sao thì chạm mặt An hai cái để hủy.');
   const step=()=>{hb.textContent=`GỌI SAU ${--n}s`;n>0?T(step,400):send()};T(step,400);
   tap=()=>{const t=performance.now();if(t-l<700)no();l=t};
   ctl(['Báo ngay',send,'r'],['Tôi ổn, hủy',no])};
  const up=()=>{b.classList.remove('on');clearTimeout(h)},dn=()=>{b.classList.add('on');clearTimeout(h);h=setTimeout(()=>b.isConnected&&cd(),3000)};
  b.onpointerdown=dn;b.onpointerup=b.onpointerleave=b.onpointercancel=up;b.oncontextmenu=e=>e.preventDefault();
  b.onkeydown=e=>{if((e.key===' '||e.key==='Enter')&&!e.repeat)dn()};b.onkeyup=up},
 chat(){clock('16:05');hd.set(11);say('Hỏi An gì đi, An đang rảnh nè.');
  const A=[['Hôm nay bà buồn quá',10,'Có An đây mà. Bà kể An nghe, kể xong mình gọi cho cháu nha. Cháu không bắt máy là An mắng.'],['An biết hát không?',8,'Biết chứ! Mà An hát xong hàng xóm chuyển nhà thì bà đừng trách An nha.'],['Bà ăn thêm cái kẹo nhé?',12,'Một cái thôi nha. An mà có tay dài là An cất hũ kẹo đi rồi đó.']];
  const list=()=>ctl(...A.map(([q,f,a])=>[q,()=>{run++;ctl();hd.set(1);say('“'+q+'”');T(()=>hd.set(2),1100);T(()=>{hd.set(3);say(a)},2000);T(()=>{hd.set(f);list()},3800)}]));list()}
};
const start=k=>{cur=k;run++;tap=null;hot(0);$('#scr').classList.remove('ok');$('#nts').replaceChildren();$('#none').style.display='';
 $$('.tabs button').forEach(b=>{const s=b.dataset.t===k;b.setAttribute('aria-selected',s);if(s)lamp($('.tabs .lamp'),b)});S[k]()};
$$('.tabs button').forEach(b=>b.onclick=()=>start(b.dataset.t));
$$('[data-login]').forEach(a=>a.onclick=e=>{if(onLogin())e.preventDefault()});
$$('[data-go]').forEach(a=>a.onclick=()=>start(a.dataset.go));
$('#head .tap').onclick=()=>{if(tap)tap();else{const o=hd.m;hd.set(8);T(()=>hd.set(o===8?0:o),900)}};
start('med');
const relamp=()=>lamp($('.tabs .lamp'),$('.tabs [aria-selected=true]'));document.fonts?.ready.then(relamp);on('resize',relamp);

// 360 view
const P=[['Màn hình cảm ứng',0,'2,8 inch. Chạm một cái để xác nhận đã uống thuốc, chạm hai cái để hủy báo động.'],['Hông ba lô',-100,'Cổng sạc USB-C và công tắc nguồn nằm bên hông, dễ với tay.'],['Loa sau đầu',180,'Giọng An phát ra từ đây khi trò chuyện và nhắc thuốc.'],['Nút SOS',150,'Nút đỏ trên ba lô. Giữ 3 giây, không cần nhìn màn hình.']];
const pick=i=>pb.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
const pb=P.map(([t,a,d],i)=>{const b=document.createElement('button'),h=document.createElement('b'),s=document.createElement('span');h.textContent=t;s.textContent=d;b.append(h,s);b.setAttribute('aria-pressed',i===0);b.onclick=()=>{b2.t=b2.a+norm(a-b2.a);pick(i)};$('#pts').append(b);return b});
{const el=$('#b2');let x=null,s;el.onpointerdown=e=>{x=e.clientX;s=b2.t;el.setPointerCapture(e.pointerId)};
 el.onpointermove=e=>{if(x===null)return;b2.t=s+(e.clientX-x)*.55;const n=norm(b2.t);let m=0,md=1e9;P.forEach((p,i)=>{const d=Math.abs(norm(p[1]-n));if(d<md){md=d;m=i}});pick(m)};
 el.onpointerup=el.onpointercancel=()=>x=null}
const NM=['Chờ','Đang nghe','Suy nghĩ','Đang nói','Vui vẻ','Uống thuốc','Báo động','Mất kết nối','Cười to','Thương','Hiền','Xin chào','Nháy mắt','Ngạc nhiên','Buồn','Lo lắng','Khó hiểu','Buồn ngủ','Ngôi sao','Ngại','Ngủ','Cần sạc pin','Đang sạc','Đã báo người thân'];
const fb=NM.map((n,i)=>{const b=document.createElement('button');b.setAttribute('aria-label',n);b.title=n;b.setAttribute('aria-pressed',i===0);b.style.backgroundPosition=`${i%6*20}% ${Math.floor(i/6)/3*100}%`;
 b.onclick=()=>{b2.set(i);b2.t=b2.a+norm(-b2.a);pick(0);fb.forEach((x,j)=>x.setAttribute('aria-pressed',i===j))};$('#faces').append(b);return b});

// on a phone, show that phone's install button first
const ua=navigator.userAgent,and=/Android/i.test(ua),ios=/iPhone|iPad/i.test(ua);
if(and||ios){$('#dlp').textContent=and?'Bấm mở, đăng nhập, rồi vào menu Chrome chọn Thêm vào màn hình chính.':'Bấm cài rồi làm theo hướng dẫn. Không cần vào App Store.';if(and)$('#qi').before($('#qa'))}

return () => {
  dead = true;
  run++;
  clearInterval(sayT);
  clearTimeout(qt);
  ivs.forEach((i) => clearInterval(i));
  offs.forEach((f) => f());
  obs.forEach((o) => o.disconnect());
  for (const id of ["#pts", "#faces", "#nts", "#ctl"]) $(id).replaceChildren();
};
}
