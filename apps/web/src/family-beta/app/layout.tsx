import "@fontsource-variable/inter";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import { ToastProvider } from "@/components/ui/feedback";
import { FamilyBetaNotice } from "@/components/family-beta-notice";
import { rootMetadata, rootViewport } from "@/app/root-metadata";
import "@/app/globals.css";

// Public Family beta root layout: the F16 Family-only staging layout (no canonical store) plus the
// public beta disclosure after every page (and above the landing page, see page.tsx).
export const metadata = rootMetadata;
export const viewport = rootViewport;

export default function FamilyBetaRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="antialiased">
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only z-[70] rounded-[12px] bg-blue px-4 py-2 font-bold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to content
        </a>
        <ToastProvider>{children}</ToastProvider>
        <FamilyBetaNotice placement="end" />
      </body>
    </html>
  );
}
