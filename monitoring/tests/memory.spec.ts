
import { MonitoringReadiness } from "../utils/MonitoringReadiness";
import * as allure from "allure-js-commons";
import { test, expect } from "../utils/guardedTest";
import { PrometheusClient } from "../clients/PrometheusClient";
import { LinuxCommand } from "../utils/LinuxCommand";

const MiB = 1024 * 1024;
const ramQuery = "navia:ram_usage_percent";

test("S05 - Validate RAM utilization and recovery", async (
  { request },
  testInfo
) => {

  test.setTimeout(720000);

  await allure.epic("Navia Server Monitoring");
  await allure.severity("normal");
  await allure.feature("Host memory");

  await allure.description(
    "Validate RAM and swap against Linux before, during and after controlled load."
  );

  const prometheus = new PrometheusClient(request);
  const evidence: unknown[] = [];

  // Read memory metrics directly from Linux
  async function readLinuxMemory() {

    const result = await LinuxCommand.run([
      "cat",
      "/proc/meminfo"
    ]);

    expect(result.exitCode, result.stderr).toBe(0);

    const values: Record<string, number> = {};

    for (const line of result.stdout.split(/\r?\n/)) {

      const match = line.match(/^(\w+):\s+(\d+)\s+kB/);

      if (match) {
        values[match[1]] = Number(match[2]) * 1024;
      }
    }

    for (const key of [
      "MemTotal",
      "MemAvailable",
      "SwapTotal",
      "SwapFree"
    ]) {
      expect(
        Number.isFinite(values[key]),
        `Missing Linux metric: ${key}`
      ).toBe(true);
    }

    return {
      total: values.MemTotal,
      available: values.MemAvailable,
      swapTotal: values.SwapTotal,
      swapFree: values.SwapFree
    };
  }

  // Read Prometheus metrics with bounded availability handling
  async function readMetric(query: string) {

    return MonitoringReadiness.readAvailableMetric(
      prometheus,
      query,
      () => {

        const diagnostic = {
          timestamp: new Date().toISOString(),
          event: "Missing Prometheus metric",
          query
        };

        evidence.push(diagnostic);

        console.warn(
          `Temporarily unavailable metric: ${query}`
        );
      }
    );
  }

  // Retrieve RAM and swap metrics from Prometheus
  async function readPrometheusMemory() {

    const metric = (name: string) =>
      readMetric(`node_memory_${name}_bytes{job="node"}`);

    const [
      total,
      available,
      swapTotal,
      swapFree,
      usage
    ] = await Promise.all([
      metric("MemTotal"),
      metric("MemAvailable"),
      metric("SwapTotal"),
      metric("SwapFree"),
      readMetric(ramQuery)
    ]);

    return {
      total,
      available,
      used: total - available,
      swapTotal,
      swapFree,
      swapUsed: swapTotal - swapFree,
      usage
    };
  }

  // Capture Linux and Prometheus measurements
  async function snapshot(phase: string) {

    const linux = await readLinuxMemory();
    const prom = await readPrometheusMemory();

    evidence.push({
      timestamp: new Date().toISOString(),
      phase,
      linux,
      prometheus: prom
    });

    const linuxUsage =
      100 * (1 - linux.available / linux.total);

    console.log(
      `${phase}: ` +
      `Prometheus ${prom.usage.toFixed(2)}%, ` +
      `Linux ${linuxUsage.toFixed(2)}%, ` +
      `swap used ${(prom.swapUsed / MiB).toFixed(2)} MiB`
    );

    return { linux, prom };
  }

  // Validate Linux and Prometheus metric agreement
  function validateMetrics(
    data: Awaited<ReturnType<typeof snapshot>>
  ) {

    const { linux, prom } = data;

    expect(prom.total).toBeGreaterThan(0);

    expect(prom.total).toBe(linux.total);

    expect(prom.available).toBeGreaterThanOrEqual(0);

    expect(prom.available).toBeLessThanOrEqual(prom.total);

    expect(
      Math.abs(prom.available - linux.available)
    ).toBeLessThanOrEqual(100 * MiB);

    expect(prom.usage).toBeGreaterThanOrEqual(0);

    expect(prom.usage).toBeLessThanOrEqual(100);

    expect(
      Math.abs(
        prom.usage - 100 * prom.used / prom.total
      )
    ).toBeLessThanOrEqual(2);

    expect(prom.swapTotal).toBe(linux.swapTotal);

    expect(prom.swapFree).toBeGreaterThanOrEqual(0);

    expect(prom.swapUsed).toBeGreaterThanOrEqual(0);

    expect(
      Math.abs(prom.swapFree - linux.swapFree)
    ).toBeLessThanOrEqual(16 * MiB);
  }

  try {

    // Step 1: Validate baseline and calculate safe allocation
    const {
      baseline,
      target,
      allocationMiB
    } = await test.step(
      "Verify RAM and swap baseline and safe workload headroom",
      async () => {

        await expect.poll(
          async () => {

            const data = await snapshot("Readiness");

            return (
              data.prom.usage < 40 &&
              data.linux.available >= 912 * MiB
            );
          },
          {
            timeout: 120000,
            intervals: [5000],
            message: "RAM must be ready before workload execution"
          }
        ).toBe(true);

        const baseline = await snapshot("Baseline");

        const allocationMiB = Math.min(
          400,
          Math.floor(
            baseline.prom.total / MiB *
            (58 - baseline.prom.usage) / 100
          )
        );

        expect(allocationMiB).toBeGreaterThanOrEqual(
          Math.ceil(
            baseline.prom.total / MiB * 0.17
          )
        );

        validateMetrics(baseline);

        expect(
          baseline.linux.available,
          "Insufficient memory headroom for workload"
        ).toBeGreaterThanOrEqual(
          (allocationMiB + 512) * MiB
        );

        const target = baseline.prom.usage + 15;

        const estimatedUsage =
          baseline.prom.usage +
          100 * allocationMiB * MiB /
          baseline.prom.total;

        expect(
          estimatedUsage,
          "Estimated workload should remain below RAM warning threshold"
        ).toBeLessThan(60);

        const allocationEvidence = {
          baselineUsage: baseline.prom.usage,
          totalMemoryMiB: baseline.prom.total / MiB,
          availableMemoryMiB: baseline.linux.available / MiB,
          allocationMiB,
          targetUsage: target,
          estimatedUsage,
          holdDurationSeconds: 90
        };

        evidence.push(allocationEvidence);

        console.log(
          "RAM workload configuration:",
          allocationEvidence
        );

        await testInfo.attach(
          "RAM workload configuration",
          {
            body: JSON.stringify(
              allocationEvidence,
              null,
              2
            ),
            contentType: "application/json"
          }
        );

        return {
          baseline,
          target,
          allocationMiB
        };
      }
    );

    // Step 2: Start controlled memory workload
    const { workload } = await test.step(
      `Start bounded ${allocationMiB} MiB memory workload`,
      async () => {

        const workload =
          MonitoringReadiness.memoryWorkload(
            allocationMiB,
            90
          ).then(
            result => ({
              result,
              error: null
            }),
            error => ({
              result: null,
              error
            })
          );

        return { workload };
      }
    );

    try {

      // Step 3: Validate memory utilization increase
      await test.step(
        "Verify RAM rises by at least 15 percentage points",
        async () => {

          await expect.poll(
            async () => {

              const data =
                await snapshot("Under workload");

              const linuxUsage =
                100 * (
                  1 -
                  data.linux.available /
                  data.linux.total
                );

              return (
                data.prom.usage >= target &&
                linuxUsage >= target &&
                Math.abs(
                  data.prom.available -
                  data.linux.available
                ) <= 100 * MiB &&
                Math.abs(
                  data.prom.usage -
                  100 * data.prom.used /
                  data.prom.total
                ) <= 2
              );
            },
            {
              timeout: 240000,
              intervals: [5000],
              message:
                "RAM utilization should increase by at least 15 percentage points"
            }
          ).toBe(true);

          console.log(
            "Required RAM utilization increase validated"
          );
        }
      );

    } finally {

      try {

        // Step 4: Wait for workload completion
        await test.step(
          "Wait for memory workload and capture execution evidence",
          async () => {

            const outcome = await workload;

            if (outcome.error || !outcome.result) {

              expect.soft(
                false,
                `Workload execution error: ${String(outcome.error)}`
              ).toBe(true);

              return;
            }

            const result = outcome.result;

            console.log(
              "Memory workload exit code:",
              result.exitCode
            );

            console.log(
              "Memory workload stdout:\n",
              result.stdout
            );

            console.log(
              "Memory workload stderr:\n",
              result.stderr
            );

            await testInfo.attach(
              "RAM workload execution",
              {
                body: JSON.stringify(
                  result,
                  null,
                  2
                ),
                contentType: "application/json"
              }
            );

            expect.soft(
              result.exitCode,
              `Memory workload failed: ${result.stderr}`
            ).toBe(0);

            expect.soft(
              result.stdout,
              "Memory workload must release allocated memory"
            ).toContain("Memory released");
          }
        );

      } finally {

        // Step 5: Verify recovery even after workload failure
        await test.step(
          "Verify RAM recovery even after workload failure",
          async () => {

            try {

              await expect.poll(
                async () => {

                  const rows =
                    await prometheus.query(ramQuery);

                  if (rows.length === 0) {

                    evidence.push({
                      timestamp: new Date().toISOString(),
                      event: "Missing metric during recovery",
                      query: ramQuery
                    });

                    console.warn(
                      "RAM metric unavailable during recovery"
                    );

                    return false;
                  }

                  expect(rows).toHaveLength(1);

                  const usage =
                    Number(rows[0].value[1]);

                  expect(
                    Number.isFinite(usage)
                  ).toBe(true);

                  console.log(
                    `Cleanup RAM usage: ${usage.toFixed(2)}%`
                  );

                  return usage < 40;
                },
                {
                  timeout: 120000,
                  intervals: [5000],
                  message:
                    "RAM must return below 40% after workload"
                }
              ).toBe(true);

            } catch (error) {

              evidence.push({
                timestamp: new Date().toISOString(),
                event: "RAM cleanup failure",
                error: String(error)
              });

              expect.soft(
                false,
                `RAM cleanup failed: ${String(error)}`
              ).toBe(true);
            }
          }
        );
      }
    }

    // Step 6: Validate final recovery and metric agreement
    await test.step(
      "Verify RAM recovery and final Linux metric agreement",
      async () => {

        await expect.poll(
          async () => {

            const data = await snapshot("Recovery");

            const linuxUsage =
              100 * (
                1 -
                data.linux.available /
                data.linux.total
              );

            return Math.max(
              Math.abs(
                data.prom.usage -
                baseline.prom.usage
              ),
              Math.abs(
                linuxUsage -
                baseline.prom.usage
              )
            );
          },
          {
            timeout: 90000,
            intervals: [5000],
            message:
              "RAM should recover within 10 percentage points of baseline"
          }
        ).toBeLessThanOrEqual(10);

        validateMetrics(
          await snapshot("Final recovery")
        );

        console.log(
          "S05 - RAM utilization and recovery validated"
        );
      }
    );

  } finally {

    // Step 7: Attach evidence regardless of execution status
    await testInfo.attach(
      "RAM monitoring evidence",
      {
        body: JSON.stringify(
          evidence,
          null,
          2
        ),
        contentType: "application/json"
      }
    );
  }
});