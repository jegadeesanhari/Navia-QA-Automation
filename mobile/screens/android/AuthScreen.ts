import { BaseScreen } from "../BaseScreen";

export class AuthScreen extends BaseScreen {
  private readonly loginScreen = "id=auth.login";

  private readonly loginButton = "id=auth.webLoginButton";

  private readonly passcodeField = "id=auth.passcodeField";

  async verifyLoginScreen(): Promise<void> {
    await this.verifyVisible(this.loginScreen);
  }

  async clickLogin(): Promise<void> {
    await this.click(this.loginButton);
  }

  async verifyAuthScreen(): Promise<void> {
    await this.waitForVisible(this.passcodeField, 20000);

    await this.verifyVisible(this.passcodeField);
  }

  async enterPasscode(passcode: string): Promise<void> {
    await this.clearAndFill(this.passcodeField, passcode);
  }
  async verifyPasscodeCreationScreen(): Promise<void> {
    await this.waitForVisible(
      'android=new UiSelector().text("Create a passcode")',
    );

    await this.verifyAuthScreen();
  }
}
