import type { Artifact } from "@agenteschat/client";
import { isLiveFileKind, useArtifacts } from "@agenteschat/client";
import { relativeTime } from "@agenteschat/client/lib/format";
import { CloseButton, cx, KindMark, Section } from "@agenteschat/ui";
import { Link } from "@tanstack/react-router";
import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";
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
 * The column's header (a panel's, threads.css): its title and the × that closes it, as tall as the conversation's
 * header beside it (`--side-head-h`, set by `SideSheet`), so the lines under the two meet.
 */
export function SideHead({ onClose }: { onClose?: (() => void) | undefined }) {
  const { t } = useTranslation();
  return (
    <header className="channel__header side-col__head">
      <h2 className="channel__title side-col__title">{t("sideColumn.title")}</h2>
      {onClose && <CloseButton onClick={onClose} />}
    </header>
  );
}

/**
 * A section of a conversation's right column (a DM's details, a channel's members): the kit's `Section`, its title with
 * a quiet count, an ⓘ after it and an action at its end, over what it shows. A hairline from edge to edge parts it from
 * the one before (side-column.css), every one on the column's one margin. Without children the heading is the whole
 * section ("Usage this month").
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
    <Section
      className={cx("side-sec", className)}
      title={title}
      {...(count === undefined ? {} : { count })}
      {...(hint ? { info: hint } : {})}
      {...(action ? { action } : {})}
    >
      {children ?? null}
    </Section>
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
  const head = useRef<{ of: Element; stop: () => void } | null>(null);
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
      // Its width and its header's height stay with the copy that leaves: the work's sheet loses both as it goes.
      sheet.style.setProperty("--side-col-w", `${sheet.offsetWidth}px`);
      sheet.style.setProperty("--side-head-h", pages.style.getPropertyValue("--side-head-h"));
      leaveAnimated([sheet]);
    };
  }, [pages, moved]);
  // Its header as tall as the page's (`SideHead`), followed as that one grows or another takes its place.
  useLayoutEffect(() => {
    const of = pages.querySelector(":scope > .shell__main > .channel__header");
    if (head.current?.of === of) return;
    head.current?.stop();
    head.current = null;
    if (!(of instanceof HTMLElement)) return;
    const fit = () => pages.style.setProperty("--side-head-h", `${of.offsetHeight}px`);
    fit();
    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
    watch?.observe(of);
    head.current = { of, stop: () => watch?.disconnect() };
  });
  useLayoutEffect(
    () => () => {
      head.current?.stop();
      head.current = null;
      pages.style.removeProperty("--side-head-h");
    },
    [pages],
  );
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
