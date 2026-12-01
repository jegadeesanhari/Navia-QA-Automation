import * as allure from 'allure-js-commons';
import { test, expect } from "../utils/guardedTest";
import { type TestInfo } from "@playwright/test";
import { readFileSync } from 'node:fs';
import { GrafanaClient } from '../clients/GrafanaClient';

type Target = { expr: string; refId: string };
type Panel = { id: number; title: string; type: string; targets: Target[]; fieldConfig: { defaults: { unit: string; thresholds?: unknown } } };
const source = JSON.parse(readFileSync('monitoring/grafana/dashboards/navia-server-monitoring.json','utf8'));
const attach = (info: TestInfo, name: string, value: unknown) => info.attach(name,{body:JSON.stringify(value,null,2),contentType:'application/json'});

test('S13 - Grafana dashboard configuration and live historical metrics', async ({request}, info) => {
  test.setTimeout(180000);
  await allure.epic("Navia Server Monitoring");
  await allure.severity("normal");
  await allure.feature('Dashboard');
  await allure.description('Validate deployed dashboard and live and historical metrics through Grafana API.');
  const g = new GrafanaClient(request);
  const evidence: unknown[] = [];
  try {
    await test.step('Verify Grafana and Prometheus datasource health', async () => {
      expect((await g.health()).database).toBe('ok');
      expect((await g.datasourceHealth()).status).toBe('OK');
    });
    const { d } = await test.step('Verify deployed dashboard identity, refresh and panel count', async () => {
      const {dashboard:d} = await g.dashboard();
      await attach(info,'Deployed dashboard JSON',d);
      expect(d.title).toBe('Navia - Server Monitoring');
      expect(d.refresh).toBe('15s');
      expect(d.time).toMatchObject({from:'now-6h',to:'now'});
      expect(d.panels).toHaveLength(25);
      return { d };
    });
    const now = Math.floor(Date.now()/1000);
    const failures: string[] = [];
    for (const expected of source.panels as Panel[]) {
      await test.step(expected.title, async () => {
        const p = (d.panels as Panel[]).find(x=>x.id===expected.id);
        expect.soft(p?.title).toBe(expected.title);
        expect.soft(p?.type).toBe(expected.type);
        expect.soft(p?.fieldConfig.defaults.unit).toBe(expected.fieldConfig.defaults.unit);
        expect.soft(p?.targets.map(t=>t.expr)).toEqual(expected.targets.map(t=>t.expr));
        for (const target of expected.targets) {
          try {
            const live = await g.query(target.expr,now);
            const history = await g.range(target.expr,now);
            expect(live.status).toBe('success');
            expect(history.status).toBe('success');
            const optional = expected.title === 'Disk latency (active operations)';
            const values = live.data.result as {value:[number,string]}[];
            const series = history.data.result as {values:[number,string][]}[];
            if (!optional) {
              expect(values.length).toBeGreaterThan(0);
              expect(series.some(s=>s.values.length>1)).toBe(true);
            }
            for (const v of values) expect(Number.isFinite(Number(v.value[1]))).toBe(true);
            if (expected.title==='Backend status') expect(Number(values[0].value[1])).toBe(1);
            if (expected.title==='Logical CPU count') expect(Number(values[0].value[1])).toBe(Number(process.env.EXPECTED_CPU_CORES||2));
            if (['Host CPU','Host RAM','Root filesystem'].includes(expected.title)) for(const v of values) {expect(Number(v.value[1])).toBeGreaterThanOrEqual(0);expect(Number(v.value[1])).toBeLessThanOrEqual(100);}
            evidence.push({panel:expected.title,expr:target.expr,unit:expected.fieldConfig.defaults.unit,live:values,history:series.map(s=>({count:s.values.length,first:s.values[0],last:s.values[s.values.length-1]})),optional});
          } catch(e) { failures.push(`${expected.title}: ${target.expr}: ${String(e)}`); }
        }
      });
    }
    expect(failures,failures.join('\n')).toEqual([]);
  } finally { await attach(info,'Panel queries and metric evidence',evidence); }
});
