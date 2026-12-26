const esbuild = require("esbuild"),
  fs = require("fs");
const out = "dist/Readmark/";
const { randomBytes } = require("node:crypto");
const key = randomBytes(32).toString("base64url");
fs.cpSync("static", "dist", { recursive: true });
fs.writeFileSync(
  out + "reader_server.py",
  fs.readFileSync("src/server.py", "utf8").replace("TOKEN_HERE", key),
);

for (const [entry, dest] of [
  ["app", "reader"],
  ["capture", "capture"],
]) {
  esbuild.buildSync({
    entryPoints: ["src/" + entry + ".js"],
    define: { __READMARK_LOCAL_KEY__: JSON.stringify(key) },
    bundle: true,
    format: "iife",
    target: "chrome115",
    outfile: out + dest + ".js",
    charset: "utf8",
  });
}
const read = (f) => fs.readFileSync(f, "utf8");
const write = fs.writeFileSync;
const notes = [
  "Bundled open-source libraries. JavaScript files have been bundled for local use.",
  ...[
    "@mozilla/readability/LICENSE.md",
    "syllable/license",
    "dale-chall/license",
    "pluralize/LICENSE",
    "pdfmake/LICENSE",
    "@fontsource/roboto/LICENSE",
    "@fontsource-variable/dm-sans/LICENSE",
    "@fontsource-variable/newsreader/LICENSE",
  ].map((p) => p + "\n" + read("node_modules/" + p)),
  "normalize-strings 1.1.1\n" +
    read("node_modules/syllable/license").replace(
      /^Copyright.*$/m,
      "Copyright (c) Pablo Terradillos and contributors",
    ),
].join("\n\n");
write(out + "LICENSES.txt", notes);
const pdf =
  read("node_modules/pdfmake/build/pdfmake.min.js").replace(
    /\/\/# sourceMappingURL=.*/g,
    "",
  ) +
  "\n;" +
  read("node_modules/pdfmake/build/vfs_fonts.js");
write(out + "pdf.js", pdf);
write(out + "reader.html", read("src/reader.html"));
const fonts = {
  "DM.woff2": "dm-sans/files/dm-sans-latin-wght-normal.woff2",
  "News.woff2": "newsreader/files/newsreader-latin-wght-italic.woff2",
};
let styles = read("src/reader.css");
for (const [id, file] of Object.entries(fonts)) {
  const data = fs.readFileSync("node_modules/@fontsource-variable/" + file);
  styles = styles.replace(
    id,
    () => "data:font/woff2;base64," + data.toString("base64"),
  );
}
write(out + "reader.css", styles);
const inline = read("src/reader.html")
  .replaceAll(
    /icon(32|128).png/g,
    (_, size) =>
      "data:image/png;base64," +
      fs.readFileSync(out + "icon" + size + ".png").toString("base64"),
  )
  .replace(
    '<link rel="stylesheet" href="reader.css">',
    () => "<style>" + styles + "</style>",
  )
  .replace(
    '<script src="reader.js"></script>',
    () =>
      "<script>" +
      read(out + "reader.js").replace(/<\/script/gi, "<\\/script") +
      "</script>",
  )
  .replace(
    "</body>",
    () => "<!--\n" + notes.replaceAll("--", "—") + "\n-->\n</body>",
  );
write(
  "dist/Ugar's Chance.html",
  inline.replace(
    '<script src="pdf.js"></script>',
    () => "<script>" + pdf.replace(/<\/script/gi, "<\\/script") + "</script>",
  ),
);

// The hosted bundle must never contain the private loopback helper key.
const web = "dist/web/";
fs.mkdirSync(web, { recursive: true });
for (const asset of [
  "LICENSES.txt",
  "reader.css",
  "pdf.js",
  "icon32.png",
  "icon128.png",
])
  fs.copyFileSync(out + asset, web + asset);
write(
  web + "index.html",
  read("src/reader.html").replace('<script src="pdf.js"></script>', ""),
);
esbuild.buildSync({
  entryPoints: ["src/app.js"],
  define: { __READMARK_LOCAL_KEY__: "null" },
  bundle: true,
  minify: true,
  format: "iife",
  target: ["chrome115", "safari16.4", "firefox115"],
  outfile: web + "reader.js",
  charset: "utf8",
});
