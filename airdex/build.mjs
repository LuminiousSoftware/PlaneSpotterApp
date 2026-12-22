import { build } from "vite";
import { readFile, mkdir, writeFile } from "node:fs/promises";

// File previews and WKWebView must be able to boot with no web server.
const [output] = await build({
  publicDir: false,
  build: {
    target: "safari17",
    lib: { entry: "src/main.tsx", name: "AirDex", formats: ["iife"] },
    write: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
});
const js = output.output.find(o => o.type === "chunk").code;
const css = output.output.find(o => o.fileName.endsWith(".css")).source;
let html = (await readFile("index.html", "utf8"))
  .replace("</head>", () => "<style>" + css + "</style></head>")
  .replace('<script type="module" src="/src/main.tsx"></script>',
    () => "<script>" + js.replace(/<\/script/gi, "<\\/script") + "</script>");
for (const name of ["icon.svg", "liner.jpg", "jet.jpg", "runway.jpg"]) {
  const mime = name.endsWith(".svg") ? "svg+xml" : "jpeg";
  const bytes = await readFile("public/" + name);
  html = html.replaceAll("/" + name, "data:image/" + mime + ";base64," + bytes.toString("base64"));
}
await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", html);
