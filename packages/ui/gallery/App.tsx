import { useMemo, useState } from "react";
import {
  AlertCircleIcon,
  ArrowUpIcon,
  Badge,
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
  DownloadIcon,
  FilmIcon,
  FilterChips,
  FolderOpenIcon,
  IconButton,
  ImageIcon,
  InfoIcon,
  LockIcon,
  MediaGrid,
  MediaThumbnail,
  Menu,
  MinusIcon,
  MoreHorizontalIcon,
  PauseIcon,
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
import type {
  ConversationMessage,
  MediaGridItem,
  MenuEntry,
  TimelineClip,
  TimelineTrack,
} from "../src/index.ts";
import { SceneArt, generateWaveform } from "./artwork.tsx";

const TOKEN_SWATCHES = [
  { name: "Canvas", token: "--mc-surface-canvas" },
  { name: "Sidebar", token: "--mc-surface-sidebar" },
  { name: "Panel", token: "--mc-surface-panel" },
  { name: "Card", token: "--mc-surface-card" },
  { name: "Control", token: "--mc-surface-control" },
  { name: "Primary Action", token: "--mc-accent-primary" },
  { name: "Change & Playhead", token: "--mc-accent-change" },
  { name: "Positive", token: "--mc-status-positive" },
  { name: "Warning", token: "--mc-status-warning" },
  { name: "Danger", token: "--mc-status-danger" },
  { name: "Captions Track", token: "--mc-track-captions-bg" },
  { name: "Video Track", token: "--mc-track-video-bg" },
  { name: "Graphics Track", token: "--mc-track-graphics-bg" },
  { name: "Voiceover Track", token: "--mc-track-voiceover-bg" },
  { name: "Music Track", token: "--mc-track-music-bg" },
] as const;

const TRACKS: ReadonlyArray<TimelineTrack> = [
  { id: "captions", label: "Captions", kind: "captions" },
  { id: "video", label: "Video", kind: "video" },
  { id: "graphics", label: "Graphics", kind: "graphics" },
  { id: "voiceover", label: "Voiceover", kind: "voiceover" },
  { id: "music", label: "Music", kind: "music" },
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
    waveform: generateWaveform(1, 24),
  },
  {
    id: "vo-2",
    track: "voiceover",
    start: 410,
    end: 650,
    label: "Harbor note",
    waveform: generateWaveform(2, 24),
  },
  {
    id: "vo-3",
    track: "voiceover",
    start: 920,
    end: 1120,
    label: "Ridge silence",
    waveform: generateWaveform(3, 20),
  },
  {
    id: "vo-4",
    track: "voiceover",
    start: 1410,
    end: 1710,
    label: "Closing line",
    waveform: generateWaveform(4, 28),
  },
  {
    id: "mus-1",
    track: "music",
    start: 0,
    end: 2025,
    label: "Calm piano, 72 BPM",
    highlighted: true,
    waveform: generateWaveform(5, 96),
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

const GALLERY_ICONS = [
  ["Play", PlayIcon],
  ["Pause", PauseIcon],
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

export function App() {
  const [toaster] = useState(() => createToastController());

  // Core control state
  const [pressedToggle, setPressedToggle] = useState(true);
  const [searchValue, setSearchValue] = useState("harbor dusk");
  const [promptValue, setPromptValue] = useState("");
  const [checkedItems, setCheckedItems] = useState<ReadonlyArray<boolean>>([true, false, true]);
  const [durationSeg, setDurationSeg] = useState("90s");
  const [aspectSeg, setAspectSeg] = useState("16:9");
  const [filterChipValues, setFilterChipValues] = useState<Array<string>>(["all"]);
  const [activeNavTab, setActiveNavTab] = useState("edit");
  const [lastMenuAction, setLastMenuAction] = useState<string>("None yet");
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMp4, setExportMp4] = useState(true);
  const [exportResolve, setExportResolve] = useState(true);
  const [exportFcp, setExportFcp] = useState(false);
  const [selectedSidebarRow, setSelectedSidebarRow] = useState("ridge");

  // MediaGrid state (10,000 synthetic items)
  const [gridMode, setGridMode] = useState<"ready" | "loading" | "empty" | "error">("ready");
  const [selectedMediaIds, setSelectedMediaIds] = useState<Array<string>>([
    "item-00001",
    "item-00002",
  ]);

  const tenThousandItems = useMemo<ReadonlyArray<MediaGridItem>>(() => {
    const kinds = ["coast", "landscape", "campfire", "aurora"] as const;
    return Array.from({ length: 10_000 }, (_, index) => {
      const num = index + 1;
      const id = `item-${String(num).padStart(5, "0")}`;
      const isPhoto = index % 5 === 0;
      const minutes = Math.floor(((index * 17) % 120) / 60);
      const seconds = (index * 17) % 60;
      return {
        id,
        label: `Clip ${num}`,
        media: <SceneArt seed={index} variant={kinds[index % kinds.length] ?? "landscape"} />,
        duration: isPhoto ? "Photo" : `${minutes}:${String(seconds).padStart(2, "0")}`,
        ...(index % 3 === 0 ? { badge: "Described" } : null),
        caption: `Synthetic shot #${num}`,
        subcaption: isPhoto ? `IMG_${1000 + num}.HEIC` : `CLIP_${1000 + num}.MOV`,
        cloud: index % 4 === 0,
        highlighted: index === 3,
      };
    });
  }, []);

  // Conversation state
  const [versionTab, setVersionTab] = useState("v2");
  const [convMode, setConvMode] = useState<"ready" | "loading" | "empty" | "error">("ready");
  const [messages, setMessages] = useState<Array<ConversationMessage>>(INITIAL_CONVERSATION);
  const [convPrompt, setConvPrompt] = useState("");

  // Timeline state
  const [timelineMode, setTimelineMode] = useState<"ready" | "loading" | "empty" | "error">(
    "ready",
  );
  const [clips, setClips] = useState<Array<TimelineClip>>(INITIAL_CLIPS);
  const [playheadFrame, setPlayheadFrame] = useState(812);
  const [selectedClipId, setSelectedClipId] = useState<string | null>("vid-1");

  const masterCheckState = computeCheckedState(
    checkedItems.filter(Boolean).length,
    checkedItems.length,
  );

  return (
    <div className="gallery-shell mc-root">
      <header className="gallery-header">
        <div className="gallery-brand">
          <span className="gallery-brand-dot" aria-hidden="true" />
          <div>
            <h1 className="gallery-brand-title">MagpieCut UI</h1>
            <div className="gallery-brand-sub">Design System Gallery · Dark Theme · UI SDK</div>
          </div>
        </div>
        <nav className="gallery-nav" aria-label="Gallery sections">
          <a href="#tokens">Tokens</a>
          <a href="#controls">Controls</a>
          <a href="#overlays">Overlays</a>
          <a href="#media">Media Grid (10k)</a>
          <a href="#conversation">Conversation</a>
          <a href="#timeline">Timeline</a>
          <a href="#icons">Icons</a>
        </nav>
      </header>

      <main className="gallery-main">
        {/* 1. Tokens */}
        <section id="tokens" className="gallery-section">
          <div className="gallery-section-head">
            <h2 className="gallery-section-title">Design Tokens</h2>
            <p className="gallery-section-desc">
              Dark, quiet, footage-first surfaces with one orange accent for changes and the
              playhead.
            </p>
          </div>
          <div className="gallery-swatch-grid">
            {TOKEN_SWATCHES.map((swatch) => (
              <div key={swatch.token} className="gallery-swatch">
                <div
                  className="gallery-swatch-chip"
                  style={{ background: `var(${swatch.token})` }}
                />
                <span className="gallery-swatch-name">{swatch.name}</span>
                <span className="gallery-swatch-token">{swatch.token}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 2. Core Controls */}
        <section id="controls" className="gallery-section">
          <div className="gallery-section-head">
            <h2 className="gallery-section-title">Core Components & States</h2>
            <p className="gallery-section-desc">
              Hover, focus, pressed, selected, disabled, loading, empty, and error states.
            </p>
          </div>

          <div className="gallery-grid">
            {/* Buttons & IconButtons */}
            <div className="gallery-card">
              <h3 className="gallery-card-title">Buttons & Icon Buttons</h3>
              <div className="gallery-row">
                <Button variant="primary">Describe 72 clips</Button>
                <Button variant="secondary">Add from disk</Button>
                <Button variant="ghost">Cancel</Button>
                <Button variant="danger">Remove</Button>
              </div>
              <div className="gallery-row">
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
              <div className="gallery-row">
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
            <div className="gallery-card">
              <h3 className="gallery-card-title">Text Field & Prompt Field</h3>
              <TextField
                label="Search descriptions"
                placeholder="Search shots, locations, or notes…"
                leadingIcon={<SearchIcon size={14} />}
                value={searchValue}
                onValueChange={setSearchValue}
                clearable
              />
              <div
                className="gallery-row"
                style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}
              >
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
                label="Direction prompt"
                placeholder="Describe what to change in the next cut…"
                value={promptValue}
                onValueChange={setPromptValue}
                onSubmit={(text) => {
                  toaster.show("Prompt submitted", { description: text, tone: "positive" });
                  setPromptValue("");
                }}
              />
            </div>

            {/* Checkbox */}
            <div className="gallery-card">
              <h3 className="gallery-card-title">Checkbox (Unchecked, Checked, Mixed)</h3>
              <Checkbox
                checked={masterCheckState}
                onCheckedChange={(next) => setCheckedItems([next, next, next])}
                label="All export targets"
                description="Toggles mixed state when partially selected"
              />
              <div
                style={{
                  paddingLeft: "var(--mc-space-5)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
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
              <div className="gallery-row">
                <Checkbox checked={true} disabled label="Disabled checked" />
                <Checkbox checked={false} error label="Error state" />
              </div>
            </div>

            {/* Segmented Control, Filter Chips, Tabs */}
            <div className="gallery-card">
              <h3 className="gallery-card-title">Segmented Control, Filter Chips & Tabs</h3>
              <div className="gallery-col">
                <div className="gallery-row">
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
                    { value: "export", label: "Export", content: "Render MP4 or FCPXML packages." },
                  ]}
                />
              </div>
            </div>

            {/* Progress, Badges, ScrollArea */}
            <div className="gallery-card">
              <h3 className="gallery-card-title">Progress, Badges & Scroll Area</h3>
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
              <div className="gallery-row">
                <Badge tone="neutral">Neutral</Badge>
                <Badge tone="positive">Described</Badge>
                <Badge tone="accent">Changed</Badge>
                <Badge tone="warning">iCloud only</Badge>
                <Badge tone="danger">Failed</Badge>
                <Badge tone="overlay">0:44</Badge>
              </div>
              <ScrollArea
                ariaLabel="Sample scrollable notes"
                style={{ height: 96, border: "1px solid var(--mc-border-subtle)" }}
              >
                <div
                  style={{
                    padding: "var(--mc-space-2) var(--mc-space-3)",
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                    fontSize: "var(--mc-text-xs)",
                    color: "var(--mc-ink-secondary)",
                  }}
                >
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
            <div className="gallery-card">
              <h3 className="gallery-card-title">Sidebar List Rows</h3>
              <div className="gallery-col" style={{ gap: 4 }}>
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
          </div>
        </section>

        {/* 3. Overlays: Menu, Dialog, Tooltip, Toast */}
        <section id="overlays" className="gallery-section">
          <div className="gallery-section-head">
            <h2 className="gallery-section-title">Menu, Dialog, Tooltip & Toast</h2>
            <p className="gallery-section-desc">
              Keyboard-accessible popups managed by UI SDK with Escape dismissal and focus return.
            </p>
          </div>
          <div className="gallery-card">
            <div className="gallery-row">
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
                            onAction: () => toaster.show("Export cancelled", { tone: "warning" }),
                          },
                        });
                      }}
                    >
                      Export
                    </Button>
                  </>
                }
              >
                <div className="gallery-export-option">
                  <Checkbox
                    checked={exportMp4}
                    onCheckedChange={setExportMp4}
                    label="Ready MP4 film"
                    description="4K, H.265, with music, voiceover, and captions."
                  />
                  <span className="gallery-ext">.mp4</span>
                </div>
                <div className="gallery-export-option">
                  <Checkbox
                    checked={exportResolve}
                    onCheckedChange={setExportResolve}
                    label="DaVinci Resolve project"
                    description="Timeline ready for color grading and finishing."
                  />
                  <span className="gallery-ext">.fcpxml</span>
                </div>
                <div className="gallery-export-option">
                  <Checkbox
                    checked={exportFcp}
                    onCheckedChange={setExportFcp}
                    label="Final Cut Pro project"
                    description="Same cut in Final Cut Pro format."
                  />
                  <span className="gallery-ext">.fcpxml</span>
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

              <span
                style={{
                  fontSize: "var(--mc-text-xs)",
                  color: "var(--mc-ink-muted)",
                  marginLeft: "auto",
                }}
              >
                Last menu action:{" "}
                <strong style={{ color: "var(--mc-ink-primary)" }}>{lastMenuAction}</strong>
              </span>
            </div>
          </div>
        </section>

        {/* 4. Media Thumbnails & 10,000-item Virtualized Media Grid */}
        <section id="media" className="gallery-section">
          <div className="gallery-section-head">
            <h2 className="gallery-section-title">
              Media Thumbnails & 10,000-Item Virtualized Grid
            </h2>
            <p className="gallery-section-desc">
              Click to select, Shift+Click or Shift+Arrows for range selection, ⌘/Ctrl+Click to
              toggle, ⌘/Ctrl+A to select all.
            </p>
          </div>

          <div
            className="gallery-grid"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}
          >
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

          <div className="gallery-status-bar">
            <span>
              <strong>{selectedMediaIds.length.toLocaleString()}</strong> of{" "}
              <strong>{tenThousandItems.length.toLocaleString()}</strong> items selected
            </span>
            <div className="gallery-row">
              <SegmentedControl
                ariaLabel="Media grid state"
                value={gridMode}
                onValueChange={(v) => setGridMode(toDemoViewMode(v))}
                options={[
                  { value: "ready", label: "10,000 items" },
                  { value: "loading", label: "Loading" },
                  { value: "empty", label: "Empty" },
                  { value: "error", label: "Error" },
                ]}
              />
              <Button size="sm" variant="ghost" onClick={() => setSelectedMediaIds([])}>
                Clear selection
              </Button>
            </div>
          </div>

          <MediaGrid
            ariaLabel="Synthetic media library"
            items={gridMode === "empty" ? [] : tenThousandItems}
            selectedIds={selectedMediaIds}
            onSelectedIdsChange={setSelectedMediaIds}
            loading={gridMode === "loading"}
            {...(gridMode === "error" ? { error: "Could not load library preview." } : {})}
            height={380}
          />
        </section>

        {/* 5. Conversation */}
        <section id="conversation" className="gallery-section">
          <div className="gallery-section-head">
            <h2 className="gallery-section-title">Conversation & Change List</h2>
            <p className="gallery-section-desc">
              User prompts, assistant revision summaries, and orange-dotted change indicators.
            </p>
          </div>
          <div className="gallery-split">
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
              {...(convMode === "error" ? { error: "Revision request timed out. Try again." } : {})}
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
              className=""
            />
            <div className="gallery-card">
              <h3 className="gallery-card-title">Conversation States</h3>
              <p className="gallery-section-desc">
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

        {/* 6. Timeline */}
        <section id="timeline" className="gallery-section">
          <div className="gallery-section-head">
            <h2 className="gallery-section-title">Timeline (UI SDK createSpans)</h2>
            <p className="gallery-section-desc">
              Drag clips to move, pull left/right edges to trim in whole frames, click/drag the
              ruler to scrub, or focus a clip and use Arrow / Shift+Arrow keys.
            </p>
          </div>
          <div className="gallery-status-bar">
            <span>
              Selected clip:{" "}
              <strong style={{ color: "var(--mc-ink-primary)" }}>
                {clips.find((c) => c.id === selectedClipId)?.label ?? "None"}
              </strong>
              {(() => {
                const active = clips.find((c) => c.id === selectedClipId);
                return active
                  ? ` (${active.start}f – ${active.end}f, ${active.end - active.start}f)`
                  : "";
              })()}
            </span>
            <div className="gallery-row">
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
              <Button size="sm" variant="ghost" onClick={() => setClips(INITIAL_CLIPS)}>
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
            {...(timelineMode === "error" ? { error: "Timeline could not decode frame map." } : {})}
          />
        </section>

        {/* 7. Icons */}
        <section id="icons" className="gallery-section">
          <div className="gallery-section-head">
            <h2 className="gallery-section-title">Icon Set (Lucide · ISC License)</h2>
            <p className="gallery-section-desc">
              Consistent 1.75px stroke weight, wrapped with accessible defaults.
            </p>
          </div>
          <div className="gallery-icon-grid">
            {GALLERY_ICONS.map(([name, IconComp]) => (
              <div key={name} className="gallery-icon-tile">
                <IconComp size={18} />
                <span>{name}</span>
              </div>
            ))}
          </div>
        </section>
      </main>

      <ToastViewport controller={toaster} />
    </div>
  );
}
