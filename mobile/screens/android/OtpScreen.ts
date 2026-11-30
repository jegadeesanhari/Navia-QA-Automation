import { $ } from "@wdio/globals";
import { BaseScreen } from "../BaseScreen";

export class OtpScreen extends BaseScreen {
  private readonly otpScreen = "id=auth.otp";

  private readonly otpField = "id=auth.otpField";

  private readonly verifyButton = "id=auth.otpSubmit";

  private readonly resendButton = "id=auth.otpResend";

  private readonly expiryMessage = "id=auth.otpExpiry";

  private readonly otpError = "id=auth.otpError";

  async verifyOtpScreen(): Promise<void> {
    await this.waitForVisible(this.otpScreen);

    await this.verifyVisible(this.otpField);
  }

  async enterOtp(otp: string): Promise<void> {
    await this.clearAndFill(this.otpField, otp);
  }

  async clickVerify(): Promise<void> {
    await this.click(this.verifyButton);
  }

  async isOtpExpired(): Promise<boolean> {
    const element = await $(this.expiryMessage);

    if (!(await element.isDisplayed())) {
      return false;
    }

    const message = await element.getText();

    return message.includes("Code expired");
  }

  async resendOtp(): Promise<void> {
    const element = await $(this.resendButton);

    await element.waitForEnabled({
      timeout: 60000,
    });

    await element.click();
  }

  async verifyOtp(otp: string): Promise<void> {
    await this.verifyOtpScreen();

    if (await this.isOtpExpired()) {
      await this.resendOtp();
    }

    await this.enterOtp(otp);

    const otpContainer = await $(this.otpScreen);

    await otpContainer.waitForDisplayed({
      reverse: true,
      timeout: 20000,
    });
  }

  async verifyOtpError(expectedMessage: string): Promise<void> {

    await this.waitForVisible(this.otpError, 10000);

    await this.verifyText(
        this.otpError,
        expectedMessage
    );
}
}
