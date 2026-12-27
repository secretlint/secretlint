import { lintSource } from "@secretlint/core";
export const make = (id, rule) => (o) => {
    const options = { locale: o.locale, maskSecrets: o.maskSecrets, config: { rules: [{ id, rule }] } };
    return ({ content, contentBytes, filePath, contentType = "text" }) =>
        lintSource({
            source: {
                content,
                contentBytes,
                filePath,
                ext: /[^./\\](\.[^./\\]+)$/.exec(filePath)?.[1] ?? "",
                contentType,
            },
            options,
        });
};
