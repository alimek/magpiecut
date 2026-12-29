import { createStickToBottom } from "@ui-sdk/core";
import { memo, useCallback, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AlertCircleIcon, LoaderIcon, SparklesIcon } from "../icons.tsx";
import { cx } from "../internal/cx.ts";
import { Button } from "./button.tsx";

export interface ConversationChangeItem {
  readonly id: string;
  readonly text: string;
  readonly changed?: boolean;
}

export interface ConversationAction {
  readonly id: string;
  readonly label: string;
  readonly disabled?: boolean;
  readonly onClick: () => void;
}

export interface ConversationMessage {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly text?: string;
  readonly heading?: string;
  /** Steps, shots or a question, between the reply and its actions. */
  readonly content?: ReactNode;
  readonly changes?: ReadonlyArray<ConversationChangeItem>;
  readonly actions?: ReadonlyArray<ConversationAction>;
}

export interface ChatColumnProps {
  readonly title: string;
  readonly headerActions?: ReactNode;
  readonly messages: ReadonlyArray<ConversationMessage>;
  readonly footer: ReactNode;
  readonly jumpToLatestLabel: string;
  readonly className?: string;
}

export interface ConversationProps extends Omit<ChatColumnProps, "jumpToLatestLabel" | "footer"> {
  readonly loading?: boolean;
  readonly loadingLabel?: string;
  readonly error?: string;
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
  readonly footer?: ReactNode;
  readonly response?: ReactNode;
}

export function Conversation(props: ConversationProps) {
  return (
    <Column
      loadingLabel="Thinking…"
      emptyTitle="No notes yet"
      emptyDescription="Describe what to adjust and each revision will list what changed."
      {...props}
    />
  );
}

export function ChatColumn(props: ChatColumnProps) {
  return <Column {...props} />;
}

function Column({
  title,
  headerActions,
  messages,
  loading,
  loadingLabel,
  error,
  emptyTitle,
  emptyDescription,
  footer,
  response,
  className,
  jumpToLatestLabel,
}: ConversationProps & { readonly jumpToLatestLabel?: string }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [showJump, setShowJump] = useState(false);
  const [stick] = useState(() =>
    createStickToBottom({
      onChange: ({ following, atBottom }) => setShowJump(!following && !atBottom),
    }),
  );
  const connect = useCallback(
    (node: HTMLDivElement | null) => {
      scrollerRef.current = node;
      if (node) {
        return stick.connect(node);
      }
    },
    [stick],
  );
  const chat = jumpToLatestLabel !== undefined;

  return (
    <section
      className={cx(
        "flex h-full min-w-0 flex-col overflow-hidden bg-sidebar",
        !chat && "rounded-lg border border-border-subtle",
        className,
      )}
      aria-label={title}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
        <h3 className="m-0 truncate text-md font-semibold text-ink">{title}</h3>
        {headerActions}
      </header>

      <div
        ref={connect}
        className={cx(
          "@container flex min-h-0 flex-1 flex-col overflow-y-auto p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
          chat ? "gap-4.5" : "gap-4",
        )}
        aria-label={title}
        tabIndex={0}
        role="log"
        aria-live="polite"
      >
        {!chat && messages.length === 0 && !loading && !error ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-panel px-4 py-8 text-center text-secondary">
            <SparklesIcon size={18} />
            <p className="m-0 text-base font-medium text-ink">{emptyTitle}</p>
            <p className="m-0 max-w-md text-sm text-secondary">{emptyDescription}</p>
          </div>
        ) : null}

        {messages.map((message) => (
          <Message key={message.id} {...message} chat={chat} />
        ))}

        {response}
        {loading ? (
          <div className="flex flex-col gap-2 text-md text-ink" aria-busy="true">
            <div className="inline-flex items-center gap-2 text-sm text-secondary">
              <LoaderIcon size={14} className="animate-spin motion-reduce:animate-none" />
              <span>{loadingLabel}</span>
            </div>
          </div>
        ) : null}

        {error ? (
          <div
            className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-danger bg-panel px-4 py-8 text-center text-danger-ink"
            role="alert"
          >
            <AlertCircleIcon size={18} />
            <p className="m-0 text-base font-medium text-ink">{error}</p>
          </div>
        ) : null}
      </div>

      {footer || chat ? (
        <div
          className={cx(
            "flex shrink-0 flex-col gap-2 p-3",
            !chat && "border-t border-border-subtle",
          )}
        >
          {jumpToLatestLabel && showJump ? (
            <Button
              size="sm"
              className="self-center"
              onClick={() => {
                scrollerRef.current?.focus({ preventScroll: true });
                stick.scrollToBottom();
              }}
            >
              {jumpToLatestLabel}
            </Button>
          ) : null}
          {footer}
        </div>
      ) : null}
    </section>
  );
}

const Message = memo(function Message({
  chat,
  ...message
}: ConversationMessage & { readonly chat: boolean }) {
  if (message.role === "user") {
    return (
      <div
        className={cx(
          "shrink-0 self-end rounded-lg bg-control p-3 text-md wrap-anywhere whitespace-pre-wrap text-ink",
          chat ? "w-fit max-w-5/6 @xs:max-w-64" : "max-w-5/6",
        )}
      >
        {message.text}
      </div>
    );
  }

  return (
    <div className="flex shrink-0 flex-col gap-2 text-md wrap-anywhere text-ink">
      {message.heading ? (
        <h4 className="m-0 text-md font-semibold text-ink">{message.heading}</h4>
      ) : null}
      {message.text ? <p className="m-0">{message.text}</p> : null}
      {message.changes && message.changes.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {message.changes.map((change) => (
            <li key={change.id} className="flex items-start gap-2 text-sm text-secondary">
              <span
                className={cx(
                  "mt-1.5 size-1.5 shrink-0 rounded-full",
                  change.changed ? "bg-change" : "bg-muted",
                )}
                aria-hidden="true"
              />
              <span>{change.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {message.content}
      {message.actions && message.actions.length > 0 ? (
        <div className="mt-1 flex flex-wrap gap-2">
          {message.actions.map((action) => (
            <Button
              key={action.id}
              variant="secondary"
              size="sm"
              disabled={Boolean(action.disabled)}
              onClick={action.onClick}
            >
              {action.label}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
});
