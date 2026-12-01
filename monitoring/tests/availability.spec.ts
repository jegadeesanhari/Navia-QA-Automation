import * as allure from 'allure-js-commons';

import { test, expect } from "../utils/guardedTest";
import { spawnSync } from "node:child_process";

import { PrometheusClient } from "../clients/PrometheusClient";
import { AlertmanagerClient } from "../clients/AlertmanagerClient";
import { NotificationClient } from "../clients/NotificationClient";
import { LinuxCommand } from "../utils/LinuxCommand";
import { evaluateProbe } from "../scripts/healthCheck";

test("S01 + S14 + S15 - Backend failure and recovery lifecycle",
    async ({ request }, testInfo) => {

    test.setTimeout(480000);

    await allure.epic("Navia Server Monitoring");

    await allure.severity("critical");

    await allure.feature('Availability and health');

    await allure.description('Validate backend failure, alert delivery, recovery and health-check exit codes.');

    const prometheus = new PrometheusClient(request);
    const alertmanager = new AlertmanagerClient(request);
    const notifications = new NotificationClient(request);

    const backendURL =
        process.env.BACKEND_URL || "http://localhost:8000";

    const service =
        process.env.BACKEND_SERVICE || "navia-backend";

    const alertName = "BackendUnavailable";
    const probeQuery = 'probe_success{job="navia-backend"}';

    const startedAt = new Date().toISOString();
    const evidence: unknown[] = [];

    let fingerprint = "";
    let firingStartsAt = "";

    async function serviceCommand(action: "start" | "stop") {

        const result = await LinuxCommand.run([
            "sudo", "-n",
            "/usr/bin/systemctl",
            action,
            service
        ]);

        evidence.push({ action, result });

        expect(result.exitCode, result.stderr).toBe(0);
    }

    async function backendHealthy(): Promise<boolean> {
        try {
            const response = await request.get(
                `${backendURL}/health`,
                { timeout: 5000 }
            );

            return response.status() === 200 &&
                (await response.json()).status === "UP";

        } catch {
            return false;
        }
    }

    function runHealthCheck(expectedCode: number) {

        const result = spawnSync(
            process.execPath,
            ["--import", "tsx", "monitoring/scripts/healthCheck.ts"],
            {
                encoding: "utf8",
                timeout: 30000
            }
        );

        expect(result.error).toBeUndefined();

        const output = result.stdout.trim();
        const json = JSON.parse(
            output.split(/\r?\n/).pop() || "{}"
        );

        evidence.push({
            healthCheck: json,
            exitCode: result.status
        });

        expect(result.status).toBe(expectedCode);

        expect(json.status).toBe(
            expectedCode === 0 ? "healthy" : "unhealthy"
        );

        console.log("Health check:", json);
    }

    let stopAttempted = false;

    try {

        await test.step("S01 - Verify healthy baseline", async () => {

            expect(await backendHealthy()).toBe(true);

            expect(
                await prometheus.querySingleValue(probeQuery)
            ).toBe(1);

            expect(
                await alertmanager.isAlertActive(alertName)
            ).toBe(false);

            expect(
                (await prometheus.getAlerts()).some(
                    a => a.labels.alertname === alertName
                )
            ).toBe(false);

            await notifications.getNotifications();

            runHealthCheck(0);
        });

        await test.step("S01 - Stop backend and detect failure", async () => {

            stopAttempted = true;
            await serviceCommand("stop");

            await expect.poll(backendHealthy, {
                timeout: 30000
            }).toBe(false);

            await expect.poll(
                () => prometheus.querySingleValue(probeQuery),
                { timeout: 60000, intervals: [5000] }
            ).toBe(0);

            evidence.push({
                phase: "backend-unavailable",
                timestamp: new Date().toISOString(),
                probe: 0
            });

            console.log("S01: Backend failure detected");
        });

        await test.step("S15 - Unhealthy exit code", async () => {
            runHealthCheck(1);
        });

        await test.step("S14 - Verify alert persistence", async () => {

            const rules = await prometheus.getRuleGroups();

            const rule = rules
                .flatMap(group => group.rules)
                .find(item => item.name === alertName);

            expect(rule).toBeDefined();
            expect(rule?.duration).toBe(120);
            expect(rule?.health).toBe("ok");

            evidence.push({ alertRule: rule });

            let activeAt = "";

            await expect.poll(async () => {

                const alerts = await prometheus.getAlerts();

                const alert = alerts.find(
                    a => a.labels.alertname === alertName
                );

                if (!alert) return "inactive";

                activeAt = alert.activeAt;

                evidence.push({
                    phase: "alert-state",
                    timestamp: new Date().toISOString(),
                    alert
                });

                return alert.state;

            }, {
                timeout: 210000,
                intervals: [5000]
            }).toBe("firing");

            expect(
                Date.now() - Date.parse(activeAt)
            ).toBeGreaterThanOrEqual(120000);

            await expect.poll(
                () => alertmanager.isAlertActive(alertName),
                { timeout: 45000, intervals: [5000] }
            ).toBe(true);

            const alert =
                await alertmanager.getAlertByName(alertName);

            expect(alert?.labels.severity).toBe("critical");

            firingStartsAt = alert!.startsAt;

            evidence.push({ alertmanager: alert });

            console.log("S14: Critical alert firing");
        });

        await test.step("S14 - Verify firing webhook", async () => {

            await expect.poll(async () => {

                const matches =
                    await notifications.getMatchingNotifications(
                        alertName, "firing", startedAt
                    );

                const alert = matches
                    .flatMap(item => item.payload.alerts)
                    .find(item =>
                        item.labels.alertname === alertName &&
                        item.status === "firing" &&
                        item.labels.severity === "critical" &&
                        Date.parse(item.startsAt) ===
                        Date.parse(firingStartsAt)
                    );

                if (alert) {
                    fingerprint = alert.fingerprint;
                    evidence.push({ firingNotifications: matches });
                }

                return Boolean(alert && fingerprint);

            }, {
                timeout: 60000,
                intervals: [5000]
            }).toBe(true);

            console.log("S14: Firing notification received");
        });

    } finally {

        try {
            if (stopAttempted) {
                await serviceCommand("start");
            }
        } finally {
            await testInfo.attach("outage-evidence", {
                body: JSON.stringify(evidence, null, 2),
                contentType: "application/json"
            });
        }
    }

    try {

        await test.step("S01 - Verify backend recovery", async () => {

            await expect.poll(backendHealthy, {
                timeout: 30000
            }).toBe(true);

            await expect.poll(
                () => prometheus.querySingleValue(probeQuery),
                { timeout: 60000, intervals: [5000] }
            ).toBe(1);

            evidence.push({
                phase: "backend-recovered",
                timestamp: new Date().toISOString(),
                probe: 1
            });

            console.log("S01: Backend recovered");
        });

        await test.step("S14 - Verify resolved notification", async () => {

            await expect.poll(
                () => alertmanager.isAlertActive(alertName),
                { timeout: 60000, intervals: [5000] }
            ).toBe(false);

            await expect.poll(async () => {

                const matches =
                    await notifications.getMatchingNotifications(
                        alertName, "resolved", startedAt
                    );

                const resolved = matches
                    .flatMap(item => item.payload.alerts)
                    .some(item =>
                        item.labels.alertname === alertName &&
                        item.status === "resolved" &&
                        item.fingerprint === fingerprint &&
                        Date.parse(item.startsAt) ===
                        Date.parse(firingStartsAt)
                    );

                if (resolved) {
                    evidence.push({
                        resolvedNotifications: matches
                    });
                }

                return resolved;

            }, {
                timeout: 90000,
                intervals: [5000]
            }).toBe(true);

            console.log("S14: Resolved notification received");
        });

        await test.step("S15 - Healthy exit code after recovery", async () => {
            runHealthCheck(0);
        });

    } finally {

        await testInfo.attach("recovery-evidence", {
            body: JSON.stringify(evidence, null, 2),
            contentType: "application/json"
        });
    }
});

test("S15 - Reject missing and stale monitoring data", async ({}, testInfo) => {
    await allure.epic("Navia Server Monitoring");
    await allure.severity("critical");
    await allure.feature("Health-check validation");
    await allure.description("Reject missing, stale or unhealthy monitoring data using controlled inputs.");

    const now = Date.now() / 1000;
    const maxAge = 45;

    const cases = [
        {
            name: "Healthy metric",
            samples: [{ value: [now, "1"] as [number, string] }],
            expected: "healthy"
        },
        {
            name: "Unhealthy metric",
            samples: [{ value: [now, "0"] as [number, string] }],
            expected: "unhealthy"
        },
        {
            name: "Missing metric",
            samples: [],
            expected: "unhealthy"
        },
        {
            name: "Stale metric",
            samples: [{ value: [now - 120, "1"] as [number, string] }],
            expected: "unhealthy"
        }
    ];

    const evidence: unknown[] = [];

    for (const scenario of cases) {

        await test.step(scenario.name, async () => {

            const result = evaluateProbe(
                scenario.samples, now, maxAge
            );

            evidence.push({
                scenario: scenario.name,
                result
            });

            expect(result.status).toBe(scenario.expected);

            console.log(scenario.name, result);
        });
    }

    await testInfo.attach("health-check-data-validation", {
        body: JSON.stringify(evidence, null, 2),
        contentType: "application/json"
    });
});
