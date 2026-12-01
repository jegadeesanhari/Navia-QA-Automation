import { MonitoringReadiness } from "../utils/MonitoringReadiness";
import * as allure from 'allure-js-commons';
import { test, expect } from "../utils/guardedTest";
import { PrometheusClient } from "../clients/PrometheusClient";
import { AlertmanagerClient } from "../clients/AlertmanagerClient";
import { NotificationClient } from "../clients/NotificationClient";
import { WorkloadController } from "../utils/WorkloadController";

const scenarios = [
  {
    name: "Warning",
    load: 65,
    target: 65,
    minimum: 60,
    maximum: 70,
    alertName: "CPUUsageWarning",
    severity: "warning",
  },
  {
    name: "High",
    load: 75,
    target: 75,
    minimum: 70,
    maximum: 80,
    alertName: "CPUUsageHigh",
    severity: "high",
  },
  {
    name: "Critical",
    load: 90,
    target: 83,
    minimum: 80,
    maximum: 101,
    alertName: "CPUUsageCritical",
    severity: "critical",
  },
];

const cpuQuery = "navia:cpu_usage_percent";

const allCPUAlerts =
  'ALERTS{alertname=~"CPUUsageWarning|CPUUsageHigh|CPUUsageCritical"}';

test.describe("Server CPU Alert Monitoring", () => {
  test.describe.configure({ mode: "default" });

  for (const scenario of scenarios) {
    test(`S04 - Validate CPU ${scenario.name} alert and recovery`, async ({
      request,
    }, testInfo) => {
      test.setTimeout(1200000);
      await allure.epic("Navia Server Monitoring");
      await allure.severity("critical");
      await allure.feature('CPU alerts');
      await allure.description('Validate severity thresholds, persistence, notification and recovery.');

      const prometheus = new PrometheusClient(request);

      const alertmanager = new AlertmanagerClient(request);

      const notificationClient = new NotificationClient(request);

      const startedAt = new Date().toISOString();

      const samples: {
        timestamp: string;
        phase: string;
        cpuUsagePercent: number;
      }[] = [];

      const alertEvidence: {
        timestamp: string;
        state: string;
        details: unknown;
      }[] = [];

      const cpuCount = Number(process.env.EXPECTED_CPU_CORES || 2);

      let firingFingerprint = "";
      let firingStartsAt = "";

      let pendingActiveAt = "";
      let firingObservedAt = "";

      async function readCPU(phase: string): Promise<number> {
        const usage = phase === "Waiting for firing" ? await prometheus.querySingleValue(cpuQuery) : await MonitoringReadiness.readAvailableMetric(prometheus, cpuQuery, () => {
          const gap = {timestamp: new Date().toISOString(), state: "missing-metric", details: {phase, query: cpuQuery}};
          alertEvidence.push(gap); console.warn(gap);
        });

        samples.push({
          timestamp: new Date().toISOString(),
          phase,
          cpuUsagePercent: usage,
        });

        console.log(`${phase}: ${usage.toFixed(2)}%`);

        expect(usage).toBeGreaterThanOrEqual(0);

        expect(usage).toBeLessThanOrEqual(100);

        return usage;
      }

      async function readAlertState(
        state: "pending" | "firing",
      ): Promise<boolean> {
        const query =
          `ALERTS{alertname="${scenario.alertName}",` +
          `alertstate="${state}"}`;

        const results = await prometheus.query(query);

        const active = results.some((result) => Number(result.value[1]) === 1);

        if (active) {
          alertEvidence.push({
            timestamp: new Date().toISOString(),
            state,
            details: results,
          });
        }

        return active;
      }

      try {
        // Step 1: Validate normal conditions

        await test.step('Verify idle CPU, notification connectivity and three-minute alert rule', async () => {
          await expect
            .poll(async () => readCPU("Baseline"), {
              timeout: 90000,
              intervals: [5000],
            })
            .toBeLessThan(20);

          await MonitoringReadiness.waitForAlertsToClear(prometheus, alertmanager, "CPUUsage");
          const existingAlerts = await prometheus.query(allCPUAlerts);

          expect(existingAlerts).toHaveLength(0);

          const managerAlerts = await alertmanager.getAlerts();

          expect(
            managerAlerts.filter((alert) =>
              scenarios.some((item) => item.alertName === alert.labels.alertname),
            ),
          ).toHaveLength(0);

          // Validate notification receiver connectivity

          await notificationClient.getNotifications();

          console.log("Baseline and alert preconditions validated");

          const rules = await prometheus.getAlertRules("navia-cpu-alerts");
          const configuredRule = rules.find(rule => rule.name === scenario.alertName);
          expect(configuredRule).toBeDefined();
          expect(configuredRule!.duration).toBe(180);
          expect(configuredRule!.health).toBe("ok");
          expect(configuredRule!.labels.severity).toBe(scenario.severity);
          alertEvidence.push({ timestamp: new Date().toISOString(), state: "rule-configuration-validated", details: configuredRule });
          console.log(`${scenario.alertName}: Configured persistence = ${configuredRule!.duration}s`);
        });

        // Step 2: Start controlled workload

        const { workload } = await test.step('Start bounded CPU workload at selected severity', async () => {
          const workload = await WorkloadController.start("cpu", scenario.target, scenario.load, cpuCount);
          console.log(`Adaptive CPU workload started: target ${scenario.target}%`);
          return { workload };
        });

        try {
          // Step 3: Validate threshold

          await test.step('Verify CPU enters configured severity band', async () => {
            await expect
              .poll(
                async () => {
                  await workload.assertRunning();
                  const usage = await readCPU("Under workload");

                  return usage >= scenario.minimum && usage < scenario.maximum;
                },
                {
                  message: "CPU should reach expected threshold",
                  timeout: 240000,
                  intervals: [5000],
                },
              )
              .toBe(true);
          });

          // Step 4: Validate pending state

          await test.step('Verify alert enters pending state', async () => {
            await expect
              .poll(async () => { await workload.assertRunning(); return readAlertState("pending"); }, {
                message: "CPU alert should become pending",
                timeout: 45000,
                intervals: [5000],
              })
              .toBe(true);

            console.log(`${scenario.alertName}: Pending`);

            const pendingAlerts = await prometheus.getAlerts();

            const pendingAlert = pendingAlerts.find(
              (alert) =>
                alert.labels.alertname === scenario.alertName &&
                alert.state === "pending",
            );

            expect(pendingAlert).toBeDefined();

            pendingActiveAt = pendingAlert!.activeAt;

            expect(Number.isFinite(Date.parse(pendingActiveAt))).toBe(true);

            console.log(`Alert activated at: ${pendingActiveAt}`);

            alertEvidence.push({
              timestamp: new Date().toISOString(),
              state: "pending-activation",
              details: pendingAlert,
            });
          });

          // Step 5: Validate firing state and track persistence resets
          await test.step('Verify firing state and sustained three-minute persistence', async () => {
            let firingAlert: Awaited<ReturnType<PrometheusClient["getAlerts"]>>[number] | undefined;

            await expect.poll(async () => {
              await workload.assertRunning();
              const usage = await readCPU("Waiting for firing");
              if (usage < scenario.minimum || usage >= scenario.maximum) return false;
              const alerts = await prometheus.getAlerts();
              const currentAlert = alerts.find(alert => alert.labels.alertname === scenario.alertName);
              if (!currentAlert) {
                if (pendingActiveAt) {
                  console.log("Alert became inactive. Persistence timer reset.");
                  alertEvidence.push({ timestamp: new Date().toISOString(), state: "persistence-reset", details: { previousActiveAt: pendingActiveAt } });
                  pendingActiveAt = "";
                }
                return false;
              }
              const currentActiveAt = currentAlert.activeAt;
              expect(Number.isFinite(Date.parse(currentActiveAt))).toBe(true);
              if (currentActiveAt !== pendingActiveAt) {
                console.log(`New alert activation: ${currentActiveAt}`);
                alertEvidence.push({ timestamp: new Date().toISOString(), state: "activation-updated", details: { previousActiveAt: pendingActiveAt, currentActiveAt, alert: currentAlert } });
                pendingActiveAt = currentActiveAt;
              }
              if (currentAlert.state === "pending") {
                console.log(`${scenario.alertName}: Pending for ${((Date.now() - Date.parse(pendingActiveAt)) / 1000).toFixed(2)} seconds`);
                return false;
              }
              if (currentAlert.state === "firing") {
                firingAlert = currentAlert;
                firingObservedAt = new Date().toISOString();
                return true;
              }
              return false;
            }, { message: "CPU alert should become firing", timeout: 390000, intervals: [5000] }).toBe(true);

            expect(firingAlert).toBeDefined();
            console.log(`${scenario.alertName}: Firing`);
            const persistenceDuration = Date.parse(firingObservedAt) - Date.parse(firingAlert!.activeAt);
            console.log(`Alert persistence duration: ${(persistenceDuration / 1000).toFixed(2)} seconds`);
            expect(persistenceDuration, "CPU alert must sustain its threshold for three minutes").toBeGreaterThanOrEqual(180000);
            expect(firingAlert!.labels.severity).toBe(scenario.severity);
            alertEvidence.push({ timestamp: firingObservedAt, state: "persistence-validated", details: { pendingActiveAt, firingObservedAt, persistenceDurationMs: persistenceDuration, alert: firingAlert } });
          });

          // Step 6: Validate Alertmanager

          const { activeAlert } = await test.step('Verify Alertmanager receives active alert with correct severity', async () => {
            await expect
              .poll(async () => { await workload.assertRunning(); return alertmanager.isAlertActive(scenario.alertName); }, {
                timeout: 45000,
                intervals: [5000],
              })
              .toBe(true);

            const activeAlert = await alertmanager.getAlertByName(
              scenario.alertName,
            );

            expect(activeAlert).toBeDefined();

            expect(activeAlert?.labels.severity).toBe(scenario.severity);

            // Verify configured persistence duration

            alertEvidence.push({
              timestamp: new Date().toISOString(),
              state: "alertmanager-active",
              details: activeAlert,
            });

            console.log(`Alertmanager severity: ${scenario.severity}`);
            return { activeAlert };
          });

          // Step 7: Validate firing notification

          await test.step('Verify matching firing webhook notification', async () => {
            await expect
              .poll(
                async () => {
                  await workload.assertRunning();
                  const notifications =
                    await notificationClient.getMatchingNotifications(
                      scenario.alertName,
                      "firing",
                      startedAt,
                    );

                  const matchingAlert = notifications
                    .flatMap((item) => item.payload.alerts)
                    .find(
                      (alert) =>
                        alert.labels.alertname === scenario.alertName &&
                        alert.status === "firing" &&
                        alert.labels.severity === scenario.severity &&
                        Date.parse(alert.startsAt) ===
                          Date.parse(activeAlert!.startsAt),
                    );

                  if (!matchingAlert) {
                    return false;
                  }

                  firingFingerprint = matchingAlert.fingerprint;

                  firingStartsAt = matchingAlert.startsAt;

                  alertEvidence.push({
                    timestamp: new Date().toISOString(),
                    state: "notification-firing",
                    details: notifications,
                  });

                  return true;
                },
                {
                  message: "Firing notification should arrive",
                  timeout: 60000,
                  intervals: [5000],
                },
              )
              .toBe(true);

            console.log("Firing notification received");
          });
        } finally {
          try {
            await test.step('Stop CPU workload and capture execution evidence', async () => {
              const outcome = await workload.stop();
              await testInfo.attach("CPU workload execution", { body: JSON.stringify(outcome, null, 2), contentType: "application/json" });
              console.log("CPU workload result:", outcome);
              expect.soft(outcome.error, "CPU workload stop/execution error").toBeNull();
              expect.soft(outcome.result?.exitCode, outcome.result?.stderr || "CPU workload failed").toBe(0);
              expect.soft(outcome.result?.stdout).toContain("CPU workers released");
            });
          } catch (error) { expect.soft(false, `CPU workload cleanup failed: ${String(error)}`).toBe(true); }
          await test.step("Restore idle CPU and clear alerts even after failure", async () => {
            try { await MonitoringReadiness.waitForIdleCPU(prometheus); }
            catch (error) { expect.soft(false, `CPU cleanup failed: ${String(error)}`).toBe(true); }
            try { await MonitoringReadiness.waitForAlertsToClear(prometheus, alertmanager, "CPUUsage"); }
            catch (error) { expect.soft(false, `CPU alert cleanup failed: ${String(error)}`).toBe(true); }
          });
        }

        // Step 8: Validate CPU recovery

        await test.step('Verify CPU returns to normal utilization', async () => {
          await expect
            .poll(async () => readCPU("Recovery"), {
              timeout: 90000,
              intervals: [5000],
            })
            .toBeLessThan(20);
        });

        // Step 9: Validate alert clearance

        await test.step('Verify alert clears in Prometheus and Alertmanager', async () => {
          await expect
            .poll(
              async () => {
                const alerts = await prometheus.query(allCPUAlerts);

                return alerts.length;
              },
              {
                timeout: 60000,
                intervals: [5000],
              },
            )
            .toBe(0);

          await expect
            .poll(async () => alertmanager.isAlertActive(scenario.alertName), {
              timeout: 60000,
              intervals: [5000],
            })
            .toBe(false);

          console.log("CPU recovered and alert cleared");
        });

        // Step 10: Validate resolved notification

        await test.step('Verify matching resolved notification', async () => {
          await expect
            .poll(
              async () => {
                const notifications =
                  await notificationClient.getMatchingNotifications(
                    scenario.alertName,
                    "resolved",
                    startedAt,
                  );

                const resolved = notifications
                  .flatMap((item) => item.payload.alerts)
                  .some(
                    (alert) =>
                      alert.labels.alertname === scenario.alertName &&
                      alert.status === "resolved" &&
                      alert.fingerprint === firingFingerprint &&
                      Date.parse(alert.startsAt) === Date.parse(firingStartsAt),
                  );

                if (resolved) {
                  alertEvidence.push({
                    timestamp: new Date().toISOString(),
                    state: "notification-resolved",
                    details: notifications,
                  });
                }

                return resolved;
              },
              {
                message: "Matching resolved notification should arrive",
                timeout: 90000,
                intervals: [5000],
              },
            )
            .toBe(true);

          console.log("Resolved notification received");

          console.log(`S04 - ${scenario.name} alert lifecycle validated`);
        });
      } finally {
        // Preserve evidence on both pass and failure

        await testInfo.attach("CPU alert lifecycle evidence", {
          body: JSON.stringify(
            {
              scenario,
              startedAt,
              completedAt: new Date().toISOString(),
              samples,
              alertEvidence,
              firingFingerprint,
              firingStartsAt,
              pendingActiveAt,
              firingObservedAt,
            },
            null,
            2,
          ),

          contentType: "application/json",
        });
      }
    });
  }
});
