# Navia QA Automation — Defect and Limitation Register

## 1. Document Information

| Field | Details |
|---|---|
| Project | Navia QA Automation Technical Assessment |
| Document version | 3.0 |
| Prepared by | QA Automation Engineer |
| Framework baseline | ac167ca (original baseline: bd54f3d) |
| Platforms | Android and Linux Server Monitoring |
| Document status | Updated after Jenkins full regressions, 2 December 2026 |

## 2. Purpose

This document records application defects, monitoring discrepancies, automation infrastructure issues and environmental limitations identified during manual and automated test execution.

Issues are classified based on observed behavior and supporting evidence. Failed automation scenarios are not automatically classified as application defects.

## 3. Issue Summary

| Issue ID | Test Case | Summary | Severity (Proposed) | Status |
|---|---|---|---|---|
| AND-001 | A06 | Sell Review button remains disabled | Major | Open |
| AND-002 | A11 | Intermittent duplicate order creation | Critical | Open |
| MON-001 | S09 | Incorrect process uptime metric | Major | Resolved |
| MON-002 | S09 | Unexpected zombie process count | Major | Not Reproduced on Retest |
| MON-003 | S12 | Memory workload execution timeout | Major | Mitigated |
| MON-004 | S12 | Critical RAM utilization not sustained | Major | Intermittent; reproduced in CI |
| MON-005 | Multiple | WSL interruption during regression | Major | Mitigated |
| MON-006 | S05 | Memory workload execution timeout | Major | Intermittent; retest passed |
| MON-007 | S12 High | Workload lifecycle / WSL command timeout | Major | Intermittent; retest passed |

## 4. Detailed Issue Reports

### AND-001 — Sell Review Button Remains Disabled

**Module:** Android Trading

**Test Case:** A06 — Sell Market Order

**Classification:** Application defect candidate

**Severity:** Major (proposed)

**Preconditions:**
- User is successfully authenticated.
- User holds sufficient quantity of the selected instrument.
- Application is operating in the clean profile.

**Steps to Reproduce:**
1. Navigate to the selected instrument.
2. Select the Sell trading option.
3. Enter a valid sell quantity within the available holdings.
4. Observe the Review button.

**Expected Result:**

The Review button should become enabled when all mandatory order details are valid and sufficient holdings are available.

**Actual Result:**

The Review button remains disabled despite valid order details and available holdings. Manually adjusting the quantity using the increment or decrement controls was observed to enable the button.

**Impact:**

The normal sell order workflow cannot proceed as expected.

**QA Action:**

The workaround was not retained in the automation framework because it could conceal the observed application behavior.

**Evidence Location:** evidence/android/ and evidence/reports/

**Status:** Open

---

### AND-002 — Intermittent Duplicate Order Creation

**Module:** Android Order Management

**Test Case:** A11 — Duplicate Order Submission

**Classification:** Application defect candidate

**Severity:** Critical (proposed)

**Preconditions:**
- User is authenticated.
- A valid order is prepared for submission.

**Steps to Reproduce:**
1. Navigate to the trading screen.
2. Prepare a valid order.
3. Proceed to the order confirmation screen.
4. Perform rapid repeated submission.
5. Verify the resulting order count.

**Expected Result:**

Only one order should be created for the intended transaction.

**Actual Result:**

Multiple orders were observed during failed executions. The behavior was intermittent, with successful executions also recorded.

**Impact:**

Duplicate order creation could result in unintended transactions and incorrect portfolio positions in a trading system.

**Evidence Location:** evidence/android/ and evidence/reports/

**Status:** Open

---

### MON-001 — Process Uptime Metric Discrepancy

**Module:** Server Process Monitoring

**Test Case:** S09 — Backend Process Monitoring

**Classification:** Monitoring infrastructure issue

**Severity:** Major (proposed)

**Expected Result:**

Process uptime calculated from the exported process start-time metric should agree with the operating system process uptime within the defined tolerance.

**Actual Result:**

A discrepancy of approximately 30,142 seconds was observed between the process exporter metric and Linux process information.

**Suspected Cause:**

A stale boot-time reference within the process exporter following a possible WSL clock adjustment. The precise root cause was not conclusively established.

**Corrective Action:**

The Prometheus Process Exporter service was restarted.

**Retest Result:**

The process uptime comparison subsequently passed, including a targeted regression following a backend restart.

**Evidence Locations:**
- evidence/monitoring/S09-Third-Execution/
- evidence/monitoring/S09-Post-Fix/
- evidence/monitoring/S01-S09-Retest/

**Status:** Resolved in the tested environment

---

### MON-002 — Unexpected Zombie Process Count

**Module:** Server Process Monitoring

**Test Case:** S09 — Backend Process Monitoring

**Classification:** Intermittent monitoring discrepancy

**Severity:** Major (proposed)

**Expected Result:**

The backend process group should report zero zombie processes when the backend is operating normally.

**Actual Result:**

Prometheus returned a zombie process count of 4294967295 during the integrated monitoring regression.

**Investigation:**

Subsequent operating system and direct exporter checks reported normal process behavior and zero zombie processes.

**Retest Result:**

The targeted S01 and S09 regression passed. The issue could not be reproduced during that retest.

**Root Cause:** Not confirmed.

**Evidence Location:** evidence/monitoring/S01-S09-Retest/

**Status:** Not Reproduced on Retest

---

### MON-003 — Memory Workload Execution Timeout

**Module:** Server RAM Monitoring

**Test Case:** S12 — RAM Alert Monitoring

**Classification:** Automation infrastructure issue

**Severity:** Major (proposed)

**Expected Result:**

The memory workload should complete allocation, maintain the configured holding duration and release allocated memory within its execution timeout.

**Actual Result:**

Memory allocation took longer than the original timeout allowance permitted. The workload was terminated before completing its full execution lifecycle, returning exit code 124.

**Corrective Action:**
- Increased the bounded allocation-time allowance.
- Increased the threshold observation timeout.
- Improved independent cleanup and recovery validation.
- Retained the original alert thresholds and persistence requirements.

**Retest Result:**

The RAM High scenario passed after the changes. Subsequent consolidated executions used adaptive workloads; the latest full regression had a separate lifecycle failure (MON-007), followed by a successful targeted retest.

**Evidence Locations:**
- evidence/monitoring/S12-High-Post-Stabilization-Failure/
- evidence/monitoring/S12-High-Post-Stabilization/

**Status:** Mitigated

---

### MON-004 — Critical RAM Utilization Not Sustained

**Module:** Server RAM Alert Monitoring

**Test Case:** S12 — RAM Critical Alert and Recovery

**Classification:** Environmental / workload execution limitation

**Severity:** Major (proposed)

**Priority:** High

**Environment:**
- Windows 10 host
- 8 GB physical host RAM
- Ubuntu on WSL 2
- WSL memory limit: 2 GB
- Logical CPU allocation: 2
- Swap allocation: 1 GB
- Prometheus evaluation interval: 15 seconds
- Critical RAM alert threshold: 80%
- Required alert persistence: 180 seconds

**Preconditions:**
- All monitoring services are operational.
- Backend and notification receiver are healthy.
- No active monitoring alerts are present.
- Baseline RAM utilization is below 40%.

**Steps to Reproduce:**
1. Verify monitoring infrastructure readiness.
2. Calculate the required memory workload within the configured safety limits.
3. Allocate memory using the bounded Python workload.
4. Maintain the allocated memory using active memory holding.
5. Monitor system RAM utilization through Prometheus.
6. Verify the Critical alert enters Pending state.
7. Verify the alert enters Firing state after 180 seconds of sustained threshold breach.
8. Validate Alertmanager, webhook notifications and recovery.

**Expected Result:**

RAM utilization remains at or above 80% for at least 180 seconds. The RAMUsageCritical alert enters Firing state, Alertmanager receives the alert, a firing notification is delivered and the alert resolves following workload release.

**Actual Result:**

An earlier controlled execution used a fresh WSL session with zero initial swap usage and an experimental workload target of 83%.

| Parameter | Observed Result |
|---|---|
| Baseline RAM utilization | 37.46% |
| Allocated memory | 860 MiB |
| Peak RAM utilization | 80.94% |
| Alert Pending state | Observed |
| Alert Firing state | Not observed |
| Sustained utilization | Approximately 75% after threshold reversal |
| Active memory sweeps | 31 |
| Resident shared workload memory | 860 MiB at recorded sweeps |
| Workload exit code | 0 |
| RAM utilization after cleanup | 29.95% |
| Execution duration | Approximately 9.5 minutes |
| Overall result | Failed |

The Critical threshold was crossed, but RAM utilization subsequently dropped below 80%, causing the alert persistence timer to reset.

Alertmanager and webhook validation steps were not reached.

**Investigation History:**

| Attempt | Workload Target | Peak Utilization | Result |
|---|---|---|---|
| Passive memory holding | 82% | 81.82% | Persistence failed |
| Active memory holding | 82% | 79.78% | Threshold not reached |
| Fresh WSL and active holding | 83% | 80.94% | Persistence failed |

**Suspected Cause:**

System-level memory reclamation, swapping or changes in other processes' memory usage may have reduced overall RAM utilization despite the workload maintaining its allocated resident memory at recorded sampling points.

The precise root cause has not been conclusively established.

**QA Assessment:**

Prometheus correctly reset the alert persistence timer when utilization fell below the configured threshold. A Prometheus application defect has not been established.

The earlier executions did not reliably demonstrate the complete Critical alert lifecycle. The fourth full regression subsequently passed this scenario using the adaptive controller; repeatability remains a risk.

**Actions Taken:**
- Implemented bounded memory allocation.
- Introduced active memory holding.
- Extended allocation and execution timeout allowances.
- Added workload residency diagnostics.
- Performed a controlled WSL restart.
- Tested an increased workload target within existing safety limits.
- Preserved failure evidence.
- Restored the committed 82% workload target after the experimental retest failed.

**Recommended Resolution:**

Execute the scenario in a dedicated Linux environment with sufficient physical memory headroom and an appropriately controlled workload.

The original alert threshold, persistence requirement and safety assertions must remain unchanged.

**Evidence Locations:**
- evidence/monitoring/S12-Critical-Post-Stabilization-Failure/
- evidence/monitoring/S12-Critical-Active-Holding-Failure/
- evidence/monitoring/S12-Critical-Fresh-WSL-Failure/

**Latest verification (1 December 2026):** The consolidated targeted run still failed Critical persistence, but Full-Regression-04 passed RAM Critical with the original 80% threshold and 180-second persistence requirement. The adaptive controller retains bounded allocation and memory headroom checks. This demonstrates a successful execution, not permanent resolution.

**Additional evidence:** `evidence/monitoring/Consolidated-Targeted-Regression/`, `evidence/monitoring/Full-Regression-04/`.

**Status:** Mitigated; repeatability risk remains.

---

### MON-005 — WSL Interruption During Regression

**Module:** Monitoring infrastructure | **Severity:** Major (proposed)

**Classification:** Environmental infrastructure interruption

**Expected:** The same WSL boot and all required monitoring services remain available throughout a regression.

**Actual:** Earlier integrated runs lost WSL connectivity, causing downstream API failures, disk counter discontinuity and backend PID changes. The third regression interruption coincided with the Windows WSL package update on 1 December 2026. A later shutdown trigger was not established. No conclusive OOM evidence was found.

**Actions:** Configured persistent systemd notification receiver, disabled AC sleep/hibernate for the assessment, added boot-ID and service/metric readiness guards, and bounded Linux command execution. Windows update timing remains outside the framework's control.

**Retest:** Fourth full regression retained the same boot ID; no leftover workload processes or kernel OOM termination were observed in post-run checks. Restore normal host power settings after assessment.

**Evidence:** `evidence/monitoring/Full-Regression-04/` and earlier regression diagnostics.

**Status:** Mitigated; environmental recurrence remains possible.

---

### MON-006 — S05 Memory Workload Execution Timeout

**Module:** RAM utilization | **Severity:** Major (proposed)

**Classification:** Automation workload timing issue

**Expected:** The workload increases RAM utilization by the required amount, completes its hold, exits successfully and releases memory.

**Actual:** Earlier slow allocation caused polling timeout; the polling allowance was increased to 240 seconds. In Full-Regression-04 the workload returned exit code 124 and did not report `Memory released`, despite the utilization increase and subsequent recovery. The execution deadline and polling deadline are separate. Exact cause of slow allocation is unconfirmed.

**Retest:** S05 passed in the final targeted retest without further code changes. No assertion was relaxed.

**Evidence:** `evidence/monitoring/S05-Allocation-Timeout-Fix/`, `evidence/monitoring/Full-Regression-04/`, `evidence/monitoring/Final-Failed-Scenario-Retest/`.

**Status:** Intermittent; retest passed. Investigate workload deadlines and host scheduling if reproduced.

---

### MON-007 — S12 High Workload Lifecycle Timeout

**Module:** RAM alert monitoring | **Severity:** Major (proposed)

**Classification:** Automation/infrastructure timing issue

**Expected:** RAM High alert persists for 180 seconds in the 70% to below 80% band, fires, delivers notifications and resolves after successful workload termination.

**Actual:** Full-Regression-04 recorded a WSL command exceeding its 25-second host deadline and an adaptive workload reporting maximum hold elapsed before the stop request. A temporary missing metric was also reported. RAM recovered after cleanup. The precise reason for command delay is unconfirmed; this does not establish a Prometheus defect.

**Retest:** RAM High passed in the final targeted retest without further code changes. Thresholds, persistence and safety assertions were retained.

**Evidence:** `evidence/monitoring/Full-Regression-04/`, `evidence/monitoring/Final-Failed-Scenario-Retest/`.

**Status:** Intermittent; retest passed. Review command and workload lifecycle deadlines if reproduced.

## 5. Assessment Limitations

### iOS Execution

Actual iOS automation execution could not be performed because a macOS environment with Xcode and an iOS simulator was unavailable.

This is an assessment coverage limitation, not an application defect.

### Technology Stack Deviation

TypeScript was selected for the automation framework instead of the requested Java stack.

The framework uses Appium and WebdriverIO for Android automation and Playwright for server monitoring validation.

Assessment evaluator approval of this substitution has not been confirmed.

## 6. Defect Management Policy

- Preserve actual test outcomes and supporting evidence.
- Do not modify application development files to make automation tests pass.
- Do not weaken assertions to conceal application defects.
- Distinguish application defects from automation and infrastructure issues.
- Record intermittent behavior without misrepresenting reproducibility.
- Retest resolved issues where the environment permits.
- Retain unresolved issues in the final assessment submission.

## 7. Final Review

| Execution | Total | Passed | Failed |
|---|---:|---:|---:|
| Android final regression | 11 | 9 | 2 |
| Monitoring fourth full regression | 18 | 16 | 2 |
| Monitoring final targeted retest | 2 | 2 | 0 |

All 18 monitoring scenarios passed across the full regression and targeted retest; this is not a single 18/18 run. Android A12 was not executed. Android defects remain open. Jenkins smoke builds succeeded; full Android and monitoring builds completed with failures.

Published report snapshots: https://jegadeesanhari.github.io/Navia-QA-Automation/ . Original evidence is retained locally and excluded from the source branch. Publication copies may contain credential redactions.

The framework is frozen at the tested CI baseline. No further workload tuning was performed after the successful targeted retest.

Severity classifications are proposed QA assessments and are subject to stakeholder review.

## 8. Jenkins verification addendum — 2 December 2026

| Issue | Latest CI observation | Current disposition |
|---|---|---|
| AND-001 | Build #7 A06: prerequisite buy filled; Sell Review remained disabled | Open; reproduced |
| AND-002 | Build #7 A11: three rapid taps, transaction count 16 to 18 rather than 17; simulated debit $382.64 instead of $191.32 | Open; reproduced |
| MON-001 / MON-002 | S09 passed in #8 | Prior dispositions retained |
| MON-003 | No workload exit failure in #8 Critical | Mitigated, not proven eliminated |
| MON-004 | #8 Critical failed; baseline 35.82%, allocation 855 to 999 MiB; RAM fell to 79.10% and later 77.93%; persistence reset, 390-second assertion timeout; workload exit 0, cleanup RAM 28.96% | Intermittent, reproduced; exact cause unconfirmed |
| MON-005 | #8 completed with unchanged WSL boot ID | Mitigated |
| MON-006 | #8 S05 passed | Intermittent; latest pass |
| MON-007 | #8 S12 High passed | Intermittent; latest pass |

MON-004 is a workload repeatability issue, not an established Prometheus defect. Preserve the 80% threshold, 180-second persistence and memory safety limits. Dedicated Linux capacity is a recommended remedy, not a verified fix. No further tuning is proposed.

CI evidence: `evidence/jenkins/Build-07-Android-Full/` and `evidence/jenkins/Full-Monitoring-Regression/` (latter archive to be verified). Build #3 failed Android screen readiness and WSL command preflight; isolated execution subsequently succeeded. Resource contention was suspected, not established. Build #4 details are unavailable. Dependency audit: 15 vulnerabilities, including one critical; impact and remediation pending. Earlier exposed Grafana token was revoked; historical evidence requires redaction before sharing.
