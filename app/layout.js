import { Inter_Tight, Geist_Mono } from "next/font/google";
import "./globals.css";
import BackgroundWrapper from "@/components/BackgroundWrapper";
import AuthProvider from "@/components/AuthProvider";
import AppToaster from "@/components/AppToaster";

const interTight = Inter_Tight({
  variable: "--font-inter-tight",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata = {
  title: "OneFlow - Plan to Bill in One Place",
  description: "Modular Project Management ERP. Manage projects from planning to execution to billing—track tasks, hours, and financials with real-time profitability insights.",
  icons: {
    icon: '/oneflow-mark.svg',
  },
};

export default function RootLayout({ children }) {
  // The pre-hydration script sets the theme class before paint.
  // Light is the default unless the visitor picked dark before.
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function(){
                try {
                  var s = localStorage.getItem('theme');
                  document.documentElement.classList.toggle('dark', s === 'dark');
                } catch(e) {}
              })();
            `
          }}
        />
      </head>
      <body
        className={`${interTight.variable} ${geistMono.variable} antialiased`}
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
