import { MonitoringReadiness } from "../utils/MonitoringReadiness";
import * as allure from 'allure-js-commons';

import { test, expect } from "../utils/guardedTest";
import { PrometheusClient } from "../clients/PrometheusClient";
import { LinuxCommand } from "../utils/LinuxCommand";

test.describe("Server CPU Monitoring", () => {

    test("S02 - Validate overall CPU utilization", async ({
        request
    }, testInfo) => {

        test.setTimeout(420000);

        await allure.epic("Navia Server Monitoring");

        await allure.severity("normal");

        await allure.feature('Host CPU');

        await allure.description('Validate CPU utilization, logical core metrics and recovery.');

        const prometheus = new PrometheusClient(request);

        const query =
            '100 * (1 - avg(rate(' +
            'node_cpu_seconds_total{mode="idle",job="node"}[1m]' +
            ')))';

        const samples: {
            timestamp: string;
            phase: string;
            cpuUsagePercent: number;
        }[] = [];

        async function readCPU(phase: string): Promise<number> {

            const usage =
                await prometheus.querySingleValue(query);

            samples.push({
                timestamp: new Date().toISOString(),
                phase,
                cpuUsagePercent: usage
            });

            console.log(
                `${phase}: ${usage.toFixed(2)}%`
            );

            expect(usage).toBeGreaterThanOrEqual(0);
            expect(usage).toBeLessThanOrEqual(100);

            return usage;
        }

        try {

            // Step 1: Measure baseline CPU
const { baseline } = await test.step('Establish idle host CPU baseline', async () => {

              await MonitoringReadiness.waitForIdleCPU(prometheus);
              await expect.poll(() => readCPU("Baseline readiness"), {timeout:120000, intervals:[5000]}).toBeLessThan(20);
              const baseline = await readCPU("Baseline");

              expect(
                  baseline,
                  "CPU must be sufficiently idle before workload"
              ).toBeLessThan(20);
  return { baseline };
});

            // Step 2: Start controlled CPU workload
const { workload } = await test.step('Start bounded 50% CPU workload', async () => {

              const workload = LinuxCommand.run([
                  "stress-ng",
                  "--cpu", "2",
                  "--cpu-load", "50",
                  "--timeout", "90s",
                  "--metrics-brief"
              ]).then(
                  result => ({ result, error: null }),
                  error => ({ result: null, error })
              );

              console.log("CPU workload started");
  return { workload };
});

            // Step 3: Validate CPU increase

            try {

                await test.step('Verify CPU utilization rises under load', async () => {
                  await expect.poll(
                      async () => readCPU("Under workload"),
                      {
                          message: "CPU utilization should increase",
                          timeout: 75000,
                          intervals: [5000]
                      }
                  ).toBeGreaterThanOrEqual(
                      Math.max(30, baseline + 20)
                  );
                });

            } finally {

                // Always wait for the bounded workload to finish
await test.step('Wait for workload completion and preserve execution evidence', async () => {

                  const outcome = await workload;

                  if (outcome.error) {
                      throw outcome.error;
                  }

                  const result = outcome.result!;

                  await testInfo.attach("CPU stress execution", {
                      body: JSON.stringify(result, null, 2),
                      contentType: "application/json"
                  });

                  expect(result.exitCode).toBe(0);

                  console.log("CPU workload completed");
});
            }

            // Step 4: Validate CPU recovery

            await test.step('Verify host CPU returns to baseline', async () => {
              await expect.poll(
                  async () => readCPU("Recovery"),
                  {
                      message: "CPU should recover after workload",
                      timeout: 90000,
                      intervals: [5000]
                  }
              ).toBeLessThanOrEqual(baseline + 10);

              console.log("S02 - CPU monitoring validated");
            });

        } finally {

            // Preserve evidence even when assertions fail

            await testInfo.attach("CPU utilization evidence", {
                body: JSON.stringify({
                    query,
                    samples
                }, null, 2),
                contentType: "application/json"
            });
        }
    });

        test("S03 - Validate individual logical CPU utilization", async ({
        request
    }, testInfo) => {

        test.setTimeout(480000);

        await allure.epic("Navia Server Monitoring");

        await allure.severity("normal");

        await allure.feature('Host CPU');

        await allure.description('Validate CPU utilization, logical core metrics and recovery.');

        const prometheus = new PrometheusClient(request);

        const perCoreQuery =
            '100 * (1 - rate(' +
            'node_cpu_seconds_total{mode="idle",job="node"}[1m]' +
            '))';

        const cpuModeQuery =
            '100 * rate(node_cpu_seconds_total' +
            '{job="node",mode=~"idle|user|system"}[1m])';

        const loadAverageQuery =
            '{__name__=~"node_load1|node_load5|node_load15",' +
            'job="node"}';

        const samples: {
            timestamp: string;
            phase: string;
            utilization: Record<string, number>;
        }[] = [];

        // Reusable function to retrieve individual CPU usage

        async function readPerCoreCPU(
            phase: string
        ): Promise<Record<string, number>> {

            const results =
                await prometheus.query(perCoreQuery);

            expect(results.length).toBeGreaterThan(0);

            const utilization: Record<string, number> = {};

            for (const result of results) {

                const cpu = result.metric.cpu;
                const value = Number(result.value[1]);

                expect(cpu).toBeDefined();
                expect(Number.isFinite(value)).toBe(true);

                expect(value).toBeGreaterThanOrEqual(0);
                expect(value).toBeLessThanOrEqual(100);

                utilization[cpu] = value;

                console.log(
                    `${phase} - CPU ${cpu}: ${value.toFixed(2)}%`
                );
            }

            samples.push({
                timestamp: new Date().toISOString(),
                phase,
                utilization
            });

            return utilization;
        }

        try {

            // Step 1: Identify logical CPUs from Linux
const { osCpuIds } = await test.step('Discover logical CPUs from Linux', async () => {

              const cpuInfo = await LinuxCommand.run([
                  "lscpu", "-p=CPU"
              ]);

              expect(cpuInfo.exitCode).toBe(0);

              const osCpuIds = cpuInfo.stdout
                  .split(/\r?\n/)
                  .map(line => line.trim())
                  .filter(line => /^\d+$/.test(line))
                  .sort();

              expect(osCpuIds.length)
                  .toBeGreaterThanOrEqual(2);

              console.log(
                  `OS logical CPU count: ${osCpuIds.length}`
              );

              console.log(
                  `OS CPU IDs: ${osCpuIds.join(", ")}`
              );

              await testInfo.attach("Linux CPU information", {
                  body: cpuInfo.stdout,
                  contentType: "text/plain"
              });
  return { osCpuIds };
});

            // Step 2: Validate Prometheus CPU count and labels
const { baseline, targetCpu, comparisonCpu } = await test.step('Match monitored CPU labels and establish idle baseline', async () => {

              await expect.poll(async () => {
                  const cores = await readPerCoreCPU("Baseline readiness");
                  return Object.keys(cores).sort().join(",") === osCpuIds.join(",") && Object.values(cores).every(v => v < 20);
              }, {timeout:120000, intervals:[5000]}).toBe(true);
              const baseline = await readPerCoreCPU("Baseline");

              const prometheusCpuIds =
                  Object.keys(baseline).sort();

              expect(prometheusCpuIds).toEqual(osCpuIds);

              console.log(
                  `Prometheus CPU count: ${prometheusCpuIds.length}`
              );

              console.log("CPU labels match Linux OS");

              const targetCpu = osCpuIds[0];
              const comparisonCpu = osCpuIds[1];

              expect(baseline[targetCpu]).toBeLessThan(20);
              expect(baseline[comparisonCpu]).toBeLessThan(20);
  return { baseline, targetCpu, comparisonCpu };
});

            // Step 3: Validate CPU modes
await test.step('Validate user, system and idle CPU modes', async () => {

              const cpuModes =
                  await prometheus.query(cpuModeQuery);

              await testInfo.attach("CPU mode evidence", {
                  body: JSON.stringify(cpuModes, null, 2),
                  contentType: "application/json"
              });

              expect(cpuModes.length)
                  .toBe(osCpuIds.length * 3);

              for (const cpu of osCpuIds) {

                  const modes = cpuModes
                      .filter(result => result.metric.cpu === cpu)
                      .map(result => result.metric.mode)
                      .sort();

                  expect(modes).toEqual([
                      "idle", "system", "user"
                  ]);
              }

              for (const result of cpuModes) {

                  const value = Number(result.value[1]);

                  expect(Number.isFinite(value)).toBe(true);
                  expect(value).toBeGreaterThanOrEqual(0);
                  expect(value).toBeLessThanOrEqual(100);
              }

              console.log("CPU user/system/idle modes validated");
});

            // Step 4: Validate load averages
await test.step('Validate one, five and fifteen minute load averages', async () => {

              const loadAverages =
                  await prometheus.query(loadAverageQuery);

              await testInfo.attach("Load average evidence", {
                  body: JSON.stringify(loadAverages, null, 2),
                  contentType: "application/json"
              });

              expect(
                  loadAverages
                      .map(result => result.metric.__name__)
                      .sort()
              ).toEqual([
                  "node_load1",
                  "node_load15",
                  "node_load5"
              ]);

              for (const result of loadAverages) {

                  const value = Number(result.value[1]);

                  expect(Number.isFinite(value)).toBe(true);
                  expect(value).toBeGreaterThanOrEqual(0);

                  console.log(
                      `${result.metric.__name__}: ${value}`
                  );
              }
});

            // Step 5: Start core-specific workload
const { workload } = await test.step('Start workload pinned to one logical CPU', async () => {

              const workload = LinuxCommand.run([
                  "taskset",
                  "-c", targetCpu,
                  "stress-ng",
                  "--cpu", "1",
                  "--cpu-load", "90",
                  "--timeout", "90s",
                  "--metrics-brief"
              ]).then(
                  result => ({ result, error: null }),
                  error => ({ result: null, error })
              );

              console.log(
                  `Core-specific workload started on CPU ${targetCpu}`
              );
  return { workload };
});

            try {

                // Step 6: Validate uneven CPU utilization
const { underLoad } = await test.step('Verify targeted CPU rises relative to comparison CPU', async () => {

                  let underLoad: Record<string, number> = {};

                  await expect.poll(
                      async () => {

                          underLoad =
                              await readPerCoreCPU("Under workload");

                          const targetUsage =
                              underLoad[targetCpu];

                          const comparisonUsage =
                              underLoad[comparisonCpu];

                          return (
                              targetUsage >= 70 &&
                              targetUsage - comparisonUsage >= 40
                          );
                      },
                      {
                          message: "Target CPU should show higher utilization",
                          timeout: 75000,
                          intervals: [5000]
                      }
                  ).toBe(true);

                  console.log(
                      `CPU utilization difference: ${
                          (
                              underLoad[targetCpu] -
                              underLoad[comparisonCpu]
                          ).toFixed(2)
                      } percentage points`
                  );
  return { underLoad };
});

                // Step 7: Independent OS comparison
await test.step('Cross-check per-core utilization with Linux mpstat', async () => {

                  const mpstat = await LinuxCommand.run([
                      "env",
                      "LC_ALL=C",
                      "mpstat",
                      "-P", "ALL",
                      "1", "5"
                  ]);

                  await testInfo.attach("mpstat workload evidence", {
                      body: JSON.stringify(mpstat, null, 2),
                      contentType: "application/json"
                  });

                  expect(mpstat.exitCode).toBe(0);

                  const osUtilization: Record<string, number> = {};

                  for (const line of mpstat.stdout.split(/\r?\n/)) {

                      if (!line.trim().startsWith("Average:")) {
                          continue;
                      }

                      const columns = line.trim().split(/\s+/);

                      const cpu = columns[1];

                      if (!/^\d+$/.test(cpu)) {
                          continue;
                      }

                      const idle =
                          Number(columns[columns.length - 1]);

                      expect(Number.isFinite(idle)).toBe(true);
                      expect(idle).toBeGreaterThanOrEqual(0);
                      expect(idle).toBeLessThanOrEqual(100);

                      osUtilization[cpu] = 100 - idle;
                  }

                  expect(Object.keys(osUtilization).sort())
                      .toEqual(osCpuIds);

                  const prometheusComparison =
                      await readPerCoreCPU("OS comparison");

                  await testInfo.attach("Prometheus vs mpstat", {
                      body: JSON.stringify({
                          prometheus: prometheusComparison,
                          mpstat: osUtilization
                      }, null, 2),
                      contentType: "application/json"
                  });

                  for (const cpu of osCpuIds) {

                      const difference = Math.abs(
                          prometheusComparison[cpu] -
                          osUtilization[cpu]
                      );

                      console.log(
                          `CPU ${cpu} - ` +
                          `Prometheus: ${prometheusComparison[cpu].toFixed(2)}%, ` +
                          `mpstat: ${osUtilization[cpu].toFixed(2)}%, ` +
                          `Difference: ${difference.toFixed(2)} pp`
                      );

                      expect(difference)
                          .toBeLessThanOrEqual(15);
                  }

                  expect(osUtilization[targetCpu])
                      .toBeGreaterThanOrEqual(70);

                  expect(
                      osUtilization[targetCpu] -
                      osUtilization[comparisonCpu]
                  ).toBeGreaterThanOrEqual(40);
});

            } finally {

                // Always wait for workload termination
await test.step('Wait for pinned workload to finish and capture evidence', async () => {

                  const outcome = await workload;

                  if (outcome.error) {
                      throw outcome.error;
                  }

                  const result = outcome.result!;

                  await testInfo.attach("Core workload execution", {
                      body: JSON.stringify(result, null, 2),
                      contentType: "application/json"
                  });

                  expect(result.exitCode).toBe(0);

                  console.log("Core-specific workload completed");
});
            }

            // Step 8: Validate CPU recovery

            await test.step('Verify all logical CPUs recover', async () => {
              await expect.poll(
                  async () => {

                      const recovery =
                          await readPerCoreCPU("Recovery");

                      return osCpuIds.every(
                          cpu => recovery[cpu] <= baseline[cpu] + 10
                      );
                  },
                  {
                      message: "Individual CPUs should recover after workload",
                      timeout: 90000,
                      intervals: [5000]
                  }
              ).toBe(true);

              console.log("S03 - Individual CPU monitoring validated");
            });

        } finally {

            // Preserve evidence even when the test fails

            await testInfo.attach("Individual CPU utilization evidence", {
                body: JSON.stringify({
                    perCoreQuery,
                    cpuModeQuery,
                    loadAverageQuery,
                    samples
                }, null, 2),
                contentType: "application/json"
            });
        }
    });
});
