import { driver, expect } from "@wdio/globals";
import { mkdirSync, writeFileSync } from "node:fs";
import { TradingCalculator } from "../../../shared/utils/TradingCalculator";
import { AllureReporter } from "../../../shared/utils/AllureReporter";
import { AuthenticationHelper } from "../../helpers/android/AuthenticationHelper";
import { HomeScreen } from "../../screens/android/HomeScreen";
import { PortfolioScreen } from "../../screens/android/PortfolioScreen";

describe("Android - Portfolio", () => {
  const authentication = new AuthenticationHelper();
  const homeScreen = new HomeScreen();
  const portfolioScreen = new PortfolioScreen();
  const evidenceDirectory = "evidence/android";

  beforeEach(async () => {
    mkdirSync(evidenceDirectory, { recursive: true });
    const appPackage = process.env.ANDROID_APP_PACKAGE;
    if (!appPackage) throw new Error("ANDROID_APP_PACKAGE is missing");
    await driver.terminateApp(appPackage);
    await driver.activateApp(appPackage);
    await authentication.login();
    console.log("Portfolio test precondition completed");
  });

  it("A09 - Validate Portfolio P&L calculations", async () => {
    AllureReporter.configureTest("Portfolio", "Profit and loss", "Reconcile displayed holding P&L, portfolio value, aggregate P&L and return percentage using displayed quantities and costs.", "critical");
    await AllureReporter.step("Open and verify Portfolio screen", async () => {
      await homeScreen.navigateToPortfolio();
      await portfolioScreen.verifyPortfolioScreen();
    });
    const snapshot = await portfolioScreen.getPortfolioSnapshot();
    writeFileSync(`${evidenceDirectory}/A09-portfolio.xml`, snapshot.source, "utf-8");
    AllureReporter.attachXml("Exact portfolio snapshot used for assertions", snapshot.source);
    await AllureReporter.step(`Verify holdings exist: actual count ${snapshot.holdings.length}`, async () => {
      expect(snapshot.holdings.length).toBeGreaterThan(0);
    });
    let totalMarketValue = 0;
    let totalCostBasis = 0;
    let totalExpectedPnl = 0;
    let totalTolerance = 0.01;
    const results = [];
    for (const holding of snapshot.holdings) {
      const { symbol, quantity, averageCost, marketValue, pnl } = holding;
      const costBasis = TradingCalculator.calculateCostBasis(averageCost, quantity);
      const expectedPnl = TradingCalculator.calculatePnl(marketValue, costBasis);
      const tolerance = TradingCalculator.calculateRoundingTolerance(quantity);
      const actualPnlNumber = TradingCalculator.parsePrice(pnl).toNumber();
      const expectedPnlNumber = Number(expectedPnl);
      const difference = TradingCalculator.parsePrice(pnl).minus(expectedPnl).abs().toNumber();
      const details = { symbol, quantity, averageCost, marketValue, costBasis, expectedPnl, actualPnl: pnl, difference, tolerance };
      await AllureReporter.step(`Validate ${symbol} P&L: expected ${expectedPnl}, actual ${pnl}`, async () => {
        AllureReporter.attachJson(`${symbol} calculation inputs and results`, details);
        await AllureReporter.step(`Verify monetary difference ${difference} is within tolerance ${tolerance}`, async () => {
          expect(difference).toBeLessThanOrEqual(tolerance);
        });
        if (expectedPnlNumber < -tolerance) {
          await AllureReporter.step(`Verify loss is negative: actual ${actualPnlNumber}`, async () => { expect(actualPnlNumber).toBeLessThan(0); });
        } else if (expectedPnlNumber > tolerance) {
          await AllureReporter.step(`Verify profit is positive: actual ${actualPnlNumber}`, async () => { expect(actualPnlNumber).toBeGreaterThan(0); });
        }
      });
      results.push(details);
      totalMarketValue += TradingCalculator.parsePrice(marketValue).toNumber();
      totalCostBasis += Number(costBasis);
      totalExpectedPnl += expectedPnlNumber;
      totalTolerance += tolerance;
      console.log(`${symbol} P&L validated`, details);
    }
    const actualTotalValue = TradingCalculator.parsePrice(snapshot.totalValue).toNumber();
    await AllureReporter.step(`Verify total portfolio value: expected ${totalMarketValue.toFixed(2)}, actual ${actualTotalValue}`, async () => {
      expect(Math.abs(actualTotalValue - totalMarketValue)).toBeLessThanOrEqual(0.01 * (snapshot.holdings.length + 1));
    });
    const parts = snapshot.totalPnl.split("·");
    await AllureReporter.step("Verify overall P&L contains amount and percentage", async () => { expect(parts.length).toBe(2); });
    const actualTotalPnl = TradingCalculator.parsePrice(parts[0].trim()).toNumber();
    const percentageText = parts[1].replace("all-time", "").replace("%", "").replace(/−/g, "-").trim();
    const actualPercentage = Number(percentageText);
    await AllureReporter.step(`Verify return percentage is present and numeric: ${percentageText}`, async () => {
      expect(percentageText).not.toBe("");
      expect(Number.isFinite(actualPercentage)).toBe(true);
    });
    const expectedPercentage = Number(TradingCalculator.calculatePnlPercentage(totalExpectedPnl.toFixed(2), totalCostBasis.toFixed(2)));
    AllureReporter.attachJson("Portfolio reconciliation values", { holdings: results, totalCostBasis, expectedTotalValue: totalMarketValue, actualTotalValue, expectedTotalPnl: totalExpectedPnl, actualTotalPnl, totalTolerance, expectedPercentage, actualPercentage });
    await AllureReporter.step(`Verify overall P&L: expected ${totalExpectedPnl.toFixed(2)}, actual ${actualTotalPnl}, tolerance ${totalTolerance}`, async () => {
      expect(Math.abs(actualTotalPnl - totalExpectedPnl)).toBeLessThanOrEqual(totalTolerance);
    });
    if (totalExpectedPnl < -totalTolerance) {
      await AllureReporter.step("Verify overall loss is negative", async () => { expect(actualTotalPnl).toBeLessThan(0); });
    } else if (totalExpectedPnl > totalTolerance) {
      await AllureReporter.step("Verify overall profit is positive", async () => { expect(actualTotalPnl).toBeGreaterThan(0); });
    }
    await AllureReporter.step(`Verify return percentage: expected ${expectedPercentage}%, actual ${actualPercentage}%, tolerance 0.02 percentage points`, async () => {
      expect(Math.abs(actualPercentage - expectedPercentage)).toBeLessThanOrEqual(0.02);
    });
    const screenshot = await driver.saveScreenshot(`${evidenceDirectory}/A09-portfolio.png`);
    AllureReporter.attachScreenshot("Portfolio financial reconciliation", screenshot.toString("base64"));
    AllureReporter.attachText("Business validation summary", `Validated ${results.length} holdings, total portfolio value, aggregate P&L and return percentage within existing rounding tolerances.`);
    console.log("PASS: A09 Portfolio P&L validation");
  });
});
