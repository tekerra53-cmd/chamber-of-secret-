import type { Metadata, Viewport } from "next";
import { InstallAppButton } from "@/components/install-app-button";
import "./styles.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chamber of Secrets",
  description: "Every soul has a secret. Every secret has a price.",
  applicationName: "Chamber of Secrets",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Chamber",
  },
  icons: {
    icon: [
      { url: "/logo.png", type: "image/png" },
      { url: "/icons/app-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/app-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/app-180.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#FFF9EF",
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
