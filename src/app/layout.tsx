import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "API Harbor — API Workbench",
  description: "An API workbench for organizing collections, validating contracts, testing environments, and reviewing request history.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        {children}
      </body>
    </html>
  );
}
