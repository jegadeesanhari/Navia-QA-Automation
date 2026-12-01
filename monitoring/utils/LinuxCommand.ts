import { spawn } from "node:child_process";

export interface CommandResult { exitCode: number; stdout: string; stderr: string; }

export class LinuxCommand {
  // Preserve existing call sites; long stress tests retain a generous bounded timeout.
  static run(args: string[], timeoutSeconds = 900): Promise<CommandResult> {
    if (!args.length || !Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 1200) {
      throw new Error("Invalid Linux command or timeout");
    }
    const distro = process.env.WSL_DISTRO || "Ubuntu";
    const expectedBoot = process.env.NAVIA_RUN_BOOT_ID || "-";
    // Static Python wrapper avoids nested Windows/WSL shell quoting.
    return new Promise((resolve, reject) => {
      const child = spawn("wsl.exe", ["--distribution", distro, "--exec", "python3", "monitoring/scripts/runLinuxCommand.py", expectedBoot, String(timeoutSeconds), ...args], { windowsHide: true });
      let stdout = "", stderr = "";
      const timer = setTimeout(() => {
        child.kill();
        reject(new Error(`INFRASTRUCTURE: WSL command exceeded ${timeoutSeconds + 15}s host deadline; Linux cleanup cannot be confirmed`));
      }, (timeoutSeconds + 15) * 1000);
      child.stdout.on("data", data => { stdout += data.toString(); });
      child.stderr.on("data", data => { stderr += data.toString(); });
      child.on("error", error => { clearTimeout(timer); reject(error); });
      child.on("close", code => {
        clearTimeout(timer);
        if (code === 75 && stderr.includes("INFRASTRUCTURE:")) { reject(new Error(stderr.trim())); return; }
        resolve({ exitCode: code ?? -1, stdout, stderr });
      });
    });
  }
}
