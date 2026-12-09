import "@fontsource-variable/onest";
import "@fontsource-variable/geologica";
import "@fontsource-variable/jetbrains-mono";
import "./index.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { Toaster } from "sonner";
import { App } from "./App";
import { ME_KEY } from "./lib/access";
import { ApiError, whenSignedOut } from "./lib/api";
import { TooltipProvider } from "./components/ui";
import { ThemeProvider, useTheme } from "./lib/theme";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 2000,
      // Asking again does not change who the caller is or what they may do.
      retry: (failures, error) => failures < 1 && !(error instanceof ApiError && [401, 403, 404].includes(error.status)),
      refetchOnWindowFocus: true,
    },
  },
});
// The server asked to sign in for something the page thought it could do: find out who we are now.
whenSignedOut(() => void queryClient.invalidateQueries({ queryKey: ME_KEY }));

function ThemedToaster() {
  const { theme } = useTheme();
  return <Toaster theme={theme} position="bottom-right" toastOptions={{ className: "!font-sans !rounded-xl" }} />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        {/* Honour the OS "reduce motion" setting for every animation in the app. */}
        <MotionConfig reducedMotion="user">
          <TooltipProvider delay={250}>
            <BrowserRouter basename={import.meta.env.BASE_URL}>
              <App />
            </BrowserRouter>
            <ThemedToaster />
          </TooltipProvider>
        </MotionConfig>
      </ThemeProvider>
    </QueryClientProvider>
  </StrictMode>,
);
