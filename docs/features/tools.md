# AI tools

The desktop process checks installed tools when the window regains focus. Descriptions, planning, pictures and speech each have their own choice. Music can use ChatGPT through Codex or a separate Google key. Automatic discovery never generates content. Account and model checks can use the network.

## Rules

- The desktop asks for permission in a native confirmation for each editing, description or picture tool and task. Making and changing a film share the library chat permission. Descriptions and pictures each have their own. Cancelling leaves the previous choice in place. A declined illustration leaves the cut playable.
- Descriptions and film chat ask again when their permissions expand. [Descriptions](descriptions.md#what-the-ai-sees) can send the tool dates, times, place names, album and folder names, captions and keywords. Even with a local model, Apple receives approximate positions for place lookup after approval.
- The desktop checks the actual destination before sending anything. Automatic selection can change after a restart. Missing, damaged or incompatible settings carry no permissions. The old window preference grants none.
- The app removes each temporary tool folder after use and clears any left by a crash the next time it starts.
- Automatic uses the first compatible, signed-in tool with an account allowance, or a free local voice. A charge per use is never automatic. A missing explicit choice stays unassigned.
- A failed tool does not send footage or prompts to a second service. The job stays with that tool, so the person can try again, choose another one or turn the job off. `lastFailure` says what went wrong. A change of tool never starts a job.
- The Graphics track sends a visual description to the chosen picture tool. A successful overlay lasts for the shot and follows it when it moves.
- Only a running job can make new graphics. Cancelling stops the process group. If generation fails, the saved version stays playable and the user can retry the failed prompt. An opaque cutout, an empty image and a success message without a readable PNG all count as failures.
- Codex and Antigravity retain copies. Antigravity retains conversations too. MagpieCut preserves original image bytes and saves the applicable terms with each graphic. The plan cannot name input or output files. Reference editing is available to the adapters. There is no reference picker yet.

## Interface

Settings puts the language beside Models. For describing the library and making or editing films, choose a tool, then one of its models, then how hard it thinks. Each job remembers its own choice. Changing tools starts with the suggested model and automatic thinking. Changing models keeps a supported level and otherwise returns to **Automatic**. Models without levels, including your own server, skip the last choice. Pictures and voice-over have their own tool choices.

In the tool list, **Automatic** shows the current tool when available. Choose **Off** to disable a job. Both hide the remaining choices in Settings.

For thinking, **Automatic** uses low for descriptions and the tool’s default for editing, or high for editing with Antigravity. Antigravity lists each family once. A choice saved with a level in the model name keeps that level if available.

A disabled option says why it cannot run. A blocked job explains what to do and offers **Install guide** or **Voice guide** where one helps. Unverified tools are not offered.

Beside **Describe**, the tool line explains what leaves the Mac and who pays. A paused queue keeps finished descriptions. Change the tool in Settings to resume with a different one.

The model button in a new film and in chat shows the current choices. Open it to change them or open Settings. Escape closes it and returns focus to the button. A failed or stopped turn restores the message. The user can edit it, switch models and send it again. The top bar shows progress and Cancel for other film jobs.

When a picture fails, the desktop keeps that request for the version until the app quits. Retrying creates a version only when a picture is added. The [tool choices](../design/README.md#screens) show cost and why an option is unavailable. The native permission check still applies.

Use `getTools` on opening and after a change reported by `onToolsChanged`. A background change cannot authorise a new destination. Keep the original three assignments for the film screen and native confirmation. Each entry in `jobs` has the saved `preference`, the currently `selected` tool or null, and ordered `options`. Send a tool ID, `"automatic"` or null (off) to `chooseTool`.

Show the job, model when known, tool, version, account, cost, retained copies, terms and what leaves the Mac before starting. Show reference and transparency support for pictures, language and voice for speech. A credit allowance can run out. Explain possible metered charges before any future opt-in. Keep unverified options disabled even after installation.

| State                         | Action                                                     |
| ----------------------------- | ---------------------------------------------------------- |
| Missing or incompatible       | Open the installation guide or update the tool             |
| Signed out or unknown billing | Sign in or check the account in the tool                   |
| Limit reached                 | Wait for a reset or choose another tool                    |
| No voices                     | Install a system voice                                     |
| Unverified                    | Explain the missing account, output or rights check        |
| Failed                        | Offer retry or another choice without starting either      |
| `CutReady.pictureSkipped`     | Keep preview available and explain why artwork was skipped |

Before export show `use.allows`, required credits and affected lines and graphics. The same summary comes with `Exported`. The user remains responsible for rights to footage, references and imported music.

## Music

Sign in to Codex with a paid ChatGPT plan that has Sound. The app checks the account and the Sound tool list in the background when the window opens or regains focus. This check can use the network and stops after five seconds. It starts no model turn. Creating music has its own native permission, separate from other Codex jobs. Choose the source in the [sound panel](sound.md#create-music).

For Google, save a key in Settings. There, **Music** sits below **Your own model**. [Get a key](https://aistudio.google.com/apikey) opens Google AI Studio. Use a project with billing enabled. Saving checks the key against the model list without generating anything. A refused key leaves any previous key in place. Offline, the app saves the key and reports that it could not check it.

The password field clears on submission. Electron safeStorage encrypts the key and the macOS Keychain holds it separately from the model key. The window can check whether a key is saved, replace it or remove it. Only **Create music** in the [sound panel](sound.md#create-music) starts a paid request. The chat can only write the description.

## Limits

The built-in choices for descriptions and planning are Claude Code, Codex and Antigravity. Codex and Antigravity make pictures. Speech uses installed macOS voices. A person can still record their own lines or import music. ChatGPT Sound and Google Lyria can create music. Cloud speech, effects and video stay off. See the [provider checks](../ai-tools.md) and [tool catalogue](../../packages/ai/src/catalog.ts).

## Film chat

Chat uses the planning tool. Library chat asks separately for each destination. The earlier permission for selected footage does not grant library access. The editor can receive the conversation, film name, settings, edits, source names, capture dates, place names or approximate coordinates, descriptions, transcripts and small frame copies within the film’s scope. For a command-line tool the app runs one private MCP server per turn. Its seven operations are in [the chat contract](../../packages/core/src/chat.ts). No original paths or arbitrary file, command or network operations are part of that contract.

Claude Code runs in restricted mode with an explicit tool list. Codex and Antigravity run in temporary homes linked to the CLI sign-in only. Codex also disables shell, browser, image generation, plugins and subagents. Its tool dispatcher can still list built-ins such as patching. The permission profile blocks writes and limits reads to the empty workspace. Antigravity loads the seven tools eagerly from the temporary workspace.

If a CLI replaces the linked sign-in file during a refresh, the app moves the update back atomically with owner-only permissions after the process stops, including after cancellation. A concurrent change to the original takes precedence. An expired session reported by a turn counts as signed out even when the CLI still reports an active login. Returning to the window allows another try.

## Your own model

**Your own model** in Settings accepts one OpenAI Chat Completions or Anthropic Messages server. Enter the address, select the API and set the context size to match the server. It defaults to 4k tokens. A local server can silently drop input beyond its limit. The app adds `/v1` for a bare host. Supply a full API base path for a different prefix. Loopback identifies a model running on this Mac. A local proxy may itself forward requests.

Other destinations are named before the model list or compatibility checks and again on first use for each job. Only loopback and private numeric LAN addresses may use HTTP. There are no redirects. A replacement server clears the old permissions and turns off jobs assigned to it. Automatic selection never picks an API server.

- `configureModelServer` saves the address, protocol and context size. **Test** submits one key action. Keep the saved key by leaving the password field empty, type a replacement, or choose **Remove**. A new key crosses the bridge once and the field clears. Electron safeStorage encrypts it and macOS Keychain holds the encrypted value. The window gets only `hasKey`. A different API or address cannot reuse the old key. Pass null to disconnect through the API.
- `listModels` asks the server for names. **Test** uses the first name if the field is empty. Choose another from the menu or type a name, including when a server has no list. `checkModel` tries a sample picture and a tool call. **Test again** refreshes that model’s results. **Cancel** or closing Settings interrupts a pending list or check. The saved connection stays in place. `getModelServer` returns the setup and results without contacting the server.
- `chooseModel` selects from the models in each tool option for descriptions or planning, which also leads chat. Passing null as the model restores the suggested choice. The fourth argument is a supported thinking level or null for automatic thinking. A model needs pictures to describe and tools to edit. A text-only editor can still read descriptions.
- The app runs the same seven tools itself for API chats. The server sees only their definitions and the results it requests. The app streams replies and stops after five minutes without data. Below 8,192 tokens it describes edit fields compactly and still checks each change against the complete schema. For small contexts it shortens the history and tool results, keeps calls with their answers and reserves space for the reply. The size estimate depends on the model’s tokenizer.
