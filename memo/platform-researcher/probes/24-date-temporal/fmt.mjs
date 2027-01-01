import {createRequire} from 'node:module';import fs from 'node:fs';
const pw=createRequire('/home/uhyo/repos/funstack-ui/packages/ui/package.json')('playwright');const D=process.argv[2];
const src=fs.readFileSync(D+'/scripts/fmt.js','utf8');
const H=process.env.HOME+'/.cache/ms-playwright/';const ex=[['chromium'],['firefox']];
for(const n of fs.readdirSync(H).filter(x=>/^chromium-/.test(x))){const p=['chrome-linux64','chrome-linux'].map(s=>H+n+'/'+s+'/chrome').find(fs.existsSync);if(p)ex.push(['chromium',p])}
for(const [e,p] of ex){try{const b=await pw[e].launch({executablePath:p});const g=await b.newPage();await g.evaluate(src);const r=await g.evaluate(()=>typeof Temporal=='undefined'?['no Temporal']:fmtcmp());console.log(e,b.version(),r.length,r.slice(0,4).join('\n   '));await b.close()}catch(x){console.log(e,p,String(x).slice(0,200))}}
