import type { ClipId, Cut, FilmUse } from "@magpiecut/core";
import { Banner, Button, CreditLine } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";
import { findFilmLimit } from "../rules/edit-rules.ts";

export interface FilmUseNoticeProps {
  readonly cut: Cut;
  readonly use: FilmUse;
  readonly onCopy: (text: string) => Promise<boolean>;
  /** Opens the lines that limit the film, where the user can record them. */
  readonly onShowLines: (first: ClipId) => void;
  readonly t: Messages;
}

/** What the film may be used for, and the words to publish with it. Nothing when all is allowed. */
export function FilmUseNotice({ cut, use, onCopy, onShowLines, t }: FilmUseNoticeProps) {
  const limit = findFilmLimit(cut, use);
  // An older film has a voice without the lines it was read from.
  const firstLine = cut.voiceScript ? limit?.lineIds[0] : undefined;
  return (
    <>
      {limit ? (
        <Banner
          title={t.filmUse.title[limit.allows]}
          description={t.filmUse.reason(limit)}
          {...(firstLine
            ? {
                action: (
                  <Button size="sm" onClick={() => onShowLines(firstLine)}>
                    {t.filmUse.showLines(limit.lines.length)}
                  </Button>
                ),
              }
            : null)}
        />
      ) : null}
      {use.credits.length > 0 && use.allows !== "private" ? (
        <CreditLine
          label={t.filmUse.creditLabel}
          credit={use.credits.join("\n")}
          copyLabel={t.common.copy}
          copiedLabel={t.common.copied}
          onCopy={onCopy}
        />
      ) : null}
    </>
  );
}
