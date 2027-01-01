import json,sys
src,dst=sys.argv[1],sys.argv[2]
d=json.load(open(src))
out=[]
def m(v,u): return round(v*0.3048) if u=='ft' else round(v)
for f in d['features']:
    p=f['properties']; g=f['geometry']; L=g['layer']
    cond=p['restrictionConditions']; t=p['type']; name=p['name'][0]['text']
    if t=='PROHIBITED': k='verboden'
    elif t=='REQ_AUTHORIZATION': k='toestemming'
    elif 'OPEN' in cond: k='open'
    else: k='verboden'
    msg=next((x['text'] for x in p['message'] if x['lang']=='nl-NL'),p['message'][0]['text'])
    z={'id':p['identifier'],'n':name.strip(),'k':k,'m':msg.strip(),'lo':m(L['lower'],L['uom']),'hi':m(L['upper'],L['uom'])}
    sc=[x for x in p['limitedApplicability'] if 'schedule' in x]
    if sc:
        s=sc[0]['schedule']
        z['s']=[[x['day'],x['startTime'][:5],x['endTime'][:5]] for x in s]
    if g['type']=='Point':
        z['c']=[round(g['coordinates'][0],5),round(g['coordinates'][1],5),g['extent']['radius']]
    else:
        z['p']=[[[round(a,5),round(b,5)] for a,b,*_ in ring] for ring in g['coordinates']]
    if t=='PROHIBITED': z['a']=1
    out.append(z)
meta=d['metadata']
json.dump({'validFrom':meta['validFrom'],'validTo':meta['validTo'],'version':'3.8','zones':out},open(dst,'w'),separators=(',',':'),ensure_ascii=False)
print(len(out))
