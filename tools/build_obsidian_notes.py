"""Write every skill in this repo into an Obsidian vault, so Graph view shows them as a network.

    python tools/build_obsidian_notes.py "<vault>" [skills-repo]
    uv run --with pyyaml python tools/build_obsidian_notes.py "<vault>"

What it writes:
- <vault>/Skills/<group>/<skill>.md: description, group, the 3 closest skills, link to the source file, full SKILL.md.
- <vault>/Skills/Nhóm <group>.md: one note per source group, and <vault>/Skills/Tất cả skill.md as the index.
- colorGroups in <vault>/.obsidian/graph.json, one colour per group.

<vault>/Skills is deleted and rewritten on each run, only if this script made it (marker file inside).
Obsidian keeps graph settings in memory and writes them back over the file: close Graph view before running,
then run "Reload app without saving" from the command palette.
PyYAML is optional; without it the frontmatter is read with a simpler parser.
A skill whose adding commit is not known to group_of() lands in the "Khác" group: give new skill sets a rule there.
"""
import collections
import datetime
import json
import math
import os
import re
import shutil
import subprocess
import sys

if len(sys.argv) < 2:
    sys.exit(__doc__)
VAULT = sys.argv[1]
R = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(VAULT, 'Skills')
MARK = os.path.join(OUT, '.generated-by-claude')
K, MIN_SIM = 3, 0.08
REPO_URL = 'file:///' + R.replace('\\', '/').lstrip('/')

try:
    import yaml
except ImportError:
    yaml = None

GROUPS = [
    ('ECC', 'ecc', '4A90E2', 'https://github.com/affaan-m/ECC', 'affaan-m/ECC',
     'Bộ lớn nhất, từ Everything Claude Code 2.2.3: mẫu code cho từng ngôn ngữ và framework, kiểm thử, '
     'bảo mật, vận hành agent, nghiên cứu, nội dung và vận hành kinh doanh.'),
    ('Blender', 'blender', 'F5A623', 'https://github.com/arjun988/blender-skills', 'arjun988/blender-skills',
     'Dựng 3D trong Blender qua MCP: mô hình, vật liệu, ánh sáng, máy quay, animation, phong cách hình ảnh, '
     'thể loại game và xuất file sang game engine.'),
    ('Matt Pocock', 'matt-pocock', '7ED321', 'https://github.com/mattpocock/skills', 'mattpocock/skills',
     'Quy trình làm phần mềm của Matt Pocock: hỏi kỹ yêu cầu, viết spec, chia ticket, implement, code review, '
     'mô hình miền, bàn giao và dạy học.'),
    ('Remotion', 'remotion', 'BD10E0', 'https://github.com/remotion-dev/skills', 'remotion-dev/skills',
     'Làm video bằng React với Remotion: tạo dự án, phụ đề, âm thanh và hình ảnh, bản đồ, render. '
     'Công ty trên 3 người cần mua license Remotion.'),
    ('Caveman', 'caveman', 'C69C6D', 'https://github.com/JuliusBrussee/caveman', 'JuliusBrussee/caveman',
     'Trả lời cực ngắn kiểu «người tiền sử» để tiết kiệm token, kèm các skill sửa code gọn và an toàn '
     'như investigate-first, surgical-patch, safe-refactor.'),
    ('Anthropic', 'anthropic', 'D97757', 'https://github.com/anthropics/skills', 'anthropics/skills',
     'Skill chính thức của Anthropic: thiết kế canvas, nghệ thuật thuật toán, frontend, theme, xây MCP server, '
     'test web app, web artifacts và đồng soạn tài liệu.'),
    ('Tự viết', 'tu-viet', '50E3C2', '', 'tự viết cho repo này',
     'Skill viết riêng cho repo này về chi tiết giao diện: bo góc lồng nhau, tab cuộn, folder tabs, app shell, '
     'nút bo tròn. Dựa trên các bài thiết kế công khai của Ariakit.'),
    ('Motion', 'motion', 'F8E71C', 'https://github.com/motiondivision/ai-kit', 'motiondivision/ai-kit',
     'Hoạt ảnh web với thư viện Motion. Cần thêm Motion MCP server trên mỗi máy.'),
    ('Khác', 'khac', 'B0B0B0', '', 'chưa xếp nhóm',
     'Skill thêm vào sau mà script chưa biết thuộc bộ nào. Thêm một dòng cho commit của chúng trong group_of().'),
]
G = {g[0]: dict(slug=g[1], color=g[2], url=g[3], label=g[4], desc=g[5]) for g in GROUPS}

CAVEMAN = set('caveman ultracave megacave caveman-help caveman-commit caveman-review caveman-explore '
              'investigate-first surgical-patch safe-refactor lean-build migration verify-and-stop'.split())
MATT = set('ask-matt mp-code-review codebase-design diagnosing-bugs domain-modeling grill-with-docs implement-spec '
           'implement improve-codebase-architecture pr prototype research retro setup-matt-pocock-skills tdd to-spec '
           'to-tickets triage wayfinder wizard grill-me grilling handoff teach to-questionnaire wait-what '
           'writing-for-agents'.split())
ANTH = set('canvas-design algorithmic-art frontend-design theme-factory mcp-builder webapp-testing '
           'web-artifacts-builder doc-coauthoring'.split())


def git(*args):
    return subprocess.run(['git', '-C', R, *args], capture_output=True, text=True,
                          encoding='utf-8', check=True).stdout


def group_of(name, commit):
    """The group of a skill, from the commit that first added its SKILL.md."""
    c = commit or ''
    if c.startswith('5903c7f'):
        return 'ECC'
    if c.startswith('399f43c'):
        return 'Blender'
    if c.startswith('580be5e'):
        return 'Caveman' if name in CAVEMAN else 'Matt Pocock' if name in MATT else None
    if c.startswith('f58f8b6'):
        return 'Motion'
    if c.startswith('c986ab3'):
        return 'Remotion' if name.startswith('remotion') else 'Anthropic' if name in ANTH else None
    if c.startswith(('859dd80', 'e529b38')):
        return 'Tự viết'
    return None


# ---------- markdown cleaning: keep text, drop anything Obsidian would turn into a graph link or tag ----------
FENCE = re.compile(r'^\s*(`{3,}|~{3,})')
CODESPAN = re.compile(r'(`+)(.+?)\1')
MDLINK = re.compile(r'(!?)\[([^\]\n]*)\]\(\s*<?([^)\s>]*)>?(?:\s+["\'][^)\n]*["\'])?\s*\)')
WIKI = re.compile(r'(!?)\[\[([^\]\n]+)\]\]')
TAG = re.compile(r'(?<![\w`\\&/#])#(?=[^\s#]*[A-Za-z_])([\w/-]+)')
SCHEME = re.compile(r'^[A-Za-z][A-Za-z0-9+.-]*:')


def fix_plain(s):
    s = WIKI.sub(lambda m: '`' + m.group(2).split('|')[-1].replace('`', '') + '`', s)
    return TAG.sub(lambda m: '\\#' + m.group(1), s)


def fix_segment(s):
    out, pos = [], 0
    for m in CODESPAN.finditer(s):
        out += [fix_plain(s[pos:m.start()]), m.group(0)]
        pos = m.end()
    out.append(fix_plain(s[pos:]))
    return ''.join(out)


def convert_link(m):
    bang, text, target = m.groups()
    if not target or target.startswith('#') or SCHEME.match(target):
        return m.group(0)
    if bang:
        return f'(hình: {fix_segment(text) or target})'
    if not text or text.strip('`') == target:
        return f'`{target}`'
    return f'{fix_segment(text)} (`{target}`)'


def clean_inline(line):
    code = [(m.start(), m.end()) for m in CODESPAN.finditer(line)]
    out, pos = [], 0
    for m in MDLINK.finditer(line):
        if any(a <= m.start() < b for a, b in code):
            continue
        out += [fix_segment(line[pos:m.start()]), convert_link(m)]
        pos = m.end()
    out.append(fix_segment(line[pos:]))
    return ''.join(out)


def clean_body(body):
    out, fence = [], None
    for line in body.split('\n'):
        m = FENCE.match(line)
        if fence:
            out.append(line)
            if m and m.group(1)[0] == fence[0] and len(m.group(1)) >= len(fence) and not line.strip().strip(fence[0]):
                fence = None
            continue
        if m:
            fence = m.group(1)
            out.append(line)
            continue
        line = re.sub(r'^(#{1,5})(\s)', r'#\1\2', line)  # one level down: the note has its own title
        out.append(clean_inline(line))
    return '\n'.join(out).strip('\n')


def scan_links(text):
    """Wikilinks and local markdown links Obsidian would draw, outside code."""
    found, fence = [], None
    for line in text.split('\n'):
        m = FENCE.match(line)
        if fence:
            if m and m.group(1)[0] == fence[0] and not line.strip().strip(fence[0]):
                fence = None
            continue
        if m:
            fence = m.group(1)
            continue
        bare = CODESPAN.sub('', line)
        found += [('wiki', w.group(2).split('|')[0].split('#')[0]) for w in WIKI.finditer(bare)]
        found += [('md', l.group(3)) for l in MDLINK.finditer(bare)
                  if l.group(3) and not l.group(3).startswith('#') and not SCHEME.match(l.group(3))]
    return found


# ---------- read skills ----------
def parse(path):
    txt = open(path, encoding='utf-8', errors='replace').read().replace('\r\n', '\n').lstrip('﻿')
    meta, body = {}, txt
    m = re.match(r'^---\n(.*?)\n---[ \t]*(?:\n|$)', txt, re.S)
    if m:
        fm, body = m.group(1), txt[m.end():]
        if yaml:
            try:
                d = yaml.safe_load(fm)
                meta = d if isinstance(d, dict) else {}
            except Exception:
                meta = {}
        for key in ('name', 'description'):
            if not isinstance(meta.get(key), str) or not meta.get(key):
                mm = re.search(rf'^{key}:[ \t]*(.*(?:\n[ \t]+.*)*)', fm, re.M)
                if mm:
                    meta[key] = re.sub(r'^[>|][-+]?\s*', '', mm.group(1).strip())
    desc = re.sub(r'\s+', ' ', str(meta.get('description') or '')).strip().strip('"\'').strip()
    return str(meta.get('name') or '').strip(), desc, body


first_add, cur = {}, None
for line in git('log', '--reverse', '--diff-filter=A', '--name-only', '--format=@@%H', '--', '*/SKILL.md').splitlines():
    if line.startswith('@@'):
        cur = line[2:]
        continue
    p = line.strip().split('/')
    if len(p) == 2 and p[1] == 'SKILL.md':
        first_add.setdefault(p[0], cur)

skills, warn = [], []
for d in sorted(os.listdir(R)):
    f = os.path.join(R, d, 'SKILL.md')
    if not os.path.isfile(f):
        continue
    fm_name, desc, body = parse(f)
    g = group_of(d, first_add.get(d))
    if not g:
        warn.append(f'no group, put in Khác: {d} (commit {(first_add.get(d) or "not committed")[:7]})')
        g = 'Khác'
    if not desc:
        warn.append(f'no description: {d}')
    skills.append(dict(name=d, fm_name=fm_name, desc=desc, body=body, group=g))
N = len(skills)

# ---------- relatedness: shared rare words in name + description ----------
STOP = set('''with that this when your from into what which using used uses also only more most than then them they
their there these those will would should could about after before over under each every other such make makes made
like just does doing have having been being were here need needs work works working user users skill skills claude
code agent agents file files task tasks help helps based both must want wants asks asked request requests trigger
triggers whenever mention mentions including includes include covers cover guide guidance pattern patterns practice
practices best across within without where while onto upon able create creates creating build builds building write
writes writing ensure ensures provide provides providing support supports specific general various different multiple
single first second make sure else even ever many much very well into them via etc'''.split())


def norm(w):
    if len(w) > 5 and w.endswith('ies'):
        return w[:-3] + 'y'
    if len(w) > 4 and w.endswith('s') and not w.endswith('ss'):
        return w[:-1]
    return w


def tokens(s):
    ws = {norm(p) for p in s['name'].split('-') if len(p) >= 3 and p not in STOP}
    ws |= {norm(w) for w in re.findall(r'[a-z][a-z0-9+#]*', s['desc'].lower()) if len(w) >= 4 and w not in STOP}
    return ws


toks = [tokens(s) for s in skills]
df = collections.Counter(t for ts in toks for t in ts)
idf = {t: math.log(N / c) for t, c in df.items() if 1 < c < 0.2 * N}
vecs = [{t: idf[t] for t in ts if t in idf} for ts in toks]
norms = [math.sqrt(sum(v * v for v in vec.values())) or 1 for vec in vecs]
for i, s in enumerate(skills):
    scores = []
    for j in range(N):
        if i == j:
            continue
        shared = vecs[i].keys() & vecs[j].keys()
        if shared:
            scores.append((sum(vecs[i][t] ** 2 for t in shared) / (norms[i] * norms[j]), j))
    scores.sort(reverse=True)
    s['related'] = [skills[j]['name'] for sc, j in scores[:K] if sc >= MIN_SIM]

# ---------- write ----------
if os.path.exists(OUT):
    if not os.path.exists(MARK):
        sys.exit(f'{OUT} exists and was not made by this script; stopping.')
    shutil.rmtree(OUT)
os.makedirs(OUT)
open(MARK, 'w').close()

head = git('rev-parse', '--short', 'HEAD').strip()
today = datetime.date.today().isoformat()
by_group = collections.defaultdict(list)
for s in skills:
    by_group[s['group']].append(s)


def short(desc, n=140):
    first = re.split(r'(?<=[.!?])\s', desc, maxsplit=1)[0]
    return first if len(first) <= n else first[:n - 1].rstrip() + '…'


def write(path, text):
    with open(path, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text.rstrip('\n') + '\n')


for s in skills:
    g = G[s['group']]
    os.makedirs(os.path.join(OUT, s['group']), exist_ok=True)
    lines = ['---', 'tags:', '  - skill', f"  - nhom/{g['slug']}",
             f"nhóm: {json.dumps(s['group'], ensure_ascii=False)}",
             f"nguồn: {json.dumps(g['label'], ensure_ascii=False)}", '---', f"# {s['name']}", '']
    if s['desc']:
        lines += [f"> {clean_inline(s['desc'])}", '']
    lines.append(f"- **Nhóm:** [[Nhóm {s['group']}]]")
    if s['related']:
        lines.append('- **Gần nghĩa:** ' + ' · '.join(f'[[{r}]]' for r in s['related']))
    if s['fm_name'] and s['fm_name'] != s['name']:
        lines.append(f"- **Tên trong SKILL.md:** `{s['fm_name']}`")
    lines.append(f"- **File gốc:** [{s['name']}/SKILL.md]({REPO_URL}/{s['name']}/SKILL.md)")
    lines += ['', '## Nội dung SKILL.md', '', clean_body(s['body'])]
    write(os.path.join(OUT, s['group'], s['name'] + '.md'), '\n'.join(lines))

order = [g[0] for g in GROUPS if g[0] in by_group]
for name in order:
    g, members = G[name], sorted(by_group[name], key=lambda s: s['name'])
    src = f"[{g['label']}]({g['url']})" if g['url'] else g['label']
    lines = ['---', 'tags:', '  - nhom-skill', f"  - nhom/{g['slug']}", '---', f'# Nhóm {name}', '', g['desc'], '',
             f'- Nguồn: {src}', f'- Số skill: {len(members)}', '- Thuộc: [[Tất cả skill]]', '', '## Danh sách', '']
    lines += [f"- [[{s['name']}]]: {clean_inline(short(s['desc']))}" if s['desc'] else f"- [[{s['name']}]]"
              for s in members]
    write(os.path.join(OUT, f'Nhóm {name}.md'), '\n'.join(lines))

rows = [f"| [[Nhóm {n}]] | {len(by_group[n])} | " + (f"[{G[n]['label']}]({G[n]['url']})" if G[n]['url'] else G[n]['label']) + ' |'
        for n in sorted(order, key=lambda n: -len(by_group[n]))]
root = ['---', 'tags:', '  - nhom-skill', '---', '# Tất cả skill', '',
        f'{N} skill Claude Code của bạn, soạn từ repo Skills (commit {head}, ngày {today}). Mỗi skill là một ghi chú '
        f'gồm mô tả, nhóm, {K} skill gần nghĩa nhất và toàn bộ nội dung SKILL.md. Nội dung skill giữ nguyên tiếng Anh '
        'như bản gốc.', '', '| Nhóm | Số skill | Nguồn |', '|---|---:|---|', *rows, '',
        '## Xem dạng mạng', '',
        '- Mở Graph view bằng Ctrl+G, hoặc biểu tượng đồ thị ở thanh bên trái.',
        '- Mỗi màu là một nhóm. Nút lớn là ghi chú nhóm; đường nối giữa hai skill nghĩa là chúng gần nghĩa.',
        '- Gõ `path:Skills/Blender` vào ô lọc của Graph view để chỉ xem một nhóm.', '',
        '## Cập nhật', '',
        'Thư mục Skills được soạn tự động bằng `tools/build_obsidian_notes.py` trong repo Skills. Khi skill thay đổi, '
        'chạy lại script đó hoặc nhờ Claude. Đừng sửa tay trong thư mục này vì lần soạn sau sẽ ghi đè.']
write(os.path.join(OUT, 'Tất cả skill.md'), '\n'.join(root))

# ---------- graph colours ----------
gpath = os.path.join(VAULT, '.obsidian', 'graph.json')
graph = json.load(open(gpath, encoding='utf-8')) if os.path.exists(gpath) else {}
graph['colorGroups'] = [{'query': f"tag:#nhom/{G[n]['slug']}", 'color': {'a': 1, 'rgb': int(G[n]['color'], 16)}}
                        for n in order]
os.makedirs(os.path.dirname(gpath), exist_ok=True)
with open(gpath, 'w', encoding='utf-8', newline='\n') as fh:
    json.dump(graph, fh, indent=2, ensure_ascii=False)

# ---------- check ----------
names = {s['name'] for s in skills} | {f'Nhóm {n}' for n in order} | {'Tất cả skill'}
notes, unresolved, local_md = 0, collections.Counter(), collections.Counter()
for dirpath, _, files in os.walk(OUT):
    for fn in files:
        if not fn.endswith('.md'):
            continue
        notes += 1
        for kind, target in scan_links(open(os.path.join(dirpath, fn), encoding='utf-8').read()):
            if kind == 'wiki' and target not in names:
                unresolved[target] += 1
            elif kind == 'md':
                local_md[target] += 1

print(f'skills: {N}  notes written: {notes}  into: {OUT}')
for n in order:
    print(f'  {n}: {len(by_group[n])}')
print(f"related links: {sum(len(s['related']) for s in skills)}; skills with none: {sum(not s['related'] for s in skills)}")
print(f'unresolved wikilinks: {sum(unresolved.values())} {unresolved.most_common(5)}')
print(f'local markdown links left: {sum(local_md.values())} {local_md.most_common(5)}')
for w in warn:
    print('WARN', w)
