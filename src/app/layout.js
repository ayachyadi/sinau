import "@fontsource-variable/space-grotesk";
import "./globals.css";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";

export const metadata = {
  title: "Sinau — Aplikasi Latihan Soal Anak",
  description: "Aplikasi latihan soal untuk anak, mendukung Pilihan Ganda, Benar/Salah, dan Isian.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Sinau",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#F75B2B",
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="mx-auto min-h-dvh max-w-md font-sans">
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
