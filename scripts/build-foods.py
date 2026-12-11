"""Builds the food lists bundled with the app.
usage: python3 -I scripts/build-foods.py <reference-dir> <out-dir>
Sources: USDA FoodData Central (public domain) and Open Food Facts (ODbL).
Row: [id, name, brand, kcal, protein, carbs, fat, fibre, rank, portions[[label, grams]...], micro[...]]
micro is per 100 g, in the same order as NUTRIENTS in src/lib/nutrients.ts. null means nobody has measured it,
which is not the same as zero. Empty places at the end are left off.
"""
import json, sys, glob, os, re, math
ref, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
IDS = {1003: 'p', 1004: 'f', 1005: 'c', 1008: 'k', 1079: 'fi', 2047: 'k2', 2048: 'k3'}
r1 = lambda x: round(float(x), 1)

def sane(k, p, c, f, tol=0.45):
    if min(k, p, c, f) < 0 or k > 905 or p + c + f > 106: return False
    calc = 4 * p + 4 * c + 9 * f
    if abs(calc - k) <= 25: return True
    return abs(calc - k) <= tol * max(calc, k)

def clean_portion(s):
    s = re.sub(r'\s*\([^)]*\)', '', s or '').strip()
    s = re.sub(r'\bsm\b', 'small', s); s = re.sub(r'\bmed\b', 'medium', s); s = re.sub(r'\blg\b', 'large', s)
    return s[:40]

ORDER = 'fibre sugars satfat sodium potassium calcium iron magnesium zinc phosphorus copper selenium vita b1 b2 b3 b6 folate b12 vitc vitd vite vitk choline omega3'.split()
def sig(v): return None if v is None else 0 if v < 1e-4 else float(f'{v:.3g}') if v < 100 else round(v)
def pack(m):
    out = [sig(m.get(k)) for k in ORDER]
    out = [int(v) if v is not None and v == int(v) else v for v in out]
    while out and out[-1] is None: out.pop()
    return out
# First id that has a value wins.
USDA = dict(vita=[1106], fibre=[1079], sugars=[2000, 1063], satfat=[1258], sodium=[1093], potassium=[1092], calcium=[1087], iron=[1089], magnesium=[1090], zinc=[1095],
            phosphorus=[1091], copper=[1098], selenium=[1103], b1=[1165], b2=[1166], b6=[1175], folate=[1190, 1177], b12=[1178], vitc=[1162], vitd=[1114], vite=[1109], vitk=[1185], choline=[1180])
def usda_micro(a, protein):
    m = {}
    for k, ids in USDA.items():
        m[k] = next((max(0, a[i]) for i in ids if i in a), None)
    # The body makes niacin from protein: about 1% of protein is tryptophan, and 60 mg of that makes 1 mg.
    if 1167 in a: m['b3'] = a[1167] + protein * 10 / 60
    fish = [a[i] for i in (1278, 1272) if i in a]
    if len(fish) == 2: m['omega3'] = sum(fish) * 1000
    return pack(m)

rows, seen = [], set()
def usda(path, key, rank):
    for x in json.load(open(path))[key]:
        n, amt = {}, {}
        for fn in x['foodNutrients']:
            if fn.get('amount') is not None: amt[fn.get('nutrient', {}).get('id')] = fn['amount']
            i = IDS.get(fn.get('nutrient', {}).get('id'))
            if i and fn.get('amount') is not None: n[i] = fn['amount']
        if 'p' not in n or 'f' not in n: continue
        c = n.get('c', 0)
        k = n.get('k') or n.get('k3') or n.get('k2') or 4 * n['p'] + 4 * c + 9 * n['f']
        name = re.sub(r'\s+', ' ', x['description']).strip()
        name = re.sub(r', (NFS|NS as to [^,]+)$', '', name)
        name = re.sub(r', (NS|NFS) as to [^,]+', '', name); name = re.sub(r',? ?NFS\b', '', name)
        cat = (x.get('foodCategory') or {}).get('description', '') or (x.get('wweiaFoodCategory') or {}).get('wweiaFoodCategoryDescription', '')
        if re.search(r'baby ?food|infant|toddler|Baby food|Formula', name + ' ' + cat, re.I): continue
        if re.search(r'alaska native|american indian|USDA Commodity|industrial|\(Navajo\)', name + cat, re.I): continue
        alcohol = re.search(r'beer|wine|liquor|cocktail|alcohol', cat + name, re.I)
        if not alcohol and not sane(k, max(0, n['p']), max(0, c), max(0, n['f']), .5): continue
        low = name.lower()
        if low in seen: continue
        seen.add(low)
        por = []
        for q in sorted(x.get('foodPortions', []), key=lambda q: q.get('sequenceNumber') or 99):
            g = q.get('gramWeight')
            d = q.get('portionDescription')
            if not d or d == 'Quantity not specified':
                u = (q.get('measureUnit') or {}).get('name', '')
                u = '' if u == 'undetermined' else u
                a = q.get('amount') or q.get('value') or 1
                m = q.get('modifier') or ''
                if re.fullmatch(r'\d+', m): m = ''
                d = f"{a:g} {u} {m}".strip() if (u or m) else ''
            d = clean_portion(d)
            if d and g and 0 < g <= 1500 and d not in [z[0] for z in por] and not re.search(r'guideline|RACC', d): por.append([d, r1(g)])
        rows.append([f"u{x['fdcId']}", name, '', round(k), r1(n['p']), r1(max(0, c)), r1(n['f']), r1(n.get('fi', 0)), rank, por[:6], usda_micro(amt, max(0, n['p']))])
usda(glob.glob(ref + '/usda/*survey*/*.json')[0], 'SurveyFoods', 3)
usda(glob.glob(ref + '/usda/*foundation*/*.json')[0], 'FoundationFoods', 2)
usda(glob.glob(ref + '/usda/*sr_legacy*/*.json')[0], 'SRLegacyFoods', 1)
json.dump(rows, open(out + '/foods.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('generic foods', len(rows))

def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None
# Open Food Facts gives everything in grams. Column, how many of our unit in a gram, and the most per 100 g that is believable.
OFF = dict(fibre=(['fiber'], 1, 100), sugars=(['sugars'], 1, 100), satfat=(['saturated-fat'], 1, 100), sodium=(['sodium'], 1e3, 40000), potassium=(['potassium'], 1e3, 20000),
           calcium=(['calcium'], 1e3, 5000), iron=(['iron'], 1e3, 60), magnesium=(['magnesium'], 1e3, 1500), zinc=(['zinc'], 1e3, 60), phosphorus=(['phosphorus'], 1e3, 5000),
           copper=(['copper'], 1e3, 10), selenium=(['selenium'], 1e6, 500), vita=(['vitamin-a'], 1e6, 5000), b1=(['vitamin-b1'], 1e3, 15), b2=(['vitamin-b2'], 1e3, 20),
           b3=(['vitamin-pp'], 1e3, 150), b6=(['vitamin-b6'], 1e3, 20), folate=(['vitamin-b9', 'folates'], 1e6, 4000), b12=(['vitamin-b12'], 1e6, 60), vitc=(['vitamin-c'], 1e3, 2000),
           vitd=(['vitamin-d'], 1e6, 100), vite=(['vitamin-e'], 1e3, 100), vitk=(['vitamin-k'], 1e6, 3000), choline=(['choline'], 1e3, 2500))
PANEL = ('fibre', 'sugars', 'satfat', 'sodium')
def off_micro(x, carbs, fat, hits):
    m = {}
    for k, (cols, per_g, most) in OFF.items():
        v = next((v for v in (num(x.get(c + '_100g')) for c in cols) if v is not None), None)
        if v is None or v < 0 or v * per_g > most: continue
        # A zero vitamin usually means "left blank". Only the standard panel is trusted at zero.
        if v == 0 and k not in PANEL: continue
        if k == 'sugars' and v > carbs + 1 or k == 'satfat' and v > fat + 1: continue
        m[k] = v * per_g
        if k not in PANEL: hits[k] = hits.get(k, 0) + 1
    return pack(m)

prod, drop, kjonly, hits = {}, 0, 0, {}
for line in open(ref + '/off/anz2.jsonl'):
    x = json.loads(line)
    name = re.sub(r'\s+', ' ', x.get('product_name', '')).strip()
    code = re.sub(r'\D', '', x.get('code', ''))
    p, c, f = num(x.get('proteins_100g')), num(x.get('carbohydrates_100g')), num(x.get('fat_100g'))
    k, kj = num(x.get('energy-kcal_100g')), num(x.get('energy-kj_100g')) or num(x.get('energy_100g'))
    if len(name) < 3 or len(code) < 7 or None in (p, c, f) or (k is None and kj is None): drop += 1; continue
    calc = 4 * p + 4 * c + 9 * f
    opts = [o for o in (k, kj / 4.184 if kj else None, k / 4.184 if k else None) if o is not None]
    if not opts: drop += 1; continue
    if k is None: kjonly += 1
    best = opts[0]
    # Some entries have kJ typed into the kcal box: choose whichever agrees with the macros.
    if not sane(best, p, c, f, .3):
        ok = [o for o in opts if sane(o, p, c, f, .3)]
        if not ok: drop += 1; continue
        best = ok[0]
    brand = (x.get('brands') or '').split(',')[0].strip()[:30]
    nz = 'new-zealand' in x['countries_tags']
    scans = num(x.get('unique_scans_n')) or 0
    sq = num(x.get('serving_quantity'))
    por = [['1 serving', r1(sq)]] if sq and 1 <= sq <= 1000 else []
    row = [code, name[:80], brand, round(best), r1(p), r1(c), r1(f), r1(num(x.get('fiber_100g')) or 0), round(math.log10(1 + scans), 1) + (1 if nz else 0), por, off_micro(x, c, f, hits)]
    prod[code] = row
prods = sorted(prod.values(), key=lambda r: -r[8])
json.dump(prods, open(out + '/products.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('products', len(prods), 'dropped', drop, 'kJ-only rescued', kjonly, 'NZ', sum(1 for l in open(ref + '/off/anz2.jsonl') if 'new-zealand' in l))
print('products with', hits)
