# Navia QA Automation

Technical assessment framework for simulated Android trading workflows and Linux server monitoring. The project uses TypeScript, Appium/WebdriverIO and Playwright API testing. It does not execute live financial transactions.

## Execution results

| Execution | Total | Passed | Failed | Report |
|---|---:|---:|---:|---|
| Android final regression | 11 | 9 | 2 | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/android/) |
| Monitoring full regression | 18 | 16 | 2 | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/monitoring/) |
| Monitoring targeted retest | 2 | 2 | 0 | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/monitoring-retest/) |
| Jenkins #5 monitoring smoke | 3 | 3 | 0 | Evidence bundle |
| Jenkins #6 Android smoke | 2 | 2 | 0 | Evidence bundle |
| Jenkins #7 Android full | 11 | 9 | 2 | Evidence bundle |
| Jenkins #8 monitoring full | 18 | 17 | 1 | Evidence bundle |

[Report dashboard](https://jegadeesanhari.github.io/Navia-QA-Automation/) · [Defect and limitation register](docs/Defect_Register.md)

All 18 monitoring scenarios passed across separate executions, not in a single full regression. Android A06 and A11 have open defect candidates; A12 was not executed. iOS execution is blocked. Jenkins smoke and full regressions have been executed. Reports are manually published snapshots on `gh-pages`; no custom GitHub Actions test pipeline is configured.

## Technology and design

| Component | Technology |
|---|---|
| Native Android | Appium 4, UiAutomator2, WebdriverIO 10, Mocha |
| Monitoring validation | Playwright Test 1.65, API request context |
| Language | TypeScript 7, Node.js 24 |
| Linux workloads | Python 3, stress-ng, Linux utilities |
| Observability | Prometheus, Node Exporter, Process Exporter, Blackbox Exporter, Alertmanager, Grafana |
| Reporting | Allure, Playwright HTML, console reports |
| Version control / CI | GitHub; Jenkins 2.580.3 |

TypeScript was selected to share language, utilities and dependency management between mobile and monitoring suites. Appium drives native Android; Playwright validates HTTP APIs and monitoring metrics rather than native mobile screens. This is a deviation from the requested Java stack; evaluator approval has not been confirmed. Versions above describe the assessment environment or declared dependency ranges; use the lockfile for exact npm dependencies.

## Repository structure

```text
mobile/
  config/                 WebdriverIO shared and Android configuration
  screens/                Base screen and Android screen objects
  helpers/                Authentication workflow
  tests/android/          Functional and negative scenarios
monitoring/
  backend/                Simulated HTTP backend and notification receiver
  clients/                Prometheus, Alertmanager, Grafana and notification APIs
  config/                 Exporter, scrape and alert configuration
  grafana/                Dashboard JSON and provisioning
  scripts/                Health check and bounded workload scripts
  tests/                  Monitoring scenarios
  utils/                  Linux commands, readiness, guards and workload control
  globalSetup.ts          Infrastructure preflight
shared/                   Test data, calculations and reporting utilities
docs/                     Defect and limitation register
playwright.config.ts      Monitoring runner configuration
.env.example              Environment template
```

Screen objects encapsulate locators and actions; test specifications express business flows and assertions. Shared calculations support market and portfolio validation. Monitoring clients isolate HTTP access from test logic. Infrastructure guards verify service readiness, fresh metrics and WSL boot identity; adaptive workloads adjust load within safety bounds and release resources after execution.

## Prerequisites and installation

Tested environment: Windows 10, 8 GB host RAM, Node.js 24.18.0, npm 12.0.1, Java 21, Android SDK and Ubuntu WSL 2 (2 logical CPUs, 2 GB memory limit, 1 GB swap). A dedicated Linux host with adequate memory is recommended for repeatable resource stress tests; the current command wrapper targets WSL on Windows.

From Windows CMD:

```cmd
git clone https://github.com/jegadeesanhari/Navia-QA-Automation.git
cd Navia-QA-Automation
npm ci
copy .env.example .env
npx tsc --noEmit
```

Populate `.env` locally. Never commit credentials. Use the explicit npm scripts below; `npm test` chains Android and monitoring and stops on the first failure. Appium, its Android driver, Android SDK, Java and Linux monitoring services are external prerequisites, not installed by `npm ci`.

## Environment configuration

| Variables | Purpose |
|---|---|
| `ANDROID_UDID`, `ANDROID_VERSION` | Actual connected emulator and Android version |
| `ANDROID_APP_PACKAGE`, `ANDROID_APP_ACTIVITY` | Installed ChaosBank application |
| `APPIUM_HOST`, `APPIUM_PORT` | Appium endpoint |
| `APP_PASSCODE`, `APP_USERNAME`, `APP_PASSWORD`, `APP_OTP` | Simulated application authentication |
| `CHAOSBANK_PROFILE`, `CHAOSBANK_DEFECTS` | Clean profile and optional defect injection |
| `PROMETHEUS_URL`, `ALERTMANAGER_URL`, `BACKEND_URL`, `NOTIFICATION_URL` | Monitoring endpoints |
| `WSL_DISTRO`, `BACKEND_SERVICE` | Linux distribution and service name |
| `EXPECTED_CPU_CORES`, `EXPECTED_RAM_LIMIT_MB`, `MONITORING_SCRAPE_INTERVAL_SECONDS` | Environment expectations |
| `GRAFANA_URL`, `GRAFANA_TOKEN`, `GRAFANA_DASHBOARD_UID`, `GRAFANA_DATASOURCE_UID` | Grafana API and dashboard validation |

Use a restricted Grafana service-account token. Keep original evidence and `.env` outside public Git history.

## Android execution

Application: [ChaosBank Android](https://github.com/VadimToptunov/ChaosBank-Android), tested source revision `7250096c782b707735316fd568cc920347cb1c76`. Build the application in its own checkout using `gradlew.bat assembleStandardDebug`; install the resulting `app/build/outputs/apk/standard/debug/app-standard-debug.apk` with `adb install -r`. No application development changes are required.

Start the configured Android emulator and verify `adb devices -l`. Install Appium and UiAutomator2 if absent (`npm install -g appium@4.0.1`, `appium driver install uiautomator2@10.4.0`). Start Appium in a separate terminal:

```cmd
appium --address 127.0.0.1 --port 4723
```

From the automation project root:

```cmd
npx wdio run mobile/config/wdio.android.conf.ts
npx allure generate allure-results --clean -o allure-report-android-final
npx allure open allure-report-android-final
```

Coverage: A01 authentication, A02 invalid authentication, A03 market quotes, A04 instrument/side selection, A05 market buy, A06 market sell, A07 limit order, A08 invalid quantity/price, A09 portfolio P&L, A10 order lifecycle, A11 duplicate submission. A12 background/offline recovery was excluded. Clean and injected `limitValidation` defect executions were demonstrated for A08. Use the clean profile for normal regression; restore it after defect runs. The configuration uses `noReset: true`; ensure the intended starting state and profile before execution.

## Monitoring environment

The local Python HTTP backend is a simulated service, not a production trading server. Prometheus scrapes host, process and HTTP probe metrics every 15 seconds. Alertmanager routes firing/resolved notifications to the local receiver. Grafana displays the provisioned dashboard.

| Service | Default endpoint |
|---|---|
| Prometheus | http://localhost:9090 |
| Node Exporter | http://localhost:9100 |
| Process Exporter | http://localhost:9256 |
| Blackbox Exporter | http://localhost:9115 |
| Alertmanager | http://localhost:9093 |
| Backend | http://localhost:8000/health |
| Notification receiver | http://localhost:8001/health |
| Grafana | http://localhost:3000 |

Provision Ubuntu WSL with systemd enabled, Python 3, stress-ng, Prometheus and the exporters, Alertmanager and Grafana. Deploy the repository YAML configurations under the corresponding service configuration paths, install the two backend systemd unit files from `monitoring/backend/` and provision Grafana from `monitoring/grafana/`. Review absolute paths and service arguments for the local checkout before enabling services. Configure narrowly scoped noninteractive sudo permission for starting/stopping `navia-backend` for availability tests; do not grant unrestricted passwordless sudo. The checked-in configuration files are the reference; a fully automated fresh-host installer has not been supplied.

Before testing, from Ubuntu:

```bash
free -m
systemctl is-active prometheus prometheus-node-exporter prometheus-process-exporter prometheus-blackbox-exporter prometheus-alertmanager grafana-server navia-backend navia-alert-receiver
curl -fsS http://localhost:8000/health
curl -fsS http://localhost:8001/health
```

Service names must match the installed units. Verify all scrape targets are up and metrics are fresh. Stop the Android emulator during resource tests to reduce host contention. Keep the host powered and avoid updates/restarts during execution. Workloads are bounded and intended only for the isolated assessment environment.

## Monitoring execution

From Windows CMD at project root:

```cmd
npx playwright test --list
npx playwright test --workers=1 --retries=0
npx playwright test --grep "S05|S12" --workers=1 --retries=0
npx allure generate allure-results-monitoring --clean -o allure-report-monitoring
npx allure open allure-report-monitoring
npx playwright show-report playwright-report-monitoring
```

The third command selects RAM scenarios for targeted testing. The runner is sequential, with zero automatic retries, a default five-minute test timeout and scenario-specific overrides for long workloads. Archive raw Allure results and generated reports before subsequent runs to avoid mixing evidence.

| Cases | Coverage |
|---|---|
| S01, S14, S15 | Backend stop/start, notification lifecycle, health check including missing/stale metrics |
| S02, S03, S04 | Overall CPU, per-core CPU and warning/high/critical alerts |
| S05, S06 | Host RAM and process memory |
| S07, S08 | Filesystem capacity and disk I/O |
| S09, S10, S11 | Process metrics, threads and concurrent workload |
| S12 | RAM warning/high/critical alerts and recovery |
| S13 | Grafana dashboard configuration and live metrics |

Alert rules use CPU/RAM/disk thresholds of 60%, 70%, 80% with 180-second persistence, thread increases of 30%, 50%, 100% from the configured baseline, and backend unavailability persistence of 120 seconds. Configured disk/thread rules are not a claim that every alert band was independently triggered by automated tests. The health-check script is `monitoring/scripts/healthCheck.ts`; it emits machine-readable status and nonzero exit for unhealthy, missing or stale probe data.

## Evidence, limitations and CI

Original reports and evidence remain local under `evidence/` and generated report directories. Public report snapshots are hosted separately on `gh-pages`; identified credentials were redacted in publication copies. Preserve failures and successful retests separately. See the defect register for Android application defect candidates and intermittent monitoring infrastructure/workload issues.

- iOS: actual XCUITest execution is not available because macOS/Xcode infrastructure is unavailable. This mandatory assessment requirement remains unmet.
- Java: TypeScript substitution is not confirmed as accepted by the evaluator.
- Monitoring: constrained WSL resources can affect workload timing and repeatability; local full run was 16/18, followed by 2/2 successful retests; latest Jenkins full run was 17/18.
- Jenkins: two successful isolated smoke builds and two completed full regressions with assertion failures. Jenkins is the only configured test CI pipeline.

## AI assistance declaration

ChatGPT assisted with planning, framework design, code suggestions, troubleshooting, report publication and documentation. The candidate performed local setup, execution and retests and reviewed results. AI-generated suggestions are not independent execution evidence; actual reports and logs determine recorded outcomes. The candidate should review this declaration and all implementation details before submission.


## Jenkins execution

Run Jenkins locally with Java 21; the tested WAR listens on 127.0.0.1:8080. Configure one executor with label `navia-local`, Git Pipeline from SCM (`*/main`, `Jenkinsfile`), and a Secret file credential `navia-env-file` containing the local environment configuration. Keep the credential outside Git. Start the appropriate infrastructure before triggering a build. For monitoring, keep an interactive Ubuntu terminal open; for Android, keep Appium and the emulator running and stop WSL to reduce contention.

| RUN_MODE | Scope |
|---|---|
| ANDROID_SMOKE | A01/A02 |
| MONITORING_SMOKE | S07/S10/S13 |
| ANDROID | All 11 Android tests |
| MONITORING | All 18 monitoring tests |
| SMOKE | Both smoke suites |
| FULL | Both full suites |

Isolated modes are the validated CI approach. Combined modes are configured but have not achieved a successful combined execution. Pipeline stages: checkout, npm ci/typecheck, selected suite preflight and execution, Allure generation, credential cleanup and artifact archival. Assertion failures correctly fail the build without suppressing reports. The two-hour pipeline timeout is not a test retry mechanism.

```cmd
npm run typecheck
npm run test:android:smoke
npm run test:android
npm run test:monitoring:smoke
npm run test:monitoring
npm run report:android
npm run report:monitoring
```

Latest tested CI revision: `ac167ca3f38e70bc923a6f8da0536caec71738c5`. Local Jenkins URLs are not externally accessible. Share sanitized archived evidence separately; CI report publication is pending verification. See [CI summary](docs/Jenkins_Execution_Summary.md), [execution register](docs/Test_Execution_Register.csv), [traceability](docs/Assessment_Traceability.md), [AI declaration](docs/AI_Usage_Declaration.md) and [submission checklist](docs/Submission_Checklist.md).

## Final risk statement

S12 Critical failed in the latest CI run because RAM repeatedly dropped below 80%, resetting the 180-second persistence timer. Earlier successful execution is retained, not substituted for the latest failure. npm reported 14 moderate and one critical dependency vulnerability; remediation and impact assessment are outstanding. Android video evidence has not been verified. No iOS implementation or execution is claimed. A12 was excluded. Mandatory iOS acceptance and Java compliance remain unmet; no assessment score or eligibility is claimed.
