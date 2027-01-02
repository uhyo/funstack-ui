import re,sys
p=sys.argv[1]
s=open(p).read()
s,n=re.subn(r'^<<<<<<< [^\n]*\n(.*?)^=======\n(.*?)^>>>>>>> [^\n]*\n',lambda m:m[1].rstrip('\n')+'\n\n'+m[2].lstrip('\n'),s,flags=re.S|re.M)
open(p,'w').write(s); print('resolved',n)
