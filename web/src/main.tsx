import "@rainbow-me/rainbowkit/styles.css";
import "@fontsource/spectral/500.css";
import "@fontsource/spectral/700.css";
import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/600.css";
import "./styles.css";

import { RainbowKitProvider, lightTheme } from "@rainbow-me/rainbowkit";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { createRoot } from "react-dom/client";
import { WagmiProvider } from "wagmi";

import { App } from "./App.js";
import { I18nProvider } from "./i18n.js";
import { config } from "./wagmi.js";

const queryClient = new QueryClient();

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root element #root not found");
}

createRoot(container).render(
  <React.StrictMode>
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider theme={lightTheme({ accentColor: "#2a7a97", borderRadius: "small", fontStack: "system" })}>
          <I18nProvider>
            <App />
          </I18nProvider>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  </React.StrictMode>,
);

// The service worker keeps the app shell for offline opening; the fund's numbers always come from the network.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  addEventListener("load", () => void navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
