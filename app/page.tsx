import type { Metadata } from "next";
import { Contact } from "@/components/home/contact";
import { Features } from "@/components/home/features";
import { Hero } from "@/components/home/hero";
import { Inside } from "@/components/home/inside";
import { SiteFooter } from "@/components/home/site-footer";
import { SiteHeader } from "@/components/home/site-header";
import { home } from "@/content/home";

export const metadata: Metadata = {
  title: { absolute: home.meta.title },
  description: home.meta.description,
};

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        <Features />
        <Inside />
        <Contact />
      </main>
      <SiteFooter />
    </>
  );
}
