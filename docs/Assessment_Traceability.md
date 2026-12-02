# Assessment traceability

Basis: Senior QA Automation Engineer Five-Day Practical Technical Assessment. This is a coverage map, not a score or acceptance claim.

| Requirement | Evidence / implementation | Disposition |
|---|---|---|
| Independent setup (15 marks) | Windows, Android SDK, Appium, WSL, monitoring services, Jenkins | Android/Linux/CI demonstrated; iOS setup missing |
| Android (25 marks), 8 functional + 2 negative/regression | A01–A11; A02/A08 negative, A11 regression; 9 pass, 2 fail in CI | Executed; A12 excluded, video not verified |
| Clean-pass / defect-enabled-fail | A08 limitValidation clean/fail/clean local runs | Demonstrated on Android; iOS absent |
| iOS (25 marks), actual XCUITest and 8+2 | No Mac/Xcode | Mandatory requirement unmet |
| Monitoring (25 marks), at least six actual validations | S01–S15, 18 runner tests; 17 pass in latest CI | Executed; Critical RAM intermittent |
| CPU, RAM, disk, process/thread, availability | S02–S12, S01; OS comparisons and bounded workloads | Covered; no claim of every disk/thread alert band triggered |
| Dashboard, alerts, notifications, health check | S13, S14, S15; config, dashboard JSON, script | Demonstrated; missing/stale controlled inputs distinguished from actual backend outage |
| Jenkins/report/docs (10 marks) | Jenkinsfile, #5/#6 successful, #7/#8 assertion failures and artifacts | CI demonstrated; packaging verification pending |
| Java/TestNG or JUnit/Maven or Gradle | TypeScript/WebdriverIO/Mocha/Playwright | Deviation; evaluator approval unconfirmed |
| Evidence and security | Reports, raw results, screenshots/XML, logs | Sanitize and verify; videos not confirmed |

The assessment recommends 70/100 and actual Android and iOS execution. No score is estimated. Rest Assured extra credit is not claimed. Disk capacity reflects WSL virtual filesystem, not physical host capacity. JVM thread metrics are not applicable to the Python backend. Verify S07 temporary-file capacity change and S09 process stop/start reconciliation against raw evidence before claiming exact catalogue equivalence; S01 demonstrates actual service outage/recovery.
