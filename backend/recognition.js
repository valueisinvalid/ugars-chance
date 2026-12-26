import { createHmac } from "node:crypto";

export function validInk(lines) {
  return (
    Array.isArray(lines) &&
    lines.every(
      (line) =>
        Array.isArray(line) &&
        line.length &&
        line.every(
          (point) =>
            Array.isArray(point) &&
            point.length === 2 &&
            point.every(
              (n, i) => Number.isInteger(n) && n >= 0 && n <= (i ? 144 : 480),
            ),
        ),
    )
  );
}

// Send only the single note's x/y values. Keys stay on the server.
export function myScript(
  { MYSCRIPT_APPLICATION_KEY: app, MYSCRIPT_HMAC_KEY: key } = process.env,
  request = fetch,
) {
  if (!app || !key) return null;
  return async (lines) => {
    const body = JSON.stringify({
      contentType: "Text",
      configuration: { lang: "tr_TR" },
      width: 480,
      height: 144,
      xDPI: 240,
      yDPI: 240,
      strokeGroups: [
        {
          strokes: lines.map((line) => ({
            x: line.map((p) => p[0]),
            y: line.map((p) => p[1]),
          })),
        },
      ],
    });
    const hmac = createHmac("sha512", app + key)
      .update(body)
      .digest("hex");
    const response = await request(
      "https://cloud.myscript.com/api/v4.0/iink/batch",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(9000),
        headers: {
          applicationKey: app,
          hmac,
          "content-type": "application/json",
          accept: "text/plain",
        },
        body,
      },
    );
    if (!response.ok) throw Error("Recognition unavailable");
    return (await response.text()).trim().replace(/\s+/g, " ").slice(0, 180);
  };
}
