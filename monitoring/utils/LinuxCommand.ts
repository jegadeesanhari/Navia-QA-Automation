import { spawn } from "node:child_process";

export interface CommandResult {
    exitCode: number;
    stdout: string;
    stderr: string;
}

export class LinuxCommand {

    static run(args: string[]): Promise<CommandResult> {

        return new Promise((resolve, reject) => {

            const process = spawn("wsl.exe", [
                "--",
                ...args
            ]);

            let stdout = "";
            let stderr = "";

            process.stdout.on("data", (data) => {
                stdout += data.toString();
            });

            process.stderr.on("data", (data) => {
                stderr += data.toString();
            });

            process.on("error", reject);

            process.on("close", (code) => {

                resolve({
                    exitCode: code ?? -1,
                    stdout,
                    stderr
                });

            });
        });
    }
}