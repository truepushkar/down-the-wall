"""The same small server for people who have Python and no Node:  python start.py   then open http://localhost:5220"""
import functools, http.server, os, sys

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5220
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'site')


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows sometimes gives .js the wrong type, and then the browser refuses to run it. So the types are written down here
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.wasm': 'application/wasm', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.m4a': 'audio/mp4', '.woff2': 'font/woff2', '.json': 'application/json', '.glb': 'model/gltf-binary'}

    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 256
    daemon_threads = True


print(f'Down the Wall | Made by Pushkar. Open http://localhost:{PORT} in Chrome or Edge. Ctrl+C stops it.', flush=True)
try:
    Server(('127.0.0.1', PORT), functools.partial(Handler, directory=ROOT)).serve_forever()
except KeyboardInterrupt:
    pass
