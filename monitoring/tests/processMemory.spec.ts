import * as allure from 'allure-js-commons';
import { test, expect } from "../utils/guardedTest";
import { PrometheusClient } from '../clients/PrometheusClient';
import { LinuxCommand } from '../utils/LinuxCommand';

const MiB = 1024 * 1024;
const group = `job="process",groupname="navia-backend"`;

test('S06 - Validate backend process memory monitoring', async ({ request }, testInfo) => {
  test.setTimeout(120000);
  await allure.epic("Navia Server Monitoring");
  await allure.severity("normal");
  await allure.feature('Process memory');
  await allure.description('Reconcile backend memory with Linux before and after HTTP activity.');
  const prometheus = new PrometheusClient(request);
  const service = process.env.BACKEND_SERVICE || 'navia-backend';
  const backendURL = process.env.BACKEND_URL || 'http://localhost:8000';
  const evidence: unknown[] = [];

  async function linux(args: string[]): Promise<string> {
    const result = await LinuxCommand.run(args);
    expect(result.exitCode, `Linux command: ${args.join(' ')}; ${result.stderr}`).toBe(0);
    return result.stdout.trim();
  }

  async function getPID(): Promise<number> {
    const pid = Number(await linux(['systemctl', 'show', service, '--property=MainPID', '--value']));
    expect(Number.isInteger(pid) && pid > 0, 'Backend PID must be valid').toBe(true);
    return pid;
  }

  async function snapshot(phase: string) {
    expect(await linux(['systemctl', 'is-active', service])).toBe('active');
    const pid = await getPID();
    const status = await linux(['cat', `/proc/${pid}/status`]);
    function bytes(key: string): number {
      const match = status.match(new RegExp(`^${key}:\\s+(\\d+)\\s+kB`, 'm'));
      expect(match, `Linux metric ${key} is present`).not.toBeNull();
      return Number(match![1]) * 1024;
    }
    const rss = bytes('VmRSS');
    const virtual = bytes('VmSize');
    const swap = bytes('VmSwap');
    const [up, count, promRSS, promVirtual] = await Promise.all([
      prometheus.querySingleValue('up{job="process"}'),
      prometheus.querySingleValue(`namedprocess_namegroup_num_procs{${group}}`),
      prometheus.querySingleValue(`namedprocess_namegroup_memory_bytes{${group},memtype="resident"}`),
      prometheus.querySingleValue(`namedprocess_namegroup_memory_bytes{${group},memtype="virtual"}`),
    ]);
    const sample = { phase, timestamp: new Date().toISOString(), pid, rss, virtual, swap, up, count, promRSS, promVirtual, rssDifference: Math.abs(rss-promRSS), virtualDifference: Math.abs(virtual-promVirtual) };
    evidence.push(sample);
    console.log(`${phase}: PID ${pid}, RSS Linux ${(rss/MiB).toFixed(2)} MiB, Prometheus ${(promRSS/MiB).toFixed(2)} MiB; VSZ Linux ${(virtual/MiB).toFixed(2)} MiB, Prometheus ${(promVirtual/MiB).toFixed(2)} MiB`);
    expect(await getPID(), 'PID stable during sampling').toBe(pid);
    expect(up).toBe(1);
    expect(count, 'Single-process exporter group required for PID comparison').toBe(1);
    expect(rss).toBeGreaterThan(0);
    expect(promRSS).toBeGreaterThan(0);
    expect(virtual).toBeGreaterThanOrEqual(rss);
    expect(promVirtual).toBeGreaterThanOrEqual(promRSS);
    expect(swap).toBeGreaterThanOrEqual(0);
    return sample;
  }

  async function validate(phase: string) {
    await expect.poll(async () => {
      const s = await snapshot(phase);
      return s.rssDifference <= 2 * MiB && s.virtualDifference <= 2 * MiB;
    }, { timeout: 45000, intervals: [5000], message: 'Linux and exporter memory agree within 2 MiB' }).toBe(true);
  }

  try {
    const { pid } = await test.step('Compare baseline process memory against Linux', async () => {
      await validate('Baseline');
      const pid = await getPID();
      return { pid };
    });
    await test.step('Send ten successful backend health requests', async () => {
      for (let i = 0; i < 10; i++) {
        const response = await request.get(`${backendURL}/health`, { timeout: 5000 });
        expect(response.status()).toBe(200);
        await response.dispose();
      }
      evidence.push({ phase: 'Backend activity', successfulHealthRequests: 10 });
    });
    await test.step('Reconcile memory after activity and verify stable PID', async () => {
      await validate('After backend activity');
      expect(await getPID(), 'Backend did not restart during activity').toBe(pid);
      console.log('S06 - Backend process memory monitoring validated');
    });
  } finally {
    await testInfo.attach('Process memory monitoring evidence', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
  }
});
