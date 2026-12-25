# @secretlint/core

Core library for @secretlint.

The core is written by Pure JavaScript.
It work on Browser and Node.js.

## Install

Install with [npm](https://www.npmjs.com/):

    npm install @secretlint/core

## Usage

- [ ] Write usage instructions

### Mask the reported values

`applyMask(content, messages)` returns the content with the reported values replaced by `*`. `messages` is the messages of the lint result of the same content.
It returns a string for a string, and bytes (`Uint8Array`) for bytes. For bytes, it keeps all other bytes, also if they are not valid UTF-8.

```js
import { applyMask, lintSource } from "@secretlint/core";

const { messages } = await lintSource({ source, options });
const masked = applyMask(source.content, messages);
```

## Changelog

See [Releases page](https://github.com/secretlint/secretlint/releases).

## Running tests

Install devDependencies and Run `npm test`:

    npm test

## Contributing

Pull requests and stars are always welcome.

For bugs and feature requests, [please create an issue](https://github.com/secretlint/secretlint/issues).

1. Fork it!
2. Create your feature branch: `git checkout -b my-new-feature`
3. Commit your changes: `git commit -am 'Add some feature'`
4. Push to the branch: `git push origin my-new-feature`
5. Submit a pull request :D

## Author

- [github/azu](https://github.com/azu)
- [twitter/azu_re](https://twitter.com/azu_re)

## License

MIT © azu
