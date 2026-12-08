import type { Metadata } from "next";
import { belanosima, inter } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Relay — Cobra el anticipo de tus citas desde WhatsApp",
    template: "%s · Relay",
  },
  description:
    "Tu cliente paga desde su app bancaria. Sin capturas ni transferencias falsas.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${belanosima.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-crema text-noche">
        {children}
      </body>
    </html>
  );
}
