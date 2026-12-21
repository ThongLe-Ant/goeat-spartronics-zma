import { Toaster } from "react-hot-toast";
import Page from "./page";
import Footer from "./footer";
import { ScrollRestoration } from "./scroll-restoration";
import AuthGate from "./auth-gate";
import { useBootstrap } from "@/state/ordering";
import { useSyncBootstrapLocale } from "@/i18n";

function LocaleSync() {
  const boot = useBootstrap();
  useSyncBootstrapLocale(
    boot?.employee?.preferred_language,
    boot?.config?.capabilities?.supportedLanguages,
  );
  return null;
}

export default function Layout() {
  return (
    <div
      className="ge-shell flex flex-col overflow-hidden"
      style={{ background: "var(--bg-page)", color: "var(--fg-1)" }}
    >
      <AuthGate>
        <LocaleSync />
        <Page />
        <Footer />
      </AuthGate>
      <Toaster
        position="bottom-center"
        containerStyle={{ bottom: "calc(var(--safe-bottom) + 96px)" }}
        toastOptions={{
          duration: 1900,
          style: {
            background: "var(--sand-900)",
            color: "#fff",
            fontSize: "14px",
            fontWeight: 500,
            borderRadius: "14px",
            padding: "12px 18px",
            maxWidth: "86vw",
            boxShadow: "0 12px 32px -8px rgba(0,0,0,0.4)",
          },
          success: { iconTheme: { primary: "#89e5b9", secondary: "#073825" } },
          error: { iconTheme: { primary: "#ffb8a9", secondary: "#6e2016" } },
        }}
      />
      <ScrollRestoration />
    </div>
  );
}
