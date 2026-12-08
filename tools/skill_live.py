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

The server listens on the loopback address only and answers only requests addressed to it by that name, with no
cross-origin access, so other websites cannot read what the sessions are doing. Standard library only.
"""
import argparse
import glob
import json
import os
import queue
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
import webbrowser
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
SHOWN = 12                # sessions sent to the page, working ones first
FILE_TOOLS = {'Read', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit'}
SKILL_DIR = re.compile(r'[\\/]skills[\\/]([^\\/]+)[\\/]', re.I)
COMMAND = re.compile(r'<command-name>/?([^<\s]+)</command-name>')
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
        if t not in ('user', 'assistant', 'system'):
            return
        ts = when(o.get('timestamp')) or now_ms()
        self.last = max(self.last, ts)
        if t == 'system':
            if not sub and o.get('subtype') == 'stop_hook_summary':  # written as a turn ends
                self.finish(ts)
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
        if sub or o.get('isMeta') or o.get('isCompactSummary') or o.get('isVisibleInTranscriptOnly'):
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
        for s in self.skills:
            if s['key'] == key:
                s['n'] += 1
                self.emit({'type': 'skill', 'sid': self.sid, 'skill': skill, 'via': via, 'again': True, 't': ts})
                return
        self.skills.append({'key': key, 'name': skill, 'via': via, 'sub': sub, 'n': 1, 't': ts})
        self.emit({'type': 'skill', 'sid': self.sid, 'skill': skill, 'via': via, 'again': False, 't': ts})

    def view(self, now):
        status = self.reg.get('status')
        busy = status == 'busy' if status else (not self.ended and now - self.last < QUIET)
        name = (self.label or self.reg.get('name') or self.title or os.path.basename(str(self.reg.get('cwd') or ''))
                or self.sid[:8])
        return {'id': self.sid, 'name': name, 'busy': busy, 'status': status or ('busy' if busy else 'idle'),
                'since': self.reg.get('statusUpdatedAt') or self.last, 'last': self.last, 'turn': self.turn,
                'tool': next(reversed(self.pending.values())) if busy and self.pending else None, 'tools': self.tools,
                'skills': [{k: s[k] for k in ('name', 'via', 'sub', 'n', 't')} for s in self.skills]}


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
                except queue.Full:  # a page that stopped reading
                    pass


def sse(event, data):
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False, separators=(',', ':'))}\n\n".encode('utf-8')


def watch(feed, hub, halt):
    reg, app, trackers, sent = Registry(feed.claude), AppList(app_dir()), {}, None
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
            events, feed.events = feed.events, []
            for ev in sorted(events, key=lambda e: e['t']):
                hub.publish('act', ev)
            views = [t.view(now) for t in trackers.values()]
            running = set(open_) | {h for h in (info.get('hostSessionId') for info in open_.values()) if isinstance(h, str)}
            for s in listed:  # what the app lists with no Claude Code running for it: idle since its last activity
                if s['app'] in running or s['cli'] in running:
                    continue
                views.append({'id': s['cli'] or s['app'], 'name': s['title'] or 'Untitled', 'busy': False,
                              'status': 'idle', 'since': s['last'], 'last': s['last'], 'turn': 0, 'tool': None,
                              'tools': 0, 'skills': []})
            views.sort(key=lambda v: (not v['busy'], -v['last']))
            views = [v for v in views if v['busy'] or v['last'] or source == 'registry'][:SHOWN]
            key = json.dumps([views, source, feed.built], sort_keys=True)
            if key != sent:
                sent = key
                hub.publish('state', {'sessions': views, 'at': now, 'source': source, 'built': feed.built})
        except Exception as e:  # one odd file must not stop the watch
            log(f'watch: {e!r}')
        halt.wait(POLL)


class Handler(BaseHTTPRequestHandler):
    server_version = 'skill-live'

    def log_message(self, *args):
        pass

    def ours(self):
        """Requests must be addressed to this server by name: a page from elsewhere cannot rebind its own name to us."""
        if (self.headers.get('Host') or '').lower() in self.server.hosts:
            return True
        self.send_error(403)
        return False

    def reply(self, code, body, ctype):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if not self.ours():
            return
        path = self.path.split('?', 1)[0]
        if path in ('/', '/index.html', '/skill-network.html'):
            try:
                with open(self.server.feed.page, 'rb') as f:
                    self.reply(200, f.read(), 'text/html; charset=utf-8')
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
        else:
            self.send_error(404)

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
    print('skill-live stopped.')
    return 0


def detach(a, page, url):
    """Start the server as a background process that outlives this one, then return."""
    exe = sys.executable
    if os.name == 'nt' and os.path.exists(os.path.join(os.path.dirname(exe), 'pythonw.exe')):
        exe = os.path.join(os.path.dirname(exe), 'pythonw.exe')  # no console window
    cmd = [exe, os.path.abspath(__file__), page, '--port', str(a.port), '--claude-dir', a.claude_dir, '--no-open']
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
    srv.hosts = {f'127.0.0.1:{a.port}', f'localhost:{a.port}'}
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
