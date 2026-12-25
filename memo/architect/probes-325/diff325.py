import sys,re
def load(path):
    rows={}; key=None
    for l in open(path):
        l=l.rstrip('\n')
        l=re.sub(r'^.*?(P325\|)',r'\1',l) if 'P325|' in l else l
        if l.startswith('P325|'):
            parts=l.split('|')
            if parts[1]=='platform':
                key=('platform',parts[2]); rows[key]='|'.join(parts[3:])
            else:
                key=tuple(parts[1:5]); rows[key]='|'.join(parts[5:])
        elif key and re.match(r'^(\S+\s+)?\s{4}\S',l) and 'P325-END' not in l:
            rows[key]+='\n'+re.sub(r'^.*?\s{4}','    ',l,count=1)
        elif 'P325-END' in l: key=None
    return rows
if __name__=='__main__':
    a=load(sys.argv[1]); b=load(sys.argv[2])
    print(len(a),len(b))
    for k in a:
        if k not in b: print('ONLY A',k); continue
        if a[k]!=b[k]:
            print('DIFF',k)
            la=a[k].split('\n'); lb=b[k].split('\n')
            for x,y in zip(la,lb):
                if x!=y: print('  A:',x[:700]); print('  B:',y[:700])
            if len(la)!=len(lb): print('  (line counts differ)',len(la),len(lb))
    for k in b:
        if k not in a: print('ONLY B',k)
