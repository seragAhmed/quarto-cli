/*
 * preview-help.test.ts
 *
 * Copyright (C) 2026 Posit Software, PBC
 *
 * `quarto preview` leaves the arguments after the input unparsed, to forward
 * them to `quarto render`, so cliffy never sees a help flag placed there.
 * `-h` and `--help` must print the help of `quarto preview` and exit,
 * whatever their position: no render, no server, and no Pandoc help (#15367).
 */

import { assert } from "../../asserts.ts";
import { unitTest } from "../../test.ts";
import { withTempDir, writeFixture } from "../../utils.ts";
import { quartoDevBinCmd, quartoSpawnEnvOptions } from "../../quarto-cmd.ts";
import { collectText, waitFor } from "../../process-helpers.ts";
import { stopPreview } from "./preview-helpers.ts";
import { findOpenPort } from "../../../src/core/port.ts";
import { isWindows } from "../../../src/deno_ral/platform.ts";
import { spawn } from "../../../src/deno_ral/process.ts";

const kDoc = "---\ntitle: Preview help\n---\n\nText.\n";

// Printed when the help flag is missed: Pandoc's own help, then the server.
const kNotHelp = /pandoc \[OPTIONS\]|Browse at/;

// Runs in a website project, which `quarto preview` serves with or without an
// input. Every case passes --no-browser, so that a regression does not open one.
function previewHelp(args: string[]) {
  return withTempDir(async (dir) => {
    writeFixture(dir, "_quarto.yml", "project:\n  type: website\n");
    writeFixture(dir, "doc.qmd", kDoc);
    const child = spawn(quartoDevBinCmd(), {
      args: ["preview", ...args],
      cwd: dir,
      stdin: "null",
      stdout: "piped",
      stderr: "piped",
      // See startPreview() in preview-helpers.ts.
      detached: !isWindows,
      ...quartoSpawnEnvOptions(),
    });
    const out: string[] = [];
    const err: string[] = [];
    const collected = Promise.all([
      collectText(child.stdout, out),
      collectText(child.stderr, err),
    ]).then(() => undefined);
    const log = () => `stderr:\n${err.join("")}\nstdout:\n${out.join("")}`;
    let exited = false;
    const status = child.status.then((s) => {
      exited = true;
      return s;
    });
    try {
      await waitFor(() => exited || kNotHelp.test(log()), 90000, log);
    } finally {
      if (!exited) {
        // The preview is running: stop it before the directory is removed.
        await stopPreview({ child, port: 0, log, collected }, false);
      }
    }
    await collected;
    assert(!kNotHelp.test(log()), `the help flag was not handled\n${log()}`);
    assert(
      (await status).success,
      `quarto preview ${args.join(" ")} exited non-zero\n${log()}`,
    );
    assert(
      /Usage:\s+quarto preview/.test(out.join("")),
      `the help of quarto preview is missing from stdout\n${log()}`,
    );
  }, "quarto-preview-help");
}

unitTest(
  "preview - -h without an input prints the preview help and exits",
  () => previewHelp(["-h", "--no-browser"]),
  { timeout: 120000 },
);

unitTest(
  "preview - -h after other options prints the preview help and exits",
  () => previewHelp(["--port", String(findOpenPort()), "--no-browser", "-h"]),
  { timeout: 120000 },
);

unitTest(
  "preview - --help after the input and other options prints the preview help and exits",
  () => previewHelp(["doc.qmd", "--no-browser", "--help"]),
  { timeout: 120000 },
);
