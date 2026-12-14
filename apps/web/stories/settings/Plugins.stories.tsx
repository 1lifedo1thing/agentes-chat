import type { ApiClient, PluginInstall, PluginRecipe } from "@agenteschat/client";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, waitFor } from "storybook/test";
import type { FakeSocket } from "../../test/fake-socket";
import { ADA_ID, ORG_ID, screen } from "../app";
import { onPage } from "../plays";

const meta = {
  title: "Web/Settings/Plugins",
  parameters: {
    covers: {
      route: "/org/$orgId/settings/$section",
      files: [
        "components/AppStore.tsx",
        "components/plugins/PluginFlow.tsx",
        "components/plugins/plugin-store.tsx",
        "components/code/TerminalPane.tsx",
      ],
    },
  },
} satisfies Meta;
export default meta;

/** The app store over Settings › Apps, on HeyGen's page. */
const HEYGEN = `/org/${ORG_ID}/settings/connectors?apps=store&app=plugin:heygen`;

/** HeyGen's recipe as `GET …/plugins/catalog` sends it (ADR 0280). */
const RECIPE: PluginRecipe = {
  id: "heygen",
  category: "marketing",
  brand: "heygen",
  brandColor: null,
  program: {
    name: "heygen",
    version: "0.13.0",
    source: "https://github.com/heygen-com/heygen-cli",
    license: "Apache-2.0",
  },
  steps: ["program", "terminal", "check"],
  fields: [],
  notice: "paid",
  keyOnServer: false,
};

/** What the person runs in Ada's terminal, as the server sends it. */
const COMMAND = "~/.local/share/agentes-plugins/run/heygen auth login --device";

/** Walter's install of HeyGen on Ada, waiting for the sign-in in her terminal. */
const waiting = (): PluginInstall => ({
  id: "pi-heygen",
  plugin: "heygen",
  agentId: ADA_ID,
  status: "waiting",
  step: "terminal",
  account: null,
  error: null,
  version: null,
  machine: { id: "machine-mac", name: "mac-mini" },
  detail: { command: COMMAND },
  installedByUserId: "u-walter",
  readyAt: null,
  checkedAt: null,
  createdAt: "2026-12-14T12:00:00.000Z",
  updatedAt: "2026-12-14T12:00:00.000Z",
});

/** The fake server's plugins: HeyGen in the catalog, and the installs given (each kept, for a play to move on). */
function withHeyGen(installs: PluginInstall[]) {
  return (api: ApiClient) => {
    const find = (id: string) => installs.find((p) => p.id === id) as PluginInstall;
    api.plugins = {
      catalog: async () => ({
        plugins: [RECIPE],
        xCallbackUrl: "https://chat.example.com/api/app/plugins/x-api/callback",
      }),
      list: async () => structuredClone(installs),
      get: async (_orgId, id) => structuredClone(find(id)),
      install: async () => structuredClone(waiting()),
      restart: async (_orgId, id) => structuredClone(find(id)),
      remove: async () => {},
      finishXSignIn: async () => {
        throw new Error("No sign-in waits here");
      },
    };
  };
}

/** The agent's shell answers once its terminal opened: its prompt, as a computer's first bytes. */
async function shellAnswers(sockets: FakeSocket[]) {
  const terminal = () => sockets.find((s) => s.url.includes("/api/terminal") && s.onmessage);
  await waitFor(() => expect(terminal()).toBeTruthy(), { timeout: 5000 });
  terminal()?.onmessage?.({ data: new TextEncoder().encode("ada@mac-mini ~ % ").buffer });
}

/** HeyGen's page in the store: what it costs first, how it connects, what the agent may do and what asks. */
export const HeyGenPage: StoryObj = { ...screen(HEYGEN, { prepare: withHeyGen([]) }), tags: ["long-text"] };
HeyGenPage.name = "HeyGen's page";

/**
 * The sign-in a person runs in the agent's terminal: Ada's own shell, live, Run the sign-in to type the command
 * there, the command to copy, and the server looking by itself.
 */
export const HeyGenTerminalSignIn: StoryObj = {
  ...screen(HEYGEN, {
    prepare: withHeyGen([waiting()]),
    // In any language: the flow's terminal, then its footer's Run the sign-in once the shell answered.
    play: async (context) => {
      const { sockets } = context.loaded.app as { sockets: { sockets: FakeSocket[] } };
      await onPage(".plugin-terminal");
      await shellAnswers(sockets.sockets);
      const run = await onPage(".ac-dialog__foot .ac-btn--primary");
      await waitFor(() => expect(run).toBeEnabled(), { timeout: 5000 });
    },
  }),
  tags: ["long-text"],
};
HeyGenTerminalSignIn.name = "HeyGen: the sign-in in the agent's terminal";

/** The install the Done story moves on, made anew each time the story starts. */
const signedIn = { installs: [] as PluginInstall[] };

/** Signed in: as whom, what the videos use, and that each one asks first. */
export const HeyGenDone: StoryObj = screen(HEYGEN, {
  prepare: (api) => {
    signedIn.installs = [waiting()];
    withHeyGen(signedIn.installs)(api);
  },
  play: async () => {
    await onPage(".plugin-terminal");
    // The server saw the account: the flow reads it again by itself.
    Object.assign(signedIn.installs[0] as PluginInstall, {
      status: "ready",
      step: null,
      account: "ada@example.com",
      version: "0.13.0",
      detail: { billing: "subscription" },
    });
    // Done: the line that says how the account pays.
    await onPage(".plugin-lock");
  },
});
HeyGenDone.name = "HeyGen connected";
