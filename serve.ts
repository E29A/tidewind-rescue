// Tidewind Rescue — serve.ts
// Serves game/ on http://localhost:8080 for play-testing and screenshots.
// Static files only, no network fetches, standard library only.
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "game");
const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

const server = createServer((req, res) => {
  const url = decodeURIComponent(req.url?.split("?")[0] || "/");
  const path = url === "/" ? "/index.html" : url;
  const file = join(root, path);
  if (!file.startsWith(root) || !existsSync(file)) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  res.writeHead(200, { "content-type": types[extname(file)] || "application/octet-stream" });
  res.end(readFileSync(file));
});

const port = parseInt(process.env.PORT || "8080", 10);
server.listen(port, () => console.log(`Tidewind Rescue serving game/ at http://localhost:${port}`));
