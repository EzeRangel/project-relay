import type { Metadata } from "next";
import { Contact } from "@/components/home/contact";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { Inside } from "@/components/home/inside";
import { Problem } from "@/components/home/problem";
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
        <Problem />
        <HowItWorks />
        <Inside />
        <Contact />
      </main>
      <SiteFooter />
    </>
  );
}
