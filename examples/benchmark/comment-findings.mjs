#!/usr/bin/env node
// Comment on a pull request when the findings of the repositories set differ between the base and the head.
// See docs/products/secretlint/features/change-comparison/
//
// This script runs with a token that can write to the pull request, so:
// - CI runs the copy of the base branch, not of the pull request.
// - The JSON comes from a job that ran the code of the pull request, so it is untrusted: only values of the expected form are used.
import fs from "node:fs";
import { codeCell, markdownFindings } from "./findings-markdown.mjs";

const SET_NAME = "repositories";
// finds the comment of an earlier push
const MARKER = "<!-- secretlint-repository-findings -->";
const COMMENT_AUTHOR = "github-actions[bot]";
// GitHub rejects a body of more than 65,536 characters
const MAX_BODY_LENGTH = 60_000;

const requireForm = (value, pattern, name) => {
    if (typeof value !== "string" || !pattern.test(value)) {
        throw new Error(`Unexpected ${name} in the comparison`);
    }
    return value;
};
const COMMIT = /^[0-9a-f]{40}$/;
const REPOSITORY = /^[\w.-]+\/[\w.-]+$/;
const RULE_ID = /^[\w@/.-]{1,200}$/;
const MESSAGE_ID = /^[\w.-]{1,200}$/;
const FILE = /^[^\0\r\n]{1,4096}$/;

const readFinding = (finding, commits) => {
    const file = requireForm(finding.file, FILE, "file");
    if (!Object.hasOwn(commits, file.split("/", 2).join("/"))) {
        throw new Error("Unexpected repository of a finding in the comparison");
    }
    if (!Number.isSafeInteger(finding.line) || finding.line < 0) {
        throw new Error("Unexpected line in the comparison");
    }
    return {
        ruleId: requireForm(finding.ruleId, RULE_ID, "rule id"),
        messageId: requireForm(finding.messageId, MESSAGE_ID, "message id"),
        file,
        line: finding.line,
    };
};

const readComparison = (jsonPath) => {
    const { base, sets } = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
    const set = sets.find(({ name }) => name === SET_NAME);
    if (!set) {
        throw new Error(`The comparison has no set: ${SET_NAME}`);
    }
    const commits = Object.fromEntries(
        set.repositories
            .filter(({ skipped }) => skipped === null)
            .map(({ repository, commit }) => [
                requireForm(repository, REPOSITORY, "repository"),
                requireForm(commit, COMMIT, "commit"),
            ]),
    );
    return {
        base: requireForm(base.commit, COMMIT, "commit"),
        commits,
        added: set.findings.added.map((finding) => readFinding(finding, commits)),
        removed: set.findings.removed.map((finding) => readFinding(finding, commits)),
    };
};

const countByRule = (findings) => Map.groupBy(findings, ({ ruleId }) => ruleId);

const toBody = ({ base, commits, added, removed }, headCommit, runUrl) => {
    const repositories = `${Object.keys(commits).length} public repositories`;
    const source = `Base: ${base}, head: ${headCommit} merged into the base branch. [All results](${runUrl})`;
    if (added.length === 0 && removed.length === 0) {
        return [MARKER, `### ✅ No change in the findings on ${repositories}`, "", source].join("\n");
    }
    const addedByRule = countByRule(added);
    const removedByRule = countByRule(removed);
    const ruleIds = [...new Set([...addedByRule.keys(), ...removedByRule.keys()])].sort();
    const summary = [
        MARKER,
        `### ⚠️ The findings on ${repositories} changed: +${added.length} / -${removed.length}`,
        "",
        source,
        "",
        "| Rule | Added | Removed |",
        "| --- | ---: | ---: |",
        ...ruleIds.map(
            (ruleId) =>
                `| ${codeCell(ruleId)} | ${addedByRule.get(ruleId)?.length ?? 0} | ${removedByRule.get(ruleId)?.length ?? 0} |`,
        ),
        "",
    ];
    const options = { commits, moreRowsIn: "the JSON artifact of the run" };
    const details = [
        "<details><summary>Findings</summary>",
        "",
        ...markdownFindings("Added", added, options),
        ...markdownFindings("Removed", removed, options),
        "</details>",
    ];
    const body = [...summary, ...details].join("\n");
    return body.length <= MAX_BODY_LENGTH
        ? body
        : [...summary, "The findings are too long for a comment: see all results."].join("\n");
};

const request = async (method, url, body) => {
    const response = await fetch(url, {
        method,
        headers: {
            accept: "application/vnd.github+json",
            authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
            "x-github-api-version": "2022-11-28",
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) {
        throw new Error(`${method} ${url}: HTTP ${response.status}`);
    }
    return response.json();
};

const findComment = async (commentsUrl) => {
    for (let page = 1; ; page++) {
        const comments = await request("GET", `${commentsUrl}?per_page=100&page=${page}`);
        const comment = comments.find(({ user, body }) => user?.login === COMMENT_AUTHOR && body?.startsWith(MARKER));
        if (comment || comments.length < 100) {
            return comment;
        }
    }
};

const [jsonPath] = process.argv.slice(2);
const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_SERVER_URL, HEAD_SHA, PULL_REQUEST_NUMBER } =
    process.env;
const comparison = readComparison(jsonPath);
const body = toBody(comparison, HEAD_SHA, `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`);
const issuesUrl = `${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/issues`;
const commentsUrl = `${issuesUrl}/${PULL_REQUEST_NUMBER}/comments`;
const comment = await findComment(commentsUrl);
if (comment) {
    await request("PATCH", `${issuesUrl}/comments/${comment.id}`, { body });
    console.log("Updated the comment");
} else if (comparison.added.length > 0 || comparison.removed.length > 0) {
    await request("POST", commentsUrl, { body });
    console.log("Added a comment");
} else {
    console.log("The findings did not change: no comment");
}
