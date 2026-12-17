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
      { url: "/icons/app-192.png?v=2", sizes: "192x192", type: "image/png" },
      { url: "/icons/app-512.png?v=2", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/icons/app-192.png?v=2", type: "image/png" }],
    apple: [{ url: "/icons/app-180.png?v=2", sizes: "180x180", type: "image/png" }],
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
