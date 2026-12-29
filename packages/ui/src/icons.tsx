import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  Film,
  FolderOpen,
  Image,
  Info,
  LoaderCircle,
  Lock,
  Minus,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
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
export const ArrowUpIcon = wrapIcon(ArrowUp, "ArrowUpIcon");
export const CheckIcon = wrapIcon(Check, "CheckIcon");
export const ChevronDownIcon = wrapIcon(ChevronDown, "ChevronDownIcon");
export const ChevronLeftIcon = wrapIcon(ChevronLeft, "ChevronLeftIcon");
export const ChevronRightIcon = wrapIcon(ChevronRight, "ChevronRightIcon");
export const CloudIcon = wrapIcon(Cloud, "CloudIcon");
export const CopyIcon = wrapIcon(Copy, "CopyIcon");
export const DownloadIcon = wrapIcon(Download, "DownloadIcon");
export const FilmIcon = wrapIcon(Film, "FilmIcon");
export const FolderOpenIcon = wrapIcon(FolderOpen, "FolderOpenIcon");
export const ImageIcon = wrapIcon(Image, "ImageIcon");
export const InfoIcon = wrapIcon(Info, "InfoIcon");
export const LoaderIcon = wrapIcon(LoaderCircle, "LoaderIcon");
export const LockIcon = wrapIcon(Lock, "LockIcon");
export const MinusIcon = wrapIcon(Minus, "MinusIcon");
export const MoreHorizontalIcon = wrapIcon(MoreHorizontal, "MoreHorizontalIcon");
export const PauseIcon = wrapIcon(Pause, "PauseIcon");
export const PlayIcon = wrapIcon(Play, "PlayIcon");
export const PlusIcon = wrapIcon(Plus, "PlusIcon");
export const ScissorsIcon = wrapIcon(Scissors, "ScissorsIcon");
export const SearchIcon = wrapIcon(Search, "SearchIcon");
export const SkipBackIcon = wrapIcon(SkipBack, "SkipBackIcon");
export const SkipForwardIcon = wrapIcon(SkipForward, "SkipForwardIcon");
export const SlidersIcon = wrapIcon(SlidersHorizontal, "SlidersIcon");
export const SparklesIcon = wrapIcon(Sparkles, "SparklesIcon");
export const TrashIcon = wrapIcon(Trash2, "TrashIcon");
export const VolumeIcon = wrapIcon(Volume2, "VolumeIcon");
export const CloseIcon = wrapIcon(X, "CloseIcon");
export const ZoomInIcon = wrapIcon(ZoomIn, "ZoomInIcon");
export const ZoomOutIcon = wrapIcon(ZoomOut, "ZoomOutIcon");
