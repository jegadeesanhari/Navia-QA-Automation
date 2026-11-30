import { expect } from "@playwright/test";
import { PrometheusClient } from "../clients/PrometheusClient";
import { AlertmanagerClient } from "../clients/AlertmanagerClient";
import { LinuxCommand } from "./LinuxCommand";

export class MonitoringReadiness {
  static async waitForIdleCPU(p: PrometheusClient) {
    await expect.poll(() => p.querySingleValue("navia:cpu_usage_percent"),
      { timeout: 120000, intervals: [5000], message: "Host CPU must return below 20%" }).toBeLessThan(20);
  }
  static async waitForAlertsToClear(p: PrometheusClient, a: AlertmanagerClient, family: string) {
    await expect.poll(async () => {
      const [rules, alerts] = await Promise.all([p.getAlerts(), a.getAlerts()]);
      return [...rules, ...alerts].filter(x => x.labels.alertname.startsWith(family)).length;
    }, { timeout: 120000, intervals: [5000], message: `${family} alerts must clear` }).toBe(0);
  }
  // Only retry empty vectors; ambiguous, invalid and HTTP errors remain failures.
  static async readAvailableMetric(p: PrometheusClient, query: string, onMissing: () => void) {
    let value: number | undefined;
    await expect.poll(async () => {
      const rows = await p.query(query);
      if (!rows.length) { onMissing(); return false; }
      expect(rows).toHaveLength(1);
      value = Number(rows[0].value[1]);
      expect(Number.isFinite(value)).toBe(true);
      return true;
    }, { timeout: 120000, intervals: [5000], message: `Metric unavailable: ${query}` }).toBe(true);
    return value!;
  }
  // Optional periodic page reads for Critical RAM workload.
  // Arguments contain bounded numeric values and an optional fixed flag.
  

static memoryWorkload(mib: number, seconds: number, allocationAllowance = 180, activeHolding = false) {

  if (
    !Number.isInteger(mib) ||
    mib < 1 ||
    mib > 1024 ||
    !Number.isInteger(seconds) ||
    seconds < 1 ||
    seconds > 480 ||
    !Number.isInteger(allocationAllowance) ||
    allocationAllowance < 1 ||
    allocationAllowance > 360
  ) {
    throw new Error("Unsafe memory workload parameters");
  }

  const timeoutSeconds = seconds + allocationAllowance;

  console.log(
    `Memory workload: ${mib} MiB, ` +
    `hold duration: ${seconds}s, ` +
    `maximum execution: ${timeoutSeconds}s, active holding: ${activeHolding}`
  );

  return LinuxCommand.run([
    "timeout",
    "--kill-after=5s",
    `${timeoutSeconds}s`,
    "python3",
    "monitoring/scripts/memoryWorkload.py",
    String(mib),
    String(seconds),
    ...(activeHolding ? ["--active"] : [])
  ]);
}

}
