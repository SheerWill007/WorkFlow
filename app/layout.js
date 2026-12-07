import { Inter, Space_Grotesk, Fraunces, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import BackgroundWrapper from "@/components/BackgroundWrapper";
import AuthProvider from "@/components/AuthProvider";
import AppToaster from "@/components/AppToaster";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["normal", "italic"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata = {
  title: "OneFlow - Plan to Bill in One Place",
  description: "Modular Project Management ERP. Manage projects from planning to execution to billing—track tasks, hours, and financials with real-time profitability insights.",
  icons: {
    icon: '/one-flow-inverted.svg',
  },
};

export default function RootLayout({ children }) {
  // The pre-hydration script sets the theme class before paint.
  // Dark is the default unless the visitor picked light before.
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function(){
                try {
                  var s = localStorage.getItem('theme');
                  document.documentElement.classList.toggle('dark', s !== 'light');
                } catch(e) {}
              })();
            `
          }}
        />
      </head>
      <body
        className={`${inter.variable} ${spaceGrotesk.variable} ${fraunces.variable} ${jetbrainsMono.variable} antialiased`}
      >
        <AuthProvider>
          <BackgroundWrapper>
            {children}
          </BackgroundWrapper>
          <AppToaster />
        </AuthProvider>
      </body>
    </html>
  );
}
