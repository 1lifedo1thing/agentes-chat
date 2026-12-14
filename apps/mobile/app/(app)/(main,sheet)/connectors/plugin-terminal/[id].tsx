import { useLocalSearchParams } from "expo-router";
import { PluginTerminalScreen } from "@/features/connectors/PluginTerminalScreen";
import { isSafeId } from "@/features/shared/logic";
import { LandOn } from "@/ui/navigation";

/** A plugin's sign-in in the agent's own terminal (ADR 0280), pushed from its sheet's "Run the sign-in". */
export default function PluginTerminalRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!isSafeId(id)) return <LandOn href="/connectors" />;
  return <PluginTerminalScreen installId={id} />;
}
