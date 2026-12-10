"""
A tiny OpenAI-compatible stub used ONLY by the end-to-end tests and CI, so the assistant's
full HTTP path can be tested without a real API key or network access.

It answers by quoting the real NPV from the CONTEXT it receives, plus one deliberately
invented figure, so the tests can check that the app flags unverified numbers.
Run: python e2e/fake_llm.py 8099   then start the API with
     AI_PROVIDER=openai AI_BASE_URL=http://127.0.0.1:8099 AI_API_KEY=test AI_MODEL=stub
"""
import json
import re
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer


class Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        prompt = body["messages"][-1]["content"]
        m = re.search(r'"npv": (-?[\d.]+)', prompt)
        npv = f"${float(m.group(1)):,.0f}" if m else "not available"
        reply = (f"Stub assistant answer. The saved NPV is {npv}. "
                 "An invented projection of $9,999,999 should be flagged as unverified.")
        out = json.dumps({"choices": [{"message": {"role": "assistant", "content": reply}}]}).encode()
        self.send_response(200)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(out)))
        self.end_headers()
        self.wfile.write(out)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8099), Handler).serve_forever()
