// The Markdown of findings, for the job summary (compare.mjs) and the comment on a pull request (comment-findings.mjs).
const MAX_FINDING_ROWS = 50;

/**
 * A code span in a table cell. GitHub does not make a link, a mention, or HTML of the text in it.
 */
export const codeCell = (value) => `\`${escapeCell(value)}\``;

export const escapeCell = (value) =>
    String(value)
        .replaceAll("\\", "\\\\")
        .replaceAll("|", "\\|")
        .replaceAll("`", "'")
        .replace(/[\r\n]+/g, " ");

/**
 * The files of the repositories set are at `<owner>/<name>/<path>`: link them to the pinned commit.
 */
const locationCell = (finding, commits) => {
    const text = codeCell(`${finding.file}:${finding.line}`);
    const [owner, name, ...paths] = finding.file.split("/");
    const commit = commits[`${owner}/${name}`];
    if (!commit) {
        return text;
    }
    // encodeURIComponent keeps parentheses, and they end a Markdown link
    const encodedPath = paths
        .map((part) => encodeURIComponent(part).replaceAll("(", "%28").replaceAll(")", "%29"))
        .join("/");
    // plain=1 shows the lines of a file that GitHub renders, such as Markdown
    return `[${text}](https://github.com/${owner}/${name}/blob/${commit}/${encodedPath}?plain=1#L${finding.line})`;
};

/**
 * @param {string} title
 * @param {{ ruleId: string, messageId: string, file: string, line: number }[]} findings
 * @param {{ commits?: Record<string, string>, moreRowsIn: string }} options commits: the commit of each repository of the repositories set
 */
export const markdownFindings = (title, findings, { commits = {}, moreRowsIn }) => {
    if (findings.length === 0) {
        return [];
    }
    const rows = findings
        .slice(0, MAX_FINDING_ROWS)
        .map(
            (finding) =>
                `| ${codeCell(finding.ruleId)} | ${codeCell(finding.messageId)} | ${locationCell(finding, commits)} |`,
        );
    const more =
        findings.length > MAX_FINDING_ROWS
            ? [`\n${findings.length - MAX_FINDING_ROWS} more rows are in ${moreRowsIn}.`]
            : [];
    return [
        `**${title}** (${findings.length})`,
        "",
        "| Rule | Message ID | Location |",
        "| --- | --- | --- |",
        ...rows,
        ...more,
        "",
    ];
};
