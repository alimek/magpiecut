import { JobStatus } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";
import type { ActiveJob, JobProgress } from "../hooks/use-jobs.ts";
import { useElapsedSeconds } from "../hooks/use-elapsed.ts";
import { useLiveValue } from "../hooks/live-value.ts";
import type { LiveValue } from "../hooks/live-value.ts";
import { formatElapsedSeconds } from "../rules/edit-rules.ts";

interface Props {
  readonly job: ActiveJob;
  readonly progress: LiveValue<JobProgress | null>;
  readonly onCancel: () => void;
  readonly t: Messages;
}
export function LiveJobStatus({ job, progress, onCancel, t }: Props) {
  const value = useLiveValue(progress, (current) => current);
  const elapsed = useElapsedSeconds(job.startedAt);
  const detail =
    job.kind === "describe" && value && value.total > 0
      ? t.history.count(value.done, value.total)
      : value && value.total > 0 && (value.total > 1 || value.done > 0)
        ? Math.round((100 * value.done) / value.total) + "%"
        : formatElapsedSeconds(elapsed);
  const label =
    job.kind === "revise"
      ? t.history.revising
      : job.kind === "pictures"
        ? t.history.pictures
        : t.jobStages[value?.stage ?? job.stage];
  return <JobStatus label={label} detail={detail} cancel={t.common.cancel} onCancel={onCancel} />;
}
