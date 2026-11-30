import { AuthScreen } from "../../screens/android/AuthScreen";
import { WebLoginScreen } from "../../screens/android/WebLoginScreen";
import { OtpScreen } from "../../screens/android/OtpScreen";
import { HomeScreen } from "../../screens/android/HomeScreen";

export class AuthenticationHelper {
  private readonly authScreen = new AuthScreen();

  private readonly webLoginScreen = new WebLoginScreen();

  private readonly otpScreen = new OtpScreen();

  private readonly homeScreen = new HomeScreen();

  async login(): Promise<void> {
    const username = process.env.APP_USERNAME;
    const password = process.env.APP_PASSWORD;
    const otp = process.env.APP_OTP;
    const passcode = process.env.APP_PASSCODE;

    if (!username || !password || !otp || !passcode) {
      throw new Error("Authentication test data is missing");
    }

    // Native welcome screen

    await this.authScreen.verifyLoginScreen();

    await this.authScreen.clickLogin();

    console.log("Welcome screen validated");

    // WebView authentication

    await this.webLoginScreen.switchToWebView();

    try {
      await this.webLoginScreen.verifyWebLoginScreen();

      await this.webLoginScreen.login(username, password);
    } finally {
      await this.webLoginScreen.switchToNative();
    }

    console.log("Web login submitted");

    // OTP verification

    await this.otpScreen.verifyOtp(otp);

    console.log("OTP screen dismissed");

    // Passcode creation

    await this.authScreen.verifyPasscodeCreationScreen();

    await this.authScreen.enterPasscode(passcode);

    console.log("Passcode entered");

    // Normalize application navigation after authentication

    await this.homeScreen.returnToHome();

    console.log("Authentication successful");
    console.log("Home screen navigation validated");
  }
}
