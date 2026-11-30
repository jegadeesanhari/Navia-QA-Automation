import { AuthScreen } from "../../screens/android/AuthScreen";
import { WebLoginScreen } from "../../screens/android/WebLoginScreen";
import { OtpScreen } from "../../screens/android/OtpScreen";

import { driver, $, expect } from "@wdio/globals";
import { writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

import { AuthenticationHelper } from "../../helpers/android/AuthenticationHelper";

import { AllureReporter } from "../../../shared/utils/AllureReporter";

describe("Android - Authentication", () => {
  const authentication = new AuthenticationHelper();

  const authScreen = new AuthScreen();
  const webLoginScreen = new WebLoginScreen();
  const otpScreen = new OtpScreen();

  // Reusable evidence capture method

  async function captureEvidence(
    fileName: string,
    description: string,
  ): Promise<void> {
    const screenshot = await driver.saveScreenshot(
      `evidence/android/${fileName}.png`,
    );

    const xml = await driver.getPageSource();

    writeFileSync(`evidence/android/${fileName}.xml`, xml, "utf-8");

    AllureReporter.attachScreenshot(description, screenshot.toString("base64"));

    AllureReporter.attachXml(`${description} - UI hierarchy`, xml);
  }

  // ==================================================
  // A01 - Successful Authentication and Relaunch
  // ==================================================

  it("A01 - Verify successful authentication", async () => {
    AllureReporter.configureTest(
      "Authentication",
      "Successful authentication and session protection",
      "Verify that a valid customer can authenticate, " +
        "access the protected dashboard, and is required " +
        "to authenticate again after application relaunch.",
      "critical",
    );

    const appPackage = process.env.ANDROID_APP_PACKAGE;
    const udid = process.env.ANDROID_UDID;
    const passcode = process.env.APP_PASSCODE;

    const appActivity = process.env.ANDROID_APP_ACTIVITY || ".MainActivity";

    if (!appPackage || !udid || !passcode) {
      throw new Error("Required Android environment variables are missing");
    }

    // Step 1: Start controlled clean session

    await AllureReporter.step(
      "Launch application in clean configuration",
      async () => {
        execFileSync("adb", [
          "-s",
          udid,
          "shell",
          "am",
          "force-stop",
          appPackage,
        ]);

        execFileSync("adb", [
          "-s",
          udid,
          "shell",
          "am",
          "start",
          "-W",
          "-n",
          `${appPackage}/${appActivity}`,
          "--es",
          "CHAOSBANK_PROFILE",
          "clean",
        ]);
      },
    );

    // Step 2: Complete authentication

    await AllureReporter.step(
      "Complete authentication using valid credentials, OTP and passcode",
      async () => {
        await authentication.login();
      },
    );

    await AllureReporter.step(
      "Verify authenticated customer can access the protected dashboard",
      async () => {
        await expect($("id=home.root")).toBeDisplayed();

        console.log("Authenticated dashboard validated");
      },
    );

    // Step 3: Capture success evidence

    await AllureReporter.step(
      "Capture successful authentication evidence",
      async () => {
        await captureEvidence(
          "A01-success",
          "Authenticated customer dashboard",
        );
      },
    );

    // Step 4: Restart application

    await AllureReporter.step(
      "Terminate and relaunch the application",
      async () => {
        await driver.terminateApp(appPackage);

        console.log("Application terminated");

        await driver.activateApp(appPackage);

        console.log("Application relaunched");
      },
    );

    // Step 5: Verify authentication gate

    await AllureReporter.step(
      "Verify authentication gate is enforced after relaunch",
      async () => {
        await expect($("id=auth.gate")).toBeDisplayed();
      },
    );

    await AllureReporter.step(
      "Verify protected dashboard cannot be accessed without re-authentication",
      async () => {
        await expect($("id=home.root")).not.toBeDisplayed();

        console.log("Protected dashboard is not accessible after relaunch");
      },
    );

    // Step 6: Validate login screen

    await AllureReporter.step(
      "Verify login screen is displayed after application relaunch",
      async () => {
        await expect($("id=auth.login")).toBeDisplayed();
      },
    );

    await AllureReporter.step(
      "Verify login functionality remains available",
      async () => {
        await expect($("id=auth.webLoginButton")).toBeEnabled();

        console.log("Login screen displayed after relaunch");
      },
    );

    // Step 7: Capture protected-state evidence

    await AllureReporter.step(
      "Capture evidence of protected application state",
      async () => {
        await captureEvidence(
          "A01-relaunch-locked",
          "Authentication required after relaunch",
        );
      },
    );

    // Step 8: Re-authenticate

    await AllureReporter.step("Complete valid re-authentication", async () => {
      await authentication.login();
    });

    await AllureReporter.step(
      "Verify dashboard access is restored after successful re-authentication",
      async () => {
        await expect($("id=home.root")).toBeDisplayed();

        console.log("Dashboard accessible after re-authentication");
      },
    );

    // Step 9: Capture recovery evidence

    await AllureReporter.step(
      "Capture successful session recovery evidence",
      async () => {
        await captureEvidence(
          "A01-relaunch-authenticated",
          "Dashboard restored after re-authentication",
        );
      },
    );

    AllureReporter.attachText(
      "Business validation summary",
      [
        "Successful authentication: Validated",
        "Protected dashboard access: Validated",
        "Authentication gate after relaunch: Validated",
        "Unauthenticated dashboard access: Prevented",
        "Re-authentication: Successful",
        "Session recovery: Validated",
      ].join("\n"),
    );

    console.log("PASS: A01 Authentication and relaunch");
  });

  // ==================================================
  // A02 - Invalid OTP Authentication
  // ==================================================

  it("A02 - Validate invalid OTP authentication", async () => {
    AllureReporter.configureTest(
      "Authentication",
      "Invalid OTP rejection and recovery",
      "Verify that an incorrect OTP is rejected, " +
        "protected trading functionality remains inaccessible, " +
        "and valid authentication can subsequently be completed.",
      "critical",
    );

    const appPackage = process.env.ANDROID_APP_PACKAGE;
    const udid = process.env.ANDROID_UDID;

    const appActivity = process.env.ANDROID_APP_ACTIVITY || ".MainActivity";

    const username = process.env.APP_USERNAME;
    const password = process.env.APP_PASSWORD;
    const validOtp = process.env.APP_OTP;

    if (!appPackage || !udid || !username || !password || !validOtp) {
      throw new Error("Required authentication test data is missing");
    }

    const invalidOtp = validOtp === "999999" ? "111111" : "999999";

    // Step 1: Launch clean application

    await AllureReporter.step(
      "Launch application in clean configuration",
      async () => {
        execFileSync("adb", [
          "-s",
          udid,
          "shell",
          "am",
          "force-stop",
          appPackage,
        ]);

        execFileSync("adb", [
          "-s",
          udid,
          "shell",
          "am",
          "start",
          "-W",
          "-n",
          `${appPackage}/${appActivity}`,
          "--es",
          "CHAOSBANK_PROFILE",
          "clean",
        ]);

        console.log("Clean application launched");
      },
    );

    // Step 2: Validate native login screen

    await AllureReporter.step(
      "Verify native welcome screen and initiate login",
      async () => {
        await authScreen.verifyLoginScreen();

        await authScreen.clickLogin();

        console.log("Welcome screen validated");
      },
    );

    // Step 3: Submit valid credentials

    await AllureReporter.step(
      "Submit valid credentials through WebView login",
      async () => {
        await webLoginScreen.switchToWebView();

        try {
          await webLoginScreen.verifyWebLoginScreen();

          await webLoginScreen.login(username, password);
        } finally {
          await webLoginScreen.switchToNative();
        }

        console.log("Valid credentials submitted");
      },
    );

    // Step 4: Verify OTP screen

    await AllureReporter.step(
      "Verify OTP challenge is displayed and a fresh OTP is available",
      async () => {
        await otpScreen.verifyOtpScreen();

        if (await otpScreen.isOtpExpired()) {
          await otpScreen.resendOtp();

          await driver.waitUntil(
            async () => !(await otpScreen.isOtpExpired()),
            {
              timeout: 10000,
              interval: 250,
              timeoutMsg: "Fresh OTP was not available",
            },
          );
        }

        console.log("OTP screen validated");
      },
    );

    // Step 5: Submit invalid OTP

    await AllureReporter.step("Submit an incorrect six-digit OTP", async () => {
      await otpScreen.enterOtp(invalidOtp);

      console.log("Invalid OTP submitted");
    });

    // Step 6: Validate rejection

    await AllureReporter.step(
      'Verify incorrect OTP is rejected with message "Incorrect code (1/3)"',
      async () => {
        await otpScreen.verifyOtpError("Incorrect code (1/3)");

        console.log("Invalid OTP rejection validated");
      },
    );

    // Step 7: Verify authentication has not advanced

    await AllureReporter.step(
      "Verify authentication gate remains enforced after invalid OTP",
      async () => {
        await expect($("id=auth.gate")).toBeDisplayed();

        console.log("Authentication gate remains enforced");
      },
    );

    await AllureReporter.step(
      "Verify customer remains on OTP verification screen",
      async () => {
        await expect($("id=auth.otp")).toBeDisplayed();
      },
    );

    await AllureReporter.step(
      "Verify passcode creation is inaccessible after invalid OTP",
      async () => {
        await expect($("id=auth.passcodeField")).not.toBeDisplayed();

        console.log("Passcode screen is not accessible");
      },
    );

    await AllureReporter.step(
      "Verify protected dashboard is inaccessible after invalid OTP",
      async () => {
        await expect($("id=home.root")).not.toBeDisplayed();

        console.log("Protected dashboard is not accessible");
      },
    );

    // Step 8: Capture rejection evidence

    await AllureReporter.step(
      "Capture invalid OTP rejection evidence",
      async () => {
        await captureEvidence(
          "A02-invalid-otp-success",
          "Invalid OTP rejected and access denied",
        );
      },
    );

    // Step 9: Recover from negative authentication

    await AllureReporter.step(
      "Restart application to initiate valid authentication recovery",
      async () => {
        execFileSync("adb", [
          "-s",
          udid,
          "shell",
          "am",
          "force-stop",
          appPackage,
        ]);

        execFileSync("adb", [
          "-s",
          udid,
          "shell",
          "am",
          "start",
          "-W",
          "-n",
          `${appPackage}/${appActivity}`,
          "--es",
          "CHAOSBANK_PROFILE",
          "clean",
        ]);
      },
    );

    await AllureReporter.step(
      "Complete authentication using valid credentials and OTP",
      async () => {
        await authentication.login();
      },
    );

    await AllureReporter.step(
      "Verify valid authentication restores protected dashboard access",
      async () => {
        await expect($("id=home.root")).toBeDisplayed();

        console.log("Valid authentication recovery validated");
      },
    );

    // Step 10: Capture recovery evidence

    await AllureReporter.step(
      "Capture successful authentication recovery evidence",
      async () => {
        await captureEvidence(
          "A02-recovery-success",
          "Dashboard accessible after valid authentication",
        );
      },
    );

    AllureReporter.attachText(
      "Business validation summary",
      [
        "Invalid OTP: Rejected",
        "Expected rejection message: Incorrect code (1/3)",
        "Rejection message assertion: Passed",
        "Authentication gate: Enforced",
        "OTP verification screen: Remained displayed",
        "Passcode creation: Inaccessible",
        "Protected dashboard: Inaccessible",
        "Valid authentication recovery: Successful",
      ].join("\n"),
    );

    console.log("PASS: A02 Invalid OTP rejected");
  });
});
