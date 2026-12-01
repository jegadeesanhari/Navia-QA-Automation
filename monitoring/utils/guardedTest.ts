import { test as base, expect } from "@playwright/test";
import { InfrastructureGuard } from "./InfrastructureGuard";

export const test = base.extend<{ infrastructure: void }>({
  infrastructure: [async ({}, use, info) => {
    let initial: Awaited<ReturnType<typeof InfrastructureGuard.waitUntilReady>>;
    try { initial = await InfrastructureGuard.waitUntilReady(); }
    catch (error) {
      await info.attach("Infrastructure preflight failure", { body: String(error), contentType: "text/plain" });
      throw error;
    }
    await info.attach("Infrastructure preflight", { body: JSON.stringify(initial, null, 2), contentType: "application/json" });
    try { await use(); }
    finally {
      try {
        const bootId = await InfrastructureGuard.assertSameBoot();
        await info.attach("Infrastructure boot verification", { body: JSON.stringify({ bootId, unchanged: true }), contentType: "application/json" });
      } catch (error) {
        await info.attach("Infrastructure interruption", { body: String(error), contentType: "text/plain" });
        throw error;
      }
    }
  }, { auto: true, timeout: 150000 }]
});
export { expect };
