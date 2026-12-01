import { randomUUID } from "node:crypto";
import { LinuxCommand, type CommandResult } from "./LinuxCommand";
import { InfrastructureGuard } from "./InfrastructureGuard";

type Outcome = { result: CommandResult; error: null } | { result: null; error: string };

export class WorkloadController {
  private outcome?: Outcome;
  readonly completion: Promise<Outcome>;
  private readonly stopPath = `/tmp/navia-workload-${randomUUID()}.stop`;
  private constructor(mode: "cpu" | "ram", target: number, initial: number, cores: number, seconds: number) {
    const limit = mode === "cpu" ? 720 : 840;
    this.completion = LinuxCommand.run(["python3", "-u",
      "monitoring/scripts/adaptiveWorkload.py", mode, String(target), String(initial), String(cores), String(seconds), this.stopPath], limit + 20)
      .then(result => ({ result, error: null }) as Outcome, error => ({ result: null, error: String(error) }) as Outcome)
      .then(outcome => { this.outcome = outcome; return outcome; });
  }
  static async start(mode: "cpu" | "ram", target: number, initial: number, cores = 2, seconds = 480) {
    await InfrastructureGuard.assertSameBoot();
    return new WorkloadController(mode, target, initial, cores, seconds);
  }
  async assertRunning() {
    await InfrastructureGuard.assertSameBoot();
    if (this.outcome) throw new Error(`Workload ended before alert validation: ${JSON.stringify(this.outcome)}`);
  }
  async stop(): Promise<Outcome> {
    let stopError = "";
    try {
      if (!this.outcome) {
        const result = await LinuxCommand.run(["touch", this.stopPath], 10);
        if (result.exitCode) stopError = `Stop signal failed: ${result.stderr}`;
      }
    } catch (error) { stopError = String(error); }
    const outcome = await this.completion;
    try { const cleanup = await LinuxCommand.run(["rm", "-f", this.stopPath], 10); if (cleanup.exitCode) stopError += `; stop-file cleanup failed: ${cleanup.stderr}`; } catch (error) { stopError += `; cleanup: ${String(error)}`; }
    if (stopError) return { result: null, error: `${stopError}; outcome=${JSON.stringify(outcome)}` };
    return outcome;
  }
}
