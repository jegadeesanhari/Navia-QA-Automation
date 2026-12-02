
## Execution Reports

Allure reports are published through GitHub Pages and can be
reviewed without setting up the automation environment.

[View Execution Dashboard](https://jegadeesanhari.github.io/Navia-QA-Automation/)

### Jenkins CI Execution

| Build | Execution | Passed | Failed | Jenkins Status | Report |
|---|---|---:|---:|---|---|
| #5 | Monitoring Smoke | 3 | 0 | SUCCESS | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/jenkins-monitoring-smoke/) |
| #6 | Android Smoke | 2 | 0 | SUCCESS | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/jenkins-android-smoke/) |
| #7 | Android Full | 9 | 2 | FAILURE | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/jenkins-android-full/) |
| #8 | Monitoring Full | 17 | 1 | FAILURE | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/jenkins-monitoring-full/) |

### Local Execution

| Execution | Passed | Failed | Report |
|---|---:|---:|---|
| Android Regression | 9 | 2 | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/android/) |
| Monitoring Regression | 16 | 2 | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/monitoring/) |
| Monitoring Targeted Retest | 2 | 0 | [Allure](https://jegadeesanhari.github.io/Navia-QA-Automation/monitoring-retest/) |

The two full Jenkins regression runs achieved a combined
pass rate of 89.66% (26 out of 29 tests).

Both Android failures reproduced previously documented defects.
The monitoring failure was related to intermittent RAM Critical
threshold persistence.

All 18 monitoring scenarios passed across separate regression
and targeted retest executions.

Original failures have been retained in the reports.
Identified sensitive credentials have been redacted from the
public report copies.

iOS execution remains blocked due to the unavailability of
macOS and Xcode infrastructure.
