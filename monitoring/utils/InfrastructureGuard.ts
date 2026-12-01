import { LinuxCommand } from "./LinuxCommand";

const services = ["prometheus", "prometheus-node-exporter", "prometheus-process-exporter",
  "prometheus-blackbox-exporter", "prometheus-alertmanager", "grafana-server", "navia-backend", "navia-alert-receiver"];
const jobs = ["prometheus", "node", "process", "blackbox", "navia-backend", "alertmanager"];
const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const url = (key: string, fallback: string) => (process.env[key] || fallback).replace(/\/$/, "");

export class InfrastructureGuard {
  static async bootId(): Promise<string> {
    const result = await LinuxCommand.run(["cat", "/proc/sys/kernel/random/boot_id"], 10);
    const id = result.stdout.trim();
    if (result.exitCode !== 0 || !/^[a-f0-9-]{36}$/i.test(id)) throw new Error(`INFRASTRUCTURE: cannot read WSL boot ID: ${result.stderr}`);
    return id;
  }
  static async assertSameBoot(): Promise<string> {
    const id = await this.bootId();
    const expected = process.env.NAVIA_RUN_BOOT_ID;
    if (!expected || id !== expected) throw new Error(`INFRASTRUCTURE: WSL boot ID mismatch; expected ${expected || "unset"}, observed ${id}`);
    return id;
  }
  private static async get(endpoint: string): Promise<Response> {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`HTTP ${response.status} at ${endpoint}`);
    return response;
  }
  static async check() {
    const bootId = await this.assertSameBoot();
    const result = await LinuxCommand.run(["systemctl", "is-active", ...services], 15);
    const states = result.stdout.trim().split(/\s+/);
    if (result.exitCode || states.length !== services.length || states.some(s => s !== "active")) {
      throw new Error(`INFRASTRUCTURE: service states ${services.map((s,i) => `${s}=${states[i] || "unknown"}`).join(", ")}`);
    }
    const p = url("PROMETHEUS_URL", "http://localhost:9090");
    const [ , , receiver, , grafana, targets ] = await Promise.all([
      this.get(`${p}/-/ready`),
      this.get(`${url("ALERTMANAGER_URL", "http://localhost:9093")}/-/ready`),
      this.get(`${url("NOTIFICATION_URL", "http://localhost:8001")}/health`).then(r => r.json()),
      this.get(`${url("BACKEND_URL", "http://localhost:8000")}/health`),
      this.get(`${url("GRAFANA_URL", "http://localhost:3000")}/api/health`).then(r => r.json()),
      this.get(`${p}/api/v1/targets?state=active`).then(r => r.json())
    ]);
    if (receiver.status !== "UP" || grafana.database !== "ok" || targets.status !== "success") throw new Error("INFRASTRUCTURE: unhealthy receiver, Grafana or target API");
    const rows = targets.data.activeTargets as { labels: { job: string }; health: string; lastScrape: string }[];
    const maxAge = Math.max(45, Number(process.env.MONITORING_SCRAPE_INTERVAL_SECONDS || 15) * 3) * 1000;
    for (const job of jobs) {
      const matches = rows.filter(r => r.labels.job === job);
      if (!matches.length || matches.some(r => r.health !== "up" || !Number.isFinite(Date.parse(r.lastScrape)) || Math.abs(Date.now() - Date.parse(r.lastScrape)) > maxAge)) {
        throw new Error(`INFRASTRUCTURE: missing, unhealthy or stale scrape for ${job}`);
      }
    }
    for (const query of ["navia:cpu_usage_percent", "navia:ram_usage_percent", 'probe_success{job="navia-backend"}']) {
      const response = await this.get(`${p}/api/v1/query?query=${encodeURIComponent(`timestamp(${query})`)}`);
      const body = await response.json();
      const values = body.data?.result;
      if (body.status !== "success" || values?.length !== 1 || !Number.isFinite(Number(values[0].value[1])) || Math.abs(Date.now() - Number(values[0].value[1]) * 1000) > maxAge) throw new Error(`INFRASTRUCTURE: missing or stale metric ${query}`);
    }
    const probe = await this.get(`${p}/api/v1/query?query=${encodeURIComponent('probe_success{job="navia-backend"}')}`).then(r => r.json());
    if (probe.status !== "success" || probe.data?.result?.length !== 1 || Number(probe.data.result[0].value[1]) !== 1) throw new Error("INFRASTRUCTURE: backend probe is not healthy");
    await this.assertSameBoot();
    return { bootId, services, jobs, checkedAt: new Date().toISOString() };
  }
  static async waitUntilReady(timeoutMs = 90000) {
    const deadline = Date.now() + timeoutMs;
    let last = "";
    do {
      // Never retry a changed boot into a successful test.
      await this.assertSameBoot();
      try { return await this.check(); }
      catch (error) { last = String(error); console.warn(last); }
      await delay(5000);
    } while (Date.now() < deadline);
    throw new Error(`INFRASTRUCTURE: readiness deadline exceeded: ${last}`);
  }
}
