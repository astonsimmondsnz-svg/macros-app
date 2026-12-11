# Streams the Open Food Facts export and keeps products sold in NZ / Australia.
import sys,csv,gzip,json,urllib.request
csv.field_size_limit(10**9)
url="https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz"
req=urllib.request.Request(url,headers={"User-Agent":"food-tracker-build/0.1"})
keep=["code","product_name","brands","quantity","serving_size","serving_quantity","countries_tags","unique_scans_n","completeness","categories_en","main_category_en","energy-kcal_100g","energy-kj_100g","energy_100g","proteins_100g","carbohydrates_100g","fat_100g","fiber_100g","sugars_100g","saturated-fat_100g","sodium_100g","last_modified_t","salt_100g","calcium_100g","iron_100g","magnesium_100g","potassium_100g","zinc_100g","selenium_100g","phosphorus_100g","copper_100g","vitamin-a_100g","vitamin-b1_100g","vitamin-b2_100g","vitamin-pp_100g","vitamin-b6_100g","vitamin-b9_100g","folates_100g","vitamin-b12_100g","vitamin-c_100g","vitamin-d_100g","vitamin-e_100g","vitamin-k_100g","choline_100g","iodine_100g"]
out=open(sys.argv[1],"w"); n=k=0
with urllib.request.urlopen(req,timeout=120) as r:
    f=gzip.open(r,"rt",encoding="utf-8",errors="replace",newline="")
    rd=csv.reader(f,delimiter="\t",quoting=csv.QUOTE_NONE); h=next(rd); ix={c:h.index(c) for c in keep if c in h}; c=ix["countries_tags"]
    print("missing cols",[x for x in keep if x not in ix],flush=True)
    for row in rd:
        n+=1
        if len(row)>c and ("new-zealand" in row[c] or "australia" in row[c]):
            out.write(json.dumps({a:row[i] for a,i in ix.items() if i<len(row) and row[i]})+"\n"); k+=1
        if n%500000==0: print(n,k,flush=True)
print("done",n,k)
