# ctx-budget

Plan a context window before you send a prompt. Describe each section of the
prompt in an INI file with a weight and a minimum, and the CLI returns the
token budget every section gets. No dependencies, no build step.

## Quick start

```sh
node --experimental-strip-types src/cli.ts examples/budget.ini --window 8192 --reserve 512
```

```text
section      tokens   share
system         1949   25.4%
history        3782   49.2%
retrieval      1333   17.4%
scratch         616    8.0%
unallocated       0    0.0%
```

## Flags

| Flag | Default | Meaning |
| --- | --- | --- |
| `--window` | `8192` | Total context window in tokens. |
| `--reserve` | `0` | Tokens held back for the model reply. |
| `--format` | `table` | Output shape: `table` or `json`. |
| `--help` | - | Print usage and exit 0. |

The plan path is the only positional argument, and it is required.

## Plan file

```ini
[system]
weight = 3
min = 400

[history]
weight = 5
min = 1200
max = 4096
```

`weight` decides how spare tokens are shared, `min` is guaranteed to every
section, and `max` caps one. Blank lines and lines starting with `#` or `;`
are ignored. Duplicate sections, unknown keys, and non-numeric values are
reported as errors instead of being skipped.

## Exit codes

| Code | Meaning |
| --- | --- |
| `0` | Budget printed to stdout. |
| `1` | Bad flag or no plan path. |
| `2` | Plan could not be parsed or the minimums do not fit. |

## Tests

```sh
npm test
```

The tests use the built-in `node:test` runner, so there is nothing to install.
