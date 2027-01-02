import type {
    SecretLintRuleContext,
    SecretLintRuleCreator,
    SecretLintRuleMessageTranslate,
    SecretLintSourceCode,
} from "@secretlint/types";
import path from "node:path";
import { constructFromEvents, EVENT_ID, parseEvents } from "js-yaml";

export const messages = {
    disallowToUseKindSecret: {
        en: (props: { FILE_NAME: string }) => `disallow to use Kind: Secret in manifest: ${props.FILE_NAME}`,
        ja: (props: { FILE_NAME: string }) => `Kind: Secretのmanifestがみつかりました: ${props.FILE_NAME}`,
    },
};

export type Options = {};

/**
 * Return the documents of the YAML that have a mapping at the root, with the range of each document.
 * The range does not include the markers (`---` and `...`) and the white space around the document.
 */
const loadMappingDocuments = (content: string) => {
    const events = parseEvents(content, {});
    const documents = constructFromEvents(events, { source: content });
    // A line that starts with a marker is always a boundary of documents, even in a block scalar
    const markers = [...content.matchAll(/^(?:---|\.\.\.)(?=\s|$)/gm)];
    // A document event is followed by the event of the root node
    const roots = events.flatMap((event, index) => (event.type === EVENT_ID.DOCUMENT ? [events[index + 1]] : []));
    return roots.flatMap((root, index) => {
        if (root?.type !== EVENT_ID.MAPPING) {
            return [];
        }
        const previousMarker = markers.findLast((marker) => marker.index < root.start);
        const nextMarker = markers.find((marker) => marker.index > root.start);
        const start = previousMarker ? previousMarker.index + previousMarker[0].length : 0;
        const text = content.slice(start, nextMarker?.index);
        return [
            {
                manifest: documents[index] as Record<string, unknown>,
                range: [start + text.length - text.trimStart().length, start + text.trimEnd().length] as const,
            },
        ];
    });
};

function reportIfFoundKindSecret({
    source,
    context,
    t,
}: {
    source: SecretLintSourceCode;
    options: Required<Options>;
    context: SecretLintRuleContext;
    t: SecretLintRuleMessageTranslate<typeof messages>;
}) {
    try {
        // Support multi manifest
        for (const { manifest, range } of loadMappingDocuments(source.content)) {
            // kind: Secret (the field names of Kubernetes are case-sensitive)
            if (manifest["kind"] !== "Secret") {
                continue;
            }
            context.report({
                message: t("disallowToUseKindSecret", {
                    FILE_NAME: source.filePath ? path.basename(source.filePath) : "",
                }),
                range,
            });
        }
    } catch {
        // nope
    }
}

export const creator: SecretLintRuleCreator<Options> = {
    messages,
    meta: {
        id: "@secretlint/secretlint-rule-no-k8s-kind-secret",
        recommended: false,
        type: "scanner",
        supportedContentTypes: ["text"],
        docs: {
            url: "https://github.com/secretlint/secretlint/blob/master/packages/%40secretlint/secretlint-rule-no-k8s-kind-secret/README.md",
        },
    },
    create(context, options) {
        const t = context.createTranslator(messages);
        return {
            file(source: SecretLintSourceCode) {
                if (source.ext === ".yaml" || source.ext === ".yml") {
                    reportIfFoundKindSecret({ source, options, context, t });
                }
            },
        };
    },
};
