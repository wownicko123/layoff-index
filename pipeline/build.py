#!/usr/bin/env python3
"""Builds the data files behind the layoff index page.

Inputs (cloned by the weekly workflow):
  --kadoa   a checkout of github.com/kadoa-org/layoffs-tracker (state WARN notices, MIT)
  --indeed  a checkout of github.com/hiring-lab/job_postings_tracker (job postings, CC BY 4.0)

Outputs, in --out:
  notices.json   one row per tech or finance layoff notice since 1988
  meta.json      data date, states covered per year, official page for every state
  companies.json one row per company: sector, totals, stock ticker where known
  clusters.json  companies grouped by when and how they cut
  hiring.json    job postings by role family and by state
"""
import argparse
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

import rules as R

TECH = ["Internet & marketplaces", "Software & cloud", "Chips & hardware", "IT services", "Fintech", "Electric vehicles"]
FIN = ["Major banks", "Other banks", "Mortgage & lending", "Insurance", "Investment & other"]
FIRST_YEAR = "1988"


# ---------- sorting employers into sectors ----------

def _starts(pattern):
    return re.compile("^(?:" + pattern + r")(?![A-Za-z0-9])", re.I)


FIRST = [(_starts(p), sector, name) for p, sector, name in R.TECH_FIRST]
EXCLUDE_FIRST = re.compile(R.TECH_EXCLUDE_FIRST, re.I)
EXCLUDE = re.compile(R.TECH_EXCLUDE, re.I)
LITERAL = [(re.compile("^" + re.escape(t) + r"(?![A-Za-z0-9])", re.I), sector, name) for t, sector, name in R.TECH_LITERAL]
NAMES = [(sector, _starts("|".join(pats))) for sector, pats in R.TECH_NAMES.items()]
PROPER = {p.lower().replace("\\", ""): p.replace("\\", "") for pats in R.TECH_NAMES.values() for p in pats}
TICKER = {t: sector for sector, ts in R.TECH_TICKERS.items() for t in ts}
BANKS = [(re.compile("^(?:the )?(?:" + "|".join(pats) + r")(?![A-Za-z])", re.I), name) for name, pats in R.BANKS]
BANK_EXCLUDE = re.compile(R.BANK_EXCLUDE, re.I)
FIN_SECTORS = [(sector, re.compile(p, re.I)) for sector, p in R.FINANCE_SECTORS]
FIN_EXCLUDE = [re.compile(p, re.I) for p in R.FINANCE_EXCLUDE]
FIN_DISPLAY = [(re.compile("^(?:" + p + ")", re.I), name) for p, name in R.FINANCE_DISPLAY]


def tech(name, ticker):
    """(sector, name shown) for a tech employer, else None."""
    if EXCLUDE_FIRST.search(name):
        return None
    for rx, sector, shown in FIRST:
        if rx.search(name):
            return sector, shown
    if EXCLUDE.search(name):
        return None
    for rx, sector, shown in LITERAL:
        if rx.search(name):
            return sector, shown
    for sector, rx in NAMES:
        m = rx.search(name)
        if m:
            key = m.group(0).lower()
            return sector, R.DISPLAY.get(key) or PROPER.get(key) or m.group(0)
    if ticker in TICKER:
        return TICKER[ticker], re.sub(r",? (Inc|LLC|Corp|Corporation)\.?.*$", "", name)
    return None


def tidy_tech(shown):
    low = shown.lower()
    for prefix, fixed in R.DISPLAY_PREFIX.items():
        if low.startswith(prefix):
            shown = fixed
            break
    return R.RENAME.get(shown, shown)


def bank(name):
    if BANK_EXCLUDE.search(name):
        return None
    for rx, shown in BANKS:
        if rx.search(name):
            return shown
    return None


def finance(name):
    """(sector, name shown) for other finance employers, else None."""
    if any(rx.search(name) for rx in FIN_EXCLUDE):
        return None
    for sector, rx in FIN_SECTORS:
        if rx.search(name):
            break
    else:
        return None
    if re.search("aurora loan|aurora bank", name, re.I):
        sector = "Mortgage & lending"
    for rx, shown in FIN_DISPLAY:
        if rx.search(name):
            return sector, shown
    k = re.split(r" - | -- |\(| d/?b/?a |;|/", name, flags=re.I)[0]
    k = re.sub(r",? *\b(inc|llc|l\.l\.c|corp|corporation|co|company|companies|n\.?a|fsb|f\.s\.b|ltd|l\.?p)\b\.?", "", k, flags=re.I).strip(" ,.&")
    if k.isupper() or k.islower():
        k = k.title().replace("'S", "'s")
    return sector, k or name


def classify(name, ticker):
    """(group, sector, name shown) or None."""
    t = tech(name, ticker)
    if t:
        return "tech", t[0], tidy_tech(t[1])
    b = bank(name)
    if b:
        return "bank", "Major banks", b
    f = finance(name)
    if f:
        return "fin", f[0], f[1]
    return None


def drop_georgia_copies(df):
    """Georgia publishes two overlapping lists. Keep one copy of a notice."""
    g = df[df.state == "GA"].copy()
    g["T"] = pd.to_datetime(g.dt)
    drop, last = [], None
    for r in g.sort_values(["co", "num_affected", "T", "source_id"]).itertuples():
        if (last is not None and r.co == last.co and r.num_affected == last.num_affected
                and r.source_id != last.source_id and abs((r.T - last.T).days) <= 31):
            drop.append(r.Index)
        else:
            last = r
    return df.drop(drop)


def load_notices(kadoa):
    d = pd.read_json(Path(kadoa) / "public/data/notices.json", dtype=False)
    d["num_affected"] = pd.to_numeric(d.num_affected, errors="coerce")
    d["dt"] = d.received_date.fillna(d.effective_date).fillna("")
    return d[d.dt >= FIRST_YEAR].copy()


def build_notices(d, asof):
    got = [classify(c, t) for c, t in zip(d.company, d.ticker)]
    keep = [g is not None for g in got]
    t = d[keep].copy()
    t["grp"], t["cat"], t["co"] = zip(*[g for g in got if g is not None])
    t = pd.concat([drop_georgia_copies(x) for _, x in t.groupby("grp", sort=False)])
    late = t.dt > asof
    if late.any():
        print(f"dropped {int(late.sum())} notices dated after {asof}")
        t = t[~late]
    assert t.id.is_unique
    return t.sort_values(["dt", "num_affected"], ascending=[False, False])


def notice_rows(t):
    rows = []
    kind = {"closure": "Closure", "mass_layoff": "Layoff", "relocation": "Relocation"}
    for r in t.itertuples():
        w = None if pd.isna(r.num_affected) or r.num_affected == 0 else int(r.num_affected)
        o = dict(d=r.dt, c=r.co, f="" if r.company == r.co else r.company, g=r.cat, s=r.state,
                 p=r.city if isinstance(r.city, str) else "", w=w,
                 e=r.effective_date if isinstance(r.effective_date, str) else "")
        if r.event_type in kind:
            o["t"] = kind[r.event_type]
        if isinstance(r.pdf_url, str) and r.pdf_url.startswith("https://"):
            o["u"] = r.pdf_url
        rows.append(o)
    return rows


# ---------- states and coverage ----------

def build_meta(kadoa, d, asof):
    data = Path(kadoa) / "public/data"
    states = {x["state"]: x for x in json.loads((data / "states.json").read_text())}
    health = {x["state"]: x for x in json.loads((data / "health.json").read_text())["states"]}
    years = d.dt.str[:4]
    cov = d[(years >= FIRST_YEAR) & (years <= asof[:4])].groupby(years).state.nunique()
    out = [dict(k="asof", v=asof)] + [dict(k="cov", y=int(y), v=int(v)) for y, v in cov.items()]
    for code in sorted(R.STATE_NAMES, key=R.STATE_NAMES.get):
        x = states.get(code)
        if x:
            status = "Behind its usual pace" if health.get(code, {}).get("stale") else "Covered"
        else:
            status = "Not covered here" if code == "MS" else "No public list found"
        out.append(dict(k="state", code=code, name=R.STATE_NAMES[code], status=status,
                        first=x["first_filed"] if x else None, latest=x["last_filed"] if x else None,
                        url=R.STATE_URLS.get(code) or (x["source_url"] if x else None)))
    return out


# Countries in the job postings source: folder name -> (map code, name)
WORLD = {"AU": ("AUS", "Australia"), "CA": ("CAN", "Canada"), "DE": ("DEU", "Germany"), "ES": ("ESP", "Spain"), "FR": ("FRA", "France"),
         "GB": ("GBR", "United Kingdom"), "IE": ("IRL", "Ireland"), "IT": ("ITA", "Italy"), "NL": ("NLD", "Netherlands"), "US": ("USA", "United States")}

# ---------- companies and clusters ----------

ERAS = [("before 2001", 0, 2000), ("2001 to 2003", 2001, 2003), ("2004 to 2007", 2004, 2007), ("2008 to 2010", 2008, 2010),
        ("2011 to 2019", 2011, 2019), ("2020", 2020, 2020), ("2021 to 2022", 2021, 2022), ("2023 on", 2023, 9999)]


def build_companies(t):
    t = t.assign(y=t.dt.str[:4].astype(int), w=t.num_affected.fillna(0))
    rows = []
    for co, x in t.groupby("co"):
        cat = x.groupby("cat").w.sum().idxmax() if x.w.sum() else x.cat.mode().iat[0]
        tick = x.ticker.dropna()
        sized = x[x.w > 0]
        typed = x[x.event_type.isin(["closure", "mass_layoff"])]
        o = dict(c=co, g=cat, G="Finance" if cat in FIN else "Tech", w=int(x.w.sum()), n=len(x), s=int(x.state.nunique()),
                 first=int(x.y.min()), last=int(x.y.max()))
        if len(tick) and x.grp.iat[0] != "fin":
            o["tk"] = tick.mode().iat[0]
        elif co in R.EXTRA_TICKERS:
            o["tk"] = R.EXTRA_TICKERS[co][0]
        if len(sized):
            o["mid"] = float(sized.w.median())
            o["yr"] = round(float((sized.y * sized.w).sum() / sized.w.sum()), 2)
            o["era"] = [round(float(sized.w[(sized.y >= a) & (sized.y <= b)].sum() / sized.w.sum()), 4) for _, a, b in ERAS]
        o["closure"] = round(float((typed.event_type == "closure").mean()), 3) if len(typed) else None
        rows.append(o)
    return sorted(rows, key=lambda o: -o["w"])


def build_clusters(companies, min_workers=250):
    """Groups companies by when they cut, how big the cuts were and how widely they filed."""
    from sklearn.cluster import KMeans
    from sklearn.metrics import silhouette_score
    from sklearn.preprocessing import StandardScaler

    C = [o for o in companies if o["w"] >= min_workers and "era" in o]
    typed = [o["closure"] for o in C if o["closure"] is not None]
    base = float(np.mean(typed)) if typed else 0.3
    X = np.array([o["era"] + [np.log10(o["w"]), np.log10(o["mid"]), np.log10(o["n"]), np.log10(o["s"]),
                              o["closure"] if o["closure"] is not None else base] for o in C])
    Z = StandardScaler().fit_transform(X)
    best = None
    for k in range(5, 9):
        km = KMeans(n_clusters=k, n_init=20, random_state=7).fit(Z)
        score = silhouette_score(Z, km.labels_)
        if best is None or score > best[0]:
            best = (score, k, km.labels_)
    score, k, lab = best
    big, small = np.quantile([o["w"] for o in C], [2 / 3, 1 / 3])
    groups = []
    for j in range(k):
        m = [o for o, l in zip(C, lab) if l == j]
        era = np.mean([o["era"] for o in m], axis=0)
        top = int(era.argmax())
        when = f"Mostly {ERAS[top][0]}" if era[top] >= 0.5 else "Spread across years"
        med_w, med_n = np.median([o["w"] for o in m]), np.median([o["n"] for o in m])
        size = "large totals" if med_w >= big else "small totals" if med_w <= small else "mid-sized totals"
        how = "many notices" if med_n >= 8 else "few notices" if med_n <= 2 else "several notices"
        groups.append(dict(when=when, label=f"{when}, {size}, {how}", n=len(m), w=int(sum(o["w"] for o in m)),
                           yr=round(float(np.average([o["yr"] for o in m], weights=[o["w"] for o in m])), 1),
                           tech=sum(o["G"] == "Tech" for o in m), fin=sum(o["G"] == "Finance" for o in m),
                           top=[o["c"] for o in sorted(m, key=lambda o: -o["w"])[:6]], members=m))
    groups.sort(key=lambda g: g["yr"])
    seen = {}
    for g in groups:
        seen[g["label"]] = seen.get(g["label"], 0) + 1
        if seen[g["label"]] > 1:
            g["label"] += f" ({seen[g['label']]})"
    out = [dict(k="info", clusters=k, silhouette=round(float(score), 3), companies=len(C), min_workers=min_workers)]
    for i, g in enumerate(groups):
        out.append(dict(k="cluster", id=i, label=g["label"], n=g["n"], w=g["w"], yr=g["yr"], tech=g["tech"], fin=g["fin"], top=g["top"]))
        for o in g["members"]:
            out.append(dict(k="co", id=i, c=o["c"], g=o["g"], G=o["G"], w=o["w"], n=o["n"], s=o["s"], yr=o["yr"], mid=o["mid"], first=o["first"]))
    return out


# ---------- hiring: Indeed job postings ----------

def build_hiring(indeed):
    us = Path(indeed) / "US"
    s = pd.read_csv(us / "job_postings_by_sector_US.csv")
    s = s[s.variable == "total postings"].assign(m=lambda x: x.date.str[:7])
    months = sorted(s.m.unique())
    piv = s.pivot_table(index="m", columns="display_name", values="indeed_job_postings_index", aggfunc="mean").reindex(months)
    a = pd.read_csv(us / "aggregate_job_postings_US.csv")
    a = a[a.variable == "total postings"].assign(m=lambda x: x.date.str[:7]).groupby("m").indeed_job_postings_index_SA.mean().reindex(months)
    titles = dict(pd.read_csv(Path(indeed) / "sector-job-title-examples.csv").values.tolist())
    st = pd.read_csv(us / "state_job_postings_us.csv")
    st["date"] = pd.to_datetime(st.date)
    end = st.date.max()

    def window(to):
        x = st[(st.date > to - pd.Timedelta(days=28)) & (st.date <= to)]
        return x.groupby("state").indeed_job_postings_index.mean()

    now, ago = window(end), window(end - pd.DateOffset(years=1))
    yearly = st.assign(y=st.date.dt.year).groupby(["state", "y"]).indeed_job_postings_index.mean()      # average index for each year, from 2020
    num = lambda v: None if pd.isna(v) else round(float(v), 1)
    out = [dict(k="info", asof=str(s.date.max()), months=months, all=[num(v) for v in a])]
    for name in piv.columns:
        out.append(dict(k="role", name=name, titles=titles.get(name, ""), v=[num(v) for v in piv[name]]))
    for code in now.index:
        out.append(dict(k="state", code=code.upper(), now=num(now[code]), ago=num(ago.get(code)), yr={int(y): num(v) for y, v in yearly[code].items()}))
    # Other countries: all postings, and software and banking postings where Indeed publishes them by sector.
    for folder in sorted(Path(indeed).iterdir()):
        cc = folder.name
        agg = folder / f"aggregate_job_postings_{cc}.csv"
        if cc not in WORLD or not agg.exists():
            continue
        c = pd.read_csv(agg)
        c = c[c.variable == "total postings"].assign(m=lambda x: x.date.str[:7]).groupby("m").indeed_job_postings_index_SA.mean().reindex(months)
        row = dict(k="country", code=WORLD[cc][0], name=WORLD[cc][1], all=[num(v) for v in c])
        sec = folder / f"job_postings_by_sector_{cc}.csv"
        if sec.exists():
            x = pd.read_csv(sec)
            x = x[x.variable == "total postings"].assign(m=lambda d: d.date.str[:7])
            for key, name in (("soft", "Software Development"), ("bank", "Banking & Finance")):
                one = x[x.display_name == name].groupby("m").indeed_job_postings_index.mean().reindex(months)
                if one.notna().sum() > 12:
                    row[key] = [num(v) for v in one]
        out.append(row)
    return out


# ---------- writing ----------

def write(path, rows):
    path.write_text("[\n" + ",\n".join(json.dumps(o, ensure_ascii=False, separators=(",", ":")) for o in rows) + "\n]\n")
    print(f"wrote {path} ({len(rows)} rows)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--kadoa", required=True)
    ap.add_argument("--indeed")
    ap.add_argument("--out", default="docs/data")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    stats = json.loads((Path(a.kadoa) / "public/data/stats.json").read_text())
    asof = stats["generatedAt"][:10]
    d = load_notices(a.kadoa)
    t = build_notices(d, asof)
    rows = notice_rows(t)

    old = out / "notices.json"
    if old.exists():
        before = len(json.loads(old.read_text()))
        if len(rows) < 0.9 * before:
            sys.exit(f"Refusing to publish: {len(rows)} notices now, {before} before. The source may be broken.")
    if len(rows) < 5000:
        sys.exit(f"Refusing to publish: only {len(rows)} notices.")

    companies = build_companies(t)
    write(out / "notices.json", rows)
    write(out / "meta.json", build_meta(a.kadoa, d, asof))
    write(out / "companies.json", [{k: v for k, v in o.items() if k not in ("era", "closure")} for o in companies])
    write(out / "clusters.json", build_clusters(companies))
    if a.indeed:
        write(out / "hiring.json", build_hiring(a.indeed))


if __name__ == "__main__":
    main()
