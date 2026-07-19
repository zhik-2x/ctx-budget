# ctx-budget

Plan a context window by splitting it across prompt sections. Each section gets
a weight and a minimum inside a small INI file.

```sh
node --experimental-strip-types src/cli.ts examples/budget.ini --window 8192
```
