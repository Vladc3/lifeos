/// <reference types="node" />
import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

// NFR-09: Tauri has no Czech, Slovak or Polish installer texts, so the app
// brings them. The English ones are read from the installed Tauri CLI: after an
// upgrade with a new text this fails here, not in the release build.
const strings = (source: string) =>
  new Map(
    [...source.matchAll(/^LangString (\w+) \$\{LANG_(\w+)\} "(.*)"/gm)].map(
      (m) => [m[1], { language: m[2], text: m[3] }],
    ),
  );
const tokens = (text = "") =>
  (text.match(/\$\{\w+\}|\{\{\w+\}\}|\$\\n|\$\w+/g) ?? []).sort();

const cli = readdirSync("node_modules/@tauri-apps").find((name) =>
  name.startsWith("cli-"),
);
const folder = `node_modules/@tauri-apps/${cli}`;
const binary = readdirSync(folder).find((name) => name.endsWith(".node"));
const english = strings(
  (
    readFileSync(`${folder}/${binary}`, "latin1").match(
      /^.*LangString \w+ \$\{LANG_ENGLISH\} ".*"/gm,
    ) ?? []
  )
    .map((line) => line.slice(line.indexOf("LangString")))
    .join("\n"),
);

it.each(["Czech", "Slovak", "Polish"])("the installer in %s", (name) => {
  const nsis = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"))
    .bundle.windows.nsis;
  expect(nsis.languages).toContain(name);
  const own = strings(
    readFileSync(`src-tauri/${nsis.customLanguageFiles[name]}`, "utf8"),
  );
  expect(english.size).toBeGreaterThan(20);
  expect([...own.keys()].sort()).toEqual([...english.keys()].sort());
  for (const [key, { language, text }] of own) {
    expect(language).toBe(name.toUpperCase());
    expect([key, tokens(text)]).toEqual([key, tokens(english.get(key)?.text)]);
  }
});
