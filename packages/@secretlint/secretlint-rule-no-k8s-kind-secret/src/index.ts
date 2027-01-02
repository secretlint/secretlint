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

// A line that starts with `---` or `...`. js-yaml allows a byte order mark before it.
// Does not use the flag `m` and `\s`, because they also match characters that YAML does not handle as a line break
// or white space, for example U+2028
const DOCUMENT_MARKER = /(?<![^\r\n])\uFEFF?(?:---|\.\.\.)(?![^ \t\r\n])/g;

/**
 * Return the documents of the YAML that have a mapping at the root, with the range of each document.
 * The range does not include the markers (`---` and `...`) and the white space around the document.
 */
const loadMappingDocuments = (content: string) => {
    const events = parseEvents(content, {});
    const manifests = constructFromEvents(events, { source: content });
    const markers = [...content.matchAll(DOCUMENT_MARKER)];
    const documentIndexes = events.flatMap((event, index) => (event.type === EVENT_ID.DOCUMENT ? [index] : []));
    return documentIndexes.flatMap((documentIndex, index) => {
        // A document event is followed by the event of the root node
        const root = events[documentIndex + 1];
        if (root?.type !== EVENT_ID.MAPPING) {
            return [];
        }
        // The range always includes all values, even if a value has a text like a marker
        const valuesEnd = events
            .slice(documentIndex, documentIndexes[index + 1])
            .reduce((end, event) => (event.type === EVENT_ID.SCALAR ? Math.max(end, event.valueEnd) : end), root.start);
        const previousMarker = markers.findLast((marker) => marker.index < root.start);
        const nextMarker = markers.find((marker) => marker.index >= valuesEnd);
        const start = previousMarker ? previousMarker.index + previousMarker[0].length : 0;
        const text = content.slice(start, nextMarker?.index);
        return [
            {
                manifest: manifests[index] as Record<string, unknown>,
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
