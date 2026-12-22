import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// The release workflow runs this file with plain Node: no dependencies and only
// syntax that type stripping accepts.

/** The CHANGELOG text of one version, without its heading; null when missing. */
export function releaseNotes(changelog: string, version: string): string | null {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => `${line} `.startsWith(`## ${version} `));
  if (start < 0) return null;
  const next = lines.findIndex((line, index) => index > start && line.startsWith("## "));
  return lines.slice(start + 1, next < 0 ? undefined : next).join("\n").trim() || null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version } = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
  const notes = releaseNotes(readFileSync("CHANGELOG.md", "utf8"), version);
  if (notes == null) {
    console.error(`CHANGELOG.md não tem notas para a versão ${version}.`);
    process.exit(1);
  }
  console.log(notes);
}
