"""Temporary: checks which outside data sources answer from a GitHub runner."""
import urllib.request, json, time
from concurrent.futures import ThreadPoolExecutor
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
CURL = {"User-Agent": "curl/8.5.0", "Accept": "*/*"}
FRED = ("NASDAQCOM NASDAQ100 SP500 DJIA NASDAQBANK FEDFUNDS DGS10 T10Y2Y T10Y3M BAA10Y AAA10Y BAMLH0A0HYM2 BAMLC0A0CM NFCI STLFSI4 VIXCLS WALCL M2SL TOTRESNS BUSLOANS "
        "USINFO USFIRE CES6054150001 CES5051200001 CES5051800001 CES5552000001 CES5552200001 CES3133440001 "
        "JTU5100HIL JTU5100LDL JTU5100JOL JTU5100QUL JTU5200HIL JTU5200LDL JTU5200JOL JTU5200QUL JTS5100JOL JTS5200JOL JTSJOL JTSLDL JTSQUL JTSHIL "
        "BOGZ1FA104122005Q BOGZ1FA103163003Q BOGZ1FA794122005Q BOGZ1FA763163005Q BOGZ1FU103163003Q BOGZ1FA103164103Q NCBDBIQ027S CPN3M COMPOUT USREC UNRATE").split()
J = [(f"fred {s}", f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}", CURL, None) for s in FRED]
for s in ["xlk.us", "amzn.us"]:
    J.append((f"stooq {s}", f"https://stooq.com/q/d/l/?s={s}&i=m", CURL, None))
for s in ["XLK", "AMZN", "%5EBKX"]:
    J.append((f"yahoo1 {s}", f"https://query1.finance.yahoo.com/v8/finance/chart/{s}?range=max&interval=1mo", CURL, None))
    J.append((f"yahoo2 {s}", f"https://query2.finance.yahoo.com/v8/finance/chart/{s}?period1=0&period2=9999999999&interval=1mo", {"User-Agent": "python-requests/2.32.3", "Accept": "*/*"}, None))
J += [("nasdaq api", "https://api.nasdaq.com/api/quote/AMZN/historical?assetclass=stocks&fromdate=2000-01-01&todate=2026-12-22&limit=9999", {"User-Agent": UA, "Accept": "application/json, text/plain, */*", "Accept-Language": "en-US,en;q=0.9"}, None),
      ("nasdaq api curl", "https://api.nasdaq.com/api/quote/XLK/historical?assetclass=etf&fromdate=1998-01-01&todate=2026-12-22&limit=9999", CURL, None),
      ("fredmd curl", "https://www.stlouisfed.org/-/media/project/frbstl/stlouisfed/research/fred-md/monthly/current.csv", CURL, None),
      ("sec tickers", "https://www.sec.gov/files/company_tickers.json", {"User-Agent": "layoff-index refresh admin@layoff-index.example"}, None),
      ("sec frames", "https://data.sec.gov/api/xbrl/frames/us-gaap/ProceedsFromIssuanceOfLongTermDebt/USD/CY2023.json", {"User-Agent": "layoff-index refresh admin@layoff-index.example"}, None),
      ("sec facts amzn", "https://data.sec.gov/api/xbrl/companyconcept/CIK0001018724/us-gaap/ProceedsFromIssuanceOfLongTermDebt.json", {"User-Agent": "layoff-index refresh admin@layoff-index.example"}, None)]
def get(j):
    name, u, h, body = j; t = time.time()
    try:
        b = urllib.request.urlopen(urllib.request.Request(u, headers=h, data=body), timeout=25).read()
        L = b.decode("utf-8", "replace").strip().splitlines()
        return f"OK   {name:20s} {time.time()-t:5.1f}s {len(b):8d}B rows={len(L):6d} | {L[0][:70]} | {L[1][:40] if len(L)>1 else ''} | {L[-1][:70]}"
    except Exception as e:
        return f"FAIL {name:20s} {time.time()-t:5.1f}s {type(e).__name__}: {str(e)[:110]}"
with ThreadPoolExecutor(16) as ex:
    for line in ex.map(get, J): print(line, flush=True)
