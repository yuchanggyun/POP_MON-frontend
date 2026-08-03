# 운영 _TDAWHItem(WHSeq=782) Location 스냅샷 → CSV. READ-ONLY(prod_readonly 경유).
# 실행: python -X utf8 scripts/wms/export-legacy-locations.py
import sys, csv, os
sys.path.insert(0, r'g:\KSYSTEM_AGENT\ksystem_cli')
from core.prod_readonly import q, provenance

rows = q("""SELECT ItemSeq, LTRIM(RTRIM(Location)) AS Location
              FROM _TDAWHItem WHERE CompanySeq=%s AND WHSeq=%s""", (1, 782))
out = os.path.join(os.path.dirname(__file__), 'out')
os.makedirs(out, exist_ok=True)
path = os.path.join(out, 'legacy_782.csv')
with open(path, 'w', newline='', encoding='utf-8-sig') as f:
    w = csv.writer(f)
    w.writerow(['ItemSeq', 'Location'])
    for r in rows:
        w.writerow([r['ItemSeq'], r['Location']])
print(f"{len(rows)} rows -> {path}")
print(provenance())
