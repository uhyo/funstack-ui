import json,sys
d=json.load(open(sys.argv[1]));print(d['__meta'])
B=['chrome','edge','firefox','safari','safari_ios','chrome_android','nodejs','deno','bun','webview_android']
for b in B:
  if b in d['browsers']:
    r=d['browsers'][b]['releases'];print(b,[(v,x.get('release_date')) for v,x in r.items() if x['status']=='current'],[(v,x.get('release_date')) for v,x in r.items() if x['status'] in('beta','nightly','planned')])
def s(x):
  if isinstance(x,list):return [s(i) for i in x]
  return {k:v for k,v in x.items() if k in('version_added','version_removed','partial_implementation','notes','flags','alternative_name','prefix')} if len(x)>1 else x.get('version_added')
def show(p,deep):
  n=d
  for k in p.split('/'):
    n=n.get(k,{})
  def w(n,path):
    c=n.get('__compat')
    if c:print('##',path,'|',c.get('tags'));print('  ',json.dumps({b:s(c['support'][b]) for b in B if b in c['support']})[:1500])
    if deep:
      for k in n:
        if k!='__compat':w(n[k],path+'/'+k)
  if not n:print('NONE',p)
  w(n,p)
for a in sys.argv[2:]:show(a.rstrip('+'),a.endswith('+'))
