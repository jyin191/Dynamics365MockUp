import React from "react";
import { createRoot } from "react-dom/client";
import { FluentProvider } from "@fluentui/react-components";
import { App } from "./App";
import { useHostTheme } from "./host/theme";

function Root() {
  const { theme } = useHostTheme();
  return (
    <FluentProvider theme={theme} style={{ height: "100vh" }}>
      <App />
    </FluentProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>
);
