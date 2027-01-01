const q=require('module').createRequire('/home/uhyo/repos/funstack-ui/packages/ui/package.json');const {JSDOM}=q('jsdom');const dom=new JSDOM('<div id=r></div>',{pretendToBeVisual:true});globalThis.window=dom.window;globalThis.document=dom.window.document;
const React=q('react');const {createRoot}=q('react-dom/client');
let n=0,m=0;function A({iso}){if(++n>200)throw new Error('loop >200');const d=React.useDeferredValue(Temporal.PlainDate.from(iso));return String(d)}
function B({iso}){++m;const v=React.useMemo(()=>Temporal.PlainDate.from(iso),[iso]);return String(React.useDeferredValue(v))}
let fx=0;function C({tick}){const d=Temporal.PlainDate.from('2026-09-05');React.useEffect(()=>{fx++},[d]);return tick}
const r=createRoot(document.getElementById('r'));const wait=t=>new Promise(r=>setTimeout(r,t));
(async()=>{r.render(React.createElement(React.Fragment,null,React.createElement(A,{iso:'2026-09-05'}),React.createElement(B,{iso:'2026-09-05'}),React.createElement(C,{tick:1})));await wait(300);console.log('mount renders fresh',n,'memo',m);n=m=0;r.render(React.createElement(React.Fragment,null,React.createElement(A,{iso:'2026-09-05'}),React.createElement(B,{iso:'2026-09-05'}),React.createElement(C,{tick:2})));await wait(500);console.log('rerender with same date: fresh',n,'memo',m,'effect runs',fx);process.exit()})();
