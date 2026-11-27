import os, sys, threading, time
from pathlib import Path
from collections import deque
from urllib.parse import urlsplit
from http.server import ThreadingHTTPServer
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'backend'))
from server import LifeQuestHandler
# Public AI is opt-in. Global request budget limits abuse; not user authentication.
lock = threading.Lock()
recent = deque()
def enabled():
    return os.getenv('ENABLE_PUBLIC_AI') == '1' and bool(os.getenv('GEMINI_API_KEY', '').strip())
class Handler(LifeQuestHandler):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/api/gemini':
            return self.send_json(200 if enabled() else 503, {'ok': enabled()})
        if path == '/api/health':
            return self.send_json(200, {'ok': True, 'version': 'V113', 'gemini_configured': enabled()})
        return super().do_GET()
    def do_POST(self):
        if urlsplit(self.path).path != '/api/gemini':
            return self.send_json(404, {'error': 'Not found'})
        if not enabled():
            return self.send_json(503, {'error': 'Public AI disabled'})
        with lock:
            now = time.monotonic()
            while recent and now - recent[0] >= 60:
                recent.popleft()
            allowed = len(recent) < 10
            if allowed: recent.append(now)
        if not allowed:
            return self.send_json(429, {'error': 'Server request limit reached'})
        return super().do_POST()
if __name__ == '__main__':
    with ThreadingHTTPServer(('0.0.0.0', int(os.getenv('PORT', '10000'))), Handler) as server:
        server.serve_forever()