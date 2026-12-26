from http.server import BaseHTTPRequestHandler, HTTPServer
import json
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/actuator/health':
            self.reply({"status":"UP"})
        elif self.path == '/api/claim-manager/claims':
            self.reply([{"claim_id":"test-claim"}])
        else:
            self.send_error(404)
    def do_POST(self):
        if self.path != '/api/claim-manager/get_claim_status':
            self.send_error(404)
            return
        body = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.reply({"claim_id":body["claim_id"],"claim_status":"pending"})
    def reply(self, body):
        self.send_response(200)
        self.send_header('Content-Type','application/json')
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())
HTTPServer(('127.0.0.1',8080), Handler).serve_forever()
