"use client";
import { useEffect, useRef } from "react";

const isDev = process.env.NODE_ENV !== "production";

/** The language subtag of a locale tag (`"en"` of `"en-US"`). */
const languageOf = (tag: string): string => tag.split("-")[0]!.toLowerCase();

/**
 * Development: a Root that formats in the runtime's locale on a page of another language
 * (conventions 14.2 rule 2). `locale`: the prop; `resolved`: the locale it formats in. Logs once.
 */
export function useLocaleWarning(component: string, locale: unknown, resolved: string): void {
  const warned = useRef(false);
  useEffect(() => {
    if (!isDev || warned.current || locale !== undefined) return;
    const lang = document.documentElement.lang;
    if (lang === "" || languageOf(lang) === languageOf(resolved)) return;
    warned.current = true;
    console.error(
      `${component}.Root: the page is \`lang="${lang}"\` but ${component} formats as ` +
        `\`${resolved}\` (the runtime's locale); pass \`locale\`.`,
    );
  }, [component, locale, resolved]);
}
