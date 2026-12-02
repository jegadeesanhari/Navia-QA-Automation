# Jenkins execution summary

Baseline: `ac167ca3f38e70bc923a6f8da0536caec71738c5`; Windows local Jenkins 2.580.3, single executor `navia-local`, Pipeline from SCM. Secret file credential `navia-env-file`. No custom GitHub Actions test pipeline.

| Build | Scope | Passed / executed | Result | Evidence directory under evidence/jenkins |
|---|---|---|---|---|
| 5 | MONITORING_SMOKE | 3/3 | SUCCESS | Build-05-Monitoring-Smoke |
| 6 | ANDROID_SMOKE | 2/2 | SUCCESS | Build-06-Android-Smoke |
| 7 | ANDROID | 9/11 | FAILURE | Build-07-Android-Full |
| 8 | MONITORING | 17/18 | FAILURE | Full-Monitoring-Regression |

Build #7 Allure duration 540141 ms (9m00s); runner duration approximately 9m23s. Build #8 Playwright duration 44.2 minutes, pipeline timestamps 03:03:18–03:53:56 IST on 2 December 2026. Reports and artifact archival succeeded; WSL boot identity unchanged. Build #8 failed only S12 Critical. #7 failed A06 and A11. Build #5 and #6 demonstrate successful actual CI runs. Build #1/#2 pipeline syntax failures were corrected; #3 failed screen readiness and WSL preflight; #4 cause unavailable. No combined FULL success is claimed.

Archive each console log, Allure HTML and raw results, Playwright HTML and failure artifacts where applicable, and pipeline screenshots. Directory names are intended local references, not a guarantee that every archive has been copied. Verify before submission. Jenkins localhost links cannot be used by external reviewers. Publish only sanitized copies; keep original evidence private.
