import * as allure from 'allure-js-commons';
import { test, expect } from "../utils/guardedTest";
import { PrometheusClient } from '../clients/PrometheusClient';
import { LinuxCommand } from '../utils/LinuxCommand';

test('S08 - Validate disk I/O monitoring', async ({ request }, testInfo) => {
  test.setTimeout(240000);
  await allure.epic("Navia Server Monitoring");
  await allure.severity("normal");
  await allure.feature('Disk I/O');
  await allure.description('Validate disk counters and derived metrics using bounded read/write activity.');
  const prometheus = new PrometheusClient(request);
  const evidence: unknown[] = [];
  async function linux(args: string[]) {
    const r = await LinuxCommand.run(args);
    expect(r.exitCode, r.stderr).toBe(0);
    return r.stdout.trim();
  }
  const device = (await linux(['findmnt', '-no', 'SOURCE', '/'])).split('/').pop()!;
  expect(device).toMatch(/^[a-zA-Z0-9_-]+$/);
  const names = ['read_bytes_total','written_bytes_total','reads_completed_total','writes_completed_total','read_time_seconds_total','write_time_seconds_total','io_time_seconds_total'] as const;
  async function snapshot(phase: string) {
    const rows = await prometheus.query(`{job="node",device="${device}",__name__=~"node_disk_(${names.join('|')})"}`);
    const values = names.map(n => {
      const matches = rows.filter(r => r.metric.__name__ === `node_disk_${n}`);
      expect(matches.length).toBe(1);
      const v = Number(matches[0].value[1]);
      expect(Number.isFinite(v) && v >= 0).toBe(true);
      return v;
    });
    const timestamp = await prometheus.querySingleValue(`timestamp(node_disk_read_bytes_total{job="node",device="${device}"})`);
    const os = await linux(['cat', `/sys/class/block/${device}/stat`]);
    evidence.push({phase, timestamp, values, names, linuxDiskStat: os});
    return {timestamp, values};
  }
  try {
    const { before } = await test.step('Verify exporter availability and capture baseline disk counters', async () => {
      expect(await prometheus.querySingleValue('up{job="node"}')).toBe(1);
      const before = await snapshot('baseline');
      return { before };
    });
    // Use a bounded file on the Linux root filesystem, not /tmp (tmpfs).
    await test.step('Perform bounded direct disk write and read and remove temporary file', async () => {
      const directory = '/var/tmp';
      expect(await linux(['findmnt','-no','SOURCE','-T',directory])).toBe(await linux(['findmnt','-no','SOURCE','/']));
      const capacity = await linux(['df','-B1','--output=avail',directory]);
      expect(Number(capacity.split(/\s+/).pop())).toBeGreaterThan(536870912);
      const path = await linux(['mktemp','/var/tmp/.navia-io.XXXXXX']);
      try {
        expect(path).toMatch(/^\/var\/tmp\/\.navia-io\.[a-zA-Z0-9]+$/);
        for (const args of [
          ['dd','if=/dev/zero',`of=${path}`,'bs=1M','count=64','oflag=direct','conv=fsync'],
          ['dd',`if=${path}`,'of=/dev/null','bs=1M','iflag=direct']
        ]) {
          const workload = await LinuxCommand.run(args);
          evidence.push({workload});
          expect(workload.exitCode, workload.stderr).toBe(0);
        }
      } finally {
        await linux(['rm','-f','--',path]);
      }
    });
    const { after } = await test.step('Verify fresh disk counters reflect the read and write workload', async () => {
      let after = before;
      await expect(async () => {
        after = await snapshot('post-workload');
        expect(after.timestamp).toBeGreaterThan(before.timestamp);
        expect(after.values[0]-before.values[0]).toBeGreaterThanOrEqual(64*1024*1024);
        expect(after.values[1]-before.values[1]).toBeGreaterThanOrEqual(64*1024*1024);
        expect(after.values[2]).toBeGreaterThan(before.values[2]);
        expect(after.values[3]).toBeGreaterThan(before.values[3]);
      }).toPass({timeout:90000, intervals:[5000]});
      return { after };
    });
    await test.step('Calculate and validate throughput, IOPS, latency and utilization', async () => {
      const d = after.values.map((v,i)=>v-before.values[i]);
      for(const v of d) expect(v).toBeGreaterThanOrEqual(0);
      const seconds = after.timestamp-before.timestamp;
      const metrics = {device, seconds, readBytesPerSecond:d[0]/seconds, writeBytesPerSecond:d[1]/seconds, readIOPS:d[2]/seconds, writeIOPS:d[3]/seconds, readLatencyMs:1000*d[4]/d[2], writeLatencyMs:1000*d[5]/d[3], utilizationPercent:100*d[6]/seconds};
      for(const v of Object.values(metrics).filter(v=>typeof v==='number')) expect(Number.isFinite(v) && Number(v)>=0).toBe(true);
      evidence.push(metrics);
      console.log('S08 disk I/O:', JSON.stringify(metrics));
    });
  } finally {
    await testInfo.attach('disk-io-evidence',{body:JSON.stringify(evidence,null,2),contentType:'application/json'});
  }
});
