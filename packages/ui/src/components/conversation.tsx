import { createStickToBottom } from "@ui-sdk/core";
import { useEffect, useRef } from "react";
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
  readonly changes?: ReadonlyArray<ConversationChangeItem>;
  readonly actions?: ReadonlyArray<ConversationAction>;
}

export interface ConversationProps {
  readonly title: string;
  readonly headerActions?: ReactNode;
  readonly messages: ReadonlyArray<ConversationMessage>;
  readonly loading?: boolean;
  readonly loadingLabel?: string;
  readonly error?: string;
  readonly emptyTitle?: string;
  readonly emptyDescription?: string;
  readonly footer?: ReactNode;
  readonly response?: ReactNode;
  readonly className?: string;
}

export function Conversation({
  title,
  headerActions,
  messages,
  loading = false,
  loadingLabel = "Thinking…",
  error,
  emptyTitle = "No notes yet",
  emptyDescription = "Describe what to adjust and each revision will list what changed.",
  footer,
  response,
  className,
}: ConversationProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const stickRef = useRef<ReturnType<typeof createStickToBottom> | null>(null);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) {
      return;
    }
    const stick = createStickToBottom();
    stickRef.current = stick;
    const disconnect = stick.connect(el);
    return () => {
      disconnect();
      stickRef.current = null;
    };
  }, []);

  const last = messages.at(-1)?.id;
  useEffect(() => {
    if (stickRef.current?.get().following) {
      stickRef.current.scrollToBottom();
    }
  }, [messages.length, loading, last]);

  return (
    <section
      className={cx(
        "flex h-full flex-col overflow-hidden rounded-lg border border-border-subtle bg-sidebar",
        className,
      )}
      aria-label={title}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
        <h3 className="m-0 text-md font-semibold text-ink">{title}</h3>
        {headerActions}
      </header>

      <div
        ref={scrollerRef}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
        role="log"
        aria-live="polite"
      >
        {messages.length === 0 && !loading && !error ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-panel px-4 py-8 text-center text-secondary">
            <SparklesIcon size={18} />
            <p className="m-0 text-base font-medium text-ink">{emptyTitle}</p>
            <p className="m-0 max-w-md text-sm text-secondary">{emptyDescription}</p>
          </div>
        ) : null}

        {messages.map((message) => {
          if (message.role === "user") {
            return (
              <div
                key={message.id}
                className="max-w-5/6 shrink-0 self-end rounded-lg bg-control p-3 text-md wrap-anywhere whitespace-pre-wrap text-ink"
              >
                {message.text}
              </div>
            );
          }

          return (
            <div key={message.id} className="flex flex-col gap-2 text-md text-ink">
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
        })}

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

      {footer ? <div className="shrink-0 border-t border-border-subtle p-3">{footer}</div> : null}
    </section>
  );
}
