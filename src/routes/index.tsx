import { createFileRoute } from "@tanstack/react-router";
import { AudioLines, Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Studio } from "@/components/studio/Studio";
import { ShareAppButton } from "@/components/ShareAppModal";
import { VoiceOrbsShowcase } from "@/components/VoiceOrbsShowcase";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "vocal oli AI — Clone your voice in English & Tamil" },
      { name: "description", content: "Read a 15-second phrase, clone your voice, and hear any English or Tamil text spoken just like you." },
      { property: "og:title", content: "vocal oli AI — Clone your voice in English & Tamil" },
      { property: "og:description", content: "Read a 15-second phrase, clone your voice, and hear any English or Tamil text spoken just like you." },
      { property: "og:image", content: "https://vercel.app" },
      { property: "og:url", content: "https://vercel.app" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: "https://vercel.app" },
    ],
  }),
  component: Index,
});

function Index() {
  const scrollToStudio = () => document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-glow-field" />

      <header className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6">
        <div className="flex min-w-0 items-center gap-2 font-display text-lg font-semibold">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-brand">
            <AudioLines className="size-4 text-primary-foreground" />
          </span>
          <span>vocal oli <span className="text-gradient">AI</span></span>
        </div>

        <div className="flex items-center gap-2">
          <ShareAppButton />
          <Button variant="outline" className="rounded-full" onClick={scrollToStudio}>
            Voice Studio
          </Button>
        </div>
      </header>

      <section className="relative mx-auto max-w-6xl px-6 pb-24 pt-10 sm:pt-16">
        <div className="grid items-end gap-8 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <p className="mb-4 inline-block rounded-full border border-border bg-card/60 px-4 py-1 text-xs tracking-widest text-muted-foreground">
              ENGLISH · <span className="font-tamil">தமிழ்</span>
            </p>
            <h1 className="font-display text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
              Your voice, <span className="text-gradient">in every word.</span>
            </h1>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Button variant="glow" size="lg" className="h-12 rounded-full px-8 text-base" onClick={scrollToStudio}>
                <Mic className="mr-1.5 size-4" /> Start Cloning
              </Button>
              <Button variant="outline" size="lg" className="h-12 rounded-full px-6" onClick={scrollToStudio}>
                Open Studio
              </Button>
            </div>
          </div>

          <p className="text-base leading-relaxed text-muted-foreground lg:pb-2">
            vocal oli AI — <span className="font-tamil text-foreground">ஒலி</span>, “sound” — clones your unique tone from a 15-second sample, then speaks any English or Tamil script just like you.
          </p>
        </div>

        <VoiceOrbsShowcase onStartCloning={scrollToStudio} />
      </section>

      <section id="studio" className="relative scroll-mt-6 px-6 pb-32">
        <div className="mb-10 text-center">
          <h2 className="font-display text-4xl font-bold">
            Voice <span className="text-gradient">Studio</span>
          </h2>
          <p className="mt-2 text-muted-foreground">Three steps to your digital voice.</p>
        </div>
        <Studio />
      </section>

      <footer className="relative border-t border-border py-8 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} vocal oli AI · English &amp; Tamil Voice Cloning Studio. Build by YUGABHARATHI.VS
      </footer>
    </div>
  );
}
