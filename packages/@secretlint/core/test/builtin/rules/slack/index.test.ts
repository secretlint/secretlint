import assert from "node:assert";
import { lintSource } from "../../../../src/index.js";
import { creator as slackRule } from "../../../../src/builtin/rules/slack/index.js";

describe("@secretlint/secretlint-rule-slack locale", () => {
    it("should format IncomingWebhook message in ja locale", async () => {
        const fakeWebhookUrl = "https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX";
        const result = await lintSource({
            source: {
                content: fakeWebhookUrl,
                filePath: "/path/to/file.txt",
                contentType: "text",
            },
            options: {
                locale: "ja",
                config: {
                    rules: [
                        {
                            id: "@secretlint/secretlint-rule-slack",
                            rule: slackRule,
                            options: {},
                        },
                    ],
                },
            },
        });
        assert.strictEqual(result.messages.length, 1);
        assert.strictEqual(result.messages[0]?.message, `SlackのIncoming Webhooks: ${fakeWebhookUrl} がみつかりました`);
    });
});
