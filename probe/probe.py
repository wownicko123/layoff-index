"""Temporary: checks which outside data sources answer from a GitHub runner."""
import urllib.request, json, time
from concurrent.futures import ThreadPoolExecutor
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
FRED = "NASDAQCOM FEDFUNDS NFCI BAA10Y BAMLH0A0HYM2 T10Y2Y WALCL M2SL USINFO USFIRE CES6054150001 JTU5100HIL JTU5100LDL JTU5200HIL JTU5200LDL BOGZ1FA104122005Q BOGZ1FA103163003Q BOGZ1FA794122005Q USREC SP500 VIXCLS".split()
J = []
for s in FRED:
    J.append((f"fred {s}", f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}", {"User-Agent": UA}, None))
J += [("fred curl-ua", "https://fred.stlouisfed.org/graph/fredgraph.csv?id=FEDFUNDS", {"User-Agent": "curl/8.5.0", "Accept": "*/*"}, None),
      ("fred txt", "https://fred.stlouisfed.org/data/FEDFUNDS.txt", {"User-Agent": UA}, None),
      ("fredmd new", "https://www.stlouisfed.org/-/media/project/frbstl/stlouisfed/research/fred-md/monthly/current.csv", {"User-Agent": UA}, None),
      ("fredmd old", "https://files.stlouisfed.org/files/htdocs/fred-md/monthly/current.csv", {"User-Agent": UA}, None),
      ("bls v2 get", "https://api.bls.gov/publicAPI/v2/timeseries/data/JTU510000000000000HIL?startyear=2017&endyear=2026", {"User-Agent": UA}, None),
      ("bls v1 post", "https://api.bls.gov/publicAPI/v1/timeseries/data/", {"User-Agent": UA, "Content-Type": "application/json"},
       json.dumps({"seriesid": ["JTU510000000000000HIL", "JTU510000000000000LDL", "JTU520000000000000HIL", "JTU520000000000000LDL", "CEU5000000001", "CEU5552000001", "CEU6054150001"], "startyear": "2017", "endyear": "2026"}).encode()),
      ("bls flat jt", "https://download.bls.gov/pub/time.series/jt/jt.series", {"User-Agent": "layoff-index refresh wownicko123@users.noreply.github.com"}, None),
      ("chicagofed nfci", "https://www.chicagofed.org/-/media/publications/nfci/nfci-data-series-csv.csv", {"User-Agent": UA}, None),
      ("treasury", "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/2026/all?type=daily_treasury_yield_curve&field_tdr_date_value=2026&page&_format=csv", {"User-Agent": UA}, None),
      ("sec tickers", "https://www.sec.gov/files/company_tickers.json", {"User-Agent": "layoff-index refresh wownicko123@users.noreply.github.com"}, None),
      ("own macro", "https://raw.githubusercontent.com/wownicko123/wownicko123.github.io/main/data/macro-data.js", {"User-Agent": UA}, None),
      ("shiller gh", "https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv", {"User-Agent": UA}, None),
      ("nyfed", "https://markets.newyorkfed.org/api/rates/all/latest.json", {"User-Agent": UA}, None)]
for s in ["xlk.us", "xlf.us", "amzn.us", "^ndq", "^bkx"]:
    J.append((f"stooq {s}", f"https://stooq.com/q/d/l/?s={s}&i=m", {"User-Agent": UA}, None))
for s in ["XLK", "XLF", "%5EIXIC", "%5EBKX", "AMZN", "%5EVIX", "%5ETNX", "HYG", "LQD"]:
    J.append((f"yahoo {s}", f"https://query1.finance.yahoo.com/v8/finance/chart/{s}?range=max&interval=1mo", {"User-Agent": UA}, None))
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
