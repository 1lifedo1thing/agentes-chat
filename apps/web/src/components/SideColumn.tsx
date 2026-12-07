import type { Artifact } from "@agenteschat/client";
import { isLiveFileKind, useArtifacts } from "@agenteschat/client";
import { relativeTime } from "@agenteschat/client/lib/format";
import { cx, GroupHeading, InfoHint, KindMark } from "@agenteschat/ui";
import { Link } from "@tanstack/react-router";
import { type ReactNode, type RefObject, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { itemIcon, markColor } from "@/components/artifacts/kind-mark";
import { useArtifactViewer, useAuthorName } from "@/components/artifacts/viewer-context";
import { useOpenLive } from "@/components/live/open";
import { useOrg } from "@/components/org-context";
import { PanelGrip, SIDE_COLUMN_DOCK } from "@/components/PanelGrip";
import { useNow } from "@/hooks/useNow";
import { leaveAnimated } from "@/lib/leave";
import "./side-column.css";

/** Files listed before "See all". */
const FILES = 3;

/**
 * A section of a conversation's right column (a DM's details, a channel's members): its heading, with a count, an ⓘ
 * after the title and an action at its end, over what it shows. The sections stand apart by space alone, every one on
 * the column's one margin (side-column.css). Without children the heading is the whole section ("Usage this month").
 */
export function SideSection({
  title,
  count,
  action,
  hint,
  children,
  className,
}: {
  title: string;
  count?: number;
  action?: ReactNode;
  /** What the section is for, behind an ⓘ after its title. */
  hint?: { name: string; text: ReactNode };
  children?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("side-sec", className)} aria-label={title}>
      <GroupHeading
        level={3}
        className="side-sec__head"
        title={
          hint ? (
            <span className="ac-hintline">
              <span>{title}</span>
              <InfoHint name={hint.name}>{hint.text}</InfoHint>
            </span>
          ) : (
            title
          )
        }
        count={count}
        aside={action}
      />
      {children}
    </section>
  );
}

/**
 * The conversation's newest files (a DM is a conversation too), newest change first: each opens where a file clicked
 * in the conversation does (a live file beside it, the rest in the viewer); "See all" opens the Drive on this
 * conversation's files. Blocks and polls stay in their messages (`inDrive: false`). None: nothing, unless the section
 * is the column's only one (`alone`), which then says where files will show.
 */
export function RecentFiles({ channelId, alone = false }: { channelId: string; alone?: boolean }) {
  const { t } = useTranslation();
  const { org } = useOrg();
  const files = useArtifacts(org.id, { channelId });
  const shown = (files.artifacts ?? []).filter((a) => a.inDrive !== false).slice(0, FILES);
  const title = t("sideColumn.files");
  if (shown.length === 0) {
    if (!alone || files.isPending) return null;
    return (
      <SideSection title={title}>
        <p className="side-sec__empty">{t("sideColumn.filesEmpty")}</p>
      </SideSection>
    );
  }
  return (
    <SideSection
      title={title}
      action={
        <Link to="/org/$orgId/drive" params={{ orgId: org.id }} search={{ in: channelId }} className="side-sec__all">
          {t("sideColumn.seeAllFiles")}
        </Link>
      }
    >
      <ul className="side-rows">
        {shown.map((a) => (
          <FileLine key={a.id} file={a} />
        ))}
      </ul>
    </SideSection>
  );
}

/** Its kind's mark, its name, and who changed it last and when. */
function FileLine({ file: a }: { file: Artifact }) {
  const { t, i18n } = useTranslation();
  const { me } = useOrg();
  const viewer = useArtifactViewer();
  const openLive = useOpenLive();
  const authorName = useAuthorName();
  const now = useNow(60_000);
  const icon = itemIcon(a);
  const live = isLiveFileKind(a.kind);
  const who =
    a.updatedBy.type === "person" && a.updatedBy.id === me.user.id ? t("sideColumn.you") : authorName(a.updatedBy);
  return (
    <li>
      <button
        type="button"
        className="side-row side-row--press ac-faceline"
        // A live file opens beside the conversation, the rest in the viewer (a dialog).
        aria-haspopup={live ? undefined : "dialog"}
        onClick={() => (live ? openLive(a.id) : viewer.open(a.id))}
      >
        <KindMark size={32} color={markColor(icon)} icon={icon} />
        <span className="side-row__text">
          <span className="side-row__title ac-captop">{a.title}</span>
          <span className="side-row__sub">
            {who} · {relativeTime(t, i18n.language, a.updatedAt, new Date(now))}
          </span>
        </span>
      </button>
    </li>
  );
}

/** How soon after the person's toggle a column that comes or goes glides (a page's first paint never does). */
const MOVED_MS = 600;

/**
 * The docked right column as a sheet of its own (side-column.css): beside the conversation's page on the work's sheet
 * (`pages`), which steps back so both stand on the sidebar's paper, 8 apart, as a file's page and its conversation do.
 * Its handle is the gap between them (`PanelGrip`, its width on `pages`). Opened or closed by hand (`moved`, when the
 * toggle was pressed), it glides in and out, the page giving it its room as it comes (`leaveAnimated` plays the exit).
 */
export function SideSheet({
  pages,
  moved,
  children,
}: {
  pages: HTMLElement;
  moved: RefObject<number>;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  useLayoutEffect(() => {
    const sheet = pages.querySelector<HTMLElement>(":scope > .members-side:not([data-leaving])");
    const byHand = () => performance.now() - moved.current < MOVED_MS;
    // Only its own glide ends it: what moves inside it (a row coming in) bubbles up here too.
    const entered = (e: AnimationEvent) => {
      if (sheet && e.target === sheet) delete sheet.dataset.entering;
    };
    if (sheet && byHand()) {
      sheet.dataset.entering = "";
      sheet.addEventListener("animationend", entered);
    }
    return () => {
      sheet?.removeEventListener("animationend", entered);
      if (!sheet || !byHand()) return;
      // Its width stays with the copy that leaves: the handle takes the person's off the work's sheet as it goes.
      sheet.style.setProperty("--side-col-w", `${sheet.offsetWidth}px`);
      leaveAnimated([sheet]);
    };
  }, [pages, moved]);
  return createPortal(
    <>
      {children}
      <PanelGrip
        work={pages}
        dock={SIDE_COLUMN_DOCK}
        label={t("sideColumn.resize")}
        hint={t("live.conversation.resizeHint")}
        className="side-col-grip"
      />
    </>,
    pages,
  );
}
