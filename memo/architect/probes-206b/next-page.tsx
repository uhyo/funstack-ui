// Probe for funstack-ui #206b: "await in the transition" vs "gate" with a Server Function that
// revalidates the page. Temporary.
import { Suspense } from "react";
import { connection } from "next/server";
import { revalidatePath } from "next/cache";
import { Probe } from "./client";

const store = ((globalThis as { __p206?: Record<string, boolean> }).__p206 ??= {});

async function save(key: string, next: boolean) {
  "use server";
  await new Promise((r) => setTimeout(r, 1000));
  store[key] = next;
  revalidatePath("/probe206b");
}

async function Inner() {
  await connection();
  return <Probe await={store.await ?? false} gate={store.gate ?? false} save={save} />;
}

export default function Page() {
  return (
    <Suspense fallback="loading">
      <Inner />
    </Suspense>
  );
}
