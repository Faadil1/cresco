import "@fontsource-variable/inter";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import { ToastProvider } from "@/components/ui/feedback";
import { rootMetadata, rootViewport } from "@/app/root-metadata";
import "@/app/globals.css";

// F16 Family-only staging root layout. Same document as the canonical root layout
// (src/app/layout.tsx) except that it does not mount the canonical StoreProvider, which
// imports the canonical backend client. No Family page reads that store.
export const metadata = rootMetadata;
export const viewport = rootViewport;

export default function FamilyStagingRootLayout({ children }: { children: React.ReactNode }) {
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
      </body>
    </html>
  );
}
