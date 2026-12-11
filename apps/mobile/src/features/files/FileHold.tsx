import type { ArtifactDetail } from "@agenteschat/client";
import { type ReactNode, useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useScreenReaderOn } from "@/lib/screen-reader";
import type { IconName } from "@/ui";
import { HAS_SYSTEM_MENU, type MenuItem, SystemMenu, SystemMenuActions } from "@/ui/SystemMenu";
import { chooseAction } from "../settings/parts";
import { useFileActions } from "./actions";
import { type FileHoldKey, fileHoldKeys, fileInfo } from "./logic";

/** One thing holding a file offers: the system menu's symbol (iOS) and the app's icon (the list elsewhere). */
type FileChoice = MenuItem & { glyph: IconName };

/** `fileHoldKeys` under their words, symbols and actions. */
function useFileChoices(detail: ArtifactDetail | undefined, onOpen: () => void): FileChoice[] {
  const { t } = useTranslation();
  const actions = useFileActions(detail);
  const choice: Record<FileHoldKey, Omit<FileChoice, "key">> = {
    open: { label: t("contextMenu.open"), icon: "eye", glyph: "eye", onPress: onOpen },
    copy: {
      label: t("mobile.files.sendCopy"),
      icon: "square.and.arrow.up",
      glyph: "share",
      onPress: () => void actions.share(),
    },
    photos: {
      label: t("mobile.files.savePhotos"),
      icon: "photo.on.rectangle",
      glyph: "photos",
      onPress: () => void actions.savePhotos(),
    },
    share: { label: t("share.button"), icon: "person.badge.plus", glyph: "person", onPress: actions.shareSheet },
    drive: { label: t("mobile.files.drive"), icon: "folder", glyph: "drive", onPress: actions.drive },
  };
  const keys = fileHoldKeys(detail ? fileInfo(detail).view : null, detail?.inDrive !== false);
  return keys.map((key) => ({ key, ...choice[key] }));
}

/**
 * A file in a message under a hold of its own, so holding it offers the file's actions instead of the message's
 * (`useFileChoices`). On iOS the system's menu on the file (the innermost menu under the finger is the one that opens),
 * built once a finger lands on it, as a message's is (`MessageMenuFor`); elsewhere `children` gets the hold to put on
 * the file's own press, which opens the app's list of the same actions.
 */
export function FileHold({
  detail,
  title,
  onOpen,
  children,
}: {
  detail: ArtifactDetail | undefined;
  /** The file's name, over the list (Android). */
  title: string;
  onOpen: () => void;
  children: (onHold: (() => void) | undefined) => ReactNode;
}) {
  return HAS_SYSTEM_MENU ? (
    <FileMenu detail={detail} onOpen={onOpen}>
      {children(undefined)}
    </FileMenu>
  ) : (
    <FileList detail={detail} title={title} onOpen={onOpen}>
      {children}
    </FileList>
  );
}

function FileMenu({
  detail,
  onOpen,
  children,
}: {
  detail: ArtifactDetail | undefined;
  onOpen: () => void;
  children: ReactNode;
}) {
  const reader = useScreenReaderOn();
  const [touched, setTouched] = useState(false);
  const arm = useCallback(() => setTouched(true), []);
  const armed = reader || touched;
  return (
    <SystemMenu
      actions={armed ? <FileMenuActions detail={detail} onOpen={onOpen} /> : null}
      onArm={armed ? undefined : arm}
    >
      {children}
    </SystemMenu>
  );
}

function FileMenuActions({ detail, onOpen }: { detail: ArtifactDetail | undefined; onOpen: () => void }) {
  const choices = useFileChoices(detail, onOpen);
  return <SystemMenuActions groups={[choices.slice(0, 1), choices.slice(1)]} />;
}

function FileList({
  detail,
  title,
  onOpen,
  children,
}: {
  detail: ArtifactDetail | undefined;
  title: string;
  onOpen: () => void;
  children: (onHold: (() => void) | undefined) => ReactNode;
}) {
  const { t } = useTranslation();
  const choices = useFileChoices(detail, onOpen);
  // The press it is put on gives the hold's tick (`PressScale`).
  const hold = () => {
    chooseAction(
      title,
      choices.map((c) => ({ label: c.label, icon: c.glyph, onPress: c.onPress })),
      t("mobile.common.cancel"),
    );
  };
  return <>{children(detail ? hold : undefined)}</>;
}
