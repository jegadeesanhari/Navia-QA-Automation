import allureReporter from "@wdio/allure-reporter";
import { Status } from "allure-js-commons";

type Severity =
    | "blocker"
    | "critical"
    | "normal"
    | "minor"
    | "trivial";

export class AllureReporter {

    static configureTest(
        feature: string,
        story: string,
        description: string,
        severity: Severity = "normal",
    ): void {

        allureReporter.addEpic("Navia Trading Application");

        allureReporter.addFeature(feature);

        allureReporter.addStory(story);

        allureReporter.addDescription(description);

        allureReporter.addSeverity(severity);
    }

    static async step<T>(
    name: string,
    action: () => Promise<T>,
): Promise<T> {

    allureReporter.startStep(name);

    try {

        const result = await action();

        allureReporter.endStep(Status.PASSED);

        return result;

    } catch (error) {

        allureReporter.endStep(Status.FAILED);

        throw error;
    }
}

    static attachText(
        name: string,
        content: string,
    ): void {

        allureReporter.addAttachment(
            name,
            content,
            "text/plain",
        );
    }

    static attachJson(
        name: string,
        data: unknown,
    ): void {

        allureReporter.addAttachment(
            name,
            JSON.stringify(data, null, 2),
            "application/json",
        );
    }

    static attachScreenshot(
        name: string,
        screenshot: string,
    ): void {

        allureReporter.addAttachment(
            name,
            Buffer.from(screenshot, "base64"),
            "image/png",
        );
    }

    static attachXml(
        name: string,
        xml: string,
    ): void {

        allureReporter.addAttachment(
            name,
            xml,
            "application/xml",
        );
    }

    static addDefect(
        defectId: string,
        description: string,
    ): void {

        allureReporter.addLabel("defect", defectId);

        allureReporter.addAttachment(
            `Defect: ${defectId}`,
            description,
            "text/plain",
        );
    }
}