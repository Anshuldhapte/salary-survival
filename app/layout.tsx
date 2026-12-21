import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Space_Grotesk } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next"; // page views on Vercel (free); does nothing locally

// Microsoft Clarity session recordings for play-testing; only loads if the id is set.
const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_ID;

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Headlines and big numbers: Space Grotesk (OFL) gives the fintech-app look. Next.js
// downloads it at build time and serves it from our own site, so no request goes to Google.
const display = Space_Grotesk({ variable: "--font-display", subsets: ["latin"], weight: ["500", "700"] });

export const metadata: Metadata = {
  title: "Salary Survival",
  description: "Make your money mistakes here, where they cost points instead of rupees.",
};

// Phone-first. Pinch-zoom stays allowed (people with low vision need it); the swipe card
// itself blocks browser gestures with touch-none. viewportFit "cover" + the safe-area
// padding below keep buttons clear of notches and the home bar.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#140b33" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}>
      {/* The game is a phone-width column, centred on bigger screens, inset to the safe area. */}
      <body className="min-h-full flex flex-col items-center overflow-x-hidden">
        <main className="w-full max-w-[430px] min-h-dvh flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
          {children}
        </main>
        {CLARITY_ID && (
          <Script id="clarity" strategy="afterInteractive">
            {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",${JSON.stringify(CLARITY_ID)});`}
          </Script>
        )}
        <Analytics />
      </body>
    </html>
  );
}
