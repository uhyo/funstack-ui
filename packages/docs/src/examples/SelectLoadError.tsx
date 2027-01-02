"use client";
import { Suspense, use, useRef, useState } from "react";
import { Button } from "@funstack/ui/button";
import { Select } from "@funstack/ui/select";
import { sleep } from "./fake-api.js";

type Countries = readonly { code: string; name: string }[];

// The pretend server fails when `works` is false.
async function fetchCountries(works: boolean): Promise<Countries> {
  await sleep(1000);
  if (!works) throw new Error("The server did not answer.");
  return [
    { code: "br", name: "Brazil" },
    { code: "fr", name: "France" },
    { code: "jp", name: "Japan" },
  ];
}

// A failed load becomes `null`, so that `use()` does not throw inside the select.
const loadCountries = (works: boolean) => fetchCountries(works).catch(() => null);

function CountryOptions({ countries }: { countries: Promise<Countries | null> }) {
  const list = use(countries);
  return (
    <>
      <Select.Option value="">{list ? "Choose a country" : "No countries"}</Select.Option>
      {list?.map(({ code, name }) => (
        <Select.Option key={code} value={code}>
          {name}
        </Select.Option>
      ))}
    </>
  );
}

function LoadError({
  countries,
  retryAction,
}: {
  countries: Promise<Countries | null>;
  retryAction: () => Promise<void>;
}) {
  if (use(countries) !== null) return null;
  return (
    <div role="alert" className="demo-row">
      The countries could not be loaded.
      <Button className="demo-button" action={retryAction}>
        Retry
      </Button>
    </div>
  );
}

export function SelectLoadError() {
  const [countries, setCountries] = useState(() => loadCountries(false));
  const selectRef = useRef<HTMLSelectElement>(null);
  return (
    <div className="demo-stack">
      <Select.Root ref={selectRef} aria-label="Country" className="demo-select" defaultValue="">
        <Select.Trigger className="demo-select-button">
          <Select.Value />
        </Select.Trigger>
        <Suspense fallback={<Select.Option value="">Loading countries…</Select.Option>}>
          <CountryOptions countries={countries} />
        </Suspense>
      </Select.Root>
      <Suspense fallback={null}>
        <LoadError
          countries={countries}
          retryAction={async () => {
            const next = loadCountries(true);
            setCountries(next);
            // The button goes away when the options are there, so the focus moves to the select.
            if ((await next) !== null) selectRef.current?.focus();
          }}
        />
      </Suspense>
    </div>
  );
}
