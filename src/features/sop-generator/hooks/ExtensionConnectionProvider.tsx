"use client";

import { createContext, useContext } from "react";
import {
  useExtensionConnectionState,
  type ExtensionConnectionStatus,
} from "./useExtensionConnection";

interface ExtensionConnectionValue {
  status: ExtensionConnectionStatus;
  recheck: () => void;
}

const ExtensionConnectionContext = createContext<ExtensionConnectionValue | null>(null);

/** Mounted once in DashboardShell so the extension handshake (ping + silent
 *  token handoff) runs a single time per page load, regardless of how many
 *  components care about the connection status. */
export function ExtensionConnectionProvider({
  children,
}: {
  children: React.ReactNode;
}): JSX.Element {
  const value = useExtensionConnectionState();
  return (
    <ExtensionConnectionContext.Provider value={value}>
      {children}
    </ExtensionConnectionContext.Provider>
  );
}

export function useExtensionConnection(): ExtensionConnectionValue {
  const ctx = useContext(ExtensionConnectionContext);
  if (!ctx) {
    throw new Error("useExtensionConnection must be used within ExtensionConnectionProvider");
  }
  return ctx;
}
