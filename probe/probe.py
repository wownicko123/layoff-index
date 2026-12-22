"""Temporary: checks which outside data sources answer from a GitHub runner."""
import urllib.request, sys
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) layoff-index-refresh"}
FRED = ("NASDAQCOM FEDFUNDS NFCI BAA10Y BAMLH0A0HYM2 T10Y2Y WALCL M2SL USINFO USFIRE CES6054150001 "
        "JTU5100HIL JTU5100LDL JTU5100JOL JTU5200HIL JTU5200LDL JTU5200JOL JTS5100HIL JTS5200HIL "
        "BOGZ1FA104122005Q BOGZ1FA103163003Q BOGZ1FA794122005Q BOGZ1FA793163005Q BOGZ1FU103163003Q "
        "SP500 NASDAQ100 VIXCLS DGS10 STLFSI4 CES5051200001 CES5552000001 CES5552200001").split()
urls = [(s, f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}") for s in FRED]
urls += [("stooq xlk", "https://stooq.com/q/d/l/?s=xlk.us&i=m"), ("stooq xlf", "https://stooq.com/q/d/l/?s=xlf.us&i=m"),
         ("stooq amzn", "https://stooq.com/q/d/l/?s=amzn.us&i=m"), ("stooq ^bkx", "https://stooq.com/q/d/l/?s=^bkx&i=m"),
         ("yahoo XLK", "https://query1.finance.yahoo.com/v8/finance/chart/XLK?range=max&interval=1mo"),
         ("yahoo ^BKX", "https://query1.finance.yahoo.com/v8/finance/chart/%5EBKX?range=max&interval=1mo"),
         ("yahoo AMZN", "https://query2.finance.yahoo.com/v8/finance/chart/AMZN?range=max&interval=1mo"),
         ("sec tickers", "https://www.sec.gov/files/company_tickers.json"),
         ("bls api", "https://api.bls.gov/publicAPI/v2/timeseries/data/JTU510000000000000HIL?startyear=2024&endyear=2026")]
for name, u in urls:
    try:
        h = dict(UA)
        if "sec.gov" in u: h["User-Agent"] = "layoff-index refresh (github.com/wownicko123/layoff-index)"
        b = urllib.request.urlopen(urllib.request.Request(u, headers=h), timeout=40).read()
        t = b.decode("utf-8", "replace"); L = t.strip().splitlines()
        print(f"OK   {name:22s} {len(b):8d}B rows={len(L):6d} | {L[0][:60]} | {L[1][:40] if len(L)>1 else ''} | {L[-1][:60]}")
    except Exception as e:
        print(f"FAIL {name:22s} {type(e).__name__}: {str(e)[:120]}")
