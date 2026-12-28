// usage: digest.cjs <browser> <script> <caseSubstring> <field,field,...>
const fs=require("fs");const [B,sc,cs,fl]=process.argv.slice(2);const fields=fl.split(",");
const short=(v)=>typeof v==="string"?v.replace(/\s+/g," ").slice(0,34):v;
for(const v of (process.env.VS||"before,b0,d0").split(",")){
  let txt="";try{txt=fs.readFileSync(`${process.env.S}/out/${v}-${B}-${sc}.txt`,"utf8");}catch{continue;}
  const blocks=txt.split(/\n== /).slice(1);
  for(const b of blocks){const [name,...lines]=b.split("\n");if(!name.includes(cs))continue;
    const ev=[];for(const l of lines){const m=l.match(/^\s+\+(\d+)ms (\{.*\})$/);if(!m){if(l.includes("ACT FAILED"))ev.push("ACT-FAILED");continue;}let o;try{o=JSON.parse(m[2]);}catch{continue;}
      for(const k of fields)if(k in o)ev.push(`${m[1]}:${k}=${short(o[k])}`);}
    console.log(v.padEnd(7),name.slice(0,40).padEnd(40),ev.join("  "));}
}
