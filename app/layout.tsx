import type { Metadata } from "next";
import "./styles.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chamber of Secrets",
  description: "Every soul has a secret. Every secret has a price.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
