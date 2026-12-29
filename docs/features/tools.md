# AI tools

The desktop process checks installed tools when the window regains focus. Descriptions, planning, pictures, speech, music, effects and video each have their own choice. Checking a tool never generates content. Account and model checks can use the network.

## Rules

- The desktop asks for permission in a native confirmation for each tool and task. Planning and corrections share one permission. Descriptions and pictures each have their own. Cancelling leaves the previous choice in place. A declined illustration leaves the cut playable.
- The desktop checks the actual destination before sending anything. Automatic selection can change after a restart. Missing, damaged or incompatible settings carry no permissions. The old window preference grants none.
- The app removes each temporary tool folder after use and clears any left by a crash the next time it starts.
- Automatic uses the first compatible, signed-in tool with an account allowance, or a free local voice. A charge per use is never automatic. A missing explicit choice stays unassigned.
- A failed tool does not send footage or prompts to a second service. The job stays with that tool, so the person can try again, choose another one or turn the job off. `lastFailure` says what went wrong. A change of tool never starts a job.
- During planning or a correction, the editor asks for artwork only when requested. A picture has a description, a start time and a length within its scene. Up to three scenes can get one new picture each. A previous graphic follows its scene.
- Only a running job can make new graphics. Cancelling stops the process group. If generation fails, the remaining pictures are skipped and the cut is saved with the successful ones. An opaque cutout, an empty image and a success message without a readable PNG all count as failures.
- Codex and Antigravity retain copies. Antigravity retains conversations too. MagpieCut preserves original image bytes and saves the applicable terms with each graphic. The plan cannot name input or output files. Reference editing is available to the adapters. There is no reference picker yet.

## Interface

Settings lists one row each for describing footage, planning and revising cuts, generating pictures, and voice-over. Each row shows the chosen tool, a native-menu selector (`Automatic`, verified tools, `Off`), and one line explaining what stops the job and what to do (with an **Install guide** or **Voice guide** button where one helps). Unverified tools are not offered.

Before each AI step (beside **Describe**, above **Build film**, and under the correction field in Edit), one line states what leaves the Mac, which tool receives it, and who pays (when verified from `ToolOption.cost`), or why no tool can run with a direct action to fix it.

When describing stops because of a limit, sign-out or another tool error, the Footage screen keeps completed descriptions and shows a paused banner with **Choose what's next**, opening a dialog of verified tools, who pays and why any tool can't be used. Choosing another tool starts it only when the button says so, such as “Continue with Codex”, and still goes through native consent when needed. Still to be built from the [drawings](../design/README.md#screens): a paused correction and the notice about a skipped picture.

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

## Limits

Only Claude Code, Codex and Antigravity are enabled for descriptions and planning. Codex and Antigravity make pictures. Speech uses installed macOS voices. A person can still record their own lines or import music. Cloud speech, music, effects and video stay off. See the [provider checks](../ai-tools.md) and [tool catalogue](../../packages/ai/src/catalog.ts).
