// FILE: website/src/build/server.ts
import http from "node:http";
import fs from "node:fs";
import { extname } from "node:path";

import { basePath, root } from "./config.ts";
import { check } from "./check.ts";
import { execFileSync } from "node:child_process";

export async function serve(port = 0, base = basePath()) {
  const allowed = new Set(check(root, base).files.map((f) => f.path));
  const server = http.createServer((req, res) => {
    const pathname = (req.url ?? "/").split("?")[0]!;
    const file = pathname.slice(base.length) + (pathname.endsWith("/") ? "index.html" : "");
    const ok = pathname.startsWith(base) && allowed.has(file);
    const target = ok ? file : "404.html";
    const types: Record<string, string> = {
      ".css": "text/css",
      ".js": "text/javascript",
      ".html": "text/html",
      ".svg": "image/svg+xml",
      ".csv": "text/csv",
      ".json": "application/json",
      ".xml": "application/xml",
    };
    const audio = target.endsWith(".mp3");
    res.writeHead(ok ? 200 : 404, {
      "Content-Length": fs.statSync(root + "/" + target).size,
      "Content-Type": audio ? "audio/mpeg" : (types[extname(target)] || "text/plain") + "; charset=utf-8",
      "Cache-Control": audio ? "public, max-age=31536000, immutable" : "no-store",
    });
    fs.createReadStream(root + "/" + target)
      .on("error", () => res.destroy())
      .pipe(res);
  });
  await new Promise<void>((resolve, reject) =>
    server.once("error", reject).listen(port, "127.0.0.1", resolve),
  );
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Missing preview port");
  return {
    url: "http://127.0.0.1:" + address.port + base,
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  };
}
if (import.meta.main) {
  const dev = process.argv.includes("--dev"),
    port = Number(process.env.PORT ?? 4173);
  let instance: Awaited<ReturnType<typeof serve>> | undefined;
  async function start() {
    if (dev) execFileSync(process.execPath, ["website/src/build/build.ts"], { stdio: "inherit" });
    await instance?.close();
    instance = await serve(port);
    console.log("Review JSONY at", instance.url);
  }
  try {
    await start();
  } catch (e) {
    if (!(e instanceof Error) || !("code" in e) || e.code !== "EADDRINUSE") throw e;
    console.error("Port " + port + " is occupied. Try PORT=" + (port + 1));
    process.exit(1);
  }
  if (dev) {
    let timer: NodeJS.Timeout | undefined,
      busy = false;
    for (const dir of [
      "website/src",
      "docs",
      "packages/core/docs",
      ...["README.md", "CONTRIBUTING.md", "SECURITY.md", "LICENSE", "CHANGELOG.md", "llms.txt"],
    ]) {
      fs.watch(dir, { recursive: fs.statSync(dir).isDirectory() }, function queue() {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          if (busy) return queue();
          busy = true;
          try {
            await start();
          } catch (e) {
            console.error(e);
          } finally {
            busy = false;
          }
        }, 250);
      });
    }
  }
}
