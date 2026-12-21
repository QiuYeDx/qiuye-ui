# QIUYE-UI-PIT-0022: Rebuilding the react-markdown component mapping remounts the whole document

## Area

Frontend / React identity and streaming performance

## Triggers

MarkdownRenderer, ChatMarkdownRenderer, streaming output, `createComponents`,
adding a value to the preset context, inline `labels={{ ... }}` / `codeBlock={{ ... }}`

## Symptoms

While content streams in, images flash their skeleton again, code blocks lose
their scroll position, text selection disappears, and every update costs tens
of milliseconds. Static pages look fine, so it is easy to miss.

## Root cause

Every entry of the mapping is a component type. If the mapping is created in a
`useMemo` that depends on anything derived from `content` (heading ids did),
React sees new types on each update and unmounts everything.

## Do

- Create the mapping once per preset and expose changing values through getters
  on `ctx` (see `MarkdownRendererCore.tsx`); read `ctx.x` during render.
- Keep heavy leaves (`MarkdownCodeBlock`, `MermaidBlock`) wrapped in `memo`.

## Avoid

- Destructuring `ctx` at the top of `createXxxComponents`.
- Adding value dependencies to the `presetComponents` memo.

## Validation

Keep a reference to an early `pre` / `img` node, append text to `content`, and
check that `node.isConnected` is still true.
