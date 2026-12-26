# @secretlint/secretlint-rule-llamacloud

A rule for detecting [LlamaCloud](https://cloud.llamaindex.ai/) API keys in your code.

This rule is built into secretlint (`@secretlint/core`), so you do not need to install a package for it.
This rule is in [@secretlint/secretlint-rule-preset-canary](./preset-canary.md), and is not in [@secretlint/secretlint-rule-preset-recommend](./preset-recommend.md) yet.

## Usage

Via `.secretlintrc.json`

```json
{
    "rules": [
        {
            "id": "@secretlint/secretlint-rule-llamacloud"
        }
    ]
}
```

## MessageIDs

### LLAMACLOUD_API_KEY

LlamaCloud API key is detected. The format is `llx-` followed by 44 to 52 alphanumeric characters.

**NG** examples (`****` is the rest of the token):

```
llx-****
```

## Options

- `allows: string[]`
    - Allows a list of [RegExp-like String](https://github.com/textlint/regexp-string-matcher#regexp-like-string)

## References

- [run-llama/llama_index: LlamaCloud](https://github.com/run-llama/llama_index/blob/84453fa82764fb8053e4ab9e32d68be486f1230d/docs/src/content/docs/framework/understanding/rag/loading/llamacloud.md)
