import {createRequire} from 'node:module';const q=createRequire(process.argv[2]+'/');const N=globalThis.Temporal;
const t=(n,f)=>{try{console.log(n,String(f()))}catch(e){console.log(n,'!',e.name,e.message)}};
for(const m of ['@js-temporal/polyfill','temporal-polyfill/full','temporal-polyfill-lite']){const M=await import(q.resolve(m)).catch(e=>({err:e}));const P=M.Temporal??M;if(!P.PlainDate){console.log(m,Object.keys(M).slice(0,8),M.err?.message);continue}
console.log('==',m,'same as native?',P.PlainDate===N.PlainDate);const p=P.PlainDate.from('2026-09-05');
t('instanceof native',()=>p instanceof N.PlainDate);t('toStringTag',()=>Object.prototype.toString.call(p));t('native.from(poly)',()=>N.PlainDate.from(p));t('native.equals(poly)',()=>N.PlainDate.from('2026-09-05').equals(p));t('compare',()=>N.PlainDate.compare(p,'2026-09-06'));
t('native.from(poly hebrew)',()=>N.PlainDate.from(P.PlainDate.from('2026-09-05[u-ca=hebrew]')));t('native.from(poly japanese)',()=>N.PlainDate.from(P.PlainDate.from('2026-09-05[u-ca=japanese]')));
t('poly.from(native)',()=>P.PlainDate.from(N.PlainDate.from('2026-09-05')));t('Intl.format(poly)',()=>new Intl.DateTimeFormat('en').format(p));t('native.from(String(poly heb))',()=>N.PlainDate.from(String(P.PlainDate.from('2026-09-05[u-ca=hebrew]'))));t('React-like own keys',()=>Reflect.ownKeys(p).map(String));}
