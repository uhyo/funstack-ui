import { renderToReadableStream } from "react-dom/server";
import { Document } from "./app.js";

export async function renderApp(which: "raw" | "library"): Promise<string> {
  const stream = await renderToReadableStream(<Document which={which} />, {
    nonce: { script: "abc", style: "abc" },
    bootstrapModules: ["/client.js"],
  });
  await stream.allReady;
  return await new Response(stream).text();
}
