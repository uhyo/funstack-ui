import {createRequire} from 'node:module';import http from 'node:http';import fs from 'node:fs';
const pw=createRequire('/home/uhyo/repos/funstack-ui/packages/ui/package.json')('playwright');const D=process.argv[2];const only=process.argv[3];const exe=process.argv[4];
const html=`<!doctype html><html lang=en><body style="font:16px sans-serif"><label>Before<input id=b value="2026-12-24"></label><label for=d>Due date</label><input type=date id=d min=2026-01-01 max=2027-12-31><input id=a aria-label=after>
<p><input type=date id=de lang=de value=2026-09-05> <input type=date id=ja lang=ja value=2026-09-05> <input type=date id=gb lang=en-GB value=2026-09-05></p><p><input type=month id=m value=2026-09> <input type=time id=t value=13:05> <input type=datetime-local id=dl value=2026-09-05T13:05> <input type=week id=w value=2026-W36></p>
<script>window.log=[];for(const e of ['input','change'])d.addEventListener(e,()=>log.push(e+':'+d.value));document.addEventListener('focusin',e=>log.push('focus:'+e.target.id))</script>`;
const srv=http.createServer((q,s)=>{s.setHeader('content-type','text/html');s.end(html)}).listen(0);const url='http://localhost:'+srv.address().port;
const run=async(e,locale,o={})=>{const b=await pw[e].launch({executablePath:exe||undefined,...o});const c=await b.newContext({locale});const p=await c.newPage();await p.goto(url);const L=(n,v)=>console.log(`[${e} ${locale}]`,n,typeof v=='string'?v:JSON.stringify(v));
 const st=()=>p.evaluate(()=>{const r={v:d.value,bad:d.validity.badInput,under:d.validity.rangeUnderflow,over:d.validity.rangeOverflow,missing:d.validity.valueMissing,act:document.activeElement.id,log:log.join(' ')};log.length=0;return r});const reset=()=>p.evaluate(()=>{d.value='';log.length=0});
 L('version',b.version());L('types',await p.evaluate(()=>['date','month','week','time','datetime-local'].map(t=>{const i=document.createElement('input');i.type=t;return t+'='+i.type})));
 await p.screenshot({path:`${D}/native-${e}-${locale}.png`});
 await p.focus('#b');await p.keyboard.press('Tab');L('tab in',await st());
 const seq=locale=='ja-JP'?'20260905':locale=='en-GB'?'05092026':'09052026';for(const ch of seq){await p.keyboard.press(ch)}L('type '+seq,await st());
 for(let i=0;i<4;i++){await p.keyboard.press('Tab');const a=await st();L('tab '+i,a.act);if(a.act!='d')break}
 await reset();await p.focus('#b');await p.keyboard.press('Tab');for(const ch of '023')await p.keyboard.press(ch);L('partial',await st());
 await reset();await p.focus('#b');await p.keyboard.press('Tab');for(const ch of (locale=='en-US'?'02312026':'31022026'))await p.keyboard.press(ch);L('31 Feb',await st());
 await reset();await p.focus('#b');await p.keyboard.press('Tab');await p.keyboard.press('ArrowUp');L('ArrowUp empty',await st());
 await reset();await p.focus('#b');await p.keyboard.press('ControlOrMeta+a');await p.keyboard.press('ControlOrMeta+c');await p.keyboard.press('Tab');await p.keyboard.press('ControlOrMeta+v');L('paste ISO',await st());
 await reset();await p.evaluate(()=>{d.value='2030-01-01'});L('out of range set',await st());
 await reset();L('fill', await p.fill('#d','2026-09-05').then(()=>'ok',x=>String(x).slice(0,80)));L('after fill',await st());
 L('showPicker no activation',await p.evaluate(()=>{try{const i=document.createElement('input');i.type='date';document.body.append(i);i.showPicker();return 'ok'}catch(x){return x.name}}));
 await p.evaluate(()=>{window.sp='';b.addEventListener('keydown',()=>{try{d.showPicker();sp='ok'}catch(x){sp=x.name}})});await p.focus('#b');await p.keyboard.press('x');L('showPicker on key',await p.evaluate(()=>sp));await p.keyboard.press('Escape');
 L('styles',await p.evaluate(()=>({none:CSS.supports('appearance','none'),base:CSS.supports('appearance','base'),pickDate:CSS.supports('selector(::picker(date))'),pickInput:CSS.supports('selector(::picker(input))'),ind:CSS.supports('selector(::-webkit-calendar-picker-indicator)'),edit:CSS.supports('selector(::-webkit-datetime-edit-month-field)'),open:(()=>{try{document.querySelector('input:open');return true}catch{return false}})()})));
 L('aria',(await p.locator('body').ariaSnapshot()).slice(0,1500));
 if(e=='chromium'){const s=await c.newCDPSession(p);const {nodes}=await s.send('Accessibility.getFullAXTree');for(const n of nodes)if(!n.ignored&&/Date|spin|button|DateTime|InputTime|group/i.test(n.role?.value))console.log('  ax',n.role.value,'|',n.name?.value,'|',n.value?.value,'|',(n.properties||[]).filter(x=>/value|inv|haspopup|requ/i.test(x.name)).map(x=>x.name+'='+x.value.value).join(','))}
 await b.close()};
const es=only?[only]:['chromium','firefox'];for(const e of es)for(const l of ['en-US','en-GB','ja-JP'])await run(e,l).catch(x=>console.log(e,l,String(x).slice(0,500)));srv.close();process.exit();
