import { MonitoringReadiness } from "../utils/MonitoringReadiness";
import * as allure from 'allure-js-commons';
import {test,expect} from '../utils/guardedTest';
import { WorkloadController } from '../utils/WorkloadController';
import {PrometheusClient} from '../clients/PrometheusClient';
import {AlertmanagerClient} from '../clients/AlertmanagerClient';
import {NotificationClient} from '../clients/NotificationClient';
import {LinuxCommand} from '../utils/LinuxCommand';
const cases=[{name:'Warning',target:65,min:60,max:70,severity:'warning'},{name:'High',target:75,min:70,max:80,severity:'high'},{name:'Critical',target:82,min:80,max:100,severity:'critical'}];
for(const s of cases) test(`S12 - RAM ${s.name} alert and recovery`,async({request},info)=>{
  test.setTimeout(1800000);
  await allure.epic("Navia Server Monitoring");
  await allure.severity("critical");
  await allure.feature('RAM alerts');
  await allure.description('Validate severity thresholds, persistence, notification and recovery.');
  const p=new PrometheusClient(request), a=new AlertmanagerClient(request), n=new NotificationClient(request);
  const name=`RAMUsage${s.name}`, since=new Date().toISOString(), evidence:unknown[]=[];
  const all='ALERTS{alertname=~"RAMUsageWarning|RAMUsageHigh|RAMUsageCritical"}';
  async function ram(phase: string): Promise<number | null> {
    const rows = await p.query('navia:ram_usage_percent');
    if (!rows.length) {
      evidence.push({phase, event: 'Missing RAM metric', time: new Date().toISOString()});
      console.warn(`${phase}: RAM metric unavailable`);
      return null;
    }
    expect(rows).toHaveLength(1);
    const value = Number(rows[0].value[1]);
    expect(Number.isFinite(value)).toBe(true);
    evidence.push({phase,value,time:new Date().toISOString()});
    console.log(phase,value);
    return value;
  }
  try {
    await test.step('Verify normal RAM and configured three-minute alert rule', async () => {
      await expect.poll(async()=>{const v=await ram('baseline'); return v!==null && v<40;},{timeout:90000,intervals:[5000]}).toBe(true);
      await MonitoringReadiness.waitForAlertsToClear(p,a,"RAMUsage");
      expect(await p.query(all)).toHaveLength(0);
      expect((await a.getAlerts()).filter(x=>/^RAMUsage/.test(x.labels.alertname))).toHaveLength(0);
      await n.getNotifications();
      const rule=(await p.getRuleGroups()).flatMap(g=>g.rules).find(r=>r.name===name);
      expect(rule?.duration).toBe(180); expect(rule?.health).toBe('ok'); expect(rule?.labels.severity).toBe(s.severity); evidence.push({rule});
    });
    const { allocation } = await test.step('Calculate safe allocation for selected RAM severity', async () => {
      const m=await LinuxCommand.run(['cat','/proc/meminfo']); expect(m.exitCode).toBe(0);
      const total=Number(m.stdout.match(/^MemTotal:\s+(\d+)/m)?.[1])/1024;
      const available=Number(m.stdout.match(/^MemAvailable:\s+(\d+)/m)?.[1])/1024;
      const allocation=Math.floor(available-total*(1-s.target/100));
      expect(allocation).toBeGreaterThan(0); expect(allocation).toBeLessThanOrEqual(1024); expect(available-allocation).toBeGreaterThanOrEqual(320);
      evidence.push({total,available,allocation});
      console.log("RAM workload configuration:", {
        totalMiB: total, availableMiB: available,
        allocationMiB: allocation, targetPercent: s.target
      });
      return { allocation };
    });
    const { workload } = await test.step('Start bounded memory workload', async () => {
      const workload=await WorkloadController.start("ram",s.target,allocation,Number(process.env.EXPECTED_CPU_CORES || 2));
      return { workload };
    });
    let fingerprint='', startsAt='';
    try {
      await test.step('Verify RAM reaches selected severity band', async () => {
        await expect.poll(async()=>{await workload.assertRunning(); const v=await ram('load'); return v!==null&&v>=s.min&&v<s.max;},{timeout:420000,intervals:[5000]}).toBe(true);
      });
      await test.step('Verify alert fires after sustained threshold breach', async () => {
        let previousActiveAt = "";
        await expect.poll(async () => {
          await workload.assertRunning();
          const v = await ram("alert");
          if (v === null) return false;
          const alert = (await p.getAlerts()).find(x => x.labels.alertname === name);
          if (!alert) {
            console.log(`${name}: Inactive - waiting for threshold`);
            if (previousActiveAt) console.log("Alert persistence timer reset");
            previousActiveAt = "";
            evidence.push({state: "inactive", value: v, timestamp: new Date().toISOString()});
            return false;
          }
          if (previousActiveAt !== alert.activeAt) {
            console.log("New alert activation:", alert.activeAt);
            previousActiveAt = alert.activeAt;
          }
          const elapsedSeconds = (Date.now() - Date.parse(alert.activeAt)) / 1000;
          console.log("Alert status:", {name, state: alert.state, activeAt: alert.activeAt, elapsedSeconds, ramUsage: v});
          evidence.push({alert, elapsedSeconds, timestamp: new Date().toISOString()});
          return alert.state === "firing" && elapsedSeconds >= 180 && v >= s.min && v < s.max;
        }, {timeout: 390000, intervals: [5000]}).toBe(true);
      });
      await test.step('Verify Alertmanager receives correct severity', async () => {
        await expect.poll(async()=>{await workload.assertRunning(); return a.isAlertActive(name);},{timeout:30000,intervals:[3000]}).toBe(true);
        const alert=await a.getAlertByName(name); expect(alert?.labels.severity).toBe(s.severity); startsAt=alert!.startsAt;
      });
      await test.step('Verify matching firing webhook notification', async () => {
        await expect.poll(async()=>{await workload.assertRunning(); const matches=await n.getMatchingNotifications(name,'firing',since); const match=matches.flatMap(x=>x.payload.alerts).find(x=>x.labels.alertname===name&&x.status==='firing'&&x.labels.severity===s.severity&&Date.parse(x.startsAt)===Date.parse(startsAt)); if(match){fingerprint=match.fingerprint;evidence.push({matches});} return Boolean(fingerprint);},{timeout:45000,intervals:[3000]}).toBe(true);
      });
    } finally {
      try {
      await test.step('Stop bounded workload and record execution result', async () => {
        const result = await workload.stop();
        evidence.push(result);
        console.log("RAM workload result:", result);
        expect.soft(result.error).toBeNull();
        expect.soft(result.result?.exitCode, result.result?.stderr || "RAM workload failed").toBe(0);
        expect.soft(result.result?.stdout).toContain("Memory released");
      });
      } finally {
      await test.step('Restore RAM and clear previous alerts even after failure', async () => {
        try {
          await expect.poll(async()=>{const v=await ram('cleanup'); return v!==null && v<40;},{timeout:120000,intervals:[5000]}).toBe(true);
        } catch(error) { expect.soft(false, `RAM cleanup failed: ${String(error)}`).toBe(true); }
        try {
          await MonitoringReadiness.waitForAlertsToClear(p,a,'RAMUsage');
        } catch(error) { expect.soft(false, `Alert cleanup failed: ${String(error)}`).toBe(true); }
      });
      }
    }
    await test.step('Verify RAM returns below baseline safety threshold', async () => {
      await expect.poll(async()=>{const v=await ram('recovery'); return v!==null && v<40;},{timeout:90000,intervals:[5000]}).toBe(true);
    });
    await test.step('Verify RAM alert clears in both monitoring systems', async () => {
      await expect.poll(async()=>(await p.query(all)).length,{timeout:60000,intervals:[5000]}).toBe(0);
      await expect.poll(()=>a.isAlertActive(name),{timeout:60000,intervals:[5000]}).toBe(false);
    });
    await test.step('Verify matching resolved webhook notification', async () => {
      await expect.poll(async()=>{const matches=await n.getMatchingNotifications(name,'resolved',since); const ok=matches.flatMap(x=>x.payload.alerts).some(x=>x.labels.alertname===name&&x.status==='resolved'&&x.fingerprint===fingerprint&&Date.parse(x.startsAt)===Date.parse(startsAt)); if(ok)evidence.push({matches}); return ok;},{timeout:90000,intervals:[5000]}).toBe(true);
    });
  } finally {await info.attach('ram-alert-evidence',{body:JSON.stringify(evidence,null,2),contentType:'application/json'});}
});
