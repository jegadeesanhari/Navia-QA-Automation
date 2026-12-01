import { MonitoringReadiness } from "../utils/MonitoringReadiness";
import * as allure from 'allure-js-commons';
import { test, expect } from "../utils/guardedTest";
import {PrometheusClient} from '../clients/PrometheusClient';

test('S11 - Concurrent HTTP workload and recovery', async ({request}, info) => {
  test.setTimeout(480000);
  await allure.epic("Navia Server Monitoring");
  await allure.severity("normal");
  await allure.feature('Backend concurrency');
  await allure.description('Validate backend availability and process metrics during concurrent HTTP traffic.');
  const p = new PrometheusClient(request);
  const url = (process.env.BACKEND_URL || 'http://localhost:8000') + '/health';
  const selector = 'job="process",groupname="navia-backend"';
  const evidence: unknown[] = [];
  async function sample(phase: string) {
    const cpu = await p.querySingleValue(`100 * sum(rate(namedprocess_namegroup_cpu_seconds_total{${selector}}[1m]))`);
    const threads = await p.querySingleValue(`namedprocess_namegroup_num_threads{${selector}}`);
    const probe = await p.querySingleValue('probe_success{job="navia-backend"}');
    const duration = await p.querySingleValue('probe_duration_seconds{job="navia-backend"}');
    const row = {phase, timestamp:new Date().toISOString(),cpu,threads,probe,duration};
    evidence.push(row); console.log(row);
    expect(Number.isFinite(cpu) && cpu >= 0).toBe(true);
    expect(Number.isInteger(threads) && threads > 0).toBe(true);
    expect(probe).toBe(1); expect(duration).toBeGreaterThanOrEqual(0);
    return row;
  }
  async function load(concurrency:number) {
    const end = Date.now()+60000;
    let count=0, failures=0, maxMs=0, sumMs=0;
    const workers = Array.from({length:concurrency}, async()=>{
      while(Date.now()<end) {
        const start=Date.now();
        try { const r=await request.get(url,{timeout:5000});
          if(r.status()!==200 || (await r.json()).status!=='UP') failures++;
          await r.dispose();
        } catch { failures++; }
        const ms=Date.now()-start; count++; sumMs+=ms; maxMs=Math.max(maxMs,ms);
        await new Promise(r=>setTimeout(r,200));
      }
    });
    const done=Promise.allSettled(workers);
    try { while(Date.now()<end) { await sample(`load-${concurrency}`); await new Promise(r=>setTimeout(r,10000)); } }
    finally { await done; evidence.push({concurrency,count,failures,maxMs,meanMs:sumMs/Math.max(1,count)}); }
    expect(count).toBeGreaterThan(0); expect(failures).toBe(0);
  }
  try {
    const { baseline } = await test.step('Establish healthy backend and process baseline', async () => {
      const baseline=await sample('baseline');
      return { baseline };
    });
    await test.step('Maintain healthy backend with two concurrent workers', async () => { await load(2); });
    await test.step('Maintain healthy backend with eight concurrent workers', async () => { await load(8); });
    await test.step('Verify process CPU and threads recover after concurrent traffic', async () => {
      await expect.poll(async()=>{const s=await sample('recovery'); return s.threads===baseline.threads && s.cpu<=baseline.cpu+5;},{timeout:90000,intervals:[5000]}).toBe(true);
    });
    await test.step('Confirm backend remains healthy after workload', async () => {
      const r=await request.get(url); expect(r.status()).toBe(200); expect((await r.json()).status).toBe('UP'); await r.dispose();
    });
    await test.step('Verify host CPU returns to idle after traffic', async () => { await MonitoringReadiness.waitForIdleCPU(p); });
  } finally {await info.attach('concurrency-evidence',{body:JSON.stringify(evidence,null,2),contentType:'application/json'});}
});
