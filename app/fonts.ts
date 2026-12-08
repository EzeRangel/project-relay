import { Belanosima, Inter } from "next/font/google";

/**
 * Belanosima: logo, titulares, títulos de tarjeta y montos.
 * Inter: todo el texto de interfaz.
 * Las variables las consume `relay-tokens.css` (--font-display / --font-sans).
 */
export const belanosima = Belanosima({
  variable: "--font-belanosima",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});
