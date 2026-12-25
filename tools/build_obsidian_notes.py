"""Write every skill in this repo into an Obsidian vault, so Graph view shows them as a network.

    python tools/build_obsidian_notes.py "<vault>" [skills-repo] [--group-colours] [--site]
    uv run --with pyyaml python tools/build_obsidian_notes.py "<vault>"

What it writes:
- <vault>/Skills/<group>/<skill>.md: description, group, the 3 closest skills, link to the source file, full SKILL.md.
- <vault>/Skills/Nhóm <group>.md: one note per source group, and <vault>/Skills/Tất cả skill.md as the index.
- <vault>/Skills/skill-network.html: the same skills as a 3D network of neurons that turns slowly and can be rotated,
  one cluster per group (the page put together from tools/skill_network/ and filled with the data), linked from the index note and opened in a
  browser. Clicking a skill there opens its card. Served by tools/skill_live.py, the page also follows
  the Claude Code sessions on this machine: skills they are using turn black, the rest stay grey. The page is in
  English; an opened skill's description shows in Vietnamese, from tools/skills_vi.json.
- The Graph view look in <vault>/.obsidian/graph.json and the CSS snippet <vault>/.obsidian/snippets/skill-graph.css
  (switched on in appearance.json): black sky, electric-blue links, blue skill nodes and white group notes.
  --group-colours gives each group its own colour instead.
- --site: skill-network.html for the web (GitHub Pages, see tools/publish_site.py): no paths on this machine,
  SKILL.md links go to the repository on GitHub, and the page says the sessions show only on the owner's machine.

<vault>/Skills is rewritten on each run, and notes of skills that are gone are removed. The script only touches
it if it made it (marker file inside).
Obsidian keeps graph settings in memory and writes them back over the file: close Graph view before running,
then run "Reload app without saving" from the command palette.
PyYAML is optional; without it the frontmatter is read with a simpler parser.
A skill whose adding commit is not known to group_of() lands in the "Khác" group: give new skill sets a rule there.
"""
import collections
import datetime
import hashlib
import json
import math
import os
import re
import subprocess
import sys
import urllib.parse

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
GROUP_COLOURS = '--group-colours' in sys.argv[1:]
SITE = '--site' in sys.argv[1:]
if not ARGS:
    sys.exit(__doc__)
VAULT = ARGS[0]
R = ARGS[1] if len(ARGS) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(VAULT, 'Skills')
PAGE = os.path.join(OUT, 'skill-network.html')
PAGE_URL = 'file:///' + urllib.parse.quote(os.path.abspath(PAGE).replace(os.sep, '/').lstrip('/'), safe='/:')
TEMPLATE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skill_network')  # the network page's sources


def assemble(src):
    """The network page from its sources: page.html, with each line `/*@include <file>*/` replaced by that file, and
    `/*@include <dir>/*/` by every file in it, in the order of their names (js/01-core.js, js/02-data.js, …).
    The script's parts share one scope, so their order is the order the page runs them in."""
    def read(rel):
        path = os.path.join(src, rel)
        if rel.endswith('/'):
            return ''.join(read(rel + n) for n in sorted(os.listdir(path)) if not n.startswith('.'))
        return open(path, encoding='utf-8').read()
    shell = os.path.join(src, 'page.html')
    if not os.path.exists(shell):
        return ''
    return re.sub(r'^/\*@include (\S+)\*/\n', lambda m: read(m.group(1)), read('page.html'), flags=re.M)


LIVE_PORT = 8742  # PORT in tools/skill_live.py, which serves the page with the sessions' activity
LIVE_URL = f'http://127.0.0.1:{LIVE_PORT}/'
LIVE_CMD = (f'uv run --no-project python "{os.path.join(os.path.dirname(os.path.abspath(__file__)), "skill_live.py")}" '
            f'"{os.path.abspath(VAULT)}" --detach --open')
MARK = os.path.join(OUT, '.generated-by-claude')
K, MIN_SIM, CAP, SAME_GROUP = 3, 0.08, 6, 1.6
REPO_URL = 'file:///' + R.replace('\\', '/').lstrip('/')

try:
    import yaml
except ImportError:
    yaml = None

GROUPS = [
    ('ECC', 'ecc', '338CED', 'https://github.com/affaan-m/ECC', 'affaan-m/ECC',
     'Bộ lớn nhất, từ Everything Claude Code 2.2.3: mẫu code cho từng ngôn ngữ và framework, kiểm thử, '
     'bảo mật, vận hành agent, nghiên cứu, nội dung và vận hành kinh doanh.'),
    ('Blender', 'blender', 'E76624', 'https://github.com/arjun988/blender-skills', 'arjun988/blender-skills, TiElixir/blender-anything',
     'Dựng 3D trong Blender qua MCP: mô hình, vật liệu, ánh sáng, máy quay, animation, phong cách hình ảnh, '
     'thể loại game và xuất file sang game engine. Kèm blender-anything để dựng lại cảnh thật từ video.'),
    ('Matt Pocock', 'matt-pocock', '00A888', 'https://github.com/mattpocock/skills', 'mattpocock/skills',
     'Quy trình làm phần mềm của Matt Pocock: hỏi kỹ yêu cầu, viết spec, chia ticket, implement, code review, '
     'mô hình miền, bàn giao và dạy học.'),
    ('Remotion', 'remotion', 'D28E05', 'https://github.com/remotion-dev/skills', 'remotion-dev/skills',
     'Làm video bằng React với Remotion: tạo dự án, phụ đề, âm thanh và hình ảnh, bản đồ, render. '
     'Công ty trên 3 người cần mua license Remotion.'),
    ('Caveman', 'caveman', 'E24D8B', 'https://github.com/JuliusBrussee/caveman', 'JuliusBrussee/caveman',
     'Trả lời cực ngắn kiểu «người tiền sử» để tiết kiệm token, kèm các skill sửa code gọn và an toàn '
     'như investigate-first, surgical-patch, safe-refactor.'),
    ('Anthropic', 'anthropic', '0AAC23', 'https://github.com/anthropics/skills', 'anthropics/skills',
     'Skill chính thức của Anthropic: thiết kế canvas, nghệ thuật thuật toán, frontend, theme, xây MCP server, '
     'test web app, web artifacts và đồng soạn tài liệu.'),
    ('Tự viết', 'tu-viet', '9887EF', '', 'tự viết cho repo này',
     'Skill viết riêng cho repo này về chi tiết giao diện: bo góc lồng nhau, tab cuộn, folder tabs, app shell, '
     'nút bo tròn. Dựa trên các bài thiết kế công khai của Ariakit.'),
    ('Motion', 'motion', 'EB6263', 'https://github.com/motiondivision/ai-kit', 'motiondivision/ai-kit',
     'Hoạt ảnh web với thư viện Motion. Cần thêm Motion MCP server trên mỗi máy.'),
    ('Archify', 'archify', 'B8834A', 'https://github.com/tt-a1i/archify', 'tt-a1i/archify',
     'Vẽ sơ đồ thành một file HTML mở được ở mọi trình duyệt: kiến trúc, quy trình, sequence, luồng dữ liệu, '
     'vòng đời, ERD, class, cây, timeline, waterfall. Kèm archify-pr để giải thích pull request. Cần Node.js 18+.'),
    ('UI UX Pro Max', 'ui-ux-pro-max', 'A0B83C', 'https://github.com/nextlevelbuilder/ui-ux-pro-max-skill',
     'nextlevelbuilder/ui-ux-pro-max-skill',
     'Dữ liệu thiết kế UI/UX tra cứu ngay trên máy: style, bảng màu theo loại sản phẩm, cặp font, hướng dẫn UX, '
     'biểu đồ và quy tắc cho từng stack, kèm script Python ghép thành cả một design system. Cần Python 3.'),
    ('Marketing', 'marketing', 'FF8AD8', 'https://github.com/coreyhaines31/marketingskills',
     'coreyhaines31/marketingskills, blader/humanizer',
     'Bán hàng B2B và marketing của Corey Haines: tìm khách, email chào hàng, tài liệu bán hàng, ưu đãi, báo giá, '
     'đối thủ, hội chợ, tâm lý người mua. Kèm humanizer để viết lại văn bản cho bớt giọng AI.'),
    ('Web Design', 'web-design', '22B8CF', 'https://github.com/greensock/gsap-skills',
     'greensock/gsap-skills, Leonxlnx/taste-skill, pbakaus/impeccable, dickwu/apple-design-skill, emilkowalski/skills',
     'Làm web đẹp và mượt: hiệu ứng GSAP chính hãng, Taste Skill cho trang công ty, luật thiết kế HIG của Apple '
     'và chuyển động kiểu Apple của Emil Kowalski. Impeccable để soát và đánh bóng giao diện.'),
    ('HyperFrames', 'hyperframes', 'F0E27A', 'https://github.com/heygen-com/hyperframes', 'heygen-com/hyperframes',
     'Dựng video từ HTML với HyperFrames của HeyGen: chép lại phong cách một video, phụ đề, nhạc và hình, slideshow, '
     'chuyển dự án Remotion sang. Cần Node.js; FFmpeg và Whisper đã cài trên máy.'),
    ('Khác', 'khac', '9C9C9C', '', 'chưa xếp nhóm',
     'Skill thêm vào sau mà script chưa biết thuộc bộ nào. Thêm một dòng cho commit của chúng trong group_of().'),
]
# Colours: a palette checked for colour-blind and normal-vision separation on the dark background, in a fixed order.
G = {g[0]: dict(slug=g[1], color=g[2], url=g[3], label=g[4], desc=g[5]) for g in GROUPS}
# The network page is in English: there the two groups with Vietnamese names get English ones (the notes keep theirs).
PAGE_NAME = {'Tự viết': ('Own', 'written for this repo'), 'Khác': ('Other', 'not sorted into a group yet')}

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
    if name == 'ui-ux-pro-max':  # by name: it gets its group before it is committed, so it is born into it on the page
        return 'UI UX Pro Max'
    if name == 'blender-anything':  # from another repo than the rest of the group, but the same subject
        return 'Blender'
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
    if c.startswith('dbad12f'):
        return 'Archify'
    if c.startswith(('6003697', '162ca83')):  # marketingskills, plus humanizer added with marketing-psychology
        return 'Marketing'
    if c.startswith(('8ff7b49', '482349f', '8e4a60e')):  # GSAP and Taste, the two Apple design skills, Impeccable and Emil's
        return 'Web Design'
    if c.startswith('b3756b3'):
        return 'HyperFrames'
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
            except Exception as e:  # read as plain lines below, and said, so the SKILL.md can be put right
                meta = {}
                warn.append(f'bad YAML front matter in {os.path.relpath(path, R)}: {str(e).splitlines()[0]}')
        for key in ('name', 'description'):
            if not isinstance(meta.get(key), str) or not meta.get(key):
                mm = re.search(rf'^{key}:[ \t]*(.*(?:\n[ \t]+.*)*)', fm, re.M)
                if mm:
                    v = re.sub(r'^[>|][-+]?\s*', '', mm.group(1).strip())
                    # a quoted value: undo its escapes as PyYAML would, so the text (and its key in skills_vi.json)
                    # is the same on a machine without PyYAML
                    if len(v) > 1 and v[0] == v[-1] == '"':
                        try:
                            v = json.loads(v, strict=False)
                        except ValueError:
                            pass
                    elif len(v) > 1 and v[0] == v[-1] == "'":
                        v = v[1:-1].replace("''", "'")
                    meta[key] = v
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
cands = []
for i in range(N):
    scores = []
    for j in range(N):
        if i == j:
            continue
        shared = vecs[i].keys() & vecs[j].keys()
        if shared:
            sim = sum(vecs[i][t] ** 2 for t in shared) / (norms[i] * norms[j])
            # Same-group neighbours count a bit more, so each group forms its own cluster in Graph view.
            scores.append((sim * (SAME_GROUP if skills[i]['group'] == skills[j]['group'] else 1), i, j))
    scores.sort(reverse=True)
    cands += [c for c in scores[:20] if c[0] >= MIN_SIM]
# Best pairs first, but no skill is picked by more than CAP others, so no node turns into a hub of its own.
rel, indeg = [[] for _ in range(N)], collections.Counter()
for sc, i, j in sorted(cands, reverse=True):
    if len(rel[i]) < K and indeg[j] < CAP:
        rel[i].append(j)
        indeg[j] += 1
for i, s in enumerate(skills):
    s['related'] = [skills[j]['name'] for j in rel[i]]

# ---------- write ----------
if os.path.exists(OUT) and not os.path.exists(MARK):
    sys.exit(f'{OUT} exists and was not made by this script; stopping.')
os.makedirs(OUT, exist_ok=True)
open(MARK, 'w').close()


def key(p):
    return os.path.normcase(os.path.abspath(p))


# Overwrite in place and remove only stale notes: Obsidian watches the folders, so Windows refuses to delete them.
old = {key(os.path.join(dp, f)) for dp, _, fs in os.walk(OUT) for f in fs if f.endswith('.md')}
written = set()

head = git('rev-parse', '--short', 'HEAD').strip()
today = datetime.date.today().isoformat()
by_group = collections.defaultdict(list)
for s in skills:
    by_group[s['group']].append(s)


def short(desc, n=140):
    first = re.split(r'(?<=[.!?])\s', desc, maxsplit=1)[0]
    return first if len(first) <= n else first[:n - 1].rstrip() + '…'


def write(path, text):
    """Written whole or not at all: skill_live.py may be serving the file as it is rewritten."""
    written.add(key(path))
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(text.rstrip('\n') + '\n')
    os.replace(tmp, path)


for s in skills:
    g = G[s['group']]
    os.makedirs(os.path.join(OUT, s['group']), exist_ok=True)
    lines = ['---', 'tags:', f"  - nhom/{g['slug']}",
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
        f'- **Mạng nơ-ron skill 3D:** [mở skill-network.html]({PAGE_URL}) (mở bằng trình duyệt). Mỗi skill là một nơ-ron, '
        'skill cùng nhóm tụ thành một cụm, đường mảnh nối các skill gần nghĩa. Mạng luôn tự quay chậm; trên touchpad vuốt hai ngón để xoay, kéo '
        'ba ngón để di chuyển, chụm hai ngón để phóng to (chuột: kéo nút giữa để xoay, cuộn để phóng to), bấm một nơ-ron để bay tới gần, đọc mô tả tiếng Việt của nó và mở lại ghi chú ở đây; bấm tên một nhóm '
        'để chỉ xem nhóm đó. Chữ trên trang là tiếng Anh, riêng mô tả skill là tiếng Việt.',
        f'- **Theo dõi các phiên Claude:** khi server `tools/skill_live.py` chạy, trang ở [{LIVE_URL}]({LIVE_URL}) cho thấy '
        'phiên nào đang làm việc: skill mà một phiên đang dùng có màu đen, skill không chạy màu xám. Mở trang từ file cũng '
        f'tự chuyển sang đó. Bật server: `{LIVE_CMD}`',
        '- Mở Graph view bằng Ctrl+G, hoặc biểu tượng đồ thị ở thanh bên trái.',
        ('- Mỗi màu là một nhóm. Nút lớn là ghi chú nhóm; đường nối giữa hai skill nghĩa là chúng gần nghĩa.' if GROUP_COLOURS else
         '- Nút trắng là ghi chú nhóm, nút xanh là skill; đường nối giữa hai skill nghĩa là chúng gần nghĩa.'),
        '- Gõ `path:Skills/Blender` vào ô lọc của Graph view để chỉ xem một nhóm.', '',
        '## Cập nhật', '',
        'Thư mục Skills được soạn tự động bằng `tools/build_obsidian_notes.py` trong repo Skills. Khi skill thay đổi, '
        'chạy lại script đó hoặc nhờ Claude. Đừng sửa tay trong thư mục này vì lần soạn sau sẽ ghi đè.']
write(os.path.join(OUT, 'Tất cả skill.md'), '\n'.join(root))
for p in old - written:  # notes of skills that are gone
    os.remove(p)
for dp, _, _ in sorted(os.walk(OUT), key=lambda w: -len(w[0])):
    if dp != OUT and not os.listdir(dp):
        try:
            os.rmdir(dp)
        except OSError:
            pass  # Obsidian may hold the folder open; an empty folder does no harm

# ---------- network page: the template filled with skills, groups and the related pairs (with how alike they are) ----------
gi = {n: k for k, n in enumerate(order)}
pairs = {}
for i in range(N):
    for j in rel[i]:
        a, b = min(i, j), max(i, j)
        if (a, b) not in pairs:
            shared = vecs[a].keys() & vecs[b].keys()
            sim = sum(vecs[a][t] ** 2 for t in shared) / (norms[a] * norms[b])
            pairs[a, b] = [a, b, round(100 * sim), ', '.join(sorted(shared, key=lambda t: (-idf[t], t))[:3])]
# Vietnamese descriptions, kept in tools/skills_vi.json as {skill: {"en": key of the English it was made from, "vi": text}}.
# One made from an older English description is left out until it is redone, and the page shows the English.
VI_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'skills_vi.json')
en_key = lambda text: hashlib.sha1(text.encode('utf-8')).hexdigest()[:12]
try:
    with open(VI_FILE, encoding='utf-8') as f:
        VI = json.load(f)
except FileNotFoundError:
    VI = {}
except ValueError as e:  # a typo there would drop every Vietnamese description without a word
    sys.exit(f'tools/skills_vi.json is not valid JSON ({e}); fix it and run again.')
except OSError as e:
    warn.append(f'could not read {VI_FILE}: {e}')
    VI = {}
vi = {s['name']: VI[s['name']]['vi'] for s in skills if isinstance(VI.get(s['name']), dict)
      and VI[s['name']].get('en') == en_key(s['desc']) and VI[s['name']].get('vi')}
def web_repo():
    """The repository's files on GitHub, e.g. https://github.com/owner/name/blob/main, for the page on the web."""
    slug = os.environ.get('GITHUB_REPOSITORY')  # set where GitHub Actions builds it
    if not slug:
        m = re.search(r'github\.com[:/](.+?)(?:\.git)?$', git('remote', 'get-url', 'origin').strip())
        slug = m and m.group(1)
    if not slug:
        sys.exit('--site: no GitHub repository found (no origin remote on github.com)')
    branch = os.environ.get('GITHUB_REF_NAME') or git('rev-parse', '--abbrev-ref', 'HEAD').strip()
    return f'https://github.com/{slug}/blob/{branch}'


net = {'repo': web_repo() if SITE else REPO_URL,
       'live': {'port': LIVE_PORT} if SITE else {'port': LIVE_PORT, 'cmd': LIVE_CMD}, 'site': SITE,
       'groups': [{'name': n, 'label': PAGE_NAME[n][0] if n in PAGE_NAME else n, 'color': '#' + G[n]['color'].lower(),
                   'source': PAGE_NAME[n][1] if n in PAGE_NAME else G[n]['label']} for n in order],
       'nodes': [[s['name'], gi[s['group']], s['desc'], vi.get(s['name'], '')] for s in skills],
       'links': sorted(pairs.values())}
SLOT = '/*__SKILL_DATA__*/null'
page = assemble(TEMPLATE)
# a stamp of this build: a page that tools/skill_live.py serves reloads itself when the stamp changes
net['built'] = hashlib.sha1((page + json.dumps(net, ensure_ascii=False, sort_keys=True)).encode('utf-8')).hexdigest()[:12]
untranslated = [s['name'] for s in skills if s['name'] not in vi]
print(f'Vietnamese descriptions: {len(vi)}/{N}' + (f" (none yet for {', '.join(untranslated[:8])}"
      f"{', …' if len(untranslated) > 8 else ''}: add them to tools/skills_vi.json)" if untranslated else ''))
if SLOT in page:
    write(PAGE, page.replace(SLOT, json.dumps(net, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')))
else:
    warn.append(f'no data slot in {TEMPLATE}: network page not written')

# ---------- graph look: display and forces, node colours, a CSS snippet for background and lines ----------
LOOK = {'showTags': False, 'showAttachments': False, 'hideUnresolved': True, 'showArrow': False,
        'textFadeMultiplier': 0, 'nodeSizeMultiplier': 1.15, 'lineSizeMultiplier': 0.6,
        'centerStrength': 0.25, 'repelStrength': 16, 'linkStrength': 0.7, 'linkDistance': 110}
CSS = '''/* skill-graph: "optical backbone" look for Graph view (black sky, faint stars, electric-blue links),
   written by tools/build_obsidian_notes.py */
.workspace-leaf-content[data-type="graph"] .view-content {
  background-color: #04060a;
  background-image:
    radial-gradient(circle at 18% 27%, rgba(255, 255, 255, .75) 0 1px, transparent 1.6px),
    radial-gradient(circle at 63% 71%, rgba(190, 215, 255, .6) 0 1px, transparent 1.6px),
    radial-gradient(circle at 81% 19%, rgba(255, 255, 255, .5) 0 .8px, transparent 1.4px),
    radial-gradient(circle at 37% 88%, rgba(255, 255, 255, .45) 0 .8px, transparent 1.4px),
    radial-gradient(ellipse at 50% 48%, rgba(37, 110, 255, .16) 0%, rgba(37, 110, 255, .05) 35%, transparent 65%);
  background-size: 260px 260px, 340px 340px, 190px 190px, 430px 430px, 100% 100%;
}
.graph-view.color-fill { color: #5aa9ff; }
.graph-view.color-fill-focused { color: #ffffff; }
.graph-view.color-fill-tag { color: #6d8fc9; }
.graph-view.color-fill-attachment { color: #6d8fc9; }
.graph-view.color-fill-unresolved { color: #2a3a5c; opacity: .6; }
.graph-view.color-fill-highlight { color: #ffffff; }
.graph-view.color-circle { color: #9fd3ff; }
.graph-view.color-line { color: #2a7cff; opacity: .5; }
.graph-view.color-line-highlight { color: #8fd0ff; opacity: 1; }
.graph-view.color-arrow { color: #2a7cff; }
.graph-view.color-text { color: #b9c7dd; }
'''
OBS = os.path.join(VAULT, '.obsidian')
os.makedirs(os.path.join(OBS, 'snippets'), exist_ok=True)


def update_json(path, change):
    """Change an Obsidian settings file in place; one that is not JSON is left as it is, and said."""
    try:
        with open(path, encoding='utf-8') as fh:
            data = json.load(fh)
    except FileNotFoundError:
        data = {}
    except ValueError:
        warn.append(f'{path} is not valid JSON: left as it is')
        return
    if not isinstance(data, dict):
        data = {}
    change(data)
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(data, fh, indent=2, ensure_ascii=False)
    os.replace(tmp, path)


# Group notes are white. Skills are electric blue like the links, unless --group-colours gives each group its colour.
HUB = [{'query': 'tag:#nhom-skill', 'color': {'a': 1, 'rgb': 0xFFFFFF}}]
PER_GROUP = [{'query': f"tag:#nhom/{G[n]['slug']}", 'color': {'a': 1, 'rgb': int(G[n]['color'], 16)}} for n in order]
update_json(os.path.join(OBS, 'graph.json'), lambda d: d.update(LOOK, colorGroups=HUB + (PER_GROUP if GROUP_COLOURS else [])))
write(os.path.join(OBS, 'snippets', 'skill-graph.css'), CSS)
update_json(os.path.join(OBS, 'appearance.json'), lambda d: d.update(
    enabledCssSnippets=sorted(set(d.get('enabledCssSnippets', [])) | {'skill-graph'})))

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
print(f'network page: {PAGE} ({len(pairs)} links)' if SLOT in page else 'network page: not written')
for n in order:
    print(f'  {n}: {len(by_group[n])}')
print(f"related links: {sum(len(s['related']) for s in skills)}; skills with none: {sum(not s['related'] for s in skills)}; "
      f"most picked: {max(indeg.values(), default=0)} times (cap {CAP})")
print(f'unresolved wikilinks: {sum(unresolved.values())} {unresolved.most_common(5)}')
print(f'local markdown links left: {sum(local_md.values())} {local_md.most_common(5)}')
for w in warn:
    print('WARN', w)
