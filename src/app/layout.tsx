import type { Metadata } from "next";
import { Geist, Geist_Mono, Noto_Sans_Bengali } from "next/font/google";
import { ThemeProvider } from "@/components/cf/theme-provider";
import { AuthProvider } from "@/components/cf/auth-provider";
import { getAppUrl } from "@/lib/utils";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

const notoBengali = Noto_Sans_Bengali({
  subsets: ["bengali"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-bengali",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: {
    default: "TraceRail — EU Digital Product Passports for Bangladesh Exporters",
    template: "%s | TraceRail",
  },
  description:
    "WhatsApp-native EU 2027 Digital Product Passport (DPP) and sub-tier certificate control tower for Bangladesh RMG exporters and buying houses.",
  openGraph: {
    title: "TraceRail — EU Digital Product Passports for Bangladesh",
    description:
      "Collect GOTS, GRS, OEKO-TEX and utility data from Tier-2 suppliers over WhatsApp. Mint verified EU ESPR 2027 passports in minutes.",
    type: "website",
    siteName: "TraceRail",
  },
  robots: {
    index: true,
    follow: true,
  },
};

const themeInitScript = `
(function() {
  try {
    var pref = localStorage.getItem('tracerail-theme') || 'dark';
    var resolved = pref === 'system'
      ? (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')
      : pref;
    document.documentElement.setAttribute('data-theme', resolved === 'light' ? 'light' : 'dark');
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'dark');
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geist.variable} ${geistMono.variable} ${notoBengali.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-[var(--bg-100)] text-[var(--fg-100)] antialiased">
        <ThemeProvider>
          <AuthProvider>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
