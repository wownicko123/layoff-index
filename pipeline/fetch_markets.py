#!/usr/bin/env python3
"""Fetches the market, liquidity and jobs series, and company filings data.

Outputs, in --out:
  markets.json  monthly series from FRED (St. Louis Fed), the S&P 500 from Robert
                Shiller's data, and US recession dates
  stateyear.json  each state's population and GDP by year, from FRED (Census Bureau
                and Bureau of Economic Analysis figures)
  world.json    monthly unemployment rates for about forty countries, from FRED
                (OECD figures)
  filings.json  yearly figures from SEC filings for every company in the index with
                a stock ticker: revenue, cash, debt raised, shares issued, capital spending, buybacks.
                Only when the SEC_CONTACT environment variable holds a name and
                email address, which the SEC requires of automated readers.

A series that fails to download keeps its previous values, so one outage does
not empty the page. The same goes for a company whose filings cannot be read.
"""
import argparse
import csv
import io
import json
import os
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path

import rules as R

# FRED stalls requests that look like a browser, so ask as a plain client.
FRED = {"User-Agent": "curl/8.5.0", "Accept": "*/*"}
FIRST_MONTH = "1985-01"

# id, name shown, group, unit, how to compare over a year ("pct" = % change, "diff" = change in level)
SERIES = [
    ("SP500", "S&P 500", "Share prices", "index", "pct"),
    ("NASDAQCOM", "Nasdaq Composite", "Share prices", "index", "pct"),
    ("NASDAQ100", "Nasdaq 100", "Share prices", "index", "pct"),
    ("NASDAQBANK", "Nasdaq Bank index", "Share prices", "index", "pct"),
    ("FEDFUNDS", "Fed funds rate", "Liquidity", "%", "diff"),
    ("DGS10", "10-year Treasury yield", "Liquidity", "%", "diff"),
    ("T10Y2Y", "Yield curve, 10-year minus 2-year", "Liquidity", "points", "diff"),
    ("NFCI", "Financial conditions, higher is tighter", "Liquidity", "index", "diff"),
    ("VIXCLS", "VIX volatility index", "Liquidity", "index", "diff"),
    ("M2SL", "M2 money supply", "Liquidity", "$bn", "pct"),
    ("WALCL", "Fed balance sheet", "Liquidity", "$m", "pct"),
    ("BAA10Y", "Credit spread, Baa bonds over Treasuries", "Credit", "points", "diff"),
    ("BOGZ1FU103163003Q", "Corporate bond net issuance, past 12 months", "Credit", "$bn", "diff"),
    ("NCBDBIQ027S", "Corporate debt securities outstanding", "Credit", "$m", "pct"),
    ("COMPOUT", "Commercial paper outstanding", "Credit", "$bn", "pct"),
    ("BUSLOANS", "Bank loans to businesses", "Credit", "$bn", "pct"),
    ("USINFO", "Jobs, information industry", "Jobs", "thousands", "pct"),
    ("CES6054150001", "Jobs, computer systems design", "Jobs", "thousands", "pct"),
    ("CES3133440001", "Jobs, semiconductors and components", "Jobs", "thousands", "pct"),
    ("CES5552000001", "Jobs, finance and insurance", "Jobs", "thousands", "pct"),
    ("CES5552200001", "Jobs, banks and lenders", "Jobs", "thousands", "pct"),
    ("UNRATE", "Unemployment rate", "Jobs", "%", "diff"),
    ("JTU5100HIL", "Hires, information industry", "Hiring survey", "thousands a month", "pct"),
    ("JTU5100LDL", "Layoffs and discharges, information industry", "Hiring survey", "thousands a month", "pct"),
    ("JTU5100JOL", "Job openings, information industry", "Hiring survey", "thousands", "pct"),
    ("JTU5100QUL", "Quits, information industry", "Hiring survey", "thousands a month", "pct"),
    ("JTU5200HIL", "Hires, finance and insurance", "Hiring survey", "thousands a month", "pct"),
    ("JTU5200LDL", "Layoffs and discharges, finance and insurance", "Hiring survey", "thousands a month", "pct"),
    ("JTU5200JOL", "Job openings, finance and insurance", "Hiring survey", "thousands", "pct"),
    ("JTU5200QUL", "Quits, finance and insurance", "Hiring survey", "thousands a month", "pct"),
]
SHILLER = "https://raw.githubusercontent.com/datasets/s-and-p-500/main/data/data.csv"


def get(url, headers, tries=3):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=40).read()
        except urllib.error.HTTPError as e:
            if e.code == 404:  # the address is wrong, so asking again will not help
                raise
            err = e
            time.sleep(2 + 3 * i)
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(2 + 3 * i)
    raise err


def months_between(a, b):
    y, m = int(a[:4]), int(a[5:7])
    out = []
    while f"{y}-{m:02d}" <= b:
        out.append(f"{y}-{m:02d}")
        m += 1
        if m == 13:
            y, m = y + 1, 1
    return out


def monthly(obs):
    """[(YYYY-MM-DD, value)] -> (first month, monthly means). Quarterly data fills its quarter."""
    by = {}
    for d, v in obs:
        by.setdefault(d[:7], []).append(v)
    keys = sorted(by)
    if not keys:
        raise ValueError("no observations")
    quarterly = len(keys) > 8 and all(int(k[5:7]) % 3 == 1 for k in keys)
    start = max(keys[0], FIRST_MONTH)
    end = keys[-1]
    if quarterly:
        y, m = int(end[:4]), int(end[5:7]) + 2
        end = f"{y}-{m:02d}"
    out, last = [], None
    for k in months_between(start, end):
        if k in by:
            last = sum(by[k]) / len(by[k])
            out.append(last)
        else:
            out.append(last if quarterly else None)
    return start, out


def fred(series_id):
    text = get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}", FRED).decode()
    rows = list(csv.reader(io.StringIO(text)))
    assert rows[0][1] == series_id, rows[0]
    return [(d, float(v)) for d, v in rows[1:] if v not in ("", ".")]


def shiller():
    rows = list(csv.DictReader(io.StringIO(get(SHILLER, {"User-Agent": "layoff-index"}).decode())))
    return [(r["Date"], float(r["SP500"])) for r in rows if r["SP500"] not in ("", "0", "0.0")]


def fetch_series(spec):
    sid, name, group, unit, how = spec
    try:
        obs = shiller() if sid == "SP500" else fred(sid)
        if sid == "BOGZ1FU103163003Q":  # quarterly flow in $m -> trailing four quarters in $bn
            obs = [(obs[i][0], sum(v for _, v in obs[i - 3:i + 1]) / 1000) for i in range(3, len(obs))]
        start, v = monthly(obs)
        v = [None if x is None else round(x, 4) for x in v]
        return dict(k="series", id=sid, name=name, group=group, unit=unit, how=how, start=start, v=v), None
    except Exception as e:  # noqa: BLE001
        return None, f"{sid}: {type(e).__name__} {e}"


def recessions():
    spans, a, prev = [], None, None
    for d, v in fred("USREC"):
        m = d[:7]
        if m < "1980-01":
            continue
        if v and a is None:
            a = m
        if not v and a is not None:
            spans.append([a, prev])
            a = None
        prev = m
    if a is not None:
        spans.append([a, prev])
    return spans


# ---------- state population and GDP ----------

def fetch_states(old):
    """Yearly population (thousands) and GDP ($m, not adjusted for inflation) for every state.

    FRED names these <state>POP and <state>NGSP. GDP on today's definitions starts in 1997.
    """
    def one(code):
        row, errs = dict(k="state", code=code), []
        for key, sid in (("pop", f"{code}POP"), ("gdp", f"{code}NGSP")):
            try:
                obs = [(int(d[:4]), v) for d, v in fred(sid) if d[:4] >= "1988"]
                years = [y for y, _ in obs]
                if not years or years != list(range(years[0], years[-1] + 1)):
                    raise ValueError("years are not continuous")
                row[key] = [years[0], [round(v, 1) for _, v in obs]]
            except Exception as e:  # noqa: BLE001
                errs.append(f"{sid}: {type(e).__name__} {e}")
                if key in old.get(code, {}):
                    row[key] = old[code][key]
        return row, errs

    rows, failed = [], []
    with ThreadPoolExecutor(6) as ex:
        for row, errs in ex.map(one, sorted(R.STATE_NAMES)):
            failed += errs
            if "pop" in row:
                rows.append(row)
    return rows, failed


# ---------- unemployment around the world ----------

# two-letter code used in FRED's series names: (three-letter code used by the map, name).
# Only countries with a monthly rate on FRED are listed; Switzerland and New Zealand, for example, report quarterly.
COUNTRIES = {
    "AU": ("AUS", "Australia"), "AT": ("AUT", "Austria"), "BE": ("BEL", "Belgium"), "BR": ("BRA", "Brazil"), "CA": ("CAN", "Canada"),
    "CL": ("CHL", "Chile"), "CZ": ("CZE", "Czechia"), "DK": ("DNK", "Denmark"),
    "EE": ("EST", "Estonia"), "FI": ("FIN", "Finland"), "FR": ("FRA", "France"), "DE": ("DEU", "Germany"), "GR": ("GRC", "Greece"),
    "HU": ("HUN", "Hungary"), "IS": ("ISL", "Iceland"), "IE": ("IRL", "Ireland"), "IL": ("ISR", "Israel"), "IT": ("ITA", "Italy"),
    "JP": ("JPN", "Japan"), "KR": ("KOR", "South Korea"), "LU": ("LUX", "Luxembourg"),
    "MX": ("MEX", "Mexico"), "NL": ("NLD", "Netherlands"), "NO": ("NOR", "Norway"), "PL": ("POL", "Poland"),
    "PT": ("PRT", "Portugal"), "SK": ("SVK", "Slovakia"), "SI": ("SVN", "Slovenia"),
    "ES": ("ESP", "Spain"), "SE": ("SWE", "Sweden"), "TR": ("TUR", "Turkey"), "GB": ("GBR", "United Kingdom"),
    "US": ("USA", "United States"),
}
# FRED carries the OECD's monthly rate under one of these names, depending on the country.
RATE_IDS = ("LRHUTTTT{}M156S", "LRUN64TT{}M156S", "LRUNTTTT{}M156S")


def fetch_world(old):
    """Monthly unemployment rate (% of the labour force, seasonally adjusted) for each country that has one."""
    def one(item):
        cc, (iso3, name) = item
        errs = []
        for pattern in (("UNRATE",) if cc == "US" else RATE_IDS):  # the OECD's copy of the US rate runs late, so use the official one
            sid = pattern.format(cc)
            try:
                start, v = monthly([(d, x) for d, x in fred(sid) if d[:7] >= "1988-01"])
                return dict(k="country", code=iso3, iso2=cc, name=name, id=sid, start=start, v=[None if x is None else round(x, 2) for x in v]), None
            except Exception as e:  # noqa: BLE001
                errs.append(f"{sid}: {type(e).__name__}")
        return old.get(iso3), f"{name}: " + ", ".join(errs)

    rows, failed = [], []
    with ThreadPoolExecutor(6) as ex:
        for row, err in ex.map(one, COUNTRIES.items()):
            if row:
                rows.append(row)
            if err:
                failed.append(err)
    return rows, failed


# ---------- SEC company filings ----------

TAGS = {
    "rev": ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet", "RevenuesNetOfInterestExpense"],
    "capex": ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"],
    "buyback": ["PaymentsForRepurchaseOfCommonStock"],
    "issue": ["ProceedsFromIssuanceOfCommonStock", "ProceedsFromIssuanceOrSaleOfEquity", "ProceedsFromIssuanceInitialPublicOffering"],
    "debt": ["ProceedsFromIssuanceOfLongTermDebt", "ProceedsFromIssuanceOfSeniorLongTermDebt", "ProceedsFromIssuanceOfDebt",
             "ProceedsFromDebtNetOfIssuanceCosts", "ProceedsFromIssuanceOfUnsecuredDebt", "ProceedsFromNotesPayable"],
    "cash": ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents", "CashAndDueFromBanks"],
}


def _days(a, b):
    return (date.fromisoformat(b) - date.fromisoformat(a)).days


def _year(end):
    """Calendar year a fiscal year mostly falls in."""
    y, m = int(end[:4]), int(end[5:7])
    return y if m >= 7 else y - 1


def annual(facts, names, unit="USD", held=False):
    """{year: value} from the first tags that have yearly figures; later tags fill gaps.

    held=True is for amounts held on the last day of the financial year (cash), which go
    in the same year as that year's revenue and spending.
    """
    out = {}
    for name in names:
        seen = {}
        for f in facts.get(name, {}).get("units", {}).get(unit, []):
            if not str(f.get("form", "")).startswith(("10-K", "20-F", "40-F")):
                continue
            if "start" in f and not 340 <= _days(f["start"], f["end"]) <= 380:
                continue
            if "start" not in f and f.get("fp") != "FY":
                continue
            y = _year(f["end"]) if "start" in f or held else int(f["end"][:4])
            if y not in seen or (f["end"], f.get("filed", "")) > seen[y][0]:
                seen[y] = ((f["end"], f.get("filed", "")), f["val"])
        for y, (_, v) in seen.items():
            out.setdefault(y, v)
    return out


def fetch_filings(companies, limit, contact, old):
    """Rows for filings.json and a list of what could not be read. `old` holds last week's rows by company."""
    # The SEC asks automated readers to name themselves with a contact address.
    SEC = {"User-Agent": contact}
    tick = json.loads(get("https://www.sec.gov/files/company_tickers.json", SEC))
    listed = {v["ticker"].upper(): (int(v["cik_str"]), v["title"]) for v in tick.values()}
    guard = {name: word for name, (_, word) in R.EXTRA_TICKERS.items()}

    def one(o):
        tk = o["tk"].upper()
        if tk not in listed:
            return None, f"{o['c']} ({tk}): no SEC number"
        cik, title = listed[tk]
        if o["c"] in guard and guard[o["c"]] not in title.lower():
            return None, f"{o['c']} ({tk}): the SEC lists this ticker as {title}, so it was skipped"
        try:
            facts = json.loads(get(f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json", SEC))["facts"]
        except Exception as e:  # noqa: BLE001
            return old.get(o["c"]), f"{o['c']} ({tk}): {type(e).__name__}" + (", kept last week's figures" if o["c"] in old else "")
        gaap, dei = facts.get("us-gaap", {}), facts.get("dei", {})
        data = {k: annual(gaap, names, held=k == "cash") for k, names in TAGS.items()}
        data["float"] = annual(dei, ["EntityPublicFloat"])
        years = sorted({y for d in data.values() for y in d if y >= 2007})
        if len(years) < 3:
            return None, f"{o['c']} ({tk}): too few yearly figures"
        row = dict(k="co", c=o["c"], tk=tk, name=title, years=years)
        for key, d in data.items():
            vals = [None if d.get(y) is None else round(d[y] / 1e6) for y in years]  # $m
            if sum(v is not None for v in vals) >= 3:
                row[key] = vals
        time.sleep(0.3)
        return row, None

    rows, missed = [], []
    with ThreadPoolExecutor(3) as ex:  # the SEC allows ten requests a second; this stays well under
        for row, miss in ex.map(one, [o for o in companies if o.get("tk")][:limit]):
            if row:
                rows.append(row)
            if miss:
                missed.append(miss)
    return rows, missed


def write(path, rows):
    path.write_text("[\n" + ",\n".join(json.dumps(o, ensure_ascii=False, separators=(",", ":")) for o in rows) + "\n]\n")
    print(f"wrote {path} ({len(rows)} rows)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/data")
    ap.add_argument("--companies", type=int, default=400)
    a = ap.parse_args()
    out = Path(a.out)
    old = {}
    if (out / "markets.json").exists():
        old = {o["id"]: o for o in json.loads((out / "markets.json").read_text()) if o.get("k") == "series"}

    with ThreadPoolExecutor(6) as ex:
        got = list(ex.map(fetch_series, SERIES))
    rows, failed = [], []
    for spec, (row, err) in zip(SERIES, got):
        if err:
            failed.append(err)
            row = old.get(spec[0])
        if row:
            rows.append(row)
    try:
        rec = recessions()
    except Exception as e:  # noqa: BLE001
        failed.append(f"USREC: {e}")
        rec = None
    info = dict(k="info", asof=date.today().isoformat(), failed=failed)
    if rec:
        info["recessions"] = rec
    for f in failed:
        print("FAILED", f)
    if not rows:
        raise SystemExit("No market series could be fetched and none were saved before.")
    write(out / "markets.json", [info] + rows)

    was = {}
    if (out / "stateyear.json").exists():
        was = {o["code"]: o for o in json.loads((out / "stateyear.json").read_text()) if o.get("k") == "state"}
    states, failed = fetch_states(was)
    for f in failed:
        print("FAILED", f)
    if states:
        write(out / "stateyear.json", [dict(k="info", asof=date.today().isoformat(), failed=failed,
                                            note="pop is thousands of residents, gdp is $m at current prices; each is [first year, values]")] + states)

    was = {}
    if (out / "world.json").exists():
        was = {o["code"]: o for o in json.loads((out / "world.json").read_text()) if o.get("k") == "country"}
    world, failed = fetch_world(was)
    for f in failed:
        print("FAILED world:", f)
    if world:
        write(out / "world.json", [dict(k="info", asof=date.today().isoformat(), failed=failed, note="v is the monthly unemployment rate in %, from `start`")] + world)

    contact = os.environ.get("SEC_CONTACT", "").strip()
    if not contact:
        print("Skipping company filings: no SEC_CONTACT set (a name and email address the SEC can reach).")
        return
    try:
        companies = json.loads((out / "companies.json").read_text())
        was = {}
        if (out / "filings.json").exists():
            was = {o["c"]: o for o in json.loads((out / "filings.json").read_text()) if o.get("k") == "co"}
        filings, missed = fetch_filings(companies, a.companies, contact, was)
        for m in missed:
            print("no filings:", m)
        if filings:
            write(out / "filings.json", [dict(k="info", asof=date.today().isoformat(), missed=missed)] + filings)
    except Exception as e:  # noqa: BLE001
        print("FAILED company filings:", type(e).__name__, e)


if __name__ == "__main__":
    main()
