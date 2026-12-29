import { thumbnailUrl } from "@magpiecut/core";
import type { ChatStep as Step, Conversation, Cut, Project, ProjectId } from "@magpiecut/core";
import {
  Button,
  ChatColumn,
  ChatStep,
  ChatSteps,
  ChatShot,
  ChatShots,
  ChatQuestion,
  ChevronDownIcon,
  HistoryPicker,
  Menu,
  MessageField,
  ThumbnailImage,
} from "@magpiecut/ui";
import type { ConversationMessage } from "@magpiecut/ui";
import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { draftKey } from "../../hooks/use-chat.ts";
import type { ChatFailure, FilmChat } from "../../hooks/use-chat.ts";
import { useLiveValue } from "../../hooks/live-value.ts";
import type { Messages } from "../../i18n/index.ts";
import {
  cutDurationFrames,
  formatDurationMs,
  formatFramesShort,
  plainReply,
} from "../../rules/edit-rules.ts";
import { Model } from "./model.tsx";
import type { ModelProps } from "./model.tsx";

type Turn = Conversation[number];

function failureText(reason: ChatFailure, t: Messages) {
  switch (reason) {
    case "stopped":
      return t.film.stopped;
    case "limitReached":
      return t.film.limit;
    case "signedOut":
      return t.film.signedOut;
    case "ToolMissing":
      return t.film.missing;
    case "modelGone":
    case "ModelNotFound":
      return t.film.gone;
    default:
      return t.errors[reason] + " " + t.film.retry;
  }
}

const range = ({ startMs, endMs }: { startMs: number; endMs: number }) =>
  startMs === endMs
    ? formatDurationMs(startMs)
    : formatDurationMs(startMs) + "–" + formatDurationMs(endMs);

function stepText(step: Step, t: Messages) {
  const fx = t.film;
  switch (step._tag) {
    case "Search":
      return {
        label: fx.search,
        detail: [step.query, fx.found(step.moments, step.files)].filter(Boolean).join(" · "),
      };
    case "Read":
      return { label: fx.read(step.assetIds.length) };
    case "Look":
      return { label: fx.look, detail: range(step) };
    case "Edited":
      return { label: fx.edits(step.changes.length) };
    case "Shots":
      return {
        label: fx.shots(step.shots.length, new Set(step.shots.map((shot) => shot.assetId)).size),
      };
  }
}

function Steps({
  turn,
  t,
  fill,
  working,
}: {
  turn: Turn;
  t: Messages;
  fill: (value: string) => void;
  working: boolean;
}) {
  return (
    <ChatSteps>
      {turn.steps?.map((step, index) => {
        const { label, detail } = stepText(step, t);
        const elapsed =
          index + 1 === turn.steps?.length &&
          turn.durationMs !== undefined &&
          turn.durationMs >= 1000
            ? t.film.took(Math.round(turn.durationMs / 1000))
            : null;
        return (
          <ChatStep
            key={index}
            label={elapsed ? label + " · " + elapsed : label}
            {...(detail && { detail })}
            status="done"
            statusLabel={t.common.done}
          >
            {step._tag === "Shots" ? (
              <ChatShots>
                {step.shots.map((shot, i) => (
                  <ChatShot
                    key={i}
                    label={shot.label}
                    range={range(shot)}
                    picture={<ThumbnailImage src={thumbnailUrl(shot.assetId)} />}
                    onClick={() => fill(t.film.add(shot.label))}
                  />
                ))}
              </ChatShots>
            ) : null}
          </ChatStep>
        );
      })}
      {working ? (
        <ChatStep status="running" statusLabel={t.common.working} label={t.edit.thinkingLabel} />
      ) : null}
    </ChatSteps>
  );
}

const isManualChange = <Names extends object>(
  instruction: string,
  names: Names,
): instruction is Extract<keyof Names, string> => Object.hasOwn(names, instruction);
function requestLabel(cut: Cut, t: Messages) {
  return (cut.manual || (cut.parentVersion === undefined && cut.version > 1)) &&
    isManualChange(cut.instruction, t.edit.manualChanges)
    ? t.edit.manualChanges[cut.instruction]
    : cut.instruction;
}

type Props = ModelProps & {
  project: Project;
  projects: ReadonlyArray<Project>;
  cut: Cut | null;
  chat: FilmChat;
  busy: boolean;
  notice?: ReactNode;
  onVersion: (version: number) => void;
  onOpen: (id: ProjectId) => void;
  onNew: () => void;
  onRename: () => void;
  onDelete: () => void;
  onLibrary: () => void;
};

function ChatDraft({
  input,
  model,
  project,
  chat,
  send,
  busy,
  answer,
}: {
  input: React.RefObject<HTMLTextAreaElement | null>;
  model: ModelProps;
  project: Project;
  chat: FilmChat;
  send: (text: string) => void;
  busy: boolean;
  answer: boolean;
}) {
  const { t, tools } = model;
  const key = draftKey(project.id);
  const running = chat.working === project.id;
  const [text, setText] = useState(() =>
    [!running && localStorage.getItem(key + ".pending"), localStorage.getItem(key)]
      .filter(Boolean)
      .join("\n"),
  );
  const long = text.trim().length > 4000;
  return (
    <>
      {long ? (
        <span role="alert" className="text-sm text-warning">
          {t.film.long}
        </span>
      ) : null}
      <MessageField
        inputRef={input}
        value={text}
        onValueChange={(value) => {
          setText(value);
          localStorage.setItem(key, value);
          if (!running) {
            localStorage.removeItem(key + ".pending");
          }
        }}
        ariaLabel={t.edit.promptAriaLabel}
        placeholder={answer ? t.film.answer : t.film.ask}
        sendLabel={t.edit.sendLabel}
        onSend={send}
        model={<Model {...model} />}
        sendDisabled={busy || !tools.plan || long}
        {...(running && { stop: { label: t.film.stop, onClick: chat.stop } })}
      />
    </>
  );
}

export function FilmConversation({
  project,
  projects,
  cut,
  chat,
  busy,
  notice,
  onVersion,
  onOpen,
  onNew,
  onRename,
  onDelete,
  onLibrary,
  ...model
}: Props) {
  const { t, tools } = model;
  const input = useRef<HTMLTextAreaElement>(null);
  const [revision, setRevision] = useState(0);
  const fx = t.film;
  const fps = project.frameRate.numerator / project.frameRate.denominator;
  const live = useLiveValue(chat.live, (value) =>
    value?.projectId === project.id ? value.turn : null,
  );
  const announcement = chat.announcement?.projectId === project.id ? chat.announcement : null;
  const failed = chat.failure?.projectId === project.id ? chat.failure.reason : null;
  const disabled = busy || !tools.plan || model.choosingModel || !!chat.working;
  const send = useCallback(
    (text: string) => {
      if (disabled) {
        return;
      }
      void chat.send(project.id, cut?.version ?? null, text, tools.plan?.tool ?? null);
      requestAnimationFrame(() => input.current?.focus());
    },
    [chat, project.id, cut?.version, disabled, tools.plan],
  );
  const fill = useCallback(
    (text: string) => {
      localStorage.setItem(draftKey(project.id), text);
      setRevision((n) => n + 1);
      requestAnimationFrame(() => input.current?.focus());
    },
    [project.id],
  );
  const entries = useMemo(
    () =>
      project.cuts.toReversed().map((item) => ({
        value: item.version,
        title: t.edit.versionLabel(item.version),
        description: requestLabel(item, t),
        detail: formatFramesShort(cutDurationFrames(item), fps),
        time:
          (Number.isFinite(Date.parse(item.createdAt)) ? t.history.dateTime(item.createdAt) : "") +
          (item.parentVersion ? t.history.from(item.parentVersion) : ""),
      })),
    [project.cuts, t, fps],
  );
  const history = useMemo(() => {
    const messages: Array<ConversationMessage> = [];
    const versions = new Map(project.cuts.map((item) => [item.version, item]));
    const turns = project.conversation ?? [];
    function versionMessage(item: Cut, reply: string) {
      const heading = fx.readyVersion(
        item.version,
        formatFramesShort(cutDurationFrames(item), fps),
      );
      const previous = item.parentVersion;
      messages.push({
        id: "cut-" + item.id,
        role: "assistant",
        heading,
        changes: plainReply(reply)
          .split("\n")
          .filter((line) => line.trim())
          .map((line, i) => ({
            id: String(i),
            text: line.replace(/^• /u, ""),
            changed: !!previous,
          })),
        actions: previous
          ? [
              {
                id: "back",
                label: t.edit.revertToVersion(previous),
                onClick: () => onVersion(previous),
              },
            ]
          : [],
      });
    }
    for (const [index, turn] of turns.entries()) {
      const item = turn.version ? versions.get(turn.version) : undefined;
      messages.push({ id: "user-" + index, role: "user", text: turn.request });
      if (turn.steps?.length) {
        messages.push({
          id: "steps-" + index,
          role: "assistant",
          content: <Steps turn={turn} t={t} fill={fill} working={false} />,
        });
      }
      if (item) {
        versionMessage(item, turn.reply);
      } else if (turn.reply) {
        messages.push({ id: "text-" + index, role: "assistant", text: plainReply(turn.reply) });
      }
      const question = turn.question;
      if (question) {
        const answer = turns[index + 1]?.request;
        messages.push({
          id: "question-" + index,
          role: "assistant",
          content: (
            <ChatQuestion
              question={question.question}
              decideLabel={fx.decide}
              choices={question.answers.map(({ label, moment }) => ({
                value: label,
                label,
                ...(moment && {
                  picture: <ThumbnailImage src={thumbnailUrl(moment.assetId)} />,
                  detail: range(moment),
                }),
              }))}
              {...(answer
                ? { answer: answer === fx.decide ? null : answer }
                : disabled
                  ? { answer: "" }
                  : {})}
              onAnswer={(value) => send(value ?? fx.decide)}
            />
          ),
        });
      }
    }
    if (cut && !turns.some((turn) => turn.version === cut.version)) {
      messages.push({ id: "manual-" + cut.id, role: "user", text: requestLabel(cut, t) });
      versionMessage(cut, t.edit.versionScenesAndShots(cut.scenes.length, cut.video.length));
    }
    return messages;
  }, [project, cut, fx, t, fps, disabled, onVersion, send, fill]);

  const messages = live
    ? [
        ...history,
        {
          id: "user-" + (project.conversation?.length ?? 0),
          role: "user" as const,
          text: live.request,
        },
        {
          id: "steps-" + (project.conversation?.length ?? 0),
          role: "assistant" as const,
          content: <Steps turn={live} t={t} fill={fill} working />,
        },
        { id: "working", role: "assistant" as const, text: plainReply(live.reply) },
      ]
    : history;
  const titleControl = (
    <Menu
      className="max-h-96 max-w-80 overflow-y-auto wrap-anywhere"
      trigger={
        <Button
          size="sm"
          variant="ghost"
          className="min-w-0 px-0 text-md font-semibold"
          trailingIcon={<ChevronDownIcon size={13} />}
        >
          <span className="truncate">{project.name}</span>
        </Button>
      }
      items={[
        { kind: "item", value: "new", label: t.newFilm.newFilmButton },
        { kind: "item", value: "rename", label: fx.rename, disabled: busy },
        { kind: "item", value: "delete", label: fx.remove, tone: "danger", disabled: busy },
        {
          kind: "group",
          id: "films",
          label: t.newFilm.sidebarHeading,
          items: projects.map((item) => ({
            kind: "item",
            value: "film-" + item.id,
            label: item.name,
            disabled: item.id === project.id,
          })),
        },
      ]}
      onAction={(value) => {
        if (value === "new") {
          onNew();
        } else if (value === "rename") {
          onRename();
        } else if (value === "delete") {
          onDelete();
        } else {
          const item = projects.find((p) => "film-" + p.id === value);
          if (item) {
            onOpen(item.id);
          }
        }
      }}
    />
  );
  return (
    <ChatColumn
      className="w-120 shrink-0 border-r border-border-subtle"
      title={project.name}
      titleControl={titleControl}
      headerActions={
        cut ? (
          <HistoryPicker
            keepVisible={input}
            entries={entries}
            value={cut.version}
            label={t.edit.versionLabel(cut.version)}
            title={t.history.title}
            search={t.history.search}
            empty={t.history.empty}
            onSelect={onVersion}
          />
        ) : null
      }
      messages={messages}
      jumpToLatestLabel={fx.latest}
      announcement={[
        announcement?.version && t.edit.versionLabel(announcement.version),
        announcement && plainReply(announcement.text),
      ]
        .filter(Boolean)
        .join(". ")}
      footer={
        <>
          {notice}
          {failed || (model.toolsLoaded && !tools.plan) ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-secondary">
              <span role="alert">{failureText(failed ?? "ToolMissing", t)}</span>
              {failed === "FootageNotDescribed" ? (
                <Button size="sm" onClick={onLibrary}>
                  {fx.library}
                </Button>
              ) : failed !== "stopped" ? (
                <Button size="sm" onClick={model.onSettings}>
                  {t.common.openSettings}
                </Button>
              ) : null}
            </div>
          ) : null}
          <ChatDraft
            key={revision + "-" + Boolean(live) + "-" + failed}
            input={input}
            model={model}
            project={project}
            chat={chat}
            send={send}
            busy={disabled}
            answer={!!project.conversation?.at(-1)?.question}
          />
        </>
      }
    />
  );
}
