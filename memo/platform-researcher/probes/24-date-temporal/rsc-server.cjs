const R='/home/uhyo/repos/funstack-ui/node_modules/.pnpm/@vitejs+plugin-rsc@0.5.39_react-dom@19.3.1_react@19.3.1__react@19.3.1_vite@8.4.0_@types+node@26.6.11_esbuild@0.28.2_/node_modules/@vitejs/plugin-rsc/dist/vendor/react-server-dom';const S=require(R+'/server.node');const {PassThrough}=require('stream');
(async()=>{const d=Temporal.PlainDate.from('2026-09-05');
for(const [n,v] of Object.entries({temporalProp:{type:'x',p:{d}},iso:{type:'x',p:{d:String(d)}},date:{type:'x',p:{d:new Date(0)}},map:{type:'x',p:{d:new Map([['2026-09-05',1]])}}})){
 const React={$$typeof:Symbol.for('react.transitional.element'),type:'div',key:null,ref:null,props:v.p,_store:{}};
 const errs=[];const s=S.renderToPipeableStream(v.p,{}, {onError(e){errs.push(e.message);return 'x'}});const pt=new PassThrough();let o='';pt.on('data',c=>o+=c);await new Promise(r=>{pt.on('end',r);s.pipe(pt)});console.log('[flight]',n,errs.join(' ').slice(0,500)||'ok',errs.length?'':o.slice(-200).trim())}
 // client component prop
 const C=S.registerClientReference(function(){},'m','C');
 const el={$$typeof:Symbol.for('react.transitional.element'),type:C,key:null,ref:null,props:{value:d}};
 const map={};const errs=[];const s=S.renderToPipeableStream(el,new Proxy({},{get:()=>({id:'m',chunks:[],name:'C',async:false})}),{onError(e){errs.push(e.message)}});const pt=new PassThrough();pt.resume();await new Promise(r=>{pt.on('end',r);s.pipe(pt)});console.log('[client prop]',errs.join('|'));
})();
