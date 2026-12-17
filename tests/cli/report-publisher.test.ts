import {
  mkdtemp,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { publishReportSet } from "../../src/core/cli/report-publisher.js";

const temporary: string[] = [];
async function fixture(name: string): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), `${name} `));
  temporary.push(path);
  return path;
}
afterEach(async () => {
  await Promise.all(
    temporary.splice(0).map((path) => rm(path, { recursive: true, force: true })),
  );
});

describe("report publisher", () => {
  it("prepares the complete set, publishes it and preserves unknown files", async () => {
    const root = await fixture("easy harness publish");
    const reports = join(root, ".ai", "reports");
    await mkdir(reports, { recursive: true });
    await writeFile(join(reports, "scan.json"), "old scan");
    await writeFile(join(reports, "analysis.json"), "old analysis");
    await writeFile(join(reports, "keep.txt"), "unknown");
    await mkdir(join(reports, "keep-directory"));
    await writeFile(join(reports, "keep-directory", "data.txt"), "nested");

    await publishReportSet(root, [
      ["scan.json", "new scan"],
      ["scan.md", "new markdown"],
    ]);

    await expect(readFile(join(reports, "scan.json"), "utf8")).resolves.toBe("new scan");
    await expect(readFile(join(reports, "scan.md"), "utf8")).resolves.toBe("new markdown");
    await expect(readFile(join(reports, "keep.txt"), "utf8")).resolves.toBe("unknown");
    await expect(readFile(join(reports, "analysis.json"), "utf8")).resolves.toBe("old analysis");
    await expect(readFile(join(reports, "keep-directory", "data.txt"), "utf8")).resolves.toBe("nested");
  });

  it("preserves the previous set and cleans staging when preparation fails", async () => {
    const root = await fixture("easy harness prepare failure");
    const reports = join(root, ".ai", "reports");
    await mkdir(reports, { recursive: true });
    await writeFile(join(reports, "scan.json"), "old scan");

    await expect(publishReportSet(root, [["scan.json", "new scan"]], {
      writeFile: async () => { throw new Error("synthetic preparation failure"); },
    })).rejects.toThrow("synthetic preparation failure");

    await expect(readFile(join(reports, "scan.json"), "utf8")).resolves.toBe("old scan");
    const aiEntries = await readdir(join(root, ".ai"));
    expect(aiEntries.some((entry) => entry.startsWith(".reports-stage-"))).toBe(false);
  });

  it("rolls back publication and cleans temporary directories when the final rename fails", async () => {
    const root = await fixture("easy harness publish failure");
    const reports = join(root, ".ai", "reports");
    await mkdir(reports, { recursive: true });
    await writeFile(join(reports, "scan.json"), "old scan");
    let renameCalls = 0;

    await expect(publishReportSet(root, [["scan.json", "new scan"]], {
      rename: async (source, destination) => {
        renameCalls += 1;
        if (renameCalls === 2) throw new Error("synthetic publication failure");
        await rename(source, destination);
      },
    })).rejects.toThrow("synthetic publication failure");

    await expect(readFile(join(reports, "scan.json"), "utf8")).resolves.toBe("old scan");
    const aiEntries = await readdir(join(root, ".ai"));
    expect(aiEntries.some((entry) => entry.startsWith(".reports-stage-"))).toBe(false);
    expect(aiEntries.some((entry) => entry.startsWith(".reports-backup-"))).toBe(false);
  });

  it("rejects .ai and .ai/reports symbolic links", async () => {
    const root = await fixture("easy harness symlink");
    const outside = await fixture("easy harness outside");
    const linkType = process.platform === "win32" ? "junction" : "dir";
    await symlink(outside, join(root, ".ai"), linkType);
    await expect(publishReportSet(root, [["scan.json", "new scan"]])).rejects.toThrow(/link simbólico/i);

    await rm(join(root, ".ai"), { recursive: true, force: true });
    await mkdir(join(root, ".ai"));
    await symlink(outside, join(root, ".ai", "reports"), linkType);
    await expect(publishReportSet(root, [["scan.json", "new scan"]])).rejects.toThrow(/link simbólico/i);
  });

  it("rejects path traversal and absolute output names", async () => {
    const root = await fixture("easy harness traversal");
    await expect(publishReportSet(root, [["../outside.txt", "escape"]])).rejects.toThrow(/nome/i);
    await expect(publishReportSet(root, [["/outside.txt", "escape"]])).rejects.toThrow(/nome/i);
  });
});
