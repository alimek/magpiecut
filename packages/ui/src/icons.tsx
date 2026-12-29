import {
  AlertCircle,
  AlertTriangle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  Globe,
  Image,
  Info,
  LoaderCircle,
  Lock,
  Mic,
  Minus,
  MoreHorizontal,
  Music,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Scissors,
  Search,
  Settings,
  ShieldCheck,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface IconProps {
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly className?: string;
  readonly "aria-hidden"?: boolean | "true" | "false";
  readonly "aria-label"?: string;
}

function renderIcon(Component: LucideIcon, props: IconProps) {
  const {
    size = 16,
    strokeWidth = 1.75,
    className,
    "aria-hidden": ariaHidden,
    "aria-label": ariaLabel,
  } = props;
  return (
    <Component
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      aria-hidden={ariaLabel ? undefined : (ariaHidden ?? true)}
      aria-label={ariaLabel}
    />
  );
}

function wrapIcon(Component: LucideIcon, displayName: string) {
  const IconComponent = (props: IconProps) => renderIcon(Component, props);
  IconComponent.displayName = displayName;
  return IconComponent;
}

export const AlertCircleIcon = wrapIcon(AlertCircle, "AlertCircleIcon");
export const AlertTriangleIcon = wrapIcon(AlertTriangle, "AlertTriangleIcon");
export const ArrowUpIcon = wrapIcon(ArrowUp, "ArrowUpIcon");
export const CheckIcon = wrapIcon(Check, "CheckIcon");
export const ChevronDownIcon = wrapIcon(ChevronDown, "ChevronDownIcon");
export const ChevronLeftIcon = wrapIcon(ChevronLeft, "ChevronLeftIcon");
export const ChevronRightIcon = wrapIcon(ChevronRight, "ChevronRightIcon");
export const CloudIcon = wrapIcon(Cloud, "CloudIcon");
export const CopyIcon = wrapIcon(Copy, "CopyIcon");
export const DownloadIcon = wrapIcon(Download, "DownloadIcon");
export const ExternalLinkIcon = wrapIcon(ExternalLink, "ExternalLinkIcon");
export const FilmIcon = wrapIcon(Film, "FilmIcon");
export const FolderOpenIcon = wrapIcon(FolderOpen, "FolderOpenIcon");
export const GlobeIcon = wrapIcon(Globe, "GlobeIcon");
export const ImageIcon = wrapIcon(Image, "ImageIcon");
export const InfoIcon = wrapIcon(Info, "InfoIcon");
export const LoaderIcon = wrapIcon(LoaderCircle, "LoaderIcon");
export const LockIcon = wrapIcon(Lock, "LockIcon");
export const MicIcon = wrapIcon(Mic, "MicIcon");
export const MinusIcon = wrapIcon(Minus, "MinusIcon");
export const MoreHorizontalIcon = wrapIcon(MoreHorizontal, "MoreHorizontalIcon");
export const MusicIcon = wrapIcon(Music, "MusicIcon");
export const PauseIcon = wrapIcon(Pause, "PauseIcon");
export const PlayIcon = wrapIcon(Play, "PlayIcon");
export const PlusIcon = wrapIcon(Plus, "PlusIcon");
export const RefreshIcon = wrapIcon(RefreshCw, "RefreshIcon");
export const UndoIcon = wrapIcon(RotateCcw, "UndoIcon");
export const ScissorsIcon = wrapIcon(Scissors, "ScissorsIcon");
export const SearchIcon = wrapIcon(Search, "SearchIcon");
export const SettingsIcon = wrapIcon(Settings, "SettingsIcon");
export const ShieldIcon = wrapIcon(ShieldCheck, "ShieldIcon");
export const SkipBackIcon = wrapIcon(SkipBack, "SkipBackIcon");
export const SkipForwardIcon = wrapIcon(SkipForward, "SkipForwardIcon");
export const SlidersIcon = wrapIcon(SlidersHorizontal, "SlidersIcon");
export const SparklesIcon = wrapIcon(Sparkles, "SparklesIcon");
export const StopIcon = wrapIcon(Square, "StopIcon");
export const TrashIcon = wrapIcon(Trash2, "TrashIcon");
export const VolumeIcon = wrapIcon(Volume2, "VolumeIcon");
export const VolumeMuteIcon = wrapIcon(VolumeX, "VolumeMuteIcon");
export const CloseIcon = wrapIcon(X, "CloseIcon");
export const ZoomInIcon = wrapIcon(ZoomIn, "ZoomInIcon");
export const ZoomOutIcon = wrapIcon(ZoomOut, "ZoomOutIcon");
