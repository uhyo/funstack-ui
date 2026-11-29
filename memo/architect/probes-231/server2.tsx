import { renderToReadableStream } from "react-dom/server";
import { Document2, lateGate } from "./app2.js";

export async function renderApp2(which: "values" | "browser" | "browser-no-boundary", streamed = false) {
  const log: string[] = [];
  lateGate.promise = streamed ? new Promise((r) => setTimeout(r, 50)) : null;
  try {
    const stream = await renderToReadableStream(<Document2 which={which} />, {
      nonce: { script: "abc", style: "abc" },
      bootstrapModules: ["/client.js"],
      onError: (e) => void log.push(`onError: ${String(e)}`),
      // @ts-expect-error not in the typings checked here
      onBrowserBailout: (e: unknown) => void log.push(`onBrowserBailout: ${String(e)} / cause: ${String((e as Error).cause)}`),
    });
    if (!streamed) await stream.allReady;
    return { html: await new Response(stream).text(), log };
  } catch (e) {
    return { html: "", log: [...log, `threw: ${String(e)}`] };
  }
}
