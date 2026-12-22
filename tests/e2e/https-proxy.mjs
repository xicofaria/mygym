// HTTPS in front of the test server: node https-proxy.mjs <https-port> <http-port>
// WebKit drops the app's Secure cookie over plain HTTP, even on 127.0.0.1.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [port, target] = process.argv.slice(2).map(Number);
const directory = mkdtempSync(join(tmpdir(), "gym-e2e-tls-"));
const [key, cert] = [join(directory, "key.pem"), join(directory, "cert.pem")];
execFileSync("openssl", [
  "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=127.0.0.1",
  "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", key, "-out", cert,
], { stdio: "ignore" });
const tls = { key: readFileSync(key), cert: readFileSync(cert) };
rmSync(directory, { recursive: true });

https
  .createServer(tls, (request, response) => {
    const upstream = http.request(
      {
        host: "127.0.0.1",
        port: target,
        method: request.method,
        path: request.url,
        // Host is kept: the app compares it with Origin on every write.
        headers: {
          ...request.headers,
          "x-forwarded-host": request.headers.host,
          "x-forwarded-proto": "https",
        },
      },
      (answer) => {
        response.writeHead(answer.statusCode, answer.headers);
        answer.pipe(response);
      },
    );
    upstream.on("error", () => {
      if (!response.headersSent) response.writeHead(502);
      response.end();
    });
    response.on("close", () => upstream.destroy());
    request.pipe(upstream);
  })
  .listen(port, "127.0.0.1");
