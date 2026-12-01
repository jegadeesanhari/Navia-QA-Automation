import { defineConfig } from "@playwright/test";
import dotenv from "dotenv";

dotenv.config();

export default defineConfig({
    testDir: "./monitoring/tests",

    globalSetup: "./monitoring/globalSetup.ts",

    fullyParallel: false,

    workers: 1,

    retries: 0,

    timeout: 300_000,

    expect: {
        timeout: 15_000
    },

    reporter: [
        ["list"],
        [
            "html",
            {
                outputFolder: "playwright-report-monitoring",
                open: "never"
            }
        ],
        [
            "allure-playwright",
            {
                resultsDir: "allure-results-monitoring"
            }
        ]
    ],

    outputDir: "test-results-monitoring",

    use: {
        baseURL:
            process.env.PROMETHEUS_URL ||
            "http://localhost:9090",

        extraHTTPHeaders: {
            Accept: "application/json"
        }
    }
});