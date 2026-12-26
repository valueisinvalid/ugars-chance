// The bundled Roboto font supports most Latin, Greek and Cyrillic text.
// If a symbol is missing, the print stylesheet lets browser fonts handle it.
import { glyphs } from "./glyphs.js";
const supported = new Set(glyphs);
function nativePrint(print) {
  if (
    confirm(
      "This text needs fonts from your device. Choose “Save as PDF” in the print dialog to preserve the characters.",
    )
  )
    print();
}
// The web build loads the PDF engine only when a download is requested.
let loading;
function loadPDF() {
  if (window.pdfMake) return;
  return (loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "pdf.js";
    script.onload = resolve;
    script.onerror = () => {
      loading = null;
      reject(Error("Could not load PDF tools."));
    };
    document.head.append(script);
  }));
}
export async function exportPDF(item, filename, print = () => window.print()) {
  const { title, author, url, source, text } = item;
  const all = [title, author, url, source, text]
    .filter(Boolean)
    .join(" ")
    .normalize("NFC");
  for (const c of all)
    if (!supported.has(c) && !/[\s\u00ad\u200b]/u.test(c))
      return nativePrint(print);
  await loadPDF();
  const clean = (s) =>
    (s || "")
      .normalize("NFC")
      .replace(/[\u00ad\u200b]/g, "")
      .replace(/\t/g, "    ");
  const ink = "#1c1c19",
    muted = "#66655f",
    accent = "#563d80";
  const definition = {
    pageSize: "A4",
    pageMargins: [60, 63, 60, 65],
    info: {
      title: clean(title),
      author: clean(author || source),
      creator: "Ugar’s Chance",
    },
    defaultStyle: {
      font: "Roboto",
      fontSize: 11.8,
      lineHeight: 1.34,
      color: "#252f2b",
    },
    header: (page, total) => ({
      margin: [60, 27, 60, 0],
      columns: [
        {
          text: "UGAR’S CHANCE",
          bold: true,
          characterSpacing: 1.5,
          color: ink,
          fontSize: 9,
        },
        {
          text: page + "  /  " + total,
          alignment: "right",
          color: muted,
          fontSize: 9,
        },
      ],
    }),
    footer: () => ({
      margin: [60, 14, 60, 0],
      stack: [
        {
          canvas: [
            {
              type: "line",
              x1: 0,
              y1: 0,
              x2: 475,
              y2: 0,
              lineWidth: 0.6,
              lineColor: "#d7d6cf",
            },
          ],
        },
        {
          text: clean(source).slice(0, 78),
          margin: [0, 7, 0, 0],
          fontSize: 9,
          color: muted,
        },
      ],
    }),
    content: [
      {
        text: clean(source),
        fontSize: 10.5,
        color: accent,
        bold: true,
        margin: [0, 0, 0, 7],
      },
      {
        text: clean(title),
        fontSize: 24,
        lineHeight: 1.06,
        bold: true,
        color: ink,
        margin: [0, 0, 0, 7],
      },
      ...(author
        ? [
            {
              text: clean(author),
              color: muted,
              fontSize: 11,
              margin: [0, 0, 0, 3],
            },
          ]
        : []),
      ...(url
        ? [
            {
              text: clean(url),
              link: url,
              decoration: "underline",
              color: muted,
              fontSize: 9,
              lineHeight: 1.15,
            },
          ]
        : []),
      {
        canvas: [
          {
            type: "line",
            x1: 0,
            y1: 0,
            x2: 475,
            y2: 0,
            lineWidth: 1,
            lineColor: ink,
          },
        ],
        margin: [0, 14, 0, 18],
      },
      ...clean(text)
        .split(/\n\s*\n/)
        .map((p, i, arr) => {
          const heading =
            p.length < 64 && !/[.!?”…]$/.test(p) && i < arr.length - 1;
          return {
            text: p,
            margin: [0, heading ? 4 : 0, 0, heading ? 5 : 10],
            ...(heading
              ? { bold: true, fontSize: 13, color: ink, headlineLevel: 2 }
              : {}),
          };
        }),
    ],
    pageBreakBefore: (current, following) =>
      current.headlineLevel === 2 && !following.length,
  };
  return new Promise((resolve, reject) => {
    try {
      window.pdfMake.createPdf(definition).getBlob((file) => {
        filename(file);
        resolve();
      });
    } catch (err) {
      reject(err);
    }
  });
}
