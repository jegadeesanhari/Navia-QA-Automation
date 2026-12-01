import * as allure from 'allure-js-commons';
import { test, expect } from "../utils/guardedTest";
import { PrometheusClient } from '../clients/PrometheusClient';
import { LinuxCommand } from '../utils/LinuxCommand';

const MiB = 1024 * 1024;
const selector = '{job="node",mountpoint="/"}';

test('S07 - Validate filesystem capacity monitoring', async ({ request }, testInfo) => {
  test.setTimeout(120000);
  await allure.epic("Navia Server Monitoring");
  await allure.severity("normal");
  await allure.feature('Storage capacity');
  await allure.description('Validate monitored mount inventory and root filesystem capacity.');
  const prometheus = new PrometheusClient(request);
  const evidence: unknown[] = [];
  async function linux(args: string[]) {
    const result = await LinuxCommand.run(args);
    expect(result.exitCode, result.stderr).toBe(0);
    return result.stdout.trim();
  }
  try {
    const { device, fstype, inventory } = await test.step('Discover monitored filesystems and match Linux root mount', async () => {
      expect(await prometheus.querySingleValue('up{job="node"}')).toBe(1);
      const [device, fstype, mountpoint] = (await linux(['findmnt', '-no', 'SOURCE,FSTYPE,TARGET', '/'])).split(/\s+/);
      const inventory = await prometheus.query('node_filesystem_size_bytes{job="node"}');
      const linuxInventory = await linux(['df', '-hT']);
      evidence.push({ linuxInventory, monitoredMounts: inventory });
      const root = inventory.filter(s => s.metric.mountpoint === '/');
      expect(root).toHaveLength(1);
      expect(root[0].metric.device).toBe(device);
      expect(root[0].metric.fstype).toBe(fstype);
      expect(root[0].metric.mountpoint).toBe(mountpoint);
      for (const sample of inventory) {
        expect(Number(sample.value[1])).toBeGreaterThan(0);
      }
      return { device, fstype, inventory };
    });
    await test.step('Reconcile root capacity, available space and utilization with Linux', async () => {
      await expect(async () => {
        const output = await linux(['df', '-B1', '--output=size,used,avail,pcent', '/']);
        const [size, used, available, percent] = output.split(/\r?\n/).slice(-1)[0].trim().split(/\s+/).map(v => Number(v.replace('%', '')));
        const [pSize, pFree, pAvailable, pUsage] = await Promise.all([
          prometheus.querySingleValue('node_filesystem_size_bytes' + selector),
          prometheus.querySingleValue('node_filesystem_free_bytes' + selector),
          prometheus.querySingleValue('node_filesystem_avail_bytes' + selector),
          prometheus.querySingleValue('navia:filesystem_usage_percent'),
        ]);
        const pUsed = pSize - pFree;
        const reserved = pFree - pAvailable;
        const calculatedUsage = 100 * (1 - pAvailable / pSize);
        const dfUsage = Math.ceil(100 * used / (used + available));
        evidence.push({ timestamp: new Date().toISOString(), linux: { size, used, available, percent }, prometheus: { pSize, pFree, pAvailable, pUsed, reserved, pUsage, calculatedUsage }, dfUsage });
        console.log(`Root: ${device} ${fstype}; Linux used=${used}, Prometheus used=${pUsed}; df=${percent}%, Prometheus=${pUsage.toFixed(4)}%`);
        expect(size).toBeGreaterThan(0);
        expect(pSize).toBe(size);
        expect(pFree).toBeLessThanOrEqual(pSize);
        expect(pAvailable).toBeGreaterThanOrEqual(0);
        expect(pAvailable).toBeLessThanOrEqual(pFree);
        expect(Math.abs(pUsed - used)).toBeLessThanOrEqual(16 * MiB);
        expect(Math.abs(pAvailable - available)).toBeLessThanOrEqual(16 * MiB);
        expect(percent).toBe(dfUsage);
        expect(pUsage).toBeGreaterThanOrEqual(0);
        expect(pUsage).toBeLessThanOrEqual(100);
        expect(Math.abs(pUsage - calculatedUsage)).toBeLessThanOrEqual(0.1);
      }).toPass({ timeout: 60000, intervals: [5000] });
      console.log(`Monitored mounts: ${inventory.map(s => s.metric.mountpoint).join(', ')}`);
      console.log('S07 - Root filesystem capacity monitoring validated');
    });
  } finally {
    await testInfo.attach('Filesystem monitoring evidence', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
  }
});
