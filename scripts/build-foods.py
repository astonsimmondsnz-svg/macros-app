"""Builds the food lists bundled with the app.
usage: python3 -I scripts/build-foods.py <reference-dir> <out-dir>
Sources: USDA FoodData Central (public domain) and Open Food Facts (ODbL).
Row: [id, name, brand, kcal, protein, carbs, fat, fibre, rank, portions[[label, grams]...]]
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

rows, seen = [], set()
def usda(path, key, rank):
    for x in json.load(open(path))[key]:
        n = {}
        for fn in x['foodNutrients']:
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
        rows.append([f"u{x['fdcId']}", name, '', round(k), r1(n['p']), r1(max(0, c)), r1(n['f']), r1(n.get('fi', 0)), rank, por[:6]])
usda(glob.glob(ref + '/usda/*survey*/*.json')[0], 'SurveyFoods', 3)
usda(glob.glob(ref + '/usda/*foundation*/*.json')[0], 'FoundationFoods', 2)
usda(glob.glob(ref + '/usda/*sr_legacy*/*.json')[0], 'SRLegacyFoods', 1)
json.dump(rows, open(out + '/foods.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('generic foods', len(rows))

def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None
prod, drop, kjonly = {}, 0, 0
for line in open(ref + '/off/anz.jsonl'):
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
    row = [code, name[:80], brand, round(best), r1(p), r1(c), r1(f), r1(num(x.get('fiber_100g')) or 0), round(math.log10(1 + scans), 1) + (1 if nz else 0), por]
    prod[code] = row
prods = sorted(prod.values(), key=lambda r: -r[8])
json.dump(prods, open(out + '/products.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('products', len(prods), 'dropped', drop, 'kJ-only rescued', kjonly, 'NZ', sum(1 for l in open(ref + '/off/anz.jsonl') if 'new-zealand' in l))
