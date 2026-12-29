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

  useEffect(() => {
    if (stickRef.current?.get().following) {
      stickRef.current.scrollToBottom();
    }
  }, [messages.length, loading]);

  return (
    <section className={cx("mc-conversation", className)} aria-label={title}>
      <header className="mc-conversation-header">
        <h3 className="mc-conversation-title">{title}</h3>
        {headerActions}
      </header>

      <div ref={scrollerRef} className="mc-conversation-messages" role="log" aria-live="polite">
        {messages.length === 0 && !loading && !error ? (
          <div className="mc-state-box">
            <SparklesIcon size={18} />
            <p className="mc-state-title">{emptyTitle}</p>
            <p className="mc-state-desc">{emptyDescription}</p>
          </div>
        ) : null}

        {messages.map((message) => {
          if (message.role === "user") {
            return (
              <div key={message.id} className="mc-message-user">
                {message.text}
              </div>
            );
          }

          return (
            <div key={message.id} className="mc-message-assistant">
              {message.heading ? <h4 className="mc-message-heading">{message.heading}</h4> : null}
              {message.text ? <p style={{ margin: 0 }}>{message.text}</p> : null}
              {message.changes && message.changes.length > 0 ? (
                <ul className="mc-change-list">
                  {message.changes.map((change) => (
                    <li key={change.id} className="mc-change-item">
                      <span
                        className="mc-change-dot"
                        data-changed={change.changed ? "true" : undefined}
                        aria-hidden="true"
                      />
                      <span>{change.text}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {message.actions && message.actions.length > 0 ? (
                <div className="mc-conversation-actions">
                  {message.actions.map((action) => (
                    <Button key={action.id} variant="secondary" size="sm" onClick={action.onClick}>
                      {action.label}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}

        {loading ? (
          <div className="mc-message-assistant" aria-busy="true">
            <div style={{ display: "inline-flex", alignItems: "center", gap: "var(--mc-space-2)" }}>
              <LoaderIcon size={14} className="mc-spinner" />
              <span style={{ color: "var(--mc-ink-secondary)", fontSize: "var(--mc-text-sm)" }}>
                {loadingLabel}
              </span>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="mc-state-box" data-tone="error" role="alert">
            <AlertCircleIcon size={18} />
            <p className="mc-state-title">{error}</p>
          </div>
        ) : null}
      </div>

      {footer ? <div className="mc-conversation-footer">{footer}</div> : null}
    </section>
  );
}
