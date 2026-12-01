import { InfrastructureGuard } from "./utils/InfrastructureGuard";

export default async function globalSetup() {
  // A new invocation gets its own baseline, never re-baseline during a run.
  delete process.env.NAVIA_RUN_BOOT_ID;
  process.env.NAVIA_RUN_BOOT_ID = await InfrastructureGuard.bootId();
  console.log("Monitoring preflight:", await InfrastructureGuard.waitUntilReady());
  return async () => {
    await InfrastructureGuard.assertSameBoot();
    console.log("Monitoring run completed with unchanged WSL boot ID");
  };
}
