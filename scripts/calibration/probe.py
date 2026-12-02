import json,sys,time,urllib.parse,urllib.request,collections
def q(ds,where,length=5,offset=0,split='train'):
    u="https://datasets-server.huggingface.co/filter?"+urllib.parse.urlencode({"dataset":ds,"config":"default","split":split,"where":where,"length":length,"offset":offset})
    for a in range(6):
        try: return json.load(urllib.request.urlopen(u,timeout=90))
        except Exception as e: time.sleep(5*(a+1))
    return {}
if __name__=='__main__':
    for w in ["\"src\" LIKE 'yelp%'","\"src\" LIKE '%gpt-3.5%'","\"src\" LIKE 'cmv_machine%'","\"src\" LIKE 'wp_%'"]:
        d=q("yaful/MAGE",w,100); print(w,d.get('num_rows_total'),d.get('error','')[:80],collections.Counter(r['row']['src'] for r in d.get('rows',[])).most_common(8)); time.sleep(1)
    for w in ["\"model\"='human'","\"label\"=1"]:
        d=q("ramensoft/daigt_v4",w,100); print(w,d.get('num_rows_total'),d.get('error','')[:80],collections.Counter((r['row']['model'],r['row']['source'],r['row']['label']) for r in d.get('rows',[])).most_common(6)); time.sleep(1)
