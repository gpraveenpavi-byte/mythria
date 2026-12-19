import type { Metadata } from "next";
import "./globals.css";
import { StoreProvider } from "@/components/providers/StoreProvider";

export const metadata: Metadata = {
  title: {
    default: "MYTHRIA | Modern Indian Clothing & Everyday Style",
    template: "%s | MYTHRIA",
  },
  description:
    "Discover MYTHRIA — comfortable linen shirts, kurtas, festive ethnic wear, and stylish everyday clothing for men and women.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-mythria-ivory text-mythria-obsidian">
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
