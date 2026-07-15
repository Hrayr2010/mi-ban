import { rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { cwd, exit, stdout } from "node:process";

const projectRoot = cwd();
const output = resolve(projectRoot, "cpanel-dist.zip");
const source = resolve(projectRoot, "cpanel-dist");

rmSync(output, { force: true });
const result = spawnSync("zip", ["-q", "-r", output, "."], {
  cwd: source,
  stdio: "inherit",
});

if (result.error) throw result.error;
if (result.status !== 0) exit(result.status ?? 1);

stdout.write(`Готовый архив: ${output}\n`);
