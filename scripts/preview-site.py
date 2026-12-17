"""Local-only preview of the public build; mirrors Vercel clean URLs.

Pass --review to serve only the private editorial preview on loopback.
"""
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, unquote
import argparse

parser = argparse.ArgumentParser()
parser.add_argument('--port', type=int, default=4191)
parser.add_argument('--review', action='store_true')
args = parser.parse_args()
root = Path(__file__).resolve().parent.parent / ('editorial/review' if args.review else 'dist')

class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *pos, **kwargs):
        super().__init__(*pos, directory=str(root), **kwargs)

    def do_GET(self):
        url = urlsplit(self.path)
        target = (root / unquote(url.path).lstrip('/')).resolve()
        if root.resolve() not in target.parents and target != root.resolve():
            return self.send_error(404)
        if (not target.exists() or target.is_dir()) and target.with_suffix('.html').is_file():
            self.path = url.path.rstrip('/') + '.html'
        return super().do_GET()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

print(f'Preview: http://127.0.0.1:{args.port}', flush=True)
HTTPServer(('127.0.0.1', args.port), Preview).serve_forever()
