import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { content } from "@/lib/content";

// Variable fonts (latin subset, wght 100–900): every weight the site asks for is a real cut,
// so bold and semibold render as designed instead of falling back to the regular face.
const inter = localFont({
  src: "../public/fonts/inter-latin-var.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-inter-display",
  display: "swap",
});

const caveat = localFont({
  src: "../public/fonts/caveat-latin-var.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-caveat",
  display: "swap",
});

const geistMono = localFont({
  src: "../public/fonts/geist-mono-latin-var.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-geist-mono",
  display: "swap",
});

const zalando = localFont({
  src: [
    { path: "../public/fonts/zalando-sans-expanded-800-latin.woff2", weight: "800", style: "normal" },
    { path: "../public/fonts/zalando-sans-expanded-latin.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-zalando",
  display: "swap",
});

const { profile } = content;
const siteTitle = `${profile.name} — ${profile.role}`;

export const metadata: Metadata = {
  title: siteTitle,
  description: profile.metaDescription,
  keywords: [
    "AI Engineer",
    "Computer Vision",
    "LLM",
    "Machine Learning",
    "Portfolio",
  ],
  authors: [{ name: profile.name }],
  icons: {
    icon: "/avatar.ico",
    shortcut: "/avatar.ico",
    apple: "/avatar.png",
  },
  openGraph: {
    title: siteTitle,
    description: profile.tagline,
    type: "website",
    locale: "en_US",
  },
};

// Home page only: the root layout also renders 404.html, which has no Loader to remove the cover.
// The 5s timeout releases the cover and scroll lock even if the Loader component never runs.
const LOADER_SCRIPT = `(function(){try{var k="portfolio-loader-shown";if(!/^\\/(index\\.html)?$/.test(location.pathname)||sessionStorage.getItem(k)||matchMedia("(prefers-reduced-motion: reduce)").matches)return;sessionStorage.setItem(k,"true");var d=document.documentElement;d.dataset.loader="show";setTimeout(function(){delete d.dataset.loader},5000)}catch(e){}})()`;

// Motion pre-renders entrance states as inline styles. Without JavaScript they would never animate in.
const NO_JS_STYLE = `[style*="opacity:0"]{opacity:1!important;transform:none!important;filter:none!important}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${caveat.variable} ${geistMono.variable} ${zalando.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: LOADER_SCRIPT }} />
        <noscript>
          <style dangerouslySetInnerHTML={{ __html: NO_JS_STYLE }} />
        </noscript>
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
