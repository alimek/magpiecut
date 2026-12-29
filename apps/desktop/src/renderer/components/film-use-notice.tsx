import type { Cut, FilmUse } from "@magpiecut/core";
import { Banner, CreditLine } from "@magpiecut/ui";
import type { Messages } from "../i18n/index.ts";
import { findFilmLimit } from "../rules/edit-rules.ts";

export interface FilmUseNoticeProps {
  readonly cut: Cut;
  readonly use: FilmUse;
  readonly onCopy: (text: string) => Promise<boolean>;
  readonly t: Messages;
}

/** What the film may be used for, and the words to publish with it. Nothing when all is allowed. */
export function FilmUseNotice({ cut, use, onCopy, t }: FilmUseNoticeProps) {
  const limit = findFilmLimit(cut, use);
  return (
    <>
      {limit ? (
        <Banner title={t.filmUse.title[limit.allows]} description={t.filmUse.reason(limit)} />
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
