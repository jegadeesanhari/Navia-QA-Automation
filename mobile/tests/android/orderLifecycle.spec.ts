import { AllureReporter } from "../../../shared/utils/AllureReporter";
import { $, driver, expect } from "@wdio/globals";
import { mkdirSync, writeFileSync } from "node:fs";
import Decimal from "decimal.js";

import { AuthenticationHelper } from "../../helpers/android/AuthenticationHelper";

import { HomeScreen } from "../../screens/android/HomeScreen";

import { MarketsScreen } from "../../screens/android/MarketsScreen";

import { AssetScreen } from "../../screens/android/AssetScreen";

import { OrderScreen } from "../../screens/android/OrderScreen";

import { TransactionsScreen } from "../../screens/android/TransactionScreen";

describe("Android - Order Lifecycle", () => {
  const authentication = new AuthenticationHelper();
  const homeScreen = new HomeScreen();
  const marketsScreen = new MarketsScreen();
  const assetScreen = new AssetScreen();
  const orderScreen = new OrderScreen();
  const transactionsScreen = new TransactionsScreen();

  const evidenceDirectory = "evidence/android";

  let evidencePrefix: string;

  // Evidence capture

  async function captureEvidence(name: string): Promise<void> {
    const path = `${evidencePrefix}-${name}`;

    const screenshot = await driver.saveScreenshot(`${path}.png`);
    const xml = await driver.getPageSource();
    writeFileSync(`${path}.xml`, xml, "utf-8");
    AllureReporter.attachScreenshot(name, screenshot.toString("base64"));
    AllureReporter.attachXml(`${name} - UI hierarchy`, xml);
  }

  // Monetary normalization

  function parseAmount(value: string): Decimal {
    return new Decimal(value.replace(/[$,\s]/g, "").replace(/−/g, "-"));
  }

  // Navigate back to main navigation

  async function returnToMainNavigation(): Promise<void> {
    for (let attempt = 0; attempt < 4; attempt++) {
      if (await $("id=tabBar.home").isDisplayed()) {
        return;
      }

      const activeScreen = await driver.getPageSource();

      await driver.back();

      await driver.waitUntil(
        async () => {
          return (
            (await $("id=tabBar.home").isDisplayed()) ||
            (await driver.getPageSource()) !== activeScreen
          );
        },
        {
          timeout: 10000,
          interval: 500,
          timeoutMsg: "Back navigation did not progress",
        },
      );
    }

    await $("id=tabBar.home").waitForDisplayed({
      timeout: 15000,
    });
  }

  // Return to Home

  async function navigateHome(): Promise<void> {
    await returnToMainNavigation();

    await $("id=tabBar.home").click();

    await homeScreen.verifyHomeScreen();

    console.log("Returned to Home");
  }

  beforeEach(async () => {
    mkdirSync(evidenceDirectory, {
      recursive: true,
    });

    evidencePrefix = `${evidenceDirectory}/A10-${Date.now()}`;

    const appPackage = process.env.ANDROID_APP_PACKAGE;

    if (!appPackage) {
      throw new Error("ANDROID_APP_PACKAGE is missing");
    }

    await driver.terminateApp(appPackage);

    await driver.activateApp(appPackage);

    await authentication.login();

    await homeScreen.verifyHomeScreen();

    console.log("Order lifecycle precondition completed");
  });

  afterEach(async function () {
    if (this.currentTest?.state === "failed") {
      await captureEvidence("failure");

      console.log(`Failure evidence: ${evidencePrefix}`);
    }
  });

  it("A10 - Validate order lifecycle and transaction reconciliation", async () => {
    AllureReporter.configureTest("Trading", "Order Lifecycle", "Validate one filled Buy order against transaction history and debit.", "critical");
    const symbol = "AAPL";
    const quantity = 1;

    // ==========================================
    // STEP 1: Capture transaction baseline
    // ==========================================

    await homeScreen.navigateToTransactions();

    await AllureReporter.step(`Verify transaction history is displayed`, async () => {
      await transactionsScreen.verifyTransactionsScreen();
    });

    await transactionsScreen.selectAll();

    const initialCount = await transactionsScreen.getTransactionCount();

    const initialIds = await transactionsScreen.getTransactionIds();

    await AllureReporter.step(`Verify baseline contains visible transactions`, async () => {
      expect(initialIds.length).toBeGreaterThan(0);
    });

    console.log(`Initial transaction count: ${initialCount}`);

    console.log("Initial visible transaction IDs:", initialIds);

    await captureEvidence("01-transaction-baseline");

    // ==========================================
    // STEP 2: Navigate to trading instrument
    // ==========================================

    await navigateHome();

    await homeScreen.navigateToMarkets();

    await marketsScreen.verifyMarketsScreen();

    await marketsScreen.selectStocks();

    await marketsScreen.verifyAsset(symbol);

    await marketsScreen.selectAsset(symbol);

    await AllureReporter.step(`Verify selected asset details are displayed`, async () => {
      await assetScreen.verifyAssetScreen();
    });

    console.log(`${symbol} asset validated`);

    // ==========================================
    // STEP 3: Prepare Market Buy order
    // ==========================================

    await assetScreen.clickBuy();

    await orderScreen.verifyOrderScreen(symbol);

    await orderScreen.selectBuy();

    await orderScreen.selectMarketOrder();

    await AllureReporter.step(`Verify order quantity is ${quantity}`, async () => {
      await orderScreen.verifyQuantity(quantity);
    });

    const referencePrice = await orderScreen.getReferencePrice();

    const estimatedTotal = await orderScreen.getEstimatedTotal();

    const expectedTotal = parseAmount(referencePrice).mul(quantity);

    await AllureReporter.step(`Verify estimated total: expected ${expectedTotal.toFixed(2)}, actual ${estimatedTotal}`, async () => {
      expect(parseAmount(estimatedTotal).toFixed(2)).toBe(
        expectedTotal.toFixed(2),
      );
    });

    console.log(`Instrument: ${symbol}`);
    console.log(`Quantity: ${quantity}`);
    console.log(`Reference price: ${referencePrice}`);
    console.log(`Estimated total: ${estimatedTotal}`);

    await captureEvidence("02-order-prepared");

    // ==========================================
    // STEP 4: Validate order confirmation
    // ==========================================

    await orderScreen.reviewOrder();

    await orderScreen.verifyConfirmationSheet();

    await AllureReporter.step(`Verify confirmation: Buy ${symbol}, quantity ${quantity}`, async () => {
      await orderScreen.verifyConfirmationDetails("Buy", symbol, quantity);
    });

    const confirmationPrice = await orderScreen.getConfirmationPrice();

    const confirmationTotal = await orderScreen.getConfirmationTotal();

    await AllureReporter.step(`Verify confirmation price: expected ${referencePrice}, actual ${confirmationPrice}`, async () => {
      expect(parseAmount(confirmationPrice).toFixed(2)).toBe(
        parseAmount(referencePrice).toFixed(2),
      );
    });

    await AllureReporter.step(`Verify confirmation total: expected ${expectedTotal.toFixed(2)}, actual ${confirmationTotal}`, async () => {
      expect(parseAmount(confirmationTotal).toFixed(2)).toBe(
        expectedTotal.toFixed(2),
      );
    });

    console.log(`Confirmed order amount: ${confirmationTotal}`);

    await captureEvidence("03-order-confirmation");

    // ==========================================
    // STEP 5: Submit and validate order status
    // ==========================================

    await AllureReporter.step(`Submit market Buy order`, async () => {
      await orderScreen.placeOrder();
    });

    await AllureReporter.step(`Verify order status is Order filled`, async () => {
      await orderScreen.verifyOrderStatus("Order filled");
    });

    console.log("Order filled status validated");

    await captureEvidence("04-order-filled");

    await orderScreen.verifyConfirmationDismissed();

    // ==========================================
    // STEP 6: Retrieve updated transactions
    // ==========================================

    await navigateHome();

    await homeScreen.navigateToTransactions();

    await AllureReporter.step(`Verify transaction history is displayed`, async () => {
      await transactionsScreen.verifyTransactionsScreen();
    });

    await transactionsScreen.selectAll();

    await driver.waitUntil(
      async () => {
        return (
          (await transactionsScreen.getTransactionCount()) >= initialCount + 1
        );
      },
      {
        timeout: 15000,
        interval: 500,
        timeoutMsg: "Transaction count did not increase",
      },
    );

    const finalCount = await transactionsScreen.getTransactionCount();

    console.log(`Final transaction count: ${finalCount}`);

    await AllureReporter.step(`Verify final transaction count: expected ${initialCount + 1}, actual ${finalCount}`, async () => {
      expect(finalCount).toBe(initialCount + 1);
    });

    console.log("Transaction count increment validated");

    // ==========================================
    // STEP 7: Identify newly created transaction
    // ==========================================

    const newTransactionId =
      await transactionsScreen.waitForNewTransaction(initialIds);

    console.log(`New transaction ID: ${newTransactionId}`);

    const transactionDetails =
      await transactionsScreen.getTransactionDetails(newTransactionId);

    console.log("New transaction details:", transactionDetails);

    await AllureReporter.step(`Verify transaction description contains Buy ${symbol}`, async () => {
      expect(transactionDetails).toContain(`Buy ${symbol}`);
    });

    console.log("Transaction description validated");

    // ==========================================
    // STEP 8: Validate debit and transaction amount
    // ==========================================

    const transactionAmount = transactionDetails.find((value) =>
      /^[+\-−]\s*\$\s*[\d,]+\.\d{2}$/.test(value.trim()),
    );

    if (!transactionAmount) {
      throw new Error(
        `USD transaction amount not found: ${JSON.stringify(
          transactionDetails,
        )}`,
      );
    }

    const actualAmount = parseAmount(transactionAmount);

    const expectedDebit = parseAmount(confirmationTotal).negated();

    await AllureReporter.step(`Verify debit direction: actual ${actualAmount.toFixed(2)}`, async () => {
      expect(actualAmount.isNegative()).toBe(true);
    });

    await AllureReporter.step(`Verify debit: expected ${expectedDebit.toFixed(2)}, actual ${actualAmount.toFixed(2)}`, async () => {
      expect(actualAmount.toFixed(2)).toBe(expectedDebit.toFixed(2));
    });

    console.log(`Expected debit: ${expectedDebit.toFixed(2)}`);

    console.log(`Actual debit: ${actualAmount.toFixed(2)}`);

    console.log("Transaction amount and debit direction validated");

    await captureEvidence("05-transaction-validated");

    // ==========================================
    // STEP 9: Final reconciliation
    // ==========================================

    console.log("--------------------------------");
    console.log("A10 ORDER LIFECYCLE SUMMARY");
    console.log("--------------------------------");

    console.log(`Instrument: ${symbol}`);
    console.log(`Side: Buy`);
    console.log(`Quantity: ${quantity}`);
    console.log(`Order status: Filled`);
    console.log(`Order total: ${confirmationTotal}`);
    console.log(`Transaction ID: ${newTransactionId}`);
    console.log(`Transaction amount: ${transactionAmount}`);
    console.log(`Initial count: ${initialCount}`);
    console.log(`Final count: ${finalCount}`);

    console.log("--------------------------------");
    AllureReporter.attachJson("Business validation summary", {symbol, quantity, orderStatus: "Filled", confirmationTotal, newTransactionId, transactionAmount, initialCount, finalCount, expectedDebit: expectedDebit.toFixed(2), actualDebit: actualAmount.toFixed(2)});
    console.log("PASS: Order lifecycle reconciliation");
    console.log("--------------------------------");
  });

  it("A11 - Prevent duplicate order submission", async () => {
    AllureReporter.configureTest("Trading", "Order Lifecycle", "Attempt three rapid submissions and verify only one matching transaction and debit.", "critical");
    const symbol = "AAPL";
    const quantity = 1;
    const tapCount = 3;

    evidencePrefix = `${evidenceDirectory}/A11-${Date.now()}`;

    // ==========================================
    // STEP 1: Capture transaction baseline
    // ==========================================

    await homeScreen.navigateToTransactions();

    await AllureReporter.step(`Verify transaction history is displayed`, async () => {
      await transactionsScreen.verifyTransactionsScreen();
    });

    await transactionsScreen.selectAll();

    const initialCount = await transactionsScreen.getTransactionCount();

    const initialIds = await transactionsScreen.getTransactionIds();

    await AllureReporter.step(`Verify baseline contains visible transactions`, async () => {
      expect(initialIds.length).toBeGreaterThan(0);
    });

    console.log(`Initial transaction count: ${initialCount}`);

    console.log("Initial transaction IDs:", initialIds);

    await captureEvidence("01-transaction-baseline");

    // ==========================================
    // STEP 2: Navigate to AAPL
    // ==========================================

    await navigateHome();

    await homeScreen.navigateToMarkets();

    await marketsScreen.verifyMarketsScreen();

    await marketsScreen.selectStocks();

    await marketsScreen.verifyAsset(symbol);

    await marketsScreen.selectAsset(symbol);

    await AllureReporter.step(`Verify selected asset details are displayed`, async () => {
      await assetScreen.verifyAssetScreen();
    });

    console.log(`${symbol} asset validated`);

    // ==========================================
    // STEP 3: Prepare Market Buy order
    // ==========================================

    await assetScreen.clickBuy();

    await orderScreen.verifyOrderScreen(symbol);

    await orderScreen.selectBuy();

    await orderScreen.selectMarketOrder();

    await AllureReporter.step(`Verify order quantity is ${quantity}`, async () => {
      await orderScreen.verifyQuantity(quantity);
    });

    const referencePrice = await orderScreen.getReferencePrice();

    const estimatedTotal = await orderScreen.getEstimatedTotal();

    const expectedTotal = parseAmount(referencePrice).mul(quantity);

    await AllureReporter.step(`Verify estimated total: expected ${expectedTotal.toFixed(2)}, actual ${estimatedTotal}`, async () => {
      expect(parseAmount(estimatedTotal).toFixed(2)).toBe(
        expectedTotal.toFixed(2),
      );
    });

    console.log(`Instrument: ${symbol}`);

    console.log(`Quantity: ${quantity}`);

    console.log(`Reference price: ${referencePrice}`);

    console.log(`Estimated total: ${estimatedTotal}`);

    await captureEvidence("02-order-prepared");

    // ==========================================
    // STEP 4: Validate confirmation
    // ==========================================

    await orderScreen.reviewOrder();

    await orderScreen.verifyConfirmationSheet();

    await AllureReporter.step(`Verify confirmation: Buy ${symbol}, quantity ${quantity}`, async () => {
      await orderScreen.verifyConfirmationDetails("Buy", symbol, quantity);
    });

    const confirmationPrice = await orderScreen.getConfirmationPrice();

    const confirmationTotal = await orderScreen.getConfirmationTotal();

    await AllureReporter.step(`Verify confirmation price: expected ${referencePrice}, actual ${confirmationPrice}`, async () => {
      expect(parseAmount(confirmationPrice).toFixed(2)).toBe(
        parseAmount(referencePrice).toFixed(2),
      );
    });

    await AllureReporter.step(`Verify confirmation total: expected ${expectedTotal.toFixed(2)}, actual ${confirmationTotal}`, async () => {
      expect(parseAmount(confirmationTotal).toFixed(2)).toBe(
        expectedTotal.toFixed(2),
      );
    });

    console.log(`Confirmed order amount: ${confirmationTotal}`);

    await captureEvidence("03-order-confirmation");

    // ==========================================
    // STEP 5: Attempt duplicate submission
    // ==========================================

    console.log("--------------------------------");

    console.log("Starting duplicate submission test");

    console.log(`Number of rapid taps: ${tapCount}`);

    await AllureReporter.step(`Attempt ${tapCount} rapid submission taps`, async () => {
      await orderScreen.placeOrderRapidly(tapCount);
    });

    await AllureReporter.step(`Verify order status is Order filled`, async () => {
      await orderScreen.verifyOrderStatus("Order filled");
    });

    console.log("Order filled status validated");

    await captureEvidence("04-rapid-submission-result");

    await orderScreen.verifyConfirmationDismissed();

    // ==========================================
    // STEP 6: Navigate to transaction history
    // ==========================================

    await navigateHome();

    await homeScreen.navigateToTransactions();

    await AllureReporter.step(`Verify transaction history is displayed`, async () => {
      await transactionsScreen.verifyTransactionsScreen();
    });

    await transactionsScreen.selectAll();

    await driver.waitUntil(
      async () => {
        return (
          (await transactionsScreen.getTransactionCount()) >= initialCount + 1
        );
      },
      {
        timeout: 15000,

        interval: 500,

        timeoutMsg: "No transaction created after submission",
      },
    );

    // ==========================================
    // STEP 7: Observe for delayed duplicates
    // ==========================================

    const observationWindow = 5000;

    const observationStart = Date.now();

    let maximumCount = await transactionsScreen.getTransactionCount();

    while (Date.now() - observationStart < observationWindow) {
      const currentCount = await transactionsScreen.getTransactionCount();

      maximumCount = Math.max(maximumCount, currentCount);

      await driver.pause(500);
    }

    const finalCount = await transactionsScreen.getTransactionCount();

    const transactionIncrement = finalCount - initialCount;

    console.log("--------------------------------");

    console.log(`Initial count: ${initialCount}`);

    console.log(`Final count: ${finalCount}`);

    console.log(`Maximum observed count: ${maximumCount}`);

    console.log(`Transaction increment: ${transactionIncrement}`);

    // ==========================================
    // STEP 8: Identify newly created transactions
    // ==========================================

    const finalIds = await transactionsScreen.getTransactionIds();

    const newIds = finalIds.filter((id) => !initialIds.includes(id));

    console.log("New visible transaction IDs:", newIds);

    let totalDebit = new Decimal(0);

    let matchingTransactionCount = 0;

    const transactionEvidence = [];

    for (const id of newIds) {
      const details = await transactionsScreen.getTransactionDetails(id);

      console.log(`Transaction ${id}:`, details);

      if (!details.includes(`Buy ${symbol}`)) {
        continue;
      }

      matchingTransactionCount++;

      const amount = details.find((value) =>
        /^[+\-−]\s*\$\s*[\d,]+\.\d{2}$/.test(value.trim()),
      );

      if (!amount) {
        throw new Error(`Transaction amount missing for ${id}`);
      }

      const actualAmount = parseAmount(amount);

      await AllureReporter.step(`Verify debit direction: actual ${actualAmount.toFixed(2)}`, async () => {
        expect(actualAmount.isNegative()).toBe(true);
      });

      totalDebit = totalDebit.plus(actualAmount);

      transactionEvidence.push({
        id,

        description: `Buy ${symbol}`,

        amount,
      });
    }

    const expectedDebit = parseAmount(confirmationTotal).negated();

    // ==========================================
    // STEP 9: Capture reconciliation evidence
    // ==========================================

    const summary = {
      testCase: "A11",

      symbol,

      quantity,

      attemptedTaps: tapCount,

      initialCount,

      finalCount,

      maximumCount,

      transactionIncrement,

      matchingTransactionCount,

      expectedDebit: expectedDebit.toFixed(2),

      actualDebit: totalDebit.toFixed(2),

      transactions: transactionEvidence,
    };

    console.log("--------------------------------");

    console.log("A11 DUPLICATE SUBMISSION SUMMARY");

    console.log(JSON.stringify(summary, null, 2));

    writeFileSync(
      `${evidencePrefix}-summary.json`,

      JSON.stringify(summary, null, 2),

      "utf-8",
    );

    AllureReporter.attachJson("Duplicate submission reconciliation (before assertions)", summary);
    await captureEvidence("05-transaction-reconciliation");

    // ==========================================
    // STEP 10: Assert duplicate prevention
    // ==========================================

    await AllureReporter.step(`Verify exactly one new transaction: expected 1, actual ${transactionIncrement}`, async () => {
      expect(transactionIncrement).toBe(1);
    });

    await AllureReporter.step(`Verify maximum observed count: expected ${initialCount + 1}, actual ${maximumCount}`, async () => {
      expect(maximumCount).toBe(initialCount + 1);
    });

    await AllureReporter.step(`Verify matching Buy transaction count: expected 1, actual ${matchingTransactionCount}`, async () => {
      expect(matchingTransactionCount).toBe(1);
    });

    await AllureReporter.step(`Verify aggregate debit: expected ${expectedDebit.toFixed(2)}, actual ${totalDebit.toFixed(2)}`, async () => {
      expect(totalDebit.toFixed(2)).toBe(expectedDebit.toFixed(2));
    });

    console.log("Single transaction count validated");

    console.log("Single matching Buy transaction validated");

    console.log("Single financial debit validated");

    console.log("--------------------------------");

    console.log("PASS: Duplicate order submission prevented");

    console.log("--------------------------------");
  });
});
