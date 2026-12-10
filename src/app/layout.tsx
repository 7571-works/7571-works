import type { Metadata } from "next";
import "@solana/wallet-adapter-react-ui/styles.css";
import "./globals.css";
import "./discovery.css";
import "./refinement.css";
import "@fontsource/space-mono/400.css";
import "@fontsource/space-mono/700.css";
import "./terminal.css";
import { Providers } from "@/components/providers";
import { Shell } from "@/components/shell";
export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
        : "http://localhost:3000"),
  ),
  applicationName: "7579 Works",
  title: { default: "7579 Works | ERC-7579 & Biconomy", template: "%s | 7579 Works" },
  description:
    "7579 Works is an execution workspace inspired by ERC-7579 modular accounts and Biconomy Nexus. Discover markets, compose allocations and approve each onchain action.",
  openGraph: {
    title: "7579 Works | ERC-7579 & Biconomy",
    siteName: "7579 Works",
    locale: "en_US",
    description:
      "Modular thinking. Deliberate execution. Explore ERC-7579, Biconomy Nexus and wallet-controlled market workflows.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "7579 Works | ERC-7579 & Biconomy",
    description:
      "Modular thinking. Deliberate execution. Explore ERC-7579, Biconomy Nexus and wallet-controlled market workflows.",
  },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}

