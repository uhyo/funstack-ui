import {createRequire} from 'node:module';import fs from 'node:fs';import http from 'node:http';
const req=createRequire('/home/uhyo/repos/funstack-ui/packages/ui/package.json');const pw=req('playwright');
const D=process.argv[2];const src=fs.readFileSync(D+'/scripts/intl-data.js','utf8');
const srv=http.createServer((q,s)=>{s.setHeader('content-type','text/html');s.end('<!doctype html><html lang=en><body></body></html>')}).listen(0);
const url='http://localhost:'+srv.address().port;
(0,eval)(src);const out={node:{v:process.version+' icu '+process.versions.icu+' cldr '+process.versions.cldr,intl:collect(),t:temporal()}};
for(const e of ['chromium','firefox','webkit']){try{const b=await pw[e].launch(e=='webkit'?{executablePath:D+'/wk/run.sh'}:{});const p=await b.newPage();await p.goto(url);await p.evaluate(src);out[e]={v:b.version(),intl:await p.evaluate(()=>collect()),t:await p.evaluate(()=>temporal())};await b.close()}catch(x){console.log(e,String(x).slice(0,400))}}
srv.close();fs.writeFileSync(D+'/engines.json',JSON.stringify(out));
for(const k in out)console.log(k,out[k].v);
const T=Object.keys(out.node.t);for(const k of T){const g={};for(const e in out)(g[out[e].t[k]]??=[]).push(e);console.log(k,Object.keys(g).length==1?'ALL '+Object.keys(g)[0].slice(0,300):JSON.stringify(g).slice(0,600))}
console.log('--- intl differences');
for(const l in out.node.intl)for(const k in out.node.intl[l]){const g={};for(const e in out)(g[out[e].intl[l]?.[k]]??=[]).push(e);if(Object.keys(g).length>1)console.log(l,k,JSON.stringify(g).slice(0,500))}
