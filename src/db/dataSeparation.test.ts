/// <reference types="node" />
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// PUB-03: the default config is the dev one, only build:release uses the real identifier.
const root = join(import.meta.dirname, "../..");
const readJson = (path: string) =>
  JSON.parse(readFileSync(join(root, path), "utf8"));

const devConfig = readJson("src-tauri/tauri.conf.json");
const releaseConfig = readJson("src-tauri/tauri.release.conf.json");
const scripts = readJson("package.json").scripts;

it("dev and release use different identifiers, so different data folders", () => {
  expect(devConfig.identifier).toBe("io.github.vladc3.lifeos.dev");
  expect(releaseConfig.identifier).toBe("io.github.vladc3.lifeos");
});

it("dev and release have different product names, so autostart entries never collide", () => {
  expect(devConfig.productName).not.toBe(releaseConfig.productName);
});

it("only build:release applies the release config", () => {
  const usingRelease = Object.entries(scripts).filter(([, command]) =>
    String(command).includes("tauri.release.conf.json"),
  );
  expect(usingRelease.map(([name]) => name)).toEqual(["build:release"]);
});

it("the version is the same everywhere (release.yml checks it against the tag)", () => {
  const { version } = readJson("package.json");
  const cargo = readFileSync(join(root, "src-tauri/Cargo.toml"), "utf8");
  expect(devConfig.version).toBe(version);
  // By lines: Git on Windows checks the file out with CRLF.
  expect(cargo.split(/\r?\n/)).toContain(`version = "${version}"`);
});

it("PUB-06: the new name keeps the data and replaces the Life OS installation", () => {
  expect(releaseConfig.productName).toBe("Daypane");
  expect(releaseConfig.identifier).toBe("io.github.vladc3.lifeos"); // the data folder
  const { windows, linux } = releaseConfig.bundle;
  expect(windows.nsis.installerHooks).toBe("installer/rename.nsh");
  expect(linux.deb).toEqual({
    conflicts: ["life-os"],
    replaces: ["life-os"],
    provides: ["life-os"],
  });
});
