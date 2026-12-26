import { applyMask } from "@secretlint/core";
import type { SecretLintFormatter } from "@secretlint/types";

const formatter: SecretLintFormatter = (results, { getSource }) => {
    let resultOutput = "";
    for (const result of results) {
        const sourceContentType = result.sourceContentType;
        if (sourceContentType === "binary") {
            throw new Error("--format=mask-result: Binary file is not supported");
        }
        // The result does not have the content of the source
        const sourceContent = getSource?.(result.filePath);
        if (sourceContent === undefined) {
            throw new Error("--format=mask-result: the content of the source is not found");
        }
        resultOutput += applyMask(sourceContent, result.messages);
    }
    return resultOutput;
};

export default formatter;
