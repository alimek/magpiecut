import { Profiler, useRef, useState } from "react";
import {
  AlertCircleIcon,
  ArrowUpIcon,
  Badge,
  Banner,
  CreditLine,
  Button,
  CheckIcon,
  Checkbox,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CloudIcon,
  Conversation,
  CopyIcon,
  Dialog,
  Disclosure,
  DownloadIcon,
  FilmIcon,
  FilterChips,
  FolderOpenIcon,
  FramedPicture,
  IconButton,
  ImageIcon,
  InfoIcon,
  LockIcon,
  LogoMark,
  MediaThumbnail,
  Menu,
  MinusIcon,
  MoreHorizontalIcon,
  OptionList,
  PanelNotice,
  PauseIcon,
  PickerButton,
  PlayIcon,
  PlusIcon,
  Progress,
  PromptField,
  ScissorsIcon,
  ScrollArea,
  SearchIcon,
  SegmentedControl,
  SidebarRow,
  SkipBackIcon,
  SkipForwardIcon,
  SlidersIcon,
  SparklesIcon,
  StopIcon,
  Tabs,
  TextField,
  Timeline,
  ToastViewport,
  Tooltip,
  TrashIcon,
  VolumeIcon,
  ZoomInIcon,
  ZoomOutIcon,
  computeCheckedState,
  createToastController,
} from "../src/index.ts";
import type { ConversationMessage, MenuEntry, TimelineClip, TimelineTrack } from "../src/index.ts";
import { SceneArt, generateWaveform } from "./artwork.tsx";
import { ChatGallery } from "./chat.tsx";
import { LibraryGallery } from "./library.tsx";
import { SettingsGallery } from "./settings.tsx";

const TOKEN_SWATCHES = [
  { name: "Canvas", token: "bg-canvas", cls: "bg-canvas" },
  { name: "Sidebar", token: "bg-sidebar", cls: "bg-sidebar" },
  { name: "Panel", token: "bg-panel", cls: "bg-panel" },
  { name: "Card", token: "bg-card", cls: "bg-card" },
  { name: "Control", token: "bg-control", cls: "bg-control" },
  { name: "Primary Action", token: "bg-primary", cls: "bg-primary" },
  { name: "Change & Playhead", token: "bg-change", cls: "bg-change" },
  { name: "Positive", token: "bg-positive", cls: "bg-positive" },
  { name: "Warning", token: "bg-warning", cls: "bg-warning" },
  { name: "Danger", token: "bg-danger", cls: "bg-danger" },
  { name: "Captions Track", token: "bg-track-captions", cls: "bg-track-captions" },
  { name: "Video Track", token: "bg-track-video", cls: "bg-track-video" },
  { name: "Graphics Track", token: "bg-track-graphics", cls: "bg-track-graphics" },
  { name: "Voiceover Track", token: "bg-track-voice", cls: "bg-track-voice" },
  { name: "Music Track", token: "bg-track-music", cls: "bg-track-music" },
] as const;

const TRACKS: ReadonlyArray<TimelineTrack> = [
  { id: "captions", label: "Captions", kind: "captions" },
  { id: "video", label: "Video", kind: "video" },
  { id: "graphics", label: "Graphics", kind: "graphics" },
  { id: "voiceover", label: "Voiceover", kind: "voiceover" },
  { id: "music", label: "Music", kind: "music" },
];

const SHORT_TRACKS: ReadonlyArray<TimelineTrack> = [
  { id: "video", label: "Video", kind: "video" },
  { id: "voiceover", label: "Voiceover", kind: "voiceover" },
];

const INITIAL_CLIPS: Array<TimelineClip> = [
  { id: "cap-1", track: "captions", start: 40, end: 170, label: "Opening title" },
  { id: "cap-2", track: "captions", start: 700, end: 1020, label: "Quiet at the ridge…" },
  { id: "cap-3", track: "captions", start: 1840, end: 2020, label: "Credits" },
  {
    id: "vid-1",
    track: "video",
    start: 0,
    end: 225,
    label: "Coast road",
    highlighted: true,
    thumbnails: [
      <SceneArt key="a" seed={0} variant="coast" />,
      <SceneArt key="b" seed={1} variant="coast" />,
    ],
  },
  {
    id: "vid-2",
    track: "video",
    start: 225,
    end: 420,
    label: "Harbor",
    highlighted: true,
    thumbnails: [
      <SceneArt key="a" seed={2} variant="landscape" />,
      <SceneArt key="b" seed={3} variant="coast" />,
    ],
  },
  {
    id: "vid-3",
    track: "video",
    start: 420,
    end: 820,
    label: "Ridge walk",
    thumbnails: [
      <SceneArt key="a" seed={4} variant="landscape" />,
      <SceneArt key="b" seed={5} variant="landscape" />,
      <SceneArt key="c" seed={0} variant="landscape" />,
    ],
  },
  {
    id: "vid-4",
    track: "video",
    start: 820,
    end: 1350,
    label: "Overlook",
    thumbnails: [
      <SceneArt key="a" seed={1} variant="landscape" />,
      <SceneArt key="b" seed={2} variant="landscape" />,
      <SceneArt key="c" seed={4} variant="landscape" />,
    ],
  },
  {
    id: "vid-5",
    track: "video",
    start: 1350,
    end: 1680,
    label: "Campfire",
    thumbnails: [
      <SceneArt key="a" seed={5} variant="campfire" />,
      <SceneArt key="b" seed={2} variant="campfire" />,
    ],
  },
  {
    id: "vid-6",
    track: "video",
    start: 1680,
    end: 2025,
    label: "Northern lights",
    thumbnails: [
      <SceneArt key="a" seed={3} variant="aurora" />,
      <SceneArt key="b" seed={3} variant="aurora" />,
    ],
  },
  { id: "gfx-1", track: "graphics", start: 350, end: 560, label: "Route map", locked: true },
  {
    id: "vo-1",
    track: "voiceover",
    start: 75,
    end: 310,
    label: "Opening line",
    waveform: generateWaveform(1, 48),
  },
  {
    id: "vo-2",
    track: "voiceover",
    start: 410,
    end: 650,
    label: "Harbor note",
    waveform: generateWaveform(2, 48),
  },
  {
    id: "vo-3",
    track: "voiceover",
    start: 920,
    end: 1120,
    label: "Ridge silence",
    waveform: generateWaveform(3, 40),
  },
  {
    id: "vo-4",
    track: "voiceover",
    start: 1410,
    end: 1710,
    label: "Closing line",
    waveform: generateWaveform(4, 56),
  },
  {
    id: "mus-1",
    track: "music",
    start: 0,
    end: 2025,
    label: "Calm piano, 72 BPM",
    highlighted: true,
    waveform: generateWaveform(5, 160),
  },
];

const INITIAL_CONVERSATION: Array<ConversationMessage> = [
  {
    id: "m1",
    role: "user",
    text: "Trim the opening and switch to calmer music.",
  },
  {
    id: "m2",
    role: "assistant",
    heading: "Version 2 ready: 1:21, 9 s shorter",
    changes: [
      {
        id: "c1",
        text: 'Scene "Road" now runs 9 s instead of 18 s. Beach shot removed.',
        changed: true,
      },
      { id: "c2", text: "New soundtrack: calm piano at 72 BPM.", changed: true },
      { id: "c3", text: "Opening voiceover starts 2 s earlier.", changed: true },
      { id: "c4", text: "Remaining scenes unchanged, shifted earlier.", changed: false },
    ],
  },
];

const MENU_ENTRIES: ReadonlyArray<MenuEntry> = [
  {
    kind: "group",
    id: "g-edit",
    label: "Clip actions",
    items: [
      {
        kind: "item",
        value: "trim",
        label: "Trim to playhead",
        icon: <ScissorsIcon size={14} />,
        shortcut: "⌘T",
      },
      {
        kind: "item",
        value: "duplicate",
        label: "Duplicate clip",
        icon: <CopyIcon size={14} />,
        shortcut: "⌘D",
      },
      { kind: "item", value: "export", label: "Export frame…", icon: <DownloadIcon size={14} /> },
    ],
  },
  { kind: "separator", id: "sep-1" },
  {
    kind: "item",
    value: "lock",
    label: "Lock track",
    icon: <LockIcon size={14} />,
    disabled: true,
  },
  {
    kind: "item",
    value: "remove",
    label: "Remove from cut",
    icon: <TrashIcon size={14} />,
    tone: "danger",
    shortcut: "⌫",
  },
];

const TALL_PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 160" preserveAspectRatio="none"><rect width="90" height="160" fill="#567892"/><path d="M0 110 40 50l50 70v40H0z" fill="#1f354d"/><circle cx="62" cy="30" r="10" fill="#d99252"/></svg>',
)}`;

const GALLERY_ICONS = [
  ["Play", PlayIcon],
  ["Pause", PauseIcon],
  ["Stop", StopIcon],
  ["SkipBack", SkipBackIcon],
  ["SkipForward", SkipForwardIcon],
  ["Scissors", ScissorsIcon],
  ["Film", FilmIcon],
  ["Image", ImageIcon],
  ["Volume", VolumeIcon],
  ["Cloud", CloudIcon],
  ["Search", SearchIcon],
  ["Sliders", SlidersIcon],
  ["Sparkles", SparklesIcon],
  ["Download", DownloadIcon],
  ["FolderOpen", FolderOpenIcon],
  ["Copy", CopyIcon],
  ["Trash", TrashIcon],
  ["Lock", LockIcon],
  ["ZoomIn", ZoomInIcon],
  ["ZoomOut", ZoomOutIcon],
  ["Check", CheckIcon],
  ["Minus", MinusIcon],
  ["Plus", PlusIcon],
  ["Close", CloseIcon],
  ["ArrowUp", ArrowUpIcon],
  ["ChevronDown", ChevronDownIcon],
  ["ChevronLeft", ChevronLeftIcon],
  ["ChevronRight", ChevronRightIcon],
  ["More", MoreHorizontalIcon],
  ["Info", InfoIcon],
  ["Alert", AlertCircleIcon],
] as const;

type DemoViewMode = "ready" | "loading" | "empty" | "error";

function toDemoViewMode(value: string): DemoViewMode {
  if (value === "loading" || value === "empty" || value === "error") {
    return value;
  }
  return "ready";
}

function CountedThumb({
  seed,
  variant,
}: {
  readonly seed: number;
  readonly variant: "coast" | "landscape";
}) {
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const rendersRef = useRef(0);
  return (
    <Profiler
      id={`short-thumb-${seed}`}
      onRender={() => {
        rendersRef.current += 1;
        if (hostRef.current) {
          hostRef.current.dataset["renderCount"] = String(rendersRef.current);
        }
      }}
    >
      <span ref={hostRef} data-counted-thumb="" data-render-count="0" className="block size-full">
        <SceneArt seed={seed} variant={variant} />
      </span>
    </Profiler>
  );
}

export function App() {
  const [toaster] = useState(() => createToastController());

  const notify = (text: string) => {
    toaster.show(text, { tone: "neutral" });
  };

  // Core control state
  const [pressedToggle, setPressedToggle] = useState(true);
  const [searchValue, setSearchValue] = useState("harbor dusk");
  const [checkedItems, setCheckedItems] = useState<ReadonlyArray<boolean>>([true, false, true]);
  const [durationSeg, setDurationSeg] = useState("90s");
  const [aspectSeg, setAspectSeg] = useState("16:9");
  const [filterChipValues, setFilterChipValues] = useState<Array<string>>(["all"]);
  const [activeNavTab, setActiveNavTab] = useState("edit");
  const [lastMenuAction, setLastMenuAction] = useState<string>("None yet");
  const [exportOpen, setExportOpen] = useState(false);
  const [pickedOption, setPickedOption] = useState("first");
  const [exportMp4, setExportMp4] = useState(true);
  const [exportResolve, setExportResolve] = useState(true);
  const [exportFcp, setExportFcp] = useState(false);
  const [selectedSidebarRow, setSelectedSidebarRow] = useState("ridge");

  // Conversation state
  const [versionTab, setVersionTab] = useState("v2");
  const [convMode, setConvMode] = useState<DemoViewMode>("ready");
  const [messages, setMessages] = useState<Array<ConversationMessage>>(INITIAL_CONVERSATION);
  const [convPrompt, setConvPrompt] = useState("");

  // Main 90s timeline state
  const [timelineMode, setTimelineMode] = useState<DemoViewMode>("ready");
  const marker = (label: string) => ({ label, onClick: () => notify(label) });
  const [clips, setClips] = useState<Array<TimelineClip>>(makeClips);
  function makeClips() {
    return INITIAL_CLIPS.map((clip) => {
      if (clip.id === "vid-3") {
        return { ...clip, effect: marker("50% speed") };
      }
      if (clip.id === "vid-4") {
        return { ...clip, effect: marker("Warm") };
      }
      if (clip.id === "vid-5") {
        return { ...clip, effect: marker("Warm"), transition: marker("Fade, 1 second") };
      }
      return clip;
    });
  }
  const [playheadFrame, setPlayheadFrame] = useState(812);
  const [selectedClipId, setSelectedClipId] = useState<string | null>("vid-1");

  // Short 10s (250 frames @ 25 fps) timeline state
  const [shortPlayheadFrame, setShortPlayheadFrame] = useState(125);
  const [shortSelectedId, setShortSelectedId] = useState<string | null>("short-1");
  const [shortClips, setShortClips] = useState<Array<TimelineClip>>(() => [
    {
      id: "short-1",
      track: "video",
      start: 0,
      end: 125,
      label: "First half (0–5 s)",
      highlighted: true,
      thumbnails: [<CountedThumb key="a" seed={0} variant="coast" />],
    },
    {
      id: "short-2",
      track: "video",
      start: 125,
      end: 250,
      label: "Second half (5–10 s)",
      thumbnails: [<CountedThumb key="b" seed={4} variant="landscape" />],
    },
    {
      id: "short-vo",
      track: "voiceover",
      start: 25,
      end: 200,
      label: "Short narration",
      waveform: generateWaveform(7, 40),
    },
  ]);

  const masterCheckState = computeCheckedState(
    checkedItems.filter(Boolean).length,
    checkedItems.length,
  );

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="top-0 z-30 flex items-center justify-between gap-4 border-b border-border-subtle bg-canvas/90 px-6 py-3 backdrop-blur-md lg:sticky">
        <div className="flex items-center gap-3">
          <span className="size-2.5 rounded-full bg-change" aria-hidden="true" />
          <div>
            <h1 className="m-0 text-base font-semibold">MagpieCut UI</h1>
            <div className="text-xs text-muted">
              Design System Gallery · Neutral Dark · Tailwind + UI SDK
            </div>
          </div>
        </div>
        <nav className="flex flex-wrap gap-1" aria-label="Gallery sections">
          {[
            ["#tokens", "Tokens"],
            ["#controls", "Controls"],
            ["#overlays", "Overlays"],
            ["#media", "Media thumbnails"],
            ["#conversation", "Conversation"],
            ["#chat", "Chat"],
            ["#library", "Library"],
            ["#timeline", "Timeline"],
            ["#icons", "Icons"],
          ].map(([href, label]) => (
            <a
              key={href}
              href={href}
              className="rounded-md px-2.5 py-1.5 text-sm font-medium text-secondary no-underline hover:bg-control hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              {label}
            </a>
          ))}
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-gallery flex-col gap-8 p-6">
        {/* 1. Tokens */}
        <section id="tokens" className="flex scroll-mt-16 flex-col gap-4">
          <LogoMark size={96} />
          <div className="flex items-baseline justify-between gap-4 border-b border-border-subtle pb-2">
            <h2 className="m-0 text-lg font-semibold">Design Tokens</h2>
            <p className="m-0 text-sm text-secondary">
              Neutral dark, quiet, footage-first surfaces with one orange accent for changes and the
              playhead.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {TOKEN_SWATCHES.map((swatch) => (
              <div
                key={swatch.token}
                className="flex flex-col gap-1.5 rounded-md border border-border-subtle bg-card p-2"
              >
                <div className={`h-9 rounded-sm border border-border-subtle ${swatch.cls}`} />
                <span className="text-xs font-medium text-ink">{swatch.name}</span>
                <span className="font-mono text-xs text-muted">{swatch.token}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 2. Core Controls */}
        <section id="controls" className="flex scroll-mt-16 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4 border-b border-border-subtle pb-2">
            <h2 className="m-0 text-lg font-semibold">Core Components & States</h2>
            <p className="m-0 text-sm text-secondary">
              Hover, focus, pressed, selected, disabled, loading, empty, and error states.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {/* Buttons & IconButtons */}
            <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-panel p-4">
              <h3 className="m-0 text-xs font-semibold tracking-wider text-secondary uppercase">
                Buttons & Icon Buttons
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary">Describe 72 clips</Button>
                <Button variant="secondary">Add from disk</Button>
                <Button variant="ghost">Cancel</Button>
                <Button variant="danger">Remove</Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" size="sm" loading>
                  Exporting
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  pressed={pressedToggle}
                  onClick={() => setPressedToggle((prev) => !prev)}
                >
                  {pressedToggle ? "Pressed" : "Not pressed"}
                </Button>
                <Button variant="secondary" size="sm" disabled>
                  Disabled
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <IconButton icon={<SkipBackIcon size={15} />} label="Previous cut" />
                <IconButton
                  icon={<PlayIcon size={15} />}
                  label="Play preview"
                  variant="secondary"
                  shape="circle"
                />
                <IconButton icon={<SkipForwardIcon size={15} />} label="Next cut" />
                <IconButton
                  icon={<ArrowUpIcon size={15} />}
                  label="Send prompt"
                  variant="primary"
                  shape="circle"
                />
                <IconButton
                  icon={<DownloadIcon size={15} />}
                  label="Downloading"
                  variant="secondary"
                  loading
                />
                <IconButton
                  icon={<TrashIcon size={15} />}
                  label="Delete disabled"
                  variant="ghost"
                  disabled
                />
              </div>
            </div>

            {/* TextField & PromptField */}
            <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-panel p-4">
              <h3 className="m-0 text-xs font-semibold tracking-wider text-secondary uppercase">
                Text Field & Prompt Field
              </h3>
              <TextField
                label="Search descriptions"
                placeholder="Search shots, locations, or notes…"
                leadingIcon={<SearchIcon size={14} />}
                value={searchValue}
                onValueChange={setSearchValue}
                clearable
              />
              <div className="grid grid-cols-2 gap-2">
                <TextField
                  ariaLabel="Loading field"
                  placeholder="Checking path…"
                  loading
                  defaultValue="~/Films/Draft"
                />
                <TextField ariaLabel="Disabled field" disabled defaultValue="Read-only target" />
              </div>
              <TextField
                ariaLabel="Field with error"
                defaultValue="/invalid/output"
                error="Output folder is not writable."
              />
              <PromptField
                label="Direction prompt (uncontrolled)"
                placeholder="Describe what to change in the next cut…"
                onSubmit={(text) => {
                  toaster.show("Prompt submitted", { description: text, tone: "positive" });
                }}
              />
            </div>

            {/* Checkbox */}
            <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-panel p-4">
              <h3 className="m-0 text-xs font-semibold tracking-wider text-secondary uppercase">
                Checkbox (Unchecked, Checked, Mixed)
              </h3>
              <Checkbox
                checked={masterCheckState}
                onCheckedChange={(next) => setCheckedItems([next, next, next])}
                label="All export targets"
                description="Toggles mixed state when partially selected"
              />
              <div className="flex flex-col gap-2 pl-5">
                {["Ready MP4 video", "DaVinci Resolve timeline", "Final Cut Pro timeline"].map(
                  (label, idx) => (
                    <Checkbox
                      key={label}
                      checked={checkedItems[idx] ?? false}
                      onCheckedChange={(next) =>
                        setCheckedItems((prev) => prev.map((v, i) => (i === idx ? next : v)))
                      }
                      label={label}
                    />
                  ),
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Checkbox checked={true} disabled label="Disabled checked" />
                <Checkbox checked={false} error label="Error state" />
              </div>
            </div>

            {/* Disclosure */}
            <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-panel p-4">
              <h3 className="m-0 text-xs font-semibold tracking-wider text-secondary uppercase">
                Disclosure
              </h3>
              <Disclosure label="More options">
                <p className="m-0 text-xs text-muted">Settings most people never change.</p>
              </Disclosure>
            </div>

            {/* Segmented Control, Filter Chips, Tabs */}
            <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-panel p-4">
              <h3 className="m-0 text-xs font-semibold tracking-wider text-secondary uppercase">
                Segmented Control, Filter Chips & Tabs
              </h3>
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <SegmentedControl
                    ariaLabel="Target length"
                    value={durationSeg}
                    onValueChange={setDurationSeg}
                    options={[
                      { value: "30s", label: "30 s" },
                      { value: "60s", label: "60 s" },
                      { value: "90s", label: "90 s" },
                      { value: "3m", label: "3 min" },
                    ]}
                  />
                  <SegmentedControl
                    ariaLabel="Aspect ratio"
                    value={aspectSeg}
                    onValueChange={setAspectSeg}
                    options={[
                      { value: "16:9", label: "16:9" },
                      { value: "9:16", label: "9:16" },
                      { value: "1:1", label: "1:1" },
                    ]}
                  />
                </div>
                <FilterChips
                  ariaLabel="Media filters"
                  value={filterChipValues}
                  onValueChange={setFilterChipValues}
                  options={[
                    { value: "all", label: "All", count: 84 },
                    { value: "videos", label: "Videos", count: 61 },
                    { value: "photos", label: "Photos", count: 23 },
                    { value: "rejected", label: "Rejected", count: 9 },
                    { value: "locked", label: "Archived", disabled: true },
                  ]}
                />
                <Tabs
                  ariaLabel="Workspace sections"
                  value={activeNavTab}
                  onValueChange={setActiveNavTab}
                  items={[
                    {
                      value: "film",
                      label: "Film",
                      content: "Brief, sources, and pacing settings.",
                    },
                    {
                      value: "footage",
                      label: "Footage",
                      content: "Described clips and moment scores.",
                    },
                    {
                      value: "edit",
                      label: "Edit",
                      content: "Script outline, preview, and timeline.",
                    },
                    {
                      value: "export",
                      label: "Export",
                      content: "Render MP4 or FCPXML packages.",
                    },
                  ]}
                />
              </div>
            </div>

            {/* Progress, Badges, ScrollArea */}
            <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-panel p-4">
              <h3 className="m-0 text-xs font-semibold tracking-wider text-secondary uppercase">
                Progress, Badges & Scroll Area
              </h3>
              <Progress
                value={84}
                max={84}
                label="Described 84 of 84"
                valueLabel="100%"
                tone="positive"
              />
              <Progress value={42} max={100} label="Rendering preview" tone="accent" />
              <Progress
                value={null}
                label="Scanning library…"
                valueLabel="Working"
                tone="neutral"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="neutral">Neutral</Badge>
                <Badge tone="positive">Described</Badge>
                <Badge tone="accent">Changed</Badge>
                <Badge tone="warning">iCloud only</Badge>
                <Badge tone="danger">Failed</Badge>
                <Badge tone="overlay">0:44</Badge>
              </div>
              <ScrollArea
                ariaLabel="Sample scrollable notes"
                className="h-24 border border-border-subtle"
              >
                <div className="flex flex-col gap-1.5 px-3 py-2 text-xs text-secondary">
                  {Array.from({ length: 10 }, (_, idx) => (
                    <div key={idx}>
                      Moment {idx + 1} · 0:{String(idx * 6).padStart(2, "0")} — Steady framing, soft
                      overcast light.
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </div>

            {/* Sidebar Rows */}
            <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-panel p-4">
              <h3 className="m-0 text-xs font-semibold tracking-wider text-secondary uppercase">
                Sidebar List Rows
              </h3>
              <div className="flex flex-col gap-1">
                <SidebarRow
                  title="Road"
                  subtitle="Shorter opening, no beach."
                  meta="0:00–0:09"
                  metaChanged
                  thumbnail={<SceneArt seed={0} variant="coast" />}
                  selected={selectedSidebarRow === "road"}
                  onClick={() => setSelectedSidebarRow("road")}
                />
                <SidebarRow
                  title="Ridge"
                  subtitle="Voiceover pauses on the overlook."
                  meta="0:25–0:49"
                  thumbnail={<SceneArt seed={4} variant="landscape" />}
                  selected={selectedSidebarRow === "ridge"}
                  onClick={() => setSelectedSidebarRow("ridge")}
                />
                <SidebarRow
                  title="Coastal album"
                  subtitle="10 of 12 selected"
                  checked="mixed"
                  onCheckedChange={() => {}}
                  thumbnail={<SceneArt seed={2} variant="coast" />}
                />
                <SidebarRow
                  title="Locked draft"
                  subtitle="Unavailable"
                  disabled
                  thumbnail={<SceneArt seed={3} />}
                />
                <SidebarRow title="" loading />
              </div>
            </div>

            {/* Parts of a narrow panel */}
            <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-panel p-4">
              <h3 className="m-0 text-xs font-semibold tracking-wider text-secondary uppercase">
                Panel Notice, Picker, Option List & Framed Picture
              </h3>
              <PanelNotice>Voices of this kind are for private films.</PanelNotice>
              <PanelNotice tone="positive">This voice-over can be published.</PanelNotice>
              <PanelNotice tone="warning">Only basic voices are installed.</PanelNotice>
              <PickerButton label="Voice" value="First voice" onClick={() => {}} />
              <OptionList
                ariaLabel="Voices"
                value={pickedOption}
                onValueChange={setPickedOption}
                options={[
                  { value: "first", title: "First voice", subtitle: "Enhanced" },
                  {
                    value: "second",
                    title: "Second voice",
                    subtitle: "Standard",
                    trailing: <Badge>Private films only</Badge>,
                  },
                ]}
              />
              <div className="flex gap-3">
                <FramedPicture
                  label="The whole picture"
                  src={TALL_PICTURE}
                  ratio={16 / 9}
                  place={{ left: 0.34, top: 0, width: 0.32, height: 1 }}
                />
                <FramedPicture
                  label="The picture fills the frame"
                  src={TALL_PICTURE}
                  ratio={16 / 9}
                  place={{ left: 0, top: -0.8, width: 1, height: 3.16 }}
                />
              </div>
            </div>
          </div>
        </section>

        {/* 3. Overlays: Menu, Dialog, Tooltip, Toast */}
        <section id="overlays" className="flex scroll-mt-16 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4 border-b border-border-subtle pb-2">
            <h2 className="m-0 text-lg font-semibold">Menu, Dialog, Tooltip & Toast</h2>
            <p className="m-0 text-sm text-secondary">
              Keyboard-accessible popups managed by UI SDK with Escape dismissal and focus return.
            </p>
          </div>
          <div className="rounded-lg border border-border-subtle bg-panel p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Menu
                trigger={
                  <Button variant="secondary" trailingIcon={<ChevronDownIcon size={14} />}>
                    Clip actions
                  </Button>
                }
                items={MENU_ENTRIES}
                onAction={(action) => {
                  setLastMenuAction(action);
                  toaster.show(`Action: ${action}`, { tone: "neutral" });
                }}
              />

              <Dialog
                open={exportOpen}
                onOpenChange={setExportOpen}
                trigger={<Button variant="primary">Open Export Dialog</Button>}
                title="Export: Northern Coast, version 2"
                description="6 originals will be fetched from iCloud first (2.4 GB total)."
                footer={
                  <>
                    <Button variant="ghost" onClick={() => setExportOpen(false)}>
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      onClick={() => {
                        setExportOpen(false);
                        toaster.show("Export started", {
                          description: "Rendering MP4 and DaVinci Resolve FCPXML.",
                          tone: "positive",
                          action: {
                            label: "Undo",
                            onAction: () => {
                              toaster.show("Export cancelled", { tone: "warning" });
                            },
                          },
                        });
                      }}
                    >
                      Export
                    </Button>
                  </>
                }
              >
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-card p-3">
                  <Checkbox
                    checked={exportMp4}
                    onCheckedChange={setExportMp4}
                    label="Ready MP4 film"
                    description="4K, H.265, with music, voiceover, and captions."
                  />
                  <span className="font-mono text-xs text-muted">.mp4</span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-card p-3">
                  <Checkbox
                    checked={exportResolve}
                    onCheckedChange={setExportResolve}
                    label="DaVinci Resolve project"
                    description="Timeline ready for color grading and finishing."
                  />
                  <span className="font-mono text-xs text-muted">.fcpxml</span>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-card p-3">
                  <Checkbox
                    checked={exportFcp}
                    onCheckedChange={setExportFcp}
                    label="Final Cut Pro project"
                    description="Same cut in Final Cut Pro format."
                  />
                  <span className="font-mono text-xs text-muted">.fcpxml</span>
                </div>
              </Dialog>

              <Tooltip content="Split clip at playhead" shortcut="⌘B">
                <Button variant="secondary" leadingIcon={<ScissorsIcon size={14} />}>
                  Hover or focus for tooltip
                </Button>
              </Tooltip>

              <Button
                variant="secondary"
                onClick={() => {
                  toaster.show("Cut version 2 saved", {
                    description: "9 seconds shorter with calmer piano music.",
                    tone: "positive",
                    action: {
                      label: "Revert",
                      onAction: () => {
                        toaster.show("Reverted to version 1", { tone: "neutral" });
                      },
                    },
                  });
                }}
              >
                Show positive toast
              </Button>

              <Button
                variant="danger"
                onClick={() => {
                  toaster.show("Could not reach AI CLI", {
                    description: "Check that the tool is installed and signed in.",
                    tone: "error",
                  });
                }}
              >
                Show error toast
              </Button>

              <span className="ml-auto text-xs text-muted">
                Last menu action: <strong className="text-ink">{lastMenuAction}</strong>
              </span>
            </div>
          </div>
        </section>

        {/* 4. Media thumbnails */}
        <section id="media" className="flex scroll-mt-16 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4 border-b border-border-subtle pb-2">
            <h2 className="m-0 text-lg font-semibold">Media thumbnails</h2>
            <p className="m-0 text-sm text-secondary">
              How one photo or video looks in each state.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <MediaThumbnail
              media={<SceneArt seed={0} variant="coast" />}
              duration="1:12"
              badge="Described"
              cloud
              selectable
              selected
              caption="Selected & described"
            />
            <MediaThumbnail
              media={<SceneArt seed={4} variant="landscape" />}
              duration="0:44"
              highlighted
              caption="Highlighted (orange)"
            />
            <MediaThumbnail
              media={<SceneArt seed={2} variant="campfire" />}
              duration="Live"
              selectable
              dimmed
              caption="Dimmed unselected"
            />
            <MediaThumbnail
              media={<SceneArt seed={3} variant="aurora" />}
              duration="Photo"
              disabled
              caption="Disabled"
            />
            <MediaThumbnail loading caption="Loading" />
            <MediaThumbnail error="Preview unavailable" caption="Error state" />
          </div>
        </section>

        {/* 5. Conversation */}
        <section id="conversation" className="flex scroll-mt-16 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4 border-b border-border-subtle pb-2">
            <h2 className="m-0 text-lg font-semibold">Conversation & Change List</h2>
            <p className="m-0 text-sm text-secondary">
              User prompts, assistant revision summaries, and orange-dotted change indicators.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <Conversation
                title="Cut notes"
                headerActions={
                  <SegmentedControl
                    ariaLabel="Cut version"
                    value={versionTab}
                    onValueChange={setVersionTab}
                    options={[
                      { value: "v1", label: "Version 1" },
                      { value: "v2", label: "Version 2" },
                    ]}
                  />
                }
                messages={convMode === "empty" ? [] : messages}
                loading={convMode === "loading"}
                {...(convMode === "error"
                  ? { error: "Revision request timed out. Try again." }
                  : null)}
                footer={
                  <PromptField
                    ariaLabel="Ask for a revision"
                    placeholder="Write what to change…"
                    value={convPrompt}
                    onValueChange={setConvPrompt}
                    onSubmit={(text) => {
                      setMessages((prev) => [
                        ...prev,
                        { id: `u-${Date.now()}`, role: "user", text },
                        {
                          id: `a-${Date.now() + 1}`,
                          role: "assistant",
                          heading: "Draft revision applied",
                          changes: [
                            {
                              id: `ch-${Date.now()}`,
                              text: `Applied note: "${text}"`,
                              changed: true,
                            },
                            {
                              id: `ch-${Date.now() + 1}`,
                              text: "Other tracks stayed aligned.",
                              changed: false,
                            },
                          ],
                        },
                      ]);
                      setConvPrompt("");
                    }}
                  />
                }
              />
            </div>
            <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-panel p-4">
              <h3 className="m-0 text-xs font-semibold tracking-wider text-secondary uppercase">
                Conversation States
              </h3>
              <p className="m-0 text-sm text-secondary">
                Switch the panel on the left between populated, loading, empty, and error states.
              </p>
              <SegmentedControl
                ariaLabel="Conversation state"
                value={convMode}
                onValueChange={(v) => setConvMode(toDemoViewMode(v))}
                options={[
                  { value: "ready", label: "Populated" },
                  { value: "loading", label: "Loading" },
                  { value: "empty", label: "Empty" },
                  { value: "error", label: "Error" },
                ]}
              />
            </div>
          </div>
        </section>

        <ChatGallery notify={notify} />
        <LibraryGallery notify={notify} />
        <SettingsGallery />

        {/* 6. Timeline (90 s & Short 10 s film) */}
        <section id="timeline" className="flex scroll-mt-16 flex-col gap-4">
          <div className="flex flex-col items-baseline justify-between gap-2 border-b border-border-subtle pb-2 sm:flex-row sm:gap-4">
            <h2 className="m-0 text-lg font-semibold">Timeline (UI SDK createSpans)</h2>
            <p className="m-0 text-sm text-secondary">
              Drag clips to move, pull left/right edges to trim in whole frames, click/drag the
              ruler to scrub, or focus a clip and use Arrow / Shift+Arrow keys.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-card px-3 py-2 text-sm text-secondary">
            <span>
              Selected clip:{" "}
              <strong className="text-ink">
                {clips.find((c) => c.id === selectedClipId)?.label ?? "None"}
              </strong>
              {(() => {
                const active = clips.find((c) => c.id === selectedClipId);
                return active
                  ? ` (${active.start}f – ${active.end}f, ${active.end - active.start}f)`
                  : "";
              })()}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl
                ariaLabel="Timeline state"
                value={timelineMode}
                onValueChange={(v) => setTimelineMode(toDemoViewMode(v))}
                options={[
                  { value: "ready", label: "Interactive" },
                  { value: "loading", label: "Loading" },
                  { value: "empty", label: "Empty" },
                  { value: "error", label: "Error" },
                ]}
              />
              <Button size="sm" variant="ghost" onClick={() => setClips(makeClips())}>
                Reset clips
              </Button>
            </div>
          </div>
          <Timeline
            tracks={timelineMode === "empty" ? [] : TRACKS}
            clips={clips}
            onClipsChange={setClips}
            totalFrames={2250}
            fps={25}
            playheadFrame={playheadFrame}
            onPlayheadChange={setPlayheadFrame}
            selectedClipId={selectedClipId}
            onSelectClip={setSelectedClipId}
            loading={timelineMode === "loading"}
            {...(timelineMode === "error"
              ? { error: "Timeline could not decode frame map." }
              : null)}
          />

          {/* Short 10 s film (250 frames @ 25 fps) verifying shared scale & memoized playback */}
          <div id="short-timeline" className="flex flex-col gap-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-card px-3 py-2 text-sm text-secondary">
              <span>Short film (10 s · 250 frames @ 25 fps)</span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setShortPlayheadFrame((prev) => (prev + 1) % 251)}
                >
                  Step playhead +1f
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShortPlayheadFrame(125)}>
                  Jump to 0:05 (125f)
                </Button>
              </div>
            </div>
            <Timeline
              ariaLabel="Short 10s film timeline"
              tracks={SHORT_TRACKS}
              clips={shortClips}
              onClipsChange={setShortClips}
              totalFrames={250}
              fps={25}
              playheadFrame={shortPlayheadFrame}
              onPlayheadChange={setShortPlayheadFrame}
              selectedClipId={shortSelectedId}
              onSelectClip={setShortSelectedId}
            />
          </div>
        </section>

        {/* 7. Banners */}
        <section id="banners" className="flex scroll-mt-16 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4 border-b border-border-subtle pb-2">
            <h2 className="m-0 text-lg font-semibold">Banners</h2>
            <p className="m-0 text-sm text-secondary">
              Inline status, warning, and recovery callouts for missing access, cloud originals, and
              voice-over warnings.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <Banner
              tone="neutral"
              title="Only resized frames are sent to AI"
              description="Originals stay untouched in Apple Photos until you export."
            />
            <Banner
              tone="warning"
              title="Voice-over line runs past the end of the film"
              description="Shorten the sentence or extend the last shot so nothing cuts off."
              action={
                <>
                  <Button size="sm" variant="secondary">
                    Shorten text
                  </Button>
                  <Button size="sm" variant="primary">
                    Extend last shot
                  </Button>
                </>
              }
            />
            <Banner
              tone="danger"
              title="No Photos access"
              description="Grant access in System Settings or add clips from disk."
              action={
                <Button size="sm" variant="secondary">
                  Add from disk
                </Button>
              }
            />
            <CreditLine
              label="Put this next to the film when you publish it"
              credit="Voice: Marta, Example Voices, CC BY-NC 4.0"
              copyLabel="Copy"
              copiedLabel="Copied"
              onCopy={async () => true}
            />
          </div>
        </section>

        {/* 8. Icons */}
        <section id="icons" className="flex scroll-mt-16 flex-col gap-4">
          <div className="flex items-baseline justify-between gap-4 border-b border-border-subtle pb-2">
            <h2 className="m-0 text-lg font-semibold">Icon Set (Lucide · ISC License)</h2>
            <p className="m-0 text-sm text-secondary">
              Consistent 1.75px stroke weight, wrapped with accessible defaults.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 md:grid-cols-6 lg:grid-cols-10">
            {GALLERY_ICONS.map(([name, IconComp]) => (
              <div
                key={name}
                className="flex flex-col items-center gap-1.5 rounded-md border border-border-subtle bg-card px-2 py-3 text-xs text-ink"
              >
                <IconComp size={18} />
                <span className="text-muted">{name}</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <ToastViewport controller={toaster} />
    </div>
  );
}
