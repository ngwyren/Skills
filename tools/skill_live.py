#!/usr/bin/env python3
"""Live feed for skill-network.html: which Claude Code sessions on this machine are working, and which skills they use.

    uv run --no-project python tools/skill_live.py "<path to vault>"             # serves http://127.0.0.1:8742/
    uv run --no-project python tools/skill_live.py "<path to vault>" --detach    # the same, in the background
    uv run --no-project python tools/skill_live.py --stop

The page that build_obsidian_notes.py writes shows every skill as a grey neuron. Opened from this server, it also
follows the sessions: a skill that a working session is using turns black, and a panel lists the sessions with what
each one is doing. Everything comes from files Claude Code keeps on this machine, and is only read:

- <claude dir>/sessions/<pid>.json: one per running session, with the session's id and name and whether it is busy.
- <Claude app data>/claude-code-sessions/<account>/<org>/local_*.json: the desktop app's own list of its sessions,
  for their titles and for the ones it lists with no Claude Code running for them right now (shown as idle).
- <claude dir>/projects/<project>/<session id>.jsonl: the session's transcript, and <session id>/subagents/*.jsonl
  for its subagents. A skill is in use from the moment the session calls it (the Skill tool, /name, or reading or
  editing a file in the skill's folder) until the session's turn ends.
- <Claude app data>/Local Storage/leveldb: the desktop app's web storage, for the few notes it keeps on cloud
  sessions (see CloudList). What the feed works out from them is kept in CLOUD_STATE, its only file besides LOG.
- <Claude app data>/Cache/Cache_Data: the desktop app's web cache, which keeps the stream of events of each cloud
  session the app has open, so its steps and skills show as a local session's do (see CloudStreams).

The server listens on the loopback address only and answers only requests addressed to it by that name, with no
cross-origin access, so other websites cannot read what the sessions are doing. Standard library only.
"""
import argparse
import glob
import gzip
import json
import os
import queue
import re
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import urllib.request
import webbrowser
import zlib
from collections import OrderedDict
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8742
TAIL = 16 << 20           # how much of a transcript is read when a session is first seen
POLL = .3                 # seconds between looks at the files
SUB_EVERY = 2000          # ms between looks for new subagent transcripts
APP_EVERY = 2000          # ms between looks at the desktop app's list of sessions
RECENT = 6 * 3600 * 1000  # with no session list: transcripts written in the last 6 hours stand for open sessions
QUIET = 90 * 1000         # with no session list: a session that wrote nothing for this long is not working
CLOUD_TAIL = 60 * 1000       # the app notes a cloud session's last message of a turn just after the turn's end
CLOUD_TURN = 30 * 60 * 1000  # a cloud session not heard from for this long is taken to be done, though no end was seen
CLOUD_STATE = os.path.join(tempfile.gettempdir(), 'skill-live-cloud.json')  # what the feed knows of cloud turns
CLOUD_LIVE = 90 * 1000       # a cloud session's event stream the app wrote to this lately is open: its steps show
CLOUD_QUIET = 5 * 60 * 1000  # a streamed turn with nothing from it for this long is taken to be over
SHOWN = 12                # sessions sent to the page
FILE_TOOLS = {'Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit'}
SKILL_DIR = re.compile(r'[\\/]skills[\\/]([^\\/]+)[\\/]', re.I)
COMMAND = re.compile(r'<command-name>/?([^<\s]+)</command-name>')
# the same three ways of taking up a skill, found in the raw lines of a transcript that is too long to read line by line
H_CALL = re.compile(rb'"name":"Skill","input":\{"(?:skill|command)":"([^"\\]+)"')
H_CMD = re.compile(rb'<command-name>/?([^<\s]+)</command-name>')
H_FILE = re.compile(rb'"(?:file_path|notebook_path)":"([^"]+)"')
H_COMPACT = re.compile(rb'"subtype":"compact_boundary"')  # the context was summed up: what it had taken up is gone...
H_KEPT = re.compile(rb'"attachment":\{"type":"invoked_skills"')  # ...but for the skills Claude Code loads again after it
LOG = os.path.join(tempfile.gettempdir(), 'skill-live.log')
DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # never send loopback calls through a proxy


def now_ms():
    return int(time.time() * 1000)


def when(ts):
    """An ISO time from a transcript, in ms since 1970; 0 if there is none."""
    try:
        return int(datetime.fromisoformat(str(ts).replace('Z', '+00:00')).timestamp() * 1000)
    except ValueError:
        return 0


def log(msg):
    print(time.strftime('%H:%M:%S'), msg, flush=True)


if os.name == 'nt':
    import ctypes
    from ctypes import wintypes

    _K = ctypes.WinDLL('kernel32', use_last_error=True)
    _K.OpenProcess.restype = wintypes.HANDLE
    _K.OpenProcess.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.DWORD)
    _K.GetExitCodeProcess.argtypes = (wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD))
    _K.GetProcessTimes.argtypes = (wintypes.HANDLE,) + (ctypes.POINTER(wintypes.FILETIME),) * 4
    _K.CloseHandle.argtypes = (wintypes.HANDLE,)

    def alive(pid, started=None):
        """The process still runs, and is the one that wrote the entry (Windows hands out old process ids again)."""
        h = _K.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return ctypes.get_last_error() == 5  # access denied: it runs, as someone else
        try:
            code = wintypes.DWORD()
            if not _K.GetExitCodeProcess(h, ctypes.byref(code)) or code.value != 259:  # STILL_ACTIVE
                return False
            t = [wintypes.FILETIME() for _ in range(4)]
            if started and _K.GetProcessTimes(h, *map(ctypes.byref, t)):
                try:
                    return (t[0].dwHighDateTime << 32 | t[0].dwLowDateTime) == int(started)
                except ValueError:
                    pass
            return True
        finally:
            _K.CloseHandle(h)
else:
    def alive(pid, started=None):
        try:
            os.kill(pid, 0)  # signal 0 only asks whether the process exists
        except ProcessLookupError:
            return False
        except PermissionError:
            return True
        except OSError:
            return False
        return True


def tool_name(name):
    return name.rsplit('__', 1)[-1] if name.startswith('mcp__') else name  # mcp__server__tool: the tool is enough


def detail(name, inp):
    """A few words on what a tool call does, for the session panel."""
    if not isinstance(inp, dict):
        return ''
    if name in FILE_TOOLS:
        s = re.split(r'[\\/]', str(inp.get('file_path') or inp.get('notebook_path') or ''))[-1]
    elif name in ('Grep', 'Glob'):
        s = inp.get('pattern')
    elif name == 'Skill':
        s = inp.get('skill')
    elif name == 'WebFetch':
        s = inp.get('url')
    elif name == 'WebSearch':
        s = inp.get('query')
    else:
        s = inp.get('description') or inp.get('command') or inp.get('action') or inp.get('title')
    s = ' '.join(str(s or '').split())
    return s if len(s) <= 80 else s[:79] + '…'


class Feed:
    """Where to look, the skill names on the page, and the activity not yet sent."""

    def __init__(self, claude, page):
        self.claude, self.page = claude, page
        self.projects = os.path.join(claude, 'projects')
        self.names, self.page_key, self.events, self.built = set(), None, [], None

    def load_names(self):
        """The skills on the page, so that a file read in some other 'skills' folder does not count as one."""
        try:
            st = os.stat(self.page)
            if (st.st_mtime_ns, st.st_size) == self.page_key:
                return
            self.page_key = (st.st_mtime_ns, st.st_size)
            with open(self.page, encoding='utf-8') as f:
                text = f.read()
            data = json.JSONDecoder().raw_decode(text, text.index('const DATA = ') + 13)[0]
            self.names = {n[0].lower() for n in data['nodes']}
            self.built = data.get('built') if isinstance(data.get('built'), str) else None  # pages reload when it changes
        except (OSError, ValueError, KeyError, TypeError, IndexError, AttributeError):
            self.names, self.built = set(), None


def kept(o):
    """The skills Claude Code loads into a session's context again after summing the context up (an invoked_skills
    attachment), by name."""
    a = o.get('attachment') if isinstance(o, dict) else None
    if not isinstance(a, dict) or a.get('type') != 'invoked_skills' or not isinstance(a.get('skills'), list):
        return []
    return [s['name'] for s in a['skills'] if isinstance(s, dict) and isinstance(s.get('name'), str)]


class Tracker:
    """One open session, followed through its transcript."""

    def __init__(self, sid, feed):
        self.sid, self.feed, self.reg = sid, feed, {}
        self.label = ''  # its title in the desktop app, when the app lists it
        self.born = now_ms()
        self.path, self.main, self.subs = None, None, {}
        self.retry = self.sub_next = 0
        self.title, self.turn, self.ended, self.last = '', 0, True, 0
        self.skills, self.pending, self.tools = [], OrderedDict(), 0
        # skills taken up since the session began or its context was last summed up: until then they stay in its context
        self.loaded, self.history, self.cut, self.lock = OrderedDict(), None, False, threading.Lock()

    def scan(self, path, end):
        """The skills taken up in the part of a long transcript that is not read line by line (runs in a thread): those
        since the context was last summed up in that part, and the ones Claude Code loaded again after it."""
        found = OrderedDict()

        def add(name, via):
            key = name.lower()
            if key in found:
                found[key]['n'] += 1
            else:
                found[key] = {'name': name, 'via': via, 'n': 1, 't': 0}
        try:
            with open(path, 'rb') as f:
                pos, carry = 0, b''
                while pos < end:
                    chunk = f.read(min(8 << 20, end - pos))
                    if not chunk:
                        break
                    pos += len(chunk)
                    data = carry + chunk
                    cut = len(data) if pos >= end else data.rfind(b'\n') + 1
                    part, carry = data[:cut], data[cut:]
                    hits = [(m.start(), None, 'cut') for m in H_COMPACT.finditer(part)]
                    hits += [(m.start(), m.group(1).decode('utf-8', 'replace'), 'Skill') for m in H_CALL.finditer(part)]
                    for m in H_CMD.finditer(part):
                        name = m.group(1).decode('utf-8', 'replace')
                        if name.lower() in self.feed.names:
                            hits.append((m.start(), name, '/'))
                    for m in H_FILE.finditer(part):
                        d = SKILL_DIR.search(m.group(1).decode('utf-8', 'replace').replace('\\\\', '\\'))
                        if d and d.group(1).lower() in self.feed.names:
                            hits.append((m.start(), d.group(1), 'file'))
                    for m in H_KEPT.finditer(part):
                        s, e = part.rfind(b'\n', 0, m.start()) + 1, part.find(b'\n', m.end())
                        try:
                            o = json.loads(part[s:e if e >= 0 else len(part)])
                        except ValueError:
                            continue
                        hits += [(m.start(), name, 'Skill') for name in kept(o)]
                    for _, name, via in sorted(hits, key=lambda h: h[0]):
                        if via == 'cut':
                            found.clear()
                        else:
                            add(name, via)
        except OSError:
            return
        with self.lock:
            if not self.cut:  # the part read line by line was summed up since: none of this is in the context now
                self.history = found

    def active(self):
        """Every skill the session has taken up, the earlier part of a long transcript included, oldest first."""
        out = OrderedDict((k, dict(v)) for k, v in (self.history or {}).items())
        for k, v in self.loaded.items():
            if k in out:
                out[k].update(n=out[k]['n'] + v['n'], t=v['t'], via=v['via'])
            else:
                out[k] = dict(v)
        return [out[k] for k in out]

    def emit(self, ev):
        if ev['t'] >= self.born - 2000:  # what happened before the watch began is state, not news
            self.feed.events.append(ev)

    def poll(self, now):
        if not self.path:
            if now < self.retry:
                return
            self.retry = now + 2000
            hits = glob.glob(os.path.join(glob.escape(self.feed.projects), '*', glob.escape(self.sid) + '.jsonl'))
            if not hits:
                return
            self.path = max(hits, key=os.path.getmtime)
            size = os.path.getsize(self.path)
            self.main = [max(0, size - TAIL), b'', size > TAIL]  # offset, unfinished line, skip the first (cut) line
            if size > TAIL:
                threading.Thread(target=self.scan, args=(self.path, size - TAIL), daemon=True).start()
        self.pull(self.path, self.main)
        if now >= self.sub_next:  # subagents write transcripts of their own
            first, self.sub_next = not self.sub_next, now + SUB_EVERY
            base = os.path.join(os.path.dirname(self.path), self.sid, 'subagents')
            for p in glob.glob(os.path.join(glob.escape(base), '*.jsonl')):
                if p not in self.subs:
                    try:
                        size = os.path.getsize(p)
                    except OSError:
                        continue
                    self.subs[p] = [max(0, size - TAIL), b'', size > TAIL] if first else [0, b'', False]
        for p, st in self.subs.items():
            self.pull(p, st, sub=True)

    def pull(self, path, st, sub=False):
        try:
            size = os.path.getsize(path)
            if size < st[0]:  # the file was started over
                st[:] = [0, b'', False]
            if size == st[0]:
                return
            with open(path, 'rb') as f:
                f.seek(st[0])
                data = f.read(size - st[0])
        except OSError:
            return
        st[0] += len(data)
        lines = (st[1] + data).split(b'\n')
        st[1] = lines.pop()  # a line still being written
        if st[2]:
            lines, st[2] = lines[1:], False
        for ln in lines:
            if ln.strip():
                try:
                    o = json.loads(ln)
                except ValueError:
                    continue
                if isinstance(o, dict):
                    self.line(o, sub)

    def line(self, o, sub):
        t = o.get('type')
        if t == 'custom-title' and not sub:
            self.title = o.get('customTitle') or self.title
            return
        if t == 'attachment' and not sub:  # after the context was summed up, Claude Code loads some skills again
            for name in kept(o):
                self.keep(name, when(o.get('timestamp')) or now_ms())
            return
        if t not in ('user', 'assistant', 'system'):
            return
        ts = when(o.get('timestamp')) or now_ms()
        self.last = max(self.last, ts)
        if t == 'system':
            if sub:
                return
            if o.get('subtype') == 'stop_hook_summary':  # written as a turn ends
                self.finish(ts)
            elif o.get('subtype') == 'compact_boundary':  # the context was summed up: what it had taken up is gone
                with self.lock:
                    self.loaded.clear()
                    self.history, self.cut = None, True
            return
        m = o.get('message')
        c = m.get('content') if isinstance(m, dict) else None
        if t == 'assistant':
            for b in c if isinstance(c, list) else ():
                if isinstance(b, dict) and b.get('type') == 'tool_use':
                    self.call(b, ts, sub)
            return
        if isinstance(c, list) and any(isinstance(b, dict) and b.get('type') == 'tool_result' for b in c):
            for b in c:
                if isinstance(b, dict) and not sub:
                    self.pending.pop(b.get('tool_use_id'), None)
            return
        if (sub or o.get('isMeta') or o.get('isSynthetic') or o.get('isCompactSummary')
                or o.get('isVisibleInTranscriptOnly')):
            return
        if isinstance(c, list):
            c = ' '.join(b.get('text', '') for b in c if isinstance(b, dict) and b.get('type') == 'text')
        text = c if isinstance(c, str) else ''
        if text.startswith('[Request interrupted'):
            self.finish(ts)
        elif not text.startswith('<local-command-'):
            self.begin(ts)  # a prompt: a new turn
            cmd = COMMAND.search(text)
            if cmd and cmd.group(1).lower() in self.feed.names:
                self.use(cmd.group(1), ts, '/', False)

    def begin(self, ts):
        self.turn, self.ended, self.skills, self.tools = ts, False, [], 0
        self.pending.clear()
        self.emit({'type': 'turn', 'sid': self.sid, 'on': True, 't': ts})

    def finish(self, ts):
        self.ended = True
        self.pending.clear()
        self.emit({'type': 'turn', 'sid': self.sid, 'on': False, 't': ts})

    def call(self, b, ts, sub):
        name, inp = str(b.get('name') or '?'), b.get('input')
        inp = inp if isinstance(inp, dict) else {}
        if sub and ts < self.turn:
            return
        self.tools += 1
        what = detail(name, inp)
        if not sub:
            self.pending[b.get('id')] = {'name': tool_name(name), 'detail': what, 't': ts}
        skill = via = None
        if name == 'Skill':
            skill, via = inp.get('skill') or inp.get('command'), 'Skill'
        elif name in FILE_TOOLS:
            m = SKILL_DIR.search(str(inp.get('file_path') or inp.get('notebook_path') or ''))
            if m and m.group(1).lower() in self.feed.names:
                skill, via = m.group(1), 'file'
        if skill:
            self.use(str(skill), ts, via, sub)
        self.emit({'type': 'tool', 'sid': self.sid, 'name': tool_name(name), 'detail': what, 'skill': skill,
                   'sub': sub, 't': ts})

    def use(self, skill, ts, via, sub):
        key = skill.lower()
        if not sub:  # a subagent's skills end with the subagent; the session's own stay in its context
            hit = self.loaded.get(key)
            if hit:
                hit.update(n=hit['n'] + 1, t=ts, via=via)
            else:
                self.loaded[key] = {'name': skill, 'via': via, 'n': 1, 't': ts}
        for s in self.skills:
            if s['key'] == key:
                s['n'] += 1
                self.emit({'type': 'skill', 'sid': self.sid, 'skill': skill, 'via': via, 'again': True, 't': ts})
                return
        self.skills.append({'key': key, 'name': skill, 'via': via, 'sub': sub, 'n': 1, 't': ts})
        self.emit({'type': 'skill', 'sid': self.sid, 'skill': skill, 'via': via, 'again': False, 't': ts})

    def keep(self, name, ts):
        """A skill Claude Code loaded again after summing the context up: still in the context, though not used anew."""
        key = name.lower()
        if key not in self.loaded:
            self.loaded[key] = {'name': name, 'via': 'Skill', 'n': 1, 't': ts}

    def view(self, now):
        status = self.reg.get('status')
        busy = status == 'busy' if status else (not self.ended and now - self.last < QUIET)
        name = (self.label or self.reg.get('name') or self.title or os.path.basename(str(self.reg.get('cwd') or ''))
                or self.sid[:8])
        return {'id': self.sid, 'name': name, 'busy': busy, 'status': status or ('busy' if busy else 'idle'),
                'since': self.reg.get('statusUpdatedAt') or self.last, 'last': self.last, 'turn': self.turn,
                'tool': next(reversed(self.pending.values())) if busy and self.pending else None, 'tools': self.tools,
                'skills': [{k: s[k] for k in ('name', 'via', 'sub', 'n', 't')} for s in self.skills],
                'loaded': self.active()}


class Registry:
    """Claude Code's own list of running sessions: <claude dir>/sessions/<pid>.json."""

    def __init__(self, claude):
        self.dir, self.cache, self.scan = os.path.join(claude, 'sessions'), {}, (0, {})

    def read(self):
        """Running sessions by id; None when this Claude Code keeps no such list."""
        try:
            entries = [e for e in os.scandir(self.dir) if e.name.endswith('.json')]
        except OSError:
            return None
        out = {}
        for e in entries:
            try:
                st = e.stat()
                key, old = (st.st_mtime_ns, st.st_size), self.cache.get(e.path)
                if not old or old[0] != key:
                    with open(e.path, encoding='utf-8') as f:
                        self.cache[e.path] = (key, json.load(f))
            except (OSError, ValueError):  # being written: keep what it said before
                if e.path not in self.cache:
                    continue
            j = self.cache[e.path][1]
            sid, pid = j.get('sessionId'), j.get('pid')
            if not sid or not isinstance(pid, int):
                continue
            dom = str(j.get('pidDomain') or '')  # e.g. win32:<host>; a session from another system is not ours to check
            if dom and dom.startswith('win32') != (os.name == 'nt'):
                continue
            if not alive(pid, j.get('procStart') if dom.startswith('win32') else None):
                continue
            if sid not in out or (j.get('updatedAt') or 0) > (out[sid].get('updatedAt') or 0):
                out[sid] = j
        names = {e.path for e in entries}
        for p in [p for p in self.cache if p not in names]:
            del self.cache[p]
        return out

    def recent(self, projects, now):
        """With no session list: transcripts written lately stand for the open sessions."""
        if now - self.scan[0] > 3000:
            found = {}
            for p in glob.glob(os.path.join(glob.escape(projects), '*', '*.jsonl')):
                try:
                    t = os.path.getmtime(p) * 1000
                except OSError:
                    continue
                if now - t < RECENT:
                    found[os.path.splitext(os.path.basename(p))[0]] = {}
            self.scan = (now, found)
        return self.scan[1]


def app_dir():
    """Where the Claude desktop app keeps its data on this system; None when it is not installed."""
    if os.name == 'nt':
        base = os.environ.get('APPDATA') or os.path.expanduser('~/AppData/Roaming')
    elif sys.platform == 'darwin':
        base = os.path.expanduser('~/Library/Application Support')
    else:
        base = os.environ.get('XDG_CONFIG_HOME') or os.path.expanduser('~/.config')
    path = os.path.join(base, 'Claude')
    return path if os.path.isdir(path) else None


class AppList:
    """The desktop app's own list of its Claude Code sessions, the ones with no process right now as well."""

    def __init__(self, base):
        self.base, self.cache, self.scan = base, {}, (-APP_EVERY, [])

    @staticmethod
    def pick(j):
        """What the feed needs of one session file: app id, Claude Code id, title, archived, last activity (ms)."""
        j = j if isinstance(j, dict) else {}

        def text(k):
            return j[k] if isinstance(j.get(k), str) else None
        last = j.get('lastActivityAt')
        return {'app': text('sessionId'), 'cli': text('cliSessionId'), 'title': text('title') or '',
                'archived': bool(j.get('isArchived')),
                'last': int(last) if isinstance(last, (int, float)) and not isinstance(last, bool) else 0}

    def read(self, now):
        """The sessions it lists that are not archived."""
        if not self.base or now - self.scan[0] < APP_EVERY:
            return self.scan[1]
        out, seen = [], set()
        for p in glob.glob(os.path.join(glob.escape(self.base), 'claude-code-sessions', '*', '*', 'local_*.json')):
            seen.add(p)
            try:
                st = os.stat(p)
                key, old = (st.st_mtime_ns, st.st_size), self.cache.get(p)
                if not old or old[0] != key:
                    with open(p, encoding='utf-8') as f:
                        self.cache[p] = (key, self.pick(json.load(f)))
            except (OSError, ValueError):  # being written: keep what it said before
                if p not in self.cache:
                    continue
            s = self.cache[p][1]
            if s['app'] and not s['archived']:
                out.append(s)
        for p in [p for p in self.cache if p not in seen]:
            del self.cache[p]
        self.scan = (now, out)
        return out


def varint(b, i):
    r = s = 0
    while True:
        c = b[i]
        i += 1
        r |= (c & 0x7f) << s
        s += 7
        if c < 0x80:
            return r, i


def unsnappy(b):
    """Snappy, the compression LevelDB uses for its table blocks."""
    n, i = varint(b, 0)
    out = bytearray()
    while i < len(b):
        t = b[i]
        i += 1
        if t & 3 == 0:  # literal
            ln = t >> 2
            if ln >= 60:
                ln, i = int.from_bytes(b[i:i + ln - 59], 'little'), i + ln - 59
            out += b[i:i + ln + 1]
            i += ln + 1
            continue
        if t & 3 == 1:
            ln, off, i = ((t >> 2) & 7) + 4, ((t >> 5) << 8) | b[i], i + 1
        elif t & 3 == 2:
            ln, off, i = (t >> 2) + 1, int.from_bytes(b[i:i + 2], 'little'), i + 2
        else:
            ln, off, i = (t >> 2) + 1, int.from_bytes(b[i:i + 4], 'little'), i + 4
        if not 0 < off <= len(out):
            raise ValueError('bad snappy data')
        start = len(out) - off
        if off >= ln:
            out += out[start:start + ln]
        else:
            for j in range(ln):
                out.append(out[start + j])
    if len(out) != n:
        raise ValueError('bad snappy length')
    return bytes(out)


def ldb_log(data):
    """(key, sequence, value or None) for every write in a LevelDB log file."""
    recs, buf = [], b''
    for blk in range(0, len(data), 32768):
        b, i = data[blk:blk + 32768], 0
        while i + 7 <= len(b):
            ln, typ = int.from_bytes(b[i + 4:i + 6], 'little'), b[i + 6]
            if typ == 0 and ln == 0:
                break
            frag, i = b[i + 7:i + 7 + ln], i + 7 + ln
            if typ == 1:
                recs.append(frag)
            elif typ == 2:
                buf = frag
            elif typ == 3:
                buf += frag
            elif typ == 4:
                recs.append(buf + frag)
    for rec in recs:
        try:
            seq, n, i = int.from_bytes(rec[:8], 'little'), int.from_bytes(rec[8:12], 'little'), 12
            for k in range(n):
                tag = rec[i]
                kl, i = varint(rec, i + 1)
                key, i = rec[i:i + kl], i + kl
                val = None
                if tag == 1:
                    vl, i = varint(rec, i)
                    val, i = rec[i:i + vl], i + vl
                yield key, seq + k, val
        except (IndexError, ValueError):  # the last write may still be on its way to the disk
            continue


def ldb_table(data):
    """(key, sequence, value or None) for every entry in a LevelDB table file."""
    if len(data) < 48 or data[-8:] != b'\x57\xfb\x80\x8b\x24\x75\x47\xdb':
        return

    def block(off, size):
        raw = data[off:off + size]
        return unsnappy(raw) if data[off + size] == 1 else raw

    def entries(b):
        end, i, key = len(b) - 4 - 4 * int.from_bytes(b[-4:], 'little'), 0, b''
        while i < end:
            shared, i = varint(b, i)
            own, i = varint(b, i)
            vl, i = varint(b, i)
            key, i = key[:shared] + b[i:i + own], i + own
            yield key, b[i:i + vl]
            i += vl
    _, i = varint(data, len(data) - 48)
    _, i = varint(data, i)
    io, i = varint(data, i)
    isz, i = varint(data, i)
    for _, h in entries(block(io, isz)):
        bo, j = varint(h, 0)
        bs, j = varint(h, j)
        for k, v in entries(block(bo, bs)):
            trail = int.from_bytes(k[-8:], 'little')
            yield k[:-8], trail >> 8, (v if trail & 0xff == 1 else None)


class CloudList:
    """Cloud sessions, which keep nothing on this machine but a few notes in the desktop app's web storage (a LevelDB
    folder). Once the app has a cloud session open it keeps hearing from it, and notes the time of the newest message
    about once a minute; when a turn ends it keeps the turn's result, or marks the session unread. So a cloud session
    counts as working from a message the app got from it until its turn is seen to end, or until nothing has come from
    it for CLOUD_TURN. The titles come from the list of sessions the app went to."""
    PREFIX = b'_https://claude.ai\x00\x01'
    HEARD, UNREAD, RESULT, NAV = (b'epitaxy:code-session-durability:v1', b'epitaxy-unread-v1',
                                  b'epitaxy-session-result:', b'cmdk-navigation-history:')
    KEYS = (HEARD, UNREAD, RESULT, NAV)

    def __init__(self, base):
        self.dir = os.path.join(base, 'Local Storage', 'leveldb') if base else None
        self.cache, self.titles, self.scan = {}, {}, (-APP_EVERY, [])
        self.turns, self.saved = {}, None  # session id -> where its turn stands, kept in CLOUD_STATE across restarts
        try:
            with open(CLOUD_STATE, encoding='utf-8') as f:
                j = json.load(f)
            self.turns = {k: t for k, t in j.items() if self.valid(t)} if isinstance(j, dict) else {}
        except (OSError, ValueError):
            pass
        self.restored = set(self.turns)  # turns as the feed last saw them, before this start: still to be checked

    @staticmethod
    def valid(t):
        return (isinstance(t, dict) and all(type(t.get(f)) is int for f in ('heard', 'result', 'end', 'since'))
                and all(type(t.get(f)) is bool for f in ('unread', 'busy')))

    @staticmethod
    def text(v):
        return v[1:].decode('utf-16-le' if v[:1] == b'\x00' else 'latin-1')

    def read(self, now):
        """[{'id', 'title', 'since', 'last'}]: the cloud sessions working now, as far as the app's notes tell."""
        if not self.dir or now - self.scan[0] < APP_EVERY:
            return self.scan[1]
        rows, seen = [], set()
        for p in glob.glob(os.path.join(glob.escape(self.dir), '*.ldb')) + glob.glob(os.path.join(glob.escape(self.dir), '*.log')):
            seen.add(p)
            try:
                st = os.stat(p)
                key, old = (st.st_mtime_ns, st.st_size), self.cache.get(p)
                if not old or old[0] != key:
                    with open(p, 'rb') as f:
                        data = f.read()
                    found = ldb_log(data) if p.endswith('.log') else ldb_table(data)
                    self.cache[p] = (key, [r for r in found if r[0].startswith(self.PREFIX)
                                           and r[0][len(self.PREFIX):].startswith(self.KEYS)])
            except (OSError, ValueError, IndexError):  # being written or compacted: keep what it said before
                if p not in self.cache:
                    continue
            rows += self.cache[p][1]
        for p in [p for p in self.cache if p not in seen]:
            del self.cache[p]
        rows.sort(key=lambda r: r[1])  # in the order they were written, so the newest of each key comes last
        heard, notes, results, unread = {}, [], {}, set()
        for k, seq, v in rows:
            name = k[len(self.PREFIX):]
            if name.startswith(self.RESULT):  # only when it was written matters
                results[name[len(self.RESULT):].decode('latin-1')] = seq
                continue
            try:
                j = json.loads(self.text(v)) if v is not None else None
            except (ValueError, UnicodeDecodeError):
                continue
            if name == self.HEARD:
                if isinstance(j, dict):
                    heard = j
                    notes.append((seq, j))
            elif name == self.UNREAD:
                st = j.get('state') if isinstance(j, dict) else None
                ids = st.get('unreadIds') if isinstance(st, dict) else None
                unread = {i for i in ids if isinstance(i, str)} if isinstance(ids, list) else set()
            elif isinstance(j, list):
                for e in j:
                    sid = str(e.get('key') or '').split(':', 1)[-1] if isinstance(e, dict) else ''
                    if sid.startswith('session_') and isinstance(e.get('title'), str):
                        self.titles[sid] = e['title']
        out, known = [], set()
        for sid, e in heard.items():
            at = e.get('at') if isinstance(e, dict) else None
            if not sid.startswith('session_') or not isinstance(at, (int, float)) or isinstance(at, bool):
                continue
            known.add(sid)
            t = self.follow(sid, int(at), results.get(sid, 0), sid in unread, notes, now)
            if t['busy']:
                out.append({'id': sid, 'title': self.titles.get(sid, ''), 'since': t['since'], 'last': t['heard']})
        for sid in [s for s in self.turns if s not in known]:
            del self.turns[sid]
            self.restored.discard(sid)
        self.save()
        self.scan = (now, out)
        return out

    def follow(self, sid, heard, result, unread, notes, now):
        """Where one cloud session's turn stands, from the time of the newest message the app noted (heard), when the
        turn's result was last written (result, a write number) and whether the app marks it unread."""
        t = self.turns.get(sid)
        if t is not None and sid in self.restored:
            self.restored.discard(sid)
            # it moved on while the feed was not running: a result written meanwhile is no turn ending now, so the
            # notes have to tell again, as for a session the feed never saw
            if result != t['result'] or heard != t['heard'] or unread != t['unread']:
                t = None
        if t is None:  # nothing remembered: the order of the app's own notes has to tell
            def at(j):
                e = j.get(sid)
                a = e.get('at') if isinstance(e, dict) else None
                return int(a) if isinstance(a, (int, float)) and not isinstance(a, bool) else None
            later = [at(j) for s, j in notes if s > result]  # what it noted after the result was last written
            # the last message of a turn is noted just after the turn's result, so a message only counts as new when it
            # was first noted later than that
            busy = len(later) > 1 and later[0] != heard and not unread and now - heard < CLOUD_TURN
            since = next((a for a in later if a is not None and a != later[0]), heard) if busy else heard
            t = self.turns[sid] = {'heard': heard, 'result': result, 'unread': unread,
                                   'end': 0 if busy else heard, 'since': since, 'busy': busy}
            return t
        if result != t['result'] or (unread and not t['unread']):  # a result came in, or it finished unseen
            t['end'], t['busy'] = now, False
        if heard != t['heard'] and heard > t['end'] + CLOUD_TAIL:  # a message after the turn that ended: working
            if not t['busy']:
                t['since'] = heard
            t['busy'] = True
        if t['busy'] and now - heard > CLOUD_TURN:
            t['busy'] = False
        t.update(heard=heard, result=result, unread=unread)
        return t

    def save(self):
        state = json.dumps(self.turns, sort_keys=True)
        if state == self.saved:
            return
        try:
            with open(CLOUD_STATE + '.tmp', 'w', encoding='utf-8') as f:
                f.write(state)
            os.replace(CLOUD_STATE + '.tmp', CLOUD_STATE)
            self.saved = state
        except OSError:
            pass


class CloudStreams:
    """Cloud sessions' own steps, from the desktop app's HTTP cache. While the app has a cloud session open it hears
    from it over a stream of events (GET https://claude.ai/v1/code/sessions/cse_<id>/events/stream), and Chromium
    keeps that stream in its cache as it comes in: a simple cache entry, Cache/Cache_Data/<hash>_0, with a header, the
    address, then the gzipped body, and zeros after what has come so far. Each event carries one of the session's
    messages as its transcript would have it, so a Tracker follows it as it follows a session on this machine. Only
    what came since the app opened the stream is there."""
    KEY = re.compile(rb'https://claude\.ai/v1/code/sessions/cse_([0-9A-Za-z]+)/events/stream')

    def __init__(self, base, feed):
        self.dir = os.path.join(base, 'Cache', 'Cache_Data') if base else None
        self.feed, self.keys, self.files, self.trackers, self.seen, self.next = feed, {}, {}, {}, {}, 0

    def poll(self, now):
        if not self.dir:
            return
        if now >= self.next:
            self.next = now + APP_EVERY
            self.find(now)
        for path in list(self.files):
            self.pull(path, now)

    def live(self, sid, now):
        """Whether the app hears from this session now: its stream was written to lately (it sends a keep-alive when
        there is nothing else)."""
        return any(f['sid'] == sid and now - f['at'] < CLOUD_LIVE for f in self.files.values())

    def find(self, now):
        try:
            entries = [e for e in os.scandir(self.dir) if e.name.endswith('_0')]
        except OSError:
            return
        for e in entries:
            if e.path in self.files:
                continue
            if self.keys.get(e.path, '') is None:  # the name comes from the address, so it is never a stream
                continue
            try:
                if now - e.stat().st_mtime * 1000 > CLOUD_TURN:  # nothing came lately: no stream open there
                    continue
                with open(e.path, 'rb') as f:
                    head = f.read(4096)
            except OSError:
                continue
            klen = int.from_bytes(head[12:16], 'little') if len(head) >= 24 else 1 << 20
            if head[:8] != b'\x30\x5c\x72\xa7\x1b\x6d\xfb\xfc' or len(head) < 24 + klen:  # not written yet, or not an entry
                continue
            m = self.KEY.search(head[24:24 + klen])
            self.keys[e.path] = m and 'session_' + m.group(1).decode()
            if m:
                self.files[e.path] = {'sid': self.keys[e.path], 'pos': None, 'at': 0, 'stop': None}
        names = {e.path for e in entries}
        for p in [p for p in self.keys if p not in names]:
            del self.keys[p]
            self.files.pop(p, None)
        # a session whose stream is gone and that has said nothing for a long while is forgotten; if its stream comes
        # back, it starts afresh, with what came before taken as state
        alive = {f['sid'] for f in self.files.values()}
        for sid in [s for s, tr in self.trackers.items() if s not in alive and now - tr.last > CLOUD_TURN]:
            del self.trackers[sid]
            self.seen.pop(sid, None)

    def pull(self, path, now):
        f = self.files[path]
        try:
            st = os.stat(path)
        except OSError:
            return
        f['at'] = st.st_mtime * 1000
        if f['stop'] == (st.st_size, st.st_mtime_ns):  # it ended, or could not be read: nothing new until it changes
            return
        if f['pos'] is not None and (f['stop'] or st.st_size < f['pos']):  # a new stream under the same address
            f['pos'] = None
        f['stop'] = None
        try:
            with open(path, 'rb') as h:
                if f['pos'] is None:
                    head = h.read(24)
                    if len(head) < 24:
                        return
                    f.update(pos=24 + int.from_bytes(head[12:16], 'little'), z=zlib.decompressobj(16 + zlib.MAX_WBITS),
                             buf=b'')
                if st.st_size <= f['pos']:
                    return
                h.seek(f['pos'])
                data = h.read(st.st_size - f['pos']).rstrip(b'\x00')  # the zeros: what has not come yet
        except OSError:
            return
        if not data:
            return
        try:
            text = f['z'].decompress(data)
        except zlib.error:  # not a stream as it was taken to be
            f['stop'] = (st.st_size, st.st_mtime_ns)
            return
        f['pos'] += len(data)
        if f['z'].eof:  # the stream ended; what follows is the cache's own record of it
            f['stop'] = (st.st_size, st.st_mtime_ns)
        sid = f['sid']
        tr = self.trackers.get(sid)
        if tr is None:
            tr = self.trackers[sid] = Tracker(sid, self.feed)  # born now: what came before is state, not news
        seen = self.seen.setdefault(sid, OrderedDict())
        parts = (f['buf'] + text).split(b'\n\n')
        f['buf'] = parts.pop()  # an event still coming
        for ev in parts:
            data = b'\n'.join(ln[5:].lstrip(b' ') for ln in ev.split(b'\n') if ln.startswith(b'data:'))
            if data:
                try:
                    self.event(tr, json.loads(data), seen)
                except ValueError:
                    continue

    @staticmethod
    def event(tr, j, seen):
        p = j.get('payload') if isinstance(j, dict) else None
        if not isinstance(p, dict):
            return
        uid = p.get('uuid')
        if uid:  # the same message heard twice (a stream started over) counts once
            if uid in seen:
                return
            seen[uid] = 1
            if len(seen) > 4096:
                seen.popitem(last=False)
        t = p.get('type')
        ts = when(p.get('timestamp') or j.get('created_at') or j.get('timestamp')) or now_ms()
        if t in ('user', 'assistant', 'system'):
            if t == 'assistant' and tr.ended and not p.get('parent_tool_use_id'):
                tr.begin(ts)  # it is at work on a turn whose start was not heard
            if not p.get('timestamp'):
                p['timestamp'] = j.get('created_at') or j.get('timestamp')
            tr.line(p, bool(p.get('parent_tool_use_id')))
        elif t == 'result':  # the turn ended
            if not tr.ended:
                tr.finish(ts)
        else:  # its words and long tools as they go: still at work
            tr.last = max(tr.last, ts)


class Hub:
    """Fans the feed out to every open page."""

    def __init__(self):
        self.lock, self.clients, self.state = threading.Lock(), [], {'sessions': [], 'at': 0, 'source': None, 'built': None}

    def join(self):
        q = queue.Queue(maxsize=1000)
        with self.lock:
            self.clients.append(q)
            q.put(sse('state', self.state))
        return q

    def leave(self, q):
        with self.lock:
            if q in self.clients:
                self.clients.remove(q)

    def publish(self, event, data):
        msg = sse(event, data)
        with self.lock:
            if event == 'state':
                self.state = data
            for q in self.clients:
                try:
                    q.put_nowait(msg)
                except queue.Full:  # a page that fell behind: what it missed is stale, so it skips to the state now
                    while True:
                        try:
                            q.get_nowait()
                        except queue.Empty:
                            break
                    q.put_nowait(sse('state', self.state))


def sse(event, data):
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False, separators=(',', ':'))}\n\n".encode('utf-8')


def watch(feed, hub, halt):
    reg, app, cloud, trackers, sent = Registry(feed.claude), AppList(app_dir()), CloudList(app_dir()), {}, None
    last_err = None  # the last failure logged: one that comes back every pass is logged once
    streams = CloudStreams(app_dir(), feed)
    while not halt.is_set():
        try:
            feed.load_names()
            now = now_ms()
            open_ = reg.read()
            source = 'registry' if open_ is not None else 'transcripts'
            if open_ is None:
                open_ = reg.recent(feed.projects, now)
            listed = app.read(now)
            by_app, by_cli = {s['app']: s for s in listed}, {s['cli']: s for s in listed if s['cli']}
            for sid, info in open_.items():
                tr = trackers.get(sid)
                if tr is None:
                    tr = trackers[sid] = Tracker(sid, feed)
                tr.reg = info
                host = info.get('hostSessionId')
                s = (by_app.get(host) if isinstance(host, str) else None) or by_cli.get(sid)
                tr.label = s['title'] if s else ''
                tr.poll(now)
            for sid in [s for s in trackers if s not in open_]:
                del trackers[sid]
            streams.poll(now)
            events, feed.events = feed.events, []
            for ev in sorted(events, key=lambda e: e['t']):
                hub.publish('act', ev)
            views = [v for v in (t.view(now) for t in trackers.values()) if v['busy']]  # only what is running
            # a cloud session shows while it works: as its stream tells while the app hears from it, else as the app's
            # notes tell
            noted = {c['id']: c for c in cloud.read(now)}
            for sid in set(noted) | set(streams.trackers):
                c, tr = noted.get(sid), streams.trackers.get(sid)
                live = tr is not None and streams.live(sid, now)
                # a long silent step (a slow tool call) still counts while the app's notes say the turn goes on
                busy = (not tr.ended and (now - tr.last < CLOUD_QUIET or c is not None)) if live else c is not None
                if not busy:
                    continue
                v = tr.view(now) if live else {}  # its steps are no longer followed: show none of what they took up
                views.append({'id': sid, 'name': cloud.titles.get(sid) or 'Cloud session', 'busy': True, 'cloud': True,
                              'status': 'cloud', 'steps': live, 'since': tr.turn if live and tr.turn else c['since'],
                              'last': max(tr.last if tr else 0, c['last'] if c else 0), 'turn': tr.turn if tr else 0,
                              'tool': next(reversed(tr.pending.values())) if live and tr.pending else None,
                              'tools': v.get('tools', 0), 'skills': v.get('skills', []), 'loaded': v.get('loaded', [])})
            views.sort(key=lambda v: v['name'].lower())  # a steady order: rows do not jump as turns come and go
            views = views[:SHOWN]
            key = json.dumps([views, source, feed.built], sort_keys=True)
            if key != sent:
                sent = key
                hub.publish('state', {'sessions': views, 'at': now, 'source': source, 'built': feed.built})
            last_err = None
        except Exception:  # one odd file must not stop the watch
            tb = traceback.format_exc()
            if tb != last_err:
                last_err = tb
                log('watch failed:\n' + tb.rstrip())
        halt.wait(POLL)


REPO = os.path.realpath(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # each skill is a folder here
SKILL_PATH = re.compile(r'/skill/([A-Za-z0-9_-][A-Za-z0-9._-]*)/SKILL\.md')  # one folder name: no slash, no way up


class Handler(BaseHTTPRequestHandler):
    server_version = 'skill-live'

    def log_message(self, *args):
        pass

    def ours(self, read=False):
        """Requests must be addressed to this server by name: a page from elsewhere cannot rebind its own name to us.
        With --public, reading (the page and the feed) is open to any name, for a tunnel's public address; anything
        that changes something (stopping the server) still has to come by this machine's own name."""
        if (self.headers.get('Host') or '').lower() in self.server.hosts or (read and self.server.public):
            return True
        self.send_error(403)
        return False

    def end_headers(self):
        """The skill network on GitHub Pages may read the page's feed and state from here, so it goes live when opened on
        this machine. Only that one site, only reading: stopping needs a header no page elsewhere is let send."""
        origin = self.headers.get('Origin')
        if self.command in ('GET', 'OPTIONS') and origin and origin in self.server.origins:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Access-Control-Allow-Private-Network', 'true')  # a public page asking this machine
            self.send_header('Vary', 'Origin')
        super().end_headers()

    def do_OPTIONS(self):  # the browser asks first before a public page reaches this machine
        if not self.ours():
            return
        self.send_response(204)
        self.send_header('Content-Length', '0')
        self.end_headers()

    def reply(self, code, body, ctype, packed=None):
        """packed: the body gzipped, sent instead where the browser takes it (a page through a tunnel loads in a
        quarter of the time)."""
        if packed is not None and 'gzip' in (self.headers.get('Accept-Encoding') or ''):
            body = packed
        else:
            packed = None
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Vary', 'Accept-Encoding')
        if packed is not None:
            self.send_header('Content-Encoding', 'gzip')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.ours(read=True):
            return
        path = self.path.split('?', 1)[0]
        if path in ('/', '/index.html', '/skill-network.html'):
            try:
                raw, packed = self.page()
                self.reply(200, raw, 'text/html; charset=utf-8', packed)
            except OSError:
                self.reply(503, 'skill-network.html is missing: run tools/build_obsidian_notes.py first.'.encode(),
                           'text/plain; charset=utf-8')
        elif path == '/live':
            self.stream()
        elif path == '/state':
            self.reply(200, json.dumps(self.server.hub.state, ensure_ascii=False).encode('utf-8'),
                       'application/json; charset=utf-8')
        elif path == '/health':
            self.reply(200, json.dumps({'app': 'skill-live', 'pid': os.getpid()}).encode(), 'application/json')
        elif SKILL_PATH.fullmatch(path):
            self.skill(SKILL_PATH.fullmatch(path)[1])
        else:
            self.send_error(404)

    def skill(self, name):
        """A skill's SKILL.md as plain text: the page may not open files on the disk itself."""
        path = os.path.realpath(os.path.join(REPO, name, 'SKILL.md'))
        try:
            if os.path.normcase(path) != os.path.normcase(os.path.join(REPO, name, 'SKILL.md')):
                raise OSError('a link that leads elsewhere')
            with open(path, 'rb') as f:
                self.reply(200, f.read(), 'text/plain; charset=utf-8')
        except OSError:
            self.send_error(404)

    def page(self):
        """The page and its gzipped copy, packed again only when the file changes."""
        path = self.server.feed.page
        st = os.stat(path)
        key = (st.st_mtime_ns, st.st_size)
        with self.server.pack_lock:
            if self.server.packed[0] != key:
                with open(path, 'rb') as f:
                    raw = f.read()
                self.server.packed = (key, raw, gzip.compress(raw, 6))
            return self.server.packed[1], self.server.packed[2]

    def do_POST(self):
        if not self.ours():
            return
        # a custom header: a page elsewhere cannot send it without asking first, and this server never says yes
        if self.path == '/stop' and self.headers.get('X-Skill-Live') == 'stop':
            self.reply(200, b'stopping', 'text/plain')
            threading.Thread(target=self.server.shutdown, daemon=True).start()
        else:
            self.send_error(404)

    def stream(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/event-stream; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        q = self.server.hub.join()
        try:
            self.wfile.write(b'retry: 2000\n\n')
            while True:
                try:
                    msg = q.get(timeout=15)
                except queue.Empty:
                    msg = sse('ping', {})  # the page hears it, so it can tell a live feed from one that went quiet
                self.wfile.write(msg)
        except OSError:  # the page went away
            pass
        finally:
            self.server.hub.leave(q)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != 'nt'  # on Windows the flag would let a second server take the same port


def find_page(arg):
    p = os.path.abspath(os.path.expanduser(arg))
    for c in (p, os.path.join(p, 'skill-network.html'), os.path.join(p, 'Skills', 'skill-network.html')):
        if os.path.isfile(c):
            return c
    return None


def running(port):
    try:
        with DIRECT.open(f'http://127.0.0.1:{port}/health', timeout=1.5) as r:
            return json.load(r).get('app') == 'skill-live'
    except (OSError, ValueError):
        return False


def stop(port):
    if not running(port):
        print(f'skill-live is not running on port {port}.')
        return 0
    req = urllib.request.Request(f'http://127.0.0.1:{port}/stop', data=b'', method='POST',
                                 headers={'X-Skill-Live': 'stop'})
    try:
        DIRECT.open(req, timeout=3).read()
    except OSError as e:
        print(f'could not stop it: {e}')
        return 1
    for _ in range(50):  # wait until it has let go of the port, so a start right after does not find it still there
        if not running(port):
            print('skill-live stopped.')
            return 0
        time.sleep(.1)
    print('skill-live was asked to stop but still answers.')
    return 1


def detach(a, page, url):
    """Start the server as a background process that outlives this one, then return."""
    exe = sys.executable
    if os.name == 'nt' and os.path.exists(os.path.join(os.path.dirname(exe), 'pythonw.exe')):
        exe = os.path.join(os.path.dirname(exe), 'pythonw.exe')  # no console window
    cmd = [exe, os.path.abspath(__file__), page, '--port', str(a.port), '--claude-dir', a.claude_dir, '--no-open']
    if a.public:
        cmd.append('--public')
    out = open(LOG, 'ab')
    kw = dict(stdin=subprocess.DEVNULL, stdout=out, stderr=out, close_fds=True, cwd=tempfile.gettempdir())
    if os.name == 'nt':
        flags = 0x00000008 | 0x00000200  # DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP
        try:  # also leave the job of whatever started us, so it can close without taking the server along
            subprocess.Popen(cmd, creationflags=flags | 0x01000000, **kw)  # CREATE_BREAKAWAY_FROM_JOB
        except OSError:
            subprocess.Popen(cmd, creationflags=flags, **kw)
    else:
        subprocess.Popen(cmd, start_new_session=True, **kw)
    for _ in range(50):
        if running(a.port):
            print(f'skill-live is running in the background: {url}')
            return 0
        time.sleep(.1)
    print(f'skill-live did not start; see {LOG}')
    return 1


def site_origins():
    """Where the skill network is published (GitHub Pages of this repository's owner, see tools/publish_site.py)."""
    try:
        url = subprocess.run(['git', '-C', os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'remote',
                              'get-url', 'origin'], capture_output=True, text=True, timeout=5).stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return set()
    m = re.search(r'github\.com[:/]([^/]+)/', url)
    return {f'https://{m.group(1).lower()}.github.io'} if m else set()


def main():
    for s in (sys.stdout, sys.stderr):
        if s and hasattr(s, 'reconfigure'):
            s.reconfigure(errors='replace')
    ap = argparse.ArgumentParser(description='Serve skill-network.html with a live view of the Claude Code sessions.')
    ap.add_argument('page', nargs='?', help='the Obsidian vault, its Skills folder, or skill-network.html')
    ap.add_argument('--port', type=int, default=PORT, help=f'port on 127.0.0.1 (default {PORT})')
    ap.add_argument('--claude-dir', default=os.environ.get('CLAUDE_CONFIG_DIR') or os.path.join(os.path.expanduser('~'), '.claude'),
                    help='Claude Code config folder (default ~/.claude)')
    ap.add_argument('--detach', action='store_true', help='run in the background and return at once')
    ap.add_argument('--open', action='store_true', help='open the page in the browser (default unless --detach)')
    ap.add_argument('--no-open', action='store_true', help='do not open the page in the browser')
    ap.add_argument('--stop', action='store_true', help='stop the server running on the port')
    ap.add_argument('--public', action='store_true',
                    help='let a tunnel (e.g. ssh -R 80:localhost:PORT nokey@localhost.run) show the page under a public '
                         'address: anyone with it sees the network and the sessions; stopping still needs this machine')
    a = ap.parse_args()
    if a.stop:
        return stop(a.port)
    url = f'http://127.0.0.1:{a.port}/'
    show = a.open or not (a.no_open or a.detach)
    if running(a.port):
        print(f'skill-live is already running: {url}')
        if show:
            webbrowser.open(url)
        return 0
    page = find_page(a.page) if a.page else None
    if not page:
        print('Give the Obsidian vault (or skill-network.html) that tools/build_obsidian_notes.py wrote, e.g.\n'
              '  uv run --no-project python tools/skill_live.py "<path to vault>"')
        return 2
    if a.detach:
        code = detach(a, page, url)
        if code == 0 and show:
            webbrowser.open(url)
        return code
    try:
        srv = Server(('127.0.0.1', a.port), Handler)
    except OSError as e:
        print(f'port {a.port} is taken ({e}); try --port')
        return 1
    srv.hosts, srv.public = {f'127.0.0.1:{a.port}', f'localhost:{a.port}'}, a.public
    srv.origins = site_origins()
    srv.packed, srv.pack_lock = (None, b'', b''), threading.Lock()  # the page, and the page gzipped, by its file's stamp
    srv.feed, srv.hub = Feed(a.claude_dir, page), Hub()
    halt = threading.Event()
    threading.Thread(target=watch, args=(srv.feed, srv.hub, halt), daemon=True).start()
    log(f'skill-live: {url} (page {page}, sessions from {a.claude_dir})')
    if show:
        webbrowser.open(url)
    try:
        srv.serve_forever(poll_interval=.5)
    except KeyboardInterrupt:
        pass
    halt.set()
    srv.server_close()
    log('skill-live stopped')
    return 0


if __name__ == '__main__':
    sys.exit(main())
