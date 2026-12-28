// prints, per case, an order-and-coarse-time signature for each variant; only cases where a variant differs from "before"
const fs=require("fs");const B=process.argv[2];const scripts=process.argv[3].split(",");const VS=(process.env.VS||"before,b0,d0").split(",");
const KEEP=new Set(["status","crash","toasts","drawer","dialog","menus","count","pager","chips","cbOpen","nameField","arrow","arrowName","folderSel","viewSel","tab","panel","formError","fieldErrors","menuPend","dialogPend","search","treeStatus","stale"]);
const short=(v)=>typeof v==="string"?v.replace(/\s+/g," ").replace(/ assetsPreviousPage /,"/p").slice(0,22):v;
const bucket=(t)=>t<350?"":"@"+(Math.round(t/500)/2);
function parse(v,sc){let txt="";try{txt=fs.readFileSync(`${process.env.S}/out/${v}-${B}-${sc}.txt`,"utf8");}catch{return {};}
  const out={};for(const b of txt.split(/\n== /).slice(1)){const [name,...lines]=b.split("\n");const ev=[];let focus=null;let prevT=0;
    for(const l of lines){if(l.includes("ACT FAILED")){ev.push("ACTFAIL");continue;}const m=l.match(/^\s+\+(\d+)ms (\{.*\})$/);if(!m)continue;let o;try{o=JSON.parse(m[2]);}catch{continue;}
      if("focus" in o)focus=o.focus;for(const k in o)if(KEEP.has(k))ev.push(`${k}=${short(o[k])}${bucket(+m[1])}`);}
    out[name]={sig:ev.join(" "),focus:short(focus)};}
  return out;}
for(const sc of scripts){const all=VS.map(v=>parse(v,sc));const names=Object.keys(all[0]);
  for(const n of names){const base=all[0][n];const diff=all.some(a=>!a[n]||a[n].sig.replace(/@[\d.]+/g,"")!==base.sig.replace(/@[\d.]+/g,"")||a[n].focus!==base.focus);
    if(!diff&&!process.env.ALL){console.log(`[${sc}] ${n.slice(0,50)}: SAME order (${VS.map((v,i)=>v+": "+(all[i][n].sig.match(/@[\d.]+/g)||[]).slice(-1)).join(", ")})`);continue;}
    console.log(`[${sc}] ${n.slice(0,60)}`);VS.forEach((v,i)=>console.log(`    ${v.padEnd(6)} ${all[i][n]?all[i][n].sig.slice(0,300)+"  | focus:"+all[i][n].focus:"MISSING"}`));}}
