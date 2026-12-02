# Submission checklist

- [x] Source repository and Jenkinsfile prepared; tested revision ac167ca.
- [x] Android and monitoring smoke builds succeeded.
- [x] Full CI regressions executed; actual failures retained.
- [ ] Verify all four Jenkins evidence folders, console logs, summaries, screenshots and raw reports.
- [ ] Verify Android clean/defect evidence and video availability; disclose missing video if unavailable.
- [ ] Scan text, XML, JSON, logs and images for credentials, OTPs, tokens (including revoked tokens) and private data. Redact publication copies; never publish .env, Jenkins home, credentials or raw unsanitized archives.
- [ ] Review dependency audit and disclose unresolved risks.
- [ ] Review and commit these documentation files; verify links and Git status.
- [ ] Optionally publish sanitized Jenkins reports to gh-pages and verify external access; existing local report links remain separate.
- [ ] Create source ZIP from tracked Git files, not the working directory; package sanitized evidence separately.
- [ ] Candidate review of AI declaration and traceability; disclose iOS, A12 and Java deviations.
- [ ] Verify final ZIP contents and share repository, report dashboard and evidence ZIP with evaluator.
- [ ] Restore normal AC sleep/hibernate settings and revoke temporary Grafana/Jenkins tokens when no longer needed.
