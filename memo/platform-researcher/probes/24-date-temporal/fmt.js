globalThis.fmtcmp=()=>{const o=[];const d=Temporal.PlainDate.from('2026-09-05');const dt=new Date(Date.UTC(2026,8,5,12));
for(const l of ['en-US','en-GB','ja-JP','de-DE','fr-FR','ko-KR','zh-CN','zh-TW','pt-BR','es-ES','ar-EG','he-IL','ru-RU','hi-IN','th-TH','fa-IR'])for(const opt of [{dateStyle:'full'},{dateStyle:'long'},{dateStyle:'medium'},{dateStyle:'short'},{year:'numeric',month:'long',day:'numeric'},{year:'numeric',month:'long',day:'numeric',weekday:'long'},{year:'numeric',month:'long'},{month:'long'},{weekday:'short'},{}]){
 let a;try{a=new Intl.DateTimeFormat(l,opt).format(d)}catch(e){a='!'+e.message}
 const b=new Intl.DateTimeFormat(l,{...opt,timeZone:'UTC'}).format(dt);if(a!==b)o.push([l,JSON.stringify(opt),a,b].join(' || '))}
 return o};
