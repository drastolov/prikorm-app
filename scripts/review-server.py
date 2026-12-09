"""Local-only fault testing for serving photos; never used by production."""
import argparse
import http.server
import time
from pathlib import Path
from functools import partial

parser = argparse.ArgumentParser()
parser.add_argument('--port', type=int, default=4174)
parser.add_argument('--image-delay-ms', type=int, default=0)
parser.add_argument('--fail-serving-images', action='store_true')
args = parser.parse_args()

class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_GET(self):
        if self.path.startswith('/assets/serving/'):
            if args.fail_serving_images:
                self.send_error(404, 'Simulated image failure')
                return
            time.sleep(max(0, min(args.image_delay_ms, 30000)) / 1000)
        super().do_GET()

root = str(Path(__file__).resolve().parent.parent)
http.server.ThreadingHTTPServer(('127.0.0.1', args.port), partial(Handler, directory=root)).serve_forever()
