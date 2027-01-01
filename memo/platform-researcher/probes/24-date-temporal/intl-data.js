// returns locale data as plain JSON; runs in any engine
globalThis.collect=()=>{
 const L=['en-US','en-GB','en-CA','en-AU','en-IN','ja-JP','ja-JP-u-ca-japanese','de-DE','fr-FR','fr-CA','es-ES','pt-BR','it-IT','nl-NL','sv-SE','pl-PL','cs-CZ','hu-HU','lt-LT','lv-LV','bg-BG','hr-HR','ru-RU','uk-UA','tr-TR','el-GR','ko-KR','zh-CN','zh-TW','zh-TW-u-ca-roc','vi-VN','id-ID','hi-IN','mr-IN','bn-BD','my-MM','th-TH','ar-EG','ar-SA','ar-AE','ar-MA','fa-IR','ur-PK','he-IL','he-IL-u-ca-hebrew','fi-FI','eu-ES','mn-MN','kk-KZ','pt-PT','en-SE','en-ZA','ar'];
 const dt=new Date(Date.UTC(2026,8,5,12));const o={};
 for(const l of L){const f=(x)=>new Intl.DateTimeFormat(l,{timeZone:'UTC',...x});
  const loc=new Intl.Locale(l);const wi=loc.getWeekInfo?.()??loc.weekInfo;const r=f({}).resolvedOptions();
  const num=f({year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(dt);
  o[l]={first:wi?.firstDay,weekend:wi?.weekend?.join(),cal:r.calendar,nu:r.numberingSystem,
   order:num.filter(p=>p.type!='literal').map(p=>p.type).join(' '),
   parts:JSON.stringify(num.map(p=>p.type=='literal'?p.value:[p.type,p.value])),
   short:f({dateStyle:'short'}).format(dt),medium:f({dateStyle:'medium'}).format(dt),long:f({dateStyle:'long'}).format(dt),full:f({dateStyle:'full'}).format(dt),
   my:f({year:'numeric',month:'long'}).format(dt),
   months:Array.from({length:12},(_,i)=>f({month:'long'}).format(new Date(Date.UTC(2026,i,15)))).join('|'),
   mshort:Array.from({length:12},(_,i)=>f({month:'short'}).format(new Date(Date.UTC(2026,i,15)))).join('|'),
   wn:Array.from({length:7},(_,i)=>f({weekday:'narrow'}).format(new Date(Date.UTC(2026,8,6+i,12)))).join('|'),
   ws:Array.from({length:7},(_,i)=>f({weekday:'short'}).format(new Date(Date.UTC(2026,8,6+i,12)))).join('|'),
   wl:Array.from({length:7},(_,i)=>f({weekday:'long'}).format(new Date(Date.UTC(2026,8,6+i,12)))).join('|'),
   range:f({dateStyle:'medium'}).formatRange(dt,new Date(Date.UTC(2026,9,8,12))),
   dayUnit:(()=>{try{return new Intl.DisplayNames(l,{type:'dateTimeField'}).of('day')+'|'+new Intl.DisplayNames(l,{type:'dateTimeField'}).of('month')+'|'+new Intl.DisplayNames(l,{type:'dateTimeField'}).of('year')}catch(e){return e.name}})()};
 }
 return o;};
globalThis.temporal=()=>{const r={};const t=(n,f)=>{try{const v=f();r[n]=typeof v=='string'||typeof v=='boolean'||typeof v=='number'?v:JSON.stringify(v)}catch(e){r[n]='!'+e.name+': '+e.message}};
 t('typeof',()=>typeof Temporal);t('native',()=>Function.prototype.toString.call(Temporal.PlainDate));
 t('keys',()=>Object.getOwnPropertyNames(Temporal).join());
 const p=()=>Temporal.PlainDate.from('2026-09-05');
 t('clone',()=>String(structuredClone(p())));t('json',()=>JSON.stringify(p()));t('eq',()=>p()===p());t('equals',()=>p().equals('2026-09-05'));t('valueOf',()=>p()<p());t('tostringtag',()=>Object.prototype.toString.call(p()));t('ownKeys',()=>Reflect.ownKeys(p()).length);
 t('eqCal',()=>p().equals(p().withCalendar('japanese')));t('cmpCal',()=>Temporal.PlainDate.compare(p(),p().withCalendar('japanese')));
 t('japanese',()=>{const d=p().withCalendar('japanese');return [String(d),d.era,d.eraYear,d.year,d.month,d.monthCode]});
 t('fromEra',()=>String(Temporal.PlainDate.from({calendar:'japanese',era:'reiwa',eraYear:8,month:9,day:5})));
 t('hebrewLeap',()=>{const d=Temporal.PlainDate.from({calendar:'hebrew',year:5787,month:1,day:1});return[String(d),d.monthsInYear,d.daysInMonth,d.inLeapYear]});
 t('ymCal',()=>String(p().withCalendar('hebrew').toPlainYearMonth()));
 t('ymFromISOstringCal',()=>String(Temporal.PlainYearMonth.from('2026-09-05[u-ca=japanese]')));
 t('fmtPD',()=>p().toLocaleString('ja-JP',{dateStyle:'long'}));
 t('fmtPDjapanese',()=>p().withCalendar('japanese').toLocaleString('ja-JP-u-ca-japanese',{dateStyle:'long'}));
 t('fmtPDisoInJapaneseFmt',()=>new Intl.DateTimeFormat('ja-JP-u-ca-japanese',{dateStyle:'long'}).format(p()));
 t('fmtCalMismatch',()=>new Intl.DateTimeFormat('en-US',{dateStyle:'long'}).format(p().withCalendar('japanese')));
 t('fmtYMiso',()=>new Intl.DateTimeFormat('en-US',{year:'numeric',month:'long'}).format(Temporal.PlainYearMonth.from('2026-09')));
 t('fmtYMgreg',()=>new Intl.DateTimeFormat('en-US',{year:'numeric',month:'long'}).format(Temporal.PlainYearMonth.from({calendar:'gregory',year:2026,month:9})));
 t('fmtYMgregJP',()=>Temporal.PlainYearMonth.from({calendar:'gregory',year:2026,month:9}).toLocaleString('ja-JP',{year:'numeric',month:'long'}));
 t('parts',()=>new Intl.DateTimeFormat('en-GB').formatToParts(p()).map(x=>x.value).join(''));
 t('range',()=>new Intl.DateTimeFormat('en-GB',{dateStyle:'medium'}).formatRange(p(),p().add({days:9})));
 t('weekOfYear',()=>p().weekOfYear);t('dow',()=>p().dayOfWeek);t('constrain',()=>String(Temporal.PlainDate.from('2026-01-31').add({months:1})));
 t('reject',()=>String(Temporal.PlainDate.from({year:2026,month:2,day:31},{overflow:'reject'})));
 t('tz',()=>Temporal.Now.timeZoneId());t('todayTokyo',()=>String(Temporal.Now.plainDateISO('Asia/Tokyo')));t('todayLA',()=>String(Temporal.Now.plainDateISO('America/Los_Angeles')));
 t('islamic',()=>String(Temporal.PlainDate.from('2026-09-05[u-ca=islamic-umalqura]').year));
 t('islamicCivil',()=>String(Temporal.PlainDate.from('2026-09-05[u-ca=islamic-civil]').year));
 t('chinese',()=>p().withCalendar('chinese').monthCode);
 t('persian',()=>{const d=p().withCalendar('persian');return [d.year,d.month,d.day,d.daysInMonth]});
 t('buddhist',()=>p().withCalendar('buddhist').year);
 t('instanceofLike',()=>{const d=p();try{Temporal.PlainDate.prototype.toString.call(Object.create(Temporal.PlainDate.prototype));return 'ok'}catch(e){return e.name}});
 return r;};
