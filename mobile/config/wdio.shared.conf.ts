import type { Options } from "@wdio/types";

import dotenv from "dotenv";

import { driver } from "@wdio/globals";

import { mkdirSync, writeFileSync } from "node:fs";

import { AllureReporter } from "../../shared/utils/AllureReporter";

dotenv.config();

export const config: Options.Testrunner = {
  runner: "local",

  hostname: process.env.APPIUM_HOST || "127.0.0.1",

  port: Number(process.env.APPIUM_PORT || 4723),

  path: "/",

  maxInstances: 1,

  logLevel: "warn",

  bail: 0,

  waitforTimeout: 15000,

  waitforInterval: 500,

  connectionRetryTimeout: 120000,

  connectionRetryCount: 1,

  framework: "mocha",

  reporters: [
    "spec",
    [
      "allure",
      {
        outputDir: "allure-results",

        disableWebdriverStepsReporting: true,

        disableWebdriverScreenshotsReporting: true,
      },
    ],
  ],

  mochaOpts: {
    ui: "bdd",
    timeout: 120000,
  },

  afterTest: async function (test, context, { passed, error }) {
    if (!passed) {
      mkdirSync("evidence/android", {
        recursive: true,
      });

      const testName = test.title.replace(/[^a-zA-Z0-9_-]/g, "_");

      const filePath = `evidence/android/${testName}_${Date.now()}`;

      try {
        const screenshot = await driver.saveScreenshot(`${filePath}.png`);

        AllureReporter.attachScreenshot(
          "Application state at failure",
          screenshot.toString("base64"),
        );
      } catch (evidenceError) {
        console.warn("Unable to capture failure screenshot:", evidenceError);
      }

      try {
        const pageSource = await driver.getPageSource();

        writeFileSync(`${filePath}.xml`, pageSource, "utf-8");

        AllureReporter.attachXml(
          "Application UI hierarchy at failure",
          pageSource,
        );
      } catch (evidenceError) {
        console.warn("Unable to capture failure UI hierarchy:", evidenceError);
      }

      AllureReporter.attachText(
        "Failure details",
        [
          `Test case: ${test.title}`,
          "Execution status: Failed",
          `Failure reason: ${error?.message || "Unavailable"}`,
          `Evidence file prefix: ${filePath}`,
        ].join("\n"),
      );

      console.log(`Failure evidence file prefix: ${filePath}`);
    }
  },
};
