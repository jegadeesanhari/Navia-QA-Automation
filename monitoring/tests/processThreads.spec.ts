import * as allure from 'allure-js-commons';
import { test, expect } from "../utils/guardedTest";
import { PrometheusClient } from '../clients/PrometheusClient';
import { LinuxCommand } from '../utils/LinuxCommand';

const service = process.env.BACKEND_SERVICE || 'navia-backend';
const selector = 'job="process",groupname="navia-backend"';
async function linux(args: string[]) {
  const r = await LinuxCommand.run(args);
  expect(r.exitCode, r.stderr).toBe(0);
  return r.stdout.trim();
}
async function pid() {
  expect(await linux(['systemctl','is-active',service])).toBe('active');
  const p = Number(await linux(['systemctl','show',service,'--property=MainPID','--value']));
  expect(Number.isInteger(p) && p>0).toBe(true);
  return p;
}

test('S09 - Validate backend process monitoring', async ({ request }, testInfo) => {
  test.setTimeout(180000);
  await allure.epic("Navia Server Monitoring");
  await allure.severity("normal");
  await allure.feature('Process and threads');
  await allure.description('Validate process and thread metrics against independent Linux observations.');
  const p = new PrometheusClient(request);
  const evidence: unknown[] = [];
  const get = (name: string, extra = '') =>
    p.querySingleValue(`namedprocess_namegroup_${name}{${selector}${extra}}`);

  try {
    const id = await test.step('Verify backend and process exporter availability', async () => {
      const currentPID = await pid();
      expect(await p.querySingleValue('up{job="process"}')).toBe(1);
      return currentPID;
    });

    await test.step('Validate process count, memory and zombie count', async () => {
      await expect(async () => {
        const [rss, vsz] = (await linux(['ps', '-p', String(id), '-o', 'rss=,vsz='])).split(/\s+/).map(Number);
        const count = await get('num_procs');
        const resident = await get('memory_bytes', ',memtype="resident"');
        const virtual = await get('memory_bytes', ',memtype="virtual"');
        const zombies = await get('states', ',state="Zombie"');
        evidence.push({ phase: 'process', id, rss, vsz, count, resident, virtual, zombies });
        expect(count).toBe(1);
        expect(resident).toBeGreaterThan(0);
        expect(virtual).toBeGreaterThanOrEqual(resident);
        expect(Math.abs(resident - rss * 1024)).toBeLessThanOrEqual(2 * 1024 * 1024);
        expect(Math.abs(virtual - vsz * 1024)).toBeLessThanOrEqual(2 * 1024 * 1024);
        expect(zombies).toBe(0);
        expect(await pid()).toBe(id);
      }).toPass({ timeout: 60000, intervals: [5000] });
    });

    await test.step('Compare CPU time increments over a 30-second observation window', async () => {
      async function sampleCPU() {
        expect(await pid()).toBe(id);
        const raw = await linux(['ps', '-p', String(id), '-o', 'time=']);
        const parts = raw.split('-');
        const days = parts.length === 2 ? Number(parts[0]) : 0;
        const linuxCPU = days * 86400 + parts[parts.length - 1].split(':').reduce((a, b) => a * 60 + Number(b), 0);
        const user = await get('cpu_seconds_total', ',mode="user"');
        const system = await get('cpu_seconds_total', ',mode="system"');
        expect(await pid()).toBe(id);
        return { timestamp: new Date().toISOString(), linuxCPU, user, system, exporterCPU: user + system };
      }
      const initial = await sampleCPU();
      // Two configured 15-second scrape intervals; no additional workload.
      await new Promise<void>(resolve => setTimeout(resolve, 30000));
      const final = await sampleCPU();
      const exporterDelta = final.exporterCPU - initial.exporterCPU;
      const linuxDelta = final.linuxCPU - initial.linuxCPU;
      const difference = Math.abs(exporterDelta - linuxDelta);
      const cpuPercent = await p.querySingleValue(`100 * sum(rate(namedprocess_namegroup_cpu_seconds_total{${selector}}[1m]))`);
      const result = { phase: 'cpu', id, initial, final, exporterDelta, linuxDelta, difference, cpuPercent };
      evidence.push(result);
      console.log('S09 CPU:', JSON.stringify(result));
      for (const sample of [initial, final]) {
        expect.soft(sample.user).toBeGreaterThanOrEqual(0);
        expect.soft(sample.system).toBeGreaterThanOrEqual(0);
      }
      expect.soft(exporterDelta, 'Exporter CPU counter must not decrease').toBeGreaterThanOrEqual(0);
      expect.soft(linuxDelta, 'Linux CPU time must not decrease').toBeGreaterThanOrEqual(0);
      expect.soft(difference, 'CPU time increment mismatch').toBeLessThanOrEqual(5);
      expect.soft(cpuPercent).toBeGreaterThanOrEqual(0);
    });

    await test.step('Compare exported process uptime with Linux elapsed time', async () => {
      expect(await pid()).toBe(id);
      const linuxElapsed = Number(await linux(['ps', '-p', String(id), '-o', 'etimes=']));
      const start = await get('oldest_start_time_seconds');
      const now = Number(await linux(['date', '+%s']));
      const uptime = now - start;
      const difference = Math.abs(uptime - linuxElapsed);
      const result = { phase: 'uptime', id, start, now, uptime, linuxElapsed, difference };
      evidence.push(result);
      console.log('S09 Uptime:', JSON.stringify(result));
      expect(await pid()).toBe(id);
      expect.soft(uptime).toBeGreaterThan(0);
      expect.soft(difference, 'Process uptime mismatch').toBeLessThanOrEqual(60);
    });
  } finally {
    await testInfo.attach('process-evidence', {
      body: JSON.stringify(evidence, null, 2),
      contentType: 'application/json'
    });
  }
});

test('S10 - Validate backend thread monitoring', async ({request}, testInfo)=>{
  test.setTimeout(120000);
  await allure.epic("Navia Server Monitoring");
  await allure.severity("normal");
  await allure.feature('Process and threads');
  await allure.description('Validate process and thread metrics against independent Linux observations.');
  const p = new PrometheusClient(request);
  const evidence: unknown[] = [];
  try {
    const { id } = await test.step('Verify backend and process exporter availability', async () => {
      const id = await pid();
      expect(await p.querySingleValue('up{job="process"}')).toBe(1);
      return { id };
    });
    await test.step('Reconcile Linux thread count, task IDs and exporter metrics', async () => {
      await expect(async()=>{
        const status = await linux(['cat',`/proc/${id}/status`]);
        const match = status.match(/^Threads:\s+(\d+)/m);
        expect(match).not.toBeNull();
        const threads = Number(match![1]);
        const psThreads = Number(await linux(['ps','-p',String(id),'-o','nlwp=']));
        const taskIds = (await linux(['ls','-1',`/proc/${id}/task`])).split(/\s+/);
        const exported = await p.querySingleValue(`namedprocess_namegroup_num_threads{${selector}}`);
        const count = await p.querySingleValue(`namedprocess_namegroup_num_procs{${selector}}`);
        const systemThreads = (await linux(['ps','-eL','-o','lwp='])).split(/\s+/).length;
        const result = {id,threads,psThreads,taskIds,exported,count,systemThreads};
        evidence.push(result); console.log('S10:',JSON.stringify(result));
        expect(count).toBe(1);
        expect(threads).toBeGreaterThan(0);
        expect(psThreads).toBe(threads); expect(taskIds.length).toBe(threads);
        expect(exported).toBe(threads); expect(systemThreads).toBeGreaterThanOrEqual(threads);
        expect(await pid()).toBe(id);
      }).toPass({timeout:60000,intervals:[5000]});
    });
  } finally { await testInfo.attach('thread-evidence',{body:JSON.stringify(evidence,null,2),contentType:'application/json'}); }
});
