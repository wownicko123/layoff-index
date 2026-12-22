"""Which party's candidate won each state in each presidential election since 1988.

The weekly refresh does not run this, because the answer only changes every four
years. Run it by hand after an election and add the new source below:
    python pipeline/president.py
Writes docs/data/president.json.

Sources
  1988 to 2020: MIT Election Data and Science Lab, "U.S. President 1976-2020",
                state returns (doi:10.7910/DVN/42MVDX), read from Plotly's public copy.
  2024:         county returns collected by Tony McGovern, summed to states.
A state's winner is the candidate with the most votes statewide, counting every
party line the candidate appeared on. Maine and Nebraska split their electors by
district; the statewide winner is used here.
"""
import collections
import csv
import io
import json
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIT = "https://raw.githubusercontent.com/plotly/Figure-Friday/main/2024/week-33/1976-2020-president.csv"
COUNTY = {2024: "https://raw.githubusercontent.com/tonmcg/US_County_Level_Election_Results_08-24/master/2024_US_County_Level_Presidential_Results.csv"}
CARRIED = {1988: 40, 1992: 18, 1996: 19, 2000: 30, 2004: 31, 2008: 22, 2012: 24, 2016: 30, 2020: 25, 2024: 31}  # states the Republican carried


def rows(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return list(csv.DictReader(io.StringIO(r.read().decode("utf-8", "replace"))))


mit = rows(MIT)
names = {r["state"].title().replace(" Of ", " of "): r["state_po"] for r in mit}
votes = collections.defaultdict(lambda: collections.defaultdict(int))
party, total = {}, {}
for r in mit:
    y = int(r["year"])
    if y < 1988 or not r["candidate"] or not r["candidatevotes"].isdigit():
        continue
    votes[y, r["state_po"]][r["candidate"]] += int(r["candidatevotes"])
    total[y, r["state_po"]] = int(r["totalvotes"])
    if r["party_simplified"] in ("DEMOCRAT", "REPUBLICAN"):
        party[y, r["candidate"]] = r["party_simplified"][0]

result = collections.defaultdict(dict)
for (y, st), c in votes.items():
    rep = sum(v for n, v in c.items() if party.get((y, n)) == "R")
    dem = sum(v for n, v in c.items() if party.get((y, n)) == "D")
    lead = party.get((y, max(c, key=c.get)))
    assert lead in ("R", "D"), (y, st)
    result[y][st] = (lead, round((rep - dem) / total[y, st] * 100, 1))

for y, url in COUNTY.items():
    t = collections.defaultdict(lambda: [0.0, 0.0, 0.0])
    for r in rows(url):
        a = t[names[r["state_name"]]]
        a[0] += float(r["votes_gop"])
        a[1] += float(r["votes_dem"])
        a[2] += float(r["total_votes"])
    result[y] = {s: ("R" if a[0] > a[1] else "D", round((a[0] - a[1]) / a[2] * 100, 1)) for s, a in t.items()}

states = sorted(result[2020])
for y, o in result.items():
    assert sorted(o) == states and len(states) == 51, y
    assert sum(v[0] == "R" for v in o.values()) == CARRIED[y], (y, "does not match the known count of states carried")

out = [{"k": "info", "states": states, "note": "Winner of the statewide presidential vote. Margin is the Republican share minus the Democratic share of all votes, in points."}]
out += [{"k": "election", "y": y, "win": "".join(result[y][s][0] for s in states), "margin": [result[y][s][1] for s in states]} for y in sorted(result)]
dest = ROOT / "docs/data/president.json"
dest.write_text("[\n" + ",\n".join(json.dumps(o, separators=(",", ":")) for o in out) + "\n]\n")
print(f"wrote {dest.relative_to(ROOT)}: {len(out) - 1} elections, {len(states)} states")
