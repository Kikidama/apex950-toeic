import type { Metadata } from "next";
import { AppShell } from "@/components/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Apex TOEIC — Prépa TOEIC Gratuite (Objectif personnalisable)",
  description:
    "Plateforme gratuite d'entraînement au TOEIC Listening & Reading (1 217 questions vérifiées, 3 tests blancs complets, 641 audios multi-accents, SRS SM-2) avec objectif cible personnalisable et progression locale par navigateur.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{if(localStorage.getItem('apex950-theme')==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();`,
          }}
        />
      </head>
      <body className="antialiased min-h-screen selection:bg-blue-500/20 selection:text-blue-700 dark:selection:text-blue-200">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
