# What can a command-line tool make for a film?

Checked 29–30 December 2026 on macOS 27.2. **T** means tried with the existing sign-in or locally, with a file decoded. **D** means documented, not tried. **Text** means documented headless text output only, a candidate for describing graphics. **—** means no verified headless route in this check. It says nothing about a provider's website, plug-ins or what arbitrary shell commands could do.

| Tool and version checked                                                                                         | Picture | Edit reference | Alpha | Graphics from code | Speech | Music | Effects | Video |
| ---------------------------------------------------------------------------------------------------------------- | ------- | -------------- | ----- | ------------------ | ------ | ----- | ------- | ----- |
| [Codex](https://developers.openai.com/codex/noninteractive/) 0.180.0                                             | T       | T              | T     | Text               | T      | T     | T       | —     |
| [Antigravity](https://antigravity.google/docs/cli/headless/) 1.6.4                                               | T       | T              | T     | Text               | —      | —     | —       | —     |
| [Claude Code](https://code.claude.com/docs/en/headless) 2.1.358                                                  | —       | —              | —     | T (static SVG)     | —      | —     | —       | —     |
| [Grok Build](https://docs.grok.com/build/cli/headless-scripting) 1.0.89                                          | —       | —              | —     | Text               | —      | —     | —       | —     |
| [Cursor Agent](https://cursor.com/docs/cli/headless) 2026.10.16-e3cb207                                          | —       | —              | —     | Text               | —      | —     | —       | —     |
| [OpenCode](https://opencode.ai/docs/cli/) 2.0.29                                                                 | —       | —              | —     | Text               | —      | —     | —       | —     |
| [Callstack Apex](https://github.com/callstack/apex-cli) 0.4.3                                                    | —       | —              | —     | —                  | —      | —     | —       | —     |
| [macOS say](https://support.apple.com/guide/mac-help/change-the-voice-your-mac-uses-to-speak-text-mchlp2290/mac) | —       | —              | —     | —                  | T      | —     | —       | —     |
| [Piper](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/CLI.md), local models                             | —       | —              | —     | —                  | D      | —     | —       | —     |
| [MiniMax CLI](https://github.com/MiniMax-AI/cli/blob/main/skill/SKILL.md), mmx                                   | D       | D              | —     | —                  | D      | —     | —       | D     |
| [ElevenLabs CLI](https://github.com/elevenlabs/cli), API                                                         | D       | D              | D     | —                  | D      | D     | D       | D     |
| [OpenAI CLI](https://developers.openai.com/api/docs/libraries/openai-cli), API                                   | D       | D              | —     | —                  | D      | —     | —       | —     |
| [Runway CLI](https://docs.dev.runwayml.com/guides/quickstart/), API                                              | D       | —              | —     | —                  | —      | —     | —       | D     |

The last five are documentation checks only. No installation, new login, API key, paid generation or playback. Timings below are single wall-clock measurements including startup. No account was deliberately exhausted. Where a command wasn't tried, actual bytes, duration, latency, extra copies, marks and exact CLI error text are unknown unless specified.

## ChatGPT Sound

[Sound help](https://help.openai.com/en/articles/20001764-generating-sound-in-chatgpt-and-codex) describes instrumental music for creative projects on paid ChatGPT plans. Usage limits and workspace controls apply. OpenAI gives no per-track allowance figure. It excludes API access, standalone songs, lyrics, singing and requests for a particular artist’s style. Describe instruments, mood and timing.

**CLI check, 30 December 2026.** A restricted `codex exec --json` returned Sound file links for music, effects and synthetic speech on 0.180.0. MagpieCut only creates music. The [adapter](../packages/ai/src/sound.ts) uses the same CLI’s [app server](https://developers.openai.com/codex/app-server/) over standard input and output. A temporary home links the sign-in. Only the Sound app is enabled. Discovery checks `account/read` and filters `mcpServerStatus/list` to the Sound connector on `codex_apps`. The app checks again at generation time in an ephemeral read-only thread.

The app issues one `mcpServer/tool/call` for `sound.generate_audio`. The caption is data. No model turn interprets it or selects a tool. Only the matching response can supply the WAV. The app ignores continuation data, rejects redirects and limits downloads to HTTPS on the public Sediment shards matched by OpenAI’s Sound download helper (`sdmnt` plus lowercase letters or digits under `oaiusercontent.com`). It counts bytes up to the advertised size, capped at 40 MiB. The Mac audio helper decodes the whole file.

Two invented descriptions through the built provider produced 48 kHz WAV files. Six seconds took 10.1 seconds and 90 seconds took 23.2 seconds, including startup and download. Both decoded to the requested length. No playback. These are individual measurements. The app-server protocol and the download hosts can change.

**Use and sharing.** The [European terms](https://openai.com/policies/eu-terms-of-use/) and [general terms](https://openai.com/policies/terms-of-use/) describe ownership between the user and OpenAI subject to applicable law. Outputs can be similar. Check third-party rights and review the result before use. Do not present AI output as human-made. The app stores the Codex catalogue terms with the track. That does not guarantee copyright, exclusivity or clearance for a particular film. The European terms also restrict automated extraction of output. The app-server documentation describes client integrations, but the Sound help page gives no specific third-party integration licence.

- For social posts, livestreams and demos, the [sharing policy](https://openai.com/policies/sharing-publication-policy/) calls for human review, attribution to you or your company and a clear indication that AI generated the content. The [service terms](https://openai.com/policies/service-terms/) separately cover voice conversations and API speech. The pages checked prescribe no specific credit line for instrumental Sound tracks.
- OpenAI describes an inaudible SynthID watermark in [audio provenance guidance](https://help.openai.com/en/articles/8912793-provenance-signals-in-content-processed-by-openai-tools). Leave origin signals intact. A watermark can become harder to detect after processing. It does not replace disclosure. We did not test watermark detection.

## Google Lyria 4

Checked against the documentation on 29 December 2026. The app uses the [Gemini API](https://aistudio.google.com/docs/music-generation) directly with a [Google AI Studio key](https://aistudio.google.com/apikey). The end-to-end test uses a local substitute and a silent MP3. No paid generation was tried.

- `lyria-4` returns 48 kHz stereo MP3 or WAV, about 45 seconds to five minutes. MagpieCut requests MP3 and asks for a duration and no vocals in the prompt. Google embeds an inaudible SynthID watermark.
- [Pricing](https://aistudio.google.com/docs/pricing#lyria-4) is $0.10 per request on a paid project. [Safety blocks](https://aistudio.google.com/docs/music-generation#billing) that return no audio are free. Cancellation does not guarantee a refund.
- The [Interactions API](https://aistudio.google.com/api-reference/interactions-api/create-interaction) receives `store: false` to disable later retrieval. Under [Google’s terms](https://aistudio.google.com/docs/terms), paid content is not used to improve its products. Google claims no ownership of output and permits professional use. The user remains responsible for what they publish.
- Standard [ElevenLabs music plans](https://elevenlabs.io/music-terms) exclude film. [Suno MCP](https://help.suno.com/en/categories/2817153-suno-mcp-beta) is an assistant beta without a documented file download. ChatGPT Sound has no API route.

## What a subscription covers

- **Codex.** [ChatGPT Sound](#chatgpt-sound) works through the signed-in CLI. The music job enables Sound separately from the film chat and picture jobs.
- **Antigravity.** [Voice mode](https://antigravity.google/docs/voice-mode/?tab=cli) streams a conversation with Gemini Live. The [headless interface](https://antigravity.google/docs/cli/headless/) has no documented narration-file output. A [Google plan](https://antigravity.google/docs/plans/) includes an agent allowance. Paid plans can use credits beyond it. Check account settings before generating. Neither a chat allowance nor a successful run guarantees an image.
- **MiniMax and ElevenLabs.** Both have headless speech with account-dependent allowances, detailed below. Neither CLI was installed here. The adapters are disabled, including when a binary later appears. No key was read or requested. [Runway](https://docs.dev.runwayml.com/guides/quickstart/) uses developer credits for video.
- **Local.** The app's Swift helper and the user's own recordings work without a service. See [Piper](#local-speech) for why an installed executable alone isn't a verified, publishable voice.

## Tried with existing accounts

Run in a fresh private directory. Examples use shell syntax for contributors. In the app pass arguments and stdin separately. Use the restrictions in [the adapters](../packages/ai/src/tools/) and copy only selected inputs under neutral names. The image trials used a minimal environment with just HOME, PATH and TMPDIR.

### Pictures

**Film check, 29 December.** Both MagpieCut adapters edited the same synthetic transparent sailboat reference, one purple sail with Codex and one green sail with Antigravity. Both decoded to visible and fully clear pixels. A two-scene test plan used the two returned PNG files in the packaged composition. The 640 × 360 H.264 file had 60 frames at 25 fps. Frames 15 and 45 showed the respective colours over a blue background. No real footage, names or project details went to either service.

One small square yellow toy sailboat with a red sail, then a request to change only the sail to purple. Both edits kept the boat and framing by visual inspection. Neither promises pixel accuracy or exact dimensions. FFmpeg decoded all four images and their alpha planes contained both 0 and 255. No visible logo in the previews. All contained C2PA markers, and Google's also contained a SynthID label. This was a byte inspection, not signature or invisible watermark verification. Keep the originals and [provenance](https://help.openai.com/en/articles/8912793-provenance-signals-in-content-processed-by-openai-tools).

| Tried                                                                                                                   | New PNG                              | Edited PNG                           | What failed on the first edit attempt                                                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Codex, ChatGPT login, GPT Image family in metadata, revision unknown                                                    | 1254 × 1254, 768,669 bytes, 42.2 s   | 1254 × 1254, 760,946 bytes, 28.4 s   | Relative attachment, 15.4 s, exit 0 and `turn.completed`, no image. Supplying the absolute path in both places worked.                                                       |
| Antigravity, Google sign-in, [Nano Banana 3](https://antigravity.google/blog/nano-banana-3/) named in the service error | 1024 × 1024, 1,664,360 bytes, 23.7 s | 1024 × 1024, 1,691,912 bytes, 22.3 s | 8.9 s, tool step `ERROR`, HTTP 503, no capacity for `gemini-nano-banana-3`. Final status still `SUCCESS`, no image. This is a service failure, not proof of exhausted quota. |

**Codex** ([flags](https://developers.openai.com/codex/cli/reference)). Run each request separately. `OUT` is an existing empty destination outside the scratch directory. The examples assume one PNG per successful run.

```sh
picture() {
  codex exec --ephemeral --ignore-user-config --ignore-rules --skip-git-repo-check \
    --no-subagents --sandbox read-only --web-search disabled --config 'approval_policy="never"' \
    --disable apps --disable browser_use --disable computer_use --disable hooks \
    --disable in_app_browser --disable plugins --disable shell_tool --disable unified_exec \
    --disable view_image --enable image_generation "$@" --json -
}
prompt='Use generate_image or your built-in image tool once only. One small square PNG, a single yellow toy sailboat with a red sail, transparent background, true alpha. Stop after one attempt.'
echo "$prompt" | picture > new.jsonl
id=$(jq -r 'select(.type=="thread.started").thread_id' new.jsonl)
cp "${CODEX_HOME:-$HOME/.codex}/generated_images/$id/"*.png "$OUT/boat.png"
cp "$OUT/boat.png" cx.png
echo "Call image_generation once for an edit with referenced_image_paths set to [\"$(pwd -P)/cx.png\"]. Change only the red sail to purple. Stop after one attempt." |
  picture --image "$(pwd -P)/cx.png" > edit.jsonl
```

**Antigravity** ([settings and agent definition](../packages/ai/src/tools/antigravity.ts)). Use the same `prompt` and a separate empty destination. `ImagePaths` is a prompt hint. The event did not show a bound reference argument, so verify the result even when the file opens.

```sh
mkdir -p .agents/agents
cat > .agents/agents/magpiecut.md <<'AGENT'
---
name: magpiecut
description: Answers one request from MagpieCut
tools:
  - generate_image
mainAgent: true
excludeDefaultComponents: true
inheritMcp: false
---
You answer one request from a film editing app.
AGENT
google_picture() {
  jq -nc --arg p "$1" '{event:"user",message:{content:$p}}' |
    agy --agent magpiecut --sandbox --no-server --disable-slash-commands \
      --input-format stream-json --output-format stream-json \
      --settings '{"agentMode":"","allowNonWorkspaceAccess":false,"enableTerminalSandbox":true,"permissions":{"allow":["read_file('"$(pwd -P)"')"],"deny":["write_file(*)","command(*)","read_url(*)","execute_url(*)","mcp(*)"]},"sharedServer":"off","toolPermission":"request-review"}'
}
google_picture "$prompt" > new.jsonl
id=$(jq -r 'select(.event=="result").result.conversation_id' new.jsonl)
cp "$HOME/.gemini/antigravity-cli/brain/$id/"*.png "$OUT/boat.png"
cp "$OUT/boat.png" ref.png
google_picture "Call generate_image exactly once. Set ImagePaths to [\"$(pwd -P)/ref.png\"] as a reference. Change only the red sail to purple. Stop after one attempt." > edit.jsonl
```

Repeat the ID and copy steps with `edit.jsonl` and a new filename. Before copying, check for one valid UUID, one regular file inside that run's folder and a decodable image. Never scan for the newest picture. Both tools keep their own copies, even with Codex ephemeral mode. Antigravity also keeps conversations. For test cleanup, `agy conversations clean --dry-run "$id"` then `--yes "$id"` removed the conversation but left its brain directory. Remove only verified test artifacts. The app should leave the user's history alone.

**Publication, documented, not tried.** [OpenAI's European terms](https://openai.com/policies/eu-terms-of-use/) assign output rights to the user subject to the terms, including truthful representation. [Google](https://policies.google.com/terms) claims no ownership of original generated content. Check [Antigravity terms](https://antigravity.google/terms), the account agreement and rights to the reference before publication. Neither service clears third-party rights. Check integration terms separately from rights to a finished picture.

### Graphics

**Tried.** Claude Code with existing OAuth returned `claude-opus-5-6` in model usage. A 181-byte SVG rendered as a 160 × 90 PNG with the expected shapes in a 2.2 s CLI trial. No visible mark or saved session found. This tests static artwork only.

```sh
claude -p --tools "" --safe-mode --strict-mcp-config --disable-slash-commands \
  --no-chrome --no-session-persistence --permission-mode dontAsk --output-format json \
  'Return only a standalone SVG, 160 by 90, one yellow circle on a blue rectangle. No markdown, scripts, links or text.' > answer.json
jq -er 'select(.is_error == false) | .result' answer.json > "$OUT/title.svg"
# After inspecting the markup
sips -s format png "$OUT/title.svg" --out "$OUT/title.png"
```

[Anthropic's consumer terms](https://www.anthropic.com/legal/consumer-terms) assign output rights subject to compliance. [Claude Code authentication rules](https://code.claude.com/docs/en/legal-and-compliance) restrict routing consumer credentials for third-party users. A direct CLI trial doesn't establish permission for app integration. Review before enabling this route.

**Documented, not tried.** The installed help confirmed `grok -p 'Describe a title' --output-format json`, `cursor-agent -p 'Describe a title' --output-format json` and `opencode run --format json 'Describe a title'`. These return text/events. Model and billing follow the configured account or provider. [Grok's agent](https://docs.grok.com/build/agents-window/agent/overview) and [Cursor's announcement](https://cursor.com/changelog/2-4) describe pictures and references in `assets/` (Cursor named Nano Banana Pro). No confirmed restricted headless image command for these builds. `grok usage --json` couldn't report plan usage here, Cursor print mode exposes tools, and OpenCode requires knowing the selected provider. Skipped generation where permissions or charges were uncertain. Apex configures other assistants through a gateway with separate credentials. None of these checks establishes publication rights or watermark behavior for a particular backing model.

### Speech

**Tried.** See `man say` and `man afinfo`. Both files decoded as AIFF-C, mono 16-bit PCM at 22,050 Hz. No model selection, account, quota or extra output copy observed. Voice names vary by Mac.

```sh
say -v '?'
say -v Zosia -o "$OUT/pl.aiff" 'Niebieska łódka stoi w miejscu.'
say -v Samantha -o "$OUT/en.aiff" 'The blue boat is still.'
afinfo "$OUT/pl.aiff"
afinfo "$OUT/en.aiff"
```

Zosia took 0.46 s for 48,564 samples (2.202 s). Samantha took 0.71 s for 28,170 samples (1.278 s). The files were 101,224 and 60,436 bytes respectively. A made-up voice name also exited 0 and wrote audio. Match the requested voice and locale against the list first. No listening or audio watermark test.

**Private drafts only.** The installed macOS license §2F excludes public sharing, even for nonprofit use. See [Apple's published license, §2F](https://www.apple.com/legal/sla/docs/macOSTahoe.pdf) and check the version on the target Mac. Require replacement before a public export.

## Documented, not tried

These are examples for already configured tools. API commands may spend credits and upload inputs. They are never automatic fallbacks for a subscription.

### Local speech

[Piper](https://github.com/OHF-Voice/piper1-gpl) speaks offline and free of charge. Checked on 29 December 2026 by reading the files, without running them. **The app doesn't offer it: no official build runs on a Mac without Python.**

| Official build                                                                                     | Why it can't run by itself                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [1.9.3](https://github.com/OHF-Voice/piper1-gpl/releases/tag/v1.9.3), GPL-3.0-or-later, maintained | Only a Python wheel. `piper` is a Python entry point, and it needs Python 3.9+ and the `onnxruntime` package. The C++ library `libpiper` has to be compiled and is not in the release.                                                             |
| [2023.11.14-2](https://github.com/rhasspy/piper/releases/tag/2023.11.14-2), MIT, archived          | `piper_macos_aarch64.tar.gz` holds Intel programs without a signature. They link to `libespeak-ng`, `libpiper_phonemize` and `libonnxruntime`, which are not in the archive. It is also older than the voices below, most of which need Piper 1.5. |

Look again when a release has a macOS program. The voices are ready for it. Piper [grants no licence for voices](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md), so the recordings behind each voice decide, including those of the voice it was fine-tuned from. We take one only if all of them allow commercial use and ask for a credit at most. Whether a voice inherits the licence of its recordings is an open legal question.

| Voice ([cards](https://huggingface.co/rhasspy/piper-voices/tree/b35e8d70c72a6e090b48d2886a80bce91d8a9593))    | Recordings                                                                                                                               | For publishing                       |
| ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Polish `darkman`                                                                                              | [CC0](https://github.com/OHF-Voice/voice-datasets), from `rdh`, [CC0](https://www.kaggle.com/datasets/rdheyg/spoken-belgian-dutch-audio) | Yes, no credit                       |
| Polish `mc_speech`                                                                                            | [CC0](https://www.kaggle.com/datasets/czyzi0/the-mc-speech-dataset), from `rdh`                                                          | Yes, no credit                       |
| Polish `gosia`                                                                                                | [CC0](https://github.com/OHF-Voice/voice-datasets), from `hifi_tts_92`, [CC BY 4.0](https://www.openslr.org/109/)                        | Yes, credit Hi-Fi TTS                |
| US English `joe`, `mike`                                                                                      | [CC0](https://github.com/OHF-Voice/voice-datasets), from `rdh`                                                                           | Yes, no credit                       |
| US English `ljspeech`                                                                                         | [Public domain](https://keithito.com/LJ-Speech-Dataset/), from scratch                                                                   | Yes, no credit                       |
| US English `kristin`, `john`, `norman`, British `cori` high                                                   | LibriVox, public domain, [per their author](https://brycebeattie.com/files/tts/)                                                         | Yes, no credit                       |
| US English `kathleen` medium, `hifi_tts_92`, British `cori` medium                                            | CC0 or CC BY 4.0, from `hifi_tts_92`                                                                                                     | Yes, credit Hi-Fi TTS                |
| US English `libritts`, British `alba`, `aru`, `vctk`                                                          | CC BY 4.0 on their cards. The British ones are from `hifi_tts_92`                                                                        | Yes, credit each source              |
| US English `sam`, British `jenny_dioco`                                                                       | Apache 2.0, and [its own terms](https://github.com/dioco-group/jenny-tts-dataset) that ask for a name                                    | Read the terms first                 |
| British `northern_english_male`, `southern_english_female` medium                                             | [CC BY-SA 4.0](https://www.openslr.org/83/)                                                                                              | No, share-alike could reach the film |
| US English `lessac`, `libritts_r`                                                                             | [Research only](https://www.cstr.ed.ac.uk/projects/blizzard/2013/lessac_blizzard2013/license.html), or fine-tuned from it                | No                                   |
| US English `ryan`, `hfc_female`, `hfc_male`, `l2arctic`, British `semaine`, and `low` voices made from `ryan` | Non-commercial                                                                                                                           | No                                   |
| US English `amy`, `danny`, `kusal`, `arctic`, `bryce`, `reza_ibrahim`, British `alan`                         | No clear licence for all recordings, an unknown base, all rights reserved, or not reviewed                                               | No                                   |

Many voices were retrained in late 2026 under the same name. An older copy can still come from `lessac`, so pin the revision and read the card next to the file. Piper keeps [its own list](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/COMMERCIAL_USE.md).

### MiniMax

The [official CLI](https://github.com/MiniMax-AI/cli/blob/main/skill/SKILL.md) writes speech directly and accepts text on stdin. The adapter offers the documented English narrator only. The [M Plan FAQ](https://platform.minimax.io/docs/m-plan/faq) includes speech and image generation on all tiers and H3 video from Explore upwards. A subscription key uses shared quota and then, by default, Credits. A standard API key draws on the account balance. The plan is for individual interactive use. Check [the agreement](https://platform.minimax.io/protocol/paid-agreement), key type, overages and rights before enabling this in an app. No publication clearance is assumed.

```sh
printf '%s' 'A blue boat.' | mmx speech synthesize --model speech-2.8-hd \
  --voice English_expressive_narrator --text-file - --format mp3 --out "$OUT/en.mp3" --quiet
```

The [music skill](https://github.com/MiniMax-AI/skills/blob/main/skills/minimax-music-gen/SKILL.md) still shows a free model. The [API overview](https://platform.minimax.io/docs/api-reference/api-overview) says the free music endpoints ended and paid music APIs closed to new customers on 20 August 2026. Existing paying users may retain access. No general subscription music route here.

### ElevenLabs

The [official CLI](https://github.com/elevenlabs/cli) accepts [OAuth or a key](https://github.com/elevenlabs/cli/blob/main/cli/elevenlabs/main.rs). [API plans](https://elevenlabs.io/pricing/api) can include an allowance and meter additional use. [Music API access](https://elevenlabs.io/docs/eleven-api/guides/cookbooks/music) requires a paid account. Use a voice ID the user is allowed to use. [Multilingual v2](https://elevenlabs.io/docs/overview/models) supports Polish and English. Use the [file command](https://github.com/elevenlabs/skills/blob/main/text-to-speech/SKILL.md) instead of default playback. Measure decoded samples, since text length doesn't determine real duration.

```sh
elevenlabs text-to-speech convert --voice-id "$VOICE" --model-id eleven_multilingual_v2 \
  --text 'Niebieska łódka.' --output "$OUT/pl.mp3"
elevenlabs text-to-speech convert --voice-id "$VOICE" --model-id eleven_multilingual_v2 \
  --text 'A blue boat.' --output "$OUT/en.mp3"
elevenlabs music compose --json '{"model_id":"music_v2_5","prompt":"Quiet original acoustic underscore","music_length_ms":15000,"force_instrumental":true}' --output "$OUT/score.mp3"
elevenlabs text-to-sound-effects convert --json '{"model_id":"eleven_text_to_sound_v3","text":"One wooden tap","duration_seconds":1}' --output "$OUT/tap.mp3"
```

[Music](https://github.com/elevenlabs/skills/blob/main/music/SKILL.md) accepts [3,000–600,000 ms and instrumental mode with a prompt](https://github.com/elevenlabs/cli/blob/main/elevenlabs-types/src/types/body_compose_music_v1_music_post.rs). Check the actual length and listen for vocals before use. [Effects](https://github.com/elevenlabs/skills/blob/main/sound-effects/SKILL.md) accept 0.5–30 s. Check the returned codec before importing. [429](https://elevenlabs.io/docs/help-center/technical/api-error-code-429) can mean concurrency or load. Check the balance separately.

[Publishing rules](https://elevenlabs.io/docs/help-center/legal/can-i-publish-the-content-i-generate-on-the-platform) generally allow commercial use of eligible paid, non-beta output. Free output requires attribution for noncommercial sharing. **Music has separate rules.** [Exhibit A](https://elevenlabs.io/music-terms) excludes film on standard paid tiers and Enterprise Music Lite. Check Enterprise Music or a specific grant. Don't infer film rights from a paid voice plan.

[Flows](https://github.com/elevenlabs/cli/blob/main/cli/elevenlabs/workflow/flows_spec.json) also defines GPT Image 1 with transparent background and up to five references, and Veo 3.1 Fast (4, 6 or 8 seconds, default 720p). Check model availability and third-party terms first. The CLI polls a remote job. Download the returned URL promptly. A failed job exits 1 and a wait timeout can leave the job running.

```sh
elevenlabs flows image create-and-wait --json '{"model_id":"gpt-image-1","prompt":"Yellow toy boat","background":"transparent"}' |
  jq -er '.content_url | select(startswith("https://"))' | xargs -I URL curl -fsSL --proto =https -o "$OUT/boat.png" URL
base64 < small.png | tr -d '\n' | jq -Rsc '{model_id:"gpt-image-1",prompt:"Make the sail purple",images:[{type:"inline_base64",mime_type:"image/png",content_base64:.}]}' |
  elevenlabs flows image create-and-wait --json - |
  jq -er '.content_url | select(startswith("https://"))' | xargs -I URL curl -fsSL --proto =https -o "$OUT/edit.png" URL
elevenlabs flows video create-and-wait --json '{"model_id":"veo-3.1-fast-generate-001","prompt":"A boat drifts","duration_secs":4,"generate_audio":false}' |
  jq -er '.content_url | select(startswith("https://"))' | xargs -I URL curl -fsSL --proto =https -o "$OUT/boat.mp4" URL
```

### Other official API clients

[OpenAI CLI](https://developers.openai.com/api/docs/libraries/openai-cli) uses separate API billing. For edits replace `images generate` with `images edit --image small.png` and change the output name. [Speech](https://developers.openai.com/api/docs/guides/text-to-speech) supports English and Polish, named voices and requires disclosure. The [CLI reference](https://developers.openai.com/api/reference/cli/resources/audio/subresources/speech/methods/create) schedules **all** Speech API models for shutdown on 6 January 2027 and points new integrations to Realtime. This is a separate API, outside the ChatGPT subscription. Check [API terms](https://openai.com/policies/services-agreement/) and distinguish [429 spend limits from throttling](https://developers.openai.com/api/docs/guides/error-codes).

```sh
openai images generate --model gpt-image-2.6-sunburst --prompt 'A toy boat' \
  --format yaml --transform 'data.0.b64_json' | base64 --decode > "$OUT/boat.png"
openai audio:speech create --model gpt-4o-mini-tts --voice marin --input 'A blue boat.' --output "$OUT/en.mp3"
```

[Runway](https://docs.dev.runwayml.com/guides/quickstart/) needs a developer API key and credits. Check `runway auth status --json` for credit balance. [HTTP 429](https://docs.dev.runwayml.com/errors/errors/) can mean rate limits. Budget minutes for video. [Runway permits commercial use](https://help.runwayml.com/hc/en-us/articles/18927776141715-Usage-rights), subject to applicable terms. Verify model-specific rights, branding and marks before shipping.

```sh
runway generate --model seedream5_flash --prompt-text 'A yellow toy boat' --ratio 1024:1024 -o "$OUT/boat.png"
runway generate image-to-video --model seedance2_5_flash --prompt-image "$OUT/boat.png" \
  --prompt-text 'The boat drifts slowly' --ratio 960:960 --duration 5 -o "$OUT/boat.mp4"
```

## What MagpieCut runs

The [catalogue](../packages/ai/src/catalog.ts) lists nine tools and separates documented capabilities from enabled operations. The [desktop contract](../packages/core/src/tools.ts) reports missing, incompatible, signed-out, exhausted and unverified tools, including whether the app can confirm the billing route. A free local operation or an eligible account allowance can be automatic. Metered and unverified routes are off. MagpieCut never switches on overages. Account settings outside the app can still allow them.

[Discovery](../packages/ai/src/find-tools.ts) runs bounded probes in parallel on focus. It checks safety options, installed voices and models, `codex login status`, `claude auth status --json` and `agy usage --json`. A local check took about two seconds with all three editing tools and the Swift helper. No generation or uploads of project data. Antigravity usage can contact Google. The app checks Gemini limits there. Other limits may surface only during a job. A temporary service failure alone does not establish an exhausted allowance.

A failed transfer pauses that job's automatic selection. Show the alternatives and let the person pick one or retry. A failed picture leaves the film usable. A reference for an adapter must come from an explicit caller, never from a path in a plan. The plan supplies text only. [Feature rules and interface states](features/tools.md).
