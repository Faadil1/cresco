import type { Metadata, Viewport } from "next";

// Shared by the canonical root layout and the Family staging root layout (F16), so both
// render the same document metadata without the staging tree importing the canonical layout.
export const rootMetadata: Metadata = {
  title: { default: "CRESCO | Act alone inside the rules", template: "%s · CRESCO" },
  description:
    "CRESCO gives families, financial operators and automated strategies bounded autonomy, with one exact exception without widening standing authority.",
  applicationName: "CRESCO",
  appleWebApp: { capable: true, title: "Cresco", statusBarStyle: "default" },
};

export const rootViewport: Viewport = {
  themeColor: "#fbf8f1",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};
