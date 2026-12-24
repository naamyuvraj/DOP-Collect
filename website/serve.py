import http.server
import socketserver
import os
import sys

PORT = 4242
DIRECTORY = os.path.join(os.path.dirname(os.path.abspath(__file__)))

class NoCacheHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def translate_path(self, path):
        # Mirror Vercel "cleanUrls": /privacy -> privacy.html, /about/ -> about.html
        fs_path = super().translate_path(path)
        if not os.path.exists(fs_path) or os.path.isdir(fs_path) and not os.path.exists(os.path.join(fs_path, 'index.html')):
            candidate = fs_path.rstrip(os.sep) + '.html'
            if os.path.isfile(candidate):
                return candidate
        return fs_path

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0')
        self.send_header('Pragma', 'no-cache')
        self.send_header('Expires', '0')
        super().end_headers()

def run():
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("", PORT), NoCacheHTTPRequestHandler) as httpd:
        print(f"Serving HTTP on port {PORT} with zero-cache headers from {DIRECTORY}...")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__ == '__main__':
    run()
