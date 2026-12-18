import type { Metadata, Viewport } from "next";
import { InstallAppButton } from "@/components/install-app-button";
import "./styles.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "OmoPlay",
  description: "Play. Connect. Compete together.",
  applicationName: "OmoPlay",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "OmoPlay",
  },
  icons: {
    icon: [
      { url: "/logo.png?v=4", type: "image/png" },
    ],
    shortcut: [{ url: "/logo.png?v=4", type: "image/png" }],
    apple: [{ url: "/logo.png?v=4", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#050505",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <InstallAppButton />
      </body>
    </html>
  );
}
