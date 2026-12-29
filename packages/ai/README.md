# AI tools

`findTools` discovers installed command-line tools. `discoverTools(helperPath)` also queries the macOS voice helper. The [catalogue](src/catalog.ts) gives the supported jobs in preference order. `toolOptions(role, installed)` also includes missing candidates. Status checks never generate content. See [accounts and limits](../../docs/ai-tools.md).

- `describeFootage(tool, options)` is a stream. Save each description as it arrives. If the stream fails, run it again with the saved ones as `existing` and only the rest is sent.
- `planCut(tool, options)` returns version 1, or the next free version when `cuts` isn't empty.
- `reviseCut(tool, options)` returns the next version and a list of changes. Clips that stay keep their IDs, so `diffCuts` shows what really changed.
- `tool.makePicture(request)` accepts an optional local `reference` and `transparent` requirement. It decodes a single PNG before saving the original bytes and returning its new file name. Supplying `pictures` to a plan or revision lets only the accepted draft create overlays.

A plan has no sound files. `voiceScript` holds every line with an estimated length and `musicBrief` describes the music. `packages/audio` records the lines. Later revisions keep the recording of every line whose text stays, and music as long as its brief stays, placed to end with the film.

Interrupting any of these stops the tool and everything it started.

## Safety

Each request runs in a new temporary folder that is removed afterwards. Pictures are copied there under neutral names, and prompts use short references instead of file names and identifiers. Each file in `src/tools` lists the options that take away a tool's files, commands and browsing. When you change them, ask the real tool to break out and check that it can't.

Codex and Antigravity save pictures they make in their own folders and leave them there. Antigravity also keeps its conversations. We don't delete anything from those folders.

## Prompts

Prompts are in `src/prompts`. Raising `DESCRIPTION_PROMPT_VERSION` in core includes older descriptions in the count shown before the user sends selected footage again.
