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
write(out + "reader.css", read("src/reader.css"));
const inline = read("src/reader.html")
  .replaceAll(
    /icon(32|128).png/g,
    (_, size) =>
      "data:image/png;base64," +
      fs.readFileSync(out + "icon" + size + ".png").toString("base64"),
  )
  .replace(
    '<link rel="stylesheet" href="reader.css">',
    () => "<style>" + read("src/reader.css") + "</style>",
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
  "dist/Readmark.html",
  inline.replace(
    '<script src="pdf.js"></script>',
    () => "<script>" + pdf.replace(/<\/script/gi, "<\\/script") + "</script>",
  ),
);
