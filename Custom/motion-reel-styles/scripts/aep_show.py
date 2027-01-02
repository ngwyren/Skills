"""Show chosen compositions from the notes of aep_read.jsx without the empty lines.

python aep_show.py notes.txt 12,15 [max lines] [max width] [only lines matching this pattern]
The numbers are the ones after COMP # in notes.index.txt.
"""
import re
import sys

if len(sys.argv) < 3:
    sys.exit(__doc__)
path, ids = sys.argv[1], [int(x) for x in sys.argv[2].split(",")]
most = int(sys.argv[3]) if len(sys.argv) > 3 else 80
width = int(sys.argv[4]) if len(sys.argv) > 4 else 260
only = re.compile(sys.argv[5]) if len(sys.argv) > 5 else None
text = open(path, encoding="utf8", errors="replace").read().replace("\r", "\n")
comps = {int(m.group(1)): m.group(0) for m in re.finditer(r"##### COMP #(\d+) .*?(?=\n##### COMP|\Z)", text, re.S)}
noise = re.compile(
    r"<ADBE (Transform Group|Source Options Group|Text Properties|Text More Options|Text Animators|Text Selectors"
    r"|Text Animator Properties|Root Vectors Group|Vectors Group|Vector Transform Group|Effect Parade|Text Range Advanced"
    r"|Mask Parade|Material Options Group|Layer Overrides Group)>|[XYZ] Position = 0|Item Cache|Positions & Colors = |  -  = |Separate Dim"
)
for i in ids:
    if i not in comps:
        print(f"no composition #{i}; there are: {', '.join(map(str, comps))}")
        continue
    lines = [x for x in comps[i].split("\n") if not noise.search(x)]
    lines = [re.sub(r"^ +", lambda m: " " * (len(m.group(0)) // 2), x) for x in lines]
    if only:
        lines = [x for x in lines if x.startswith("#####") or re.match(r" ?L\d+ ", x) or only.search(x)]
    print("\n".join(x[:width] for x in lines[:most]))
    if len(lines) > most:
        print(f"   ... {len(lines)} lines in all")
