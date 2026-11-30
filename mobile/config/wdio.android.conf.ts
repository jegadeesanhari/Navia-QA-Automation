import { config as sharedConfig } from "./wdio.shared.conf";

export const config = {
  ...sharedConfig,

  specs: ["../tests/android/**/*.spec.ts"],

  capabilities: [
    {
      platformName: "Android",

      "appium:automationName": "UiAutomator2",

      "appium:deviceName": "Navia_Android_API30",

      "appium:udid": process.env.ANDROID_UDID,

      "appium:platformVersion": process.env.ANDROID_VERSION,

      "appium:appPackage": process.env.ANDROID_APP_PACKAGE,

      "appium:appActivity": process.env.ANDROID_APP_ACTIVITY,

      "appium:noReset": true,

      "appium:newCommandTimeout": 120,

      "appium:settings": {
        disableIdLocatorAutocompletion: true,
      },

      "appium:optionalIntentArguments":
        `--es CHAOSBANK_PROFILE ${process.env.CHAOSBANK_PROFILE || "clean"}` +
        (process.env.CHAOSBANK_DEFECTS
          ? ` --es CHAOSBANK_DEFECTS ${process.env.CHAOSBANK_DEFECTS}`
          : ""),
    },
  ],
};
