import { createFileRoute } from "@tanstack/react-router";
import { ArrowDownRight, Mic, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Studio } from "@/components/studio/Studio";
import { ShareAppButton } from "@/components/ShareAppModal";
import { VoiceOrbsShowcase } from "@/components/VoiceOrbsShowcase";
import { BrandLogo } from "@/components/BrandLogo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "vocal oli AI — Clone your voice in English & Tamil" },
      {
        name: "description",
        content:
          "Read a 15-second phrase, clone your voice, and hear any English or Tamil text spoken just like you.",
      },
      {
        property: "og:title",
        content: "vocal oli AI — Clone your voice in English & Tamil",
      },
      {
        property: "og:description",
        content:
          "Read a 15-second phrase, clone your voice, and hear any English or Tamil text spoken just like you.",
      },
      {
        property: "og:image",
        content: "https://vercel.app",
      },
      { property: "og:url", content: "https://vercel.app" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:image",
        content: "https://vercel.app",
      },
    ],
  }),
  component: Index,
});

function Index() {
  const scrollToStudio = () =>
    document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" });

  const scrollToShowcase = () =>
    document.getElementById("showcase")?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="relative min-h-screen overflow-x-clip bg-transparent text-foreground">
      {/* Ambient Radial Spotlight & Subtle Engineering Grid */}
      <div className="pointer-events-none absolute inset-0 bg-glow-field opacity-90" />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[680px] opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse 75% 65% at 50% 20%, black 30%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 75% 65% at 50% 20%, black 30%, transparent 100%)",
        }}
      />

      {/* Sticky Frosted-Glass Navigation */}
      <header className="sticky top-0 z-40 border-b border-border/40 bg-background/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <a
            href="#"
            className="flex min-w-0 items-center gap-2.5 font-display text-lg font-bold tracking-tight"
          >
            <BrandLogo className="size-10 shrink-0 transition-transform duration-300 hover:scale-105" />
            <span>
              vocal oli <span className="text-gradient">AI</span>
            </span>
          </a>

          <div className="flex items-center gap-2.5">
            <a
              href="/listening-test"
              className="hidden rounded-full px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-accent hover:text-foreground sm:inline-flex"
            >
              Blind A/B Test
            </a>
            <ShareAppButton />
            <Button
              variant="glow"
              size="sm"
              className="rounded-full px-5 font-medium"
              onClick={scrollToStudio}
            >
              Voice Studio
            </Button>
          </div>
        </div>
      </header>

      {/* Flagship Centered Hero + Interactive Showcase */}
      <section className="relative mx-auto max-w-6xl px-6 pb-24 pt-14 text-center sm:pt-20">
        <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-medium tracking-wide text-primary backdrop-blur-sm">
          <Sparkles className="size-3.5" />
          <span>NEURAL VOICE CLONING · ENGLISH &amp;</span>
          <span className="font-tamil text-sm font-semibold">தமிழ்</span>
        </div>

        <h1 className="mx-auto mt-6 max-w-4xl font-display text-5xl font-bold leading-[1.04] tracking-tight sm:text-7xl">
          Your voice, <span className="text-gradient">in every word.</span>
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          <strong className="font-semibold text-foreground">vocal oli AI</strong> —{" "}
          <span className="font-tamil text-foreground">ஒலி</span>, “sound” — captures your
          exact vocal tone from a 15-second sample, then speaks any English or Tamil script
          naturally.
        </p>

        <div className="mt-9 flex flex-wrap items-center justify-center gap-3.5">
          <Button
            variant="glow"
            size="lg"
            className="h-12 rounded-full px-8 text-base font-semibold shadow-glow"
            onClick={scrollToStudio}
          >
            <Mic className="mr-2 size-4" /> Start Cloning Free
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="h-12 rounded-full border-border/80 bg-card/50 px-7 text-base backdrop-blur-sm hover:bg-card"
            onClick={scrollToShowcase}
          >
            Hear AI Voices <ArrowDownRight className="ml-1.5 size-4 text-muted-foreground" />
          </Button>
        </div>

        <div id="showcase" className="scroll-mt-24">
          <VoiceOrbsShowcase onStartCloning={scrollToStudio} />
        </div>
      </section>

      {/* Main Voice Studio */}
      <section id="studio" className="relative scroll-mt-24 px-6 pb-32">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Creator Workspace
          </p>
          <h2 className="mt-2 font-display text-4xl font-bold tracking-tight sm:text-5xl">
            Voice <span className="text-gradient">Studio</span>
          </h2>
          <p className="mt-3 text-sm text-muted-foreground sm:text-base">
            Create an account, record your 15-second calibration phrase, and save your voices
            permanently.
          </p>
        </div>
        <Studio />
      </section>

      <footer className="relative border-t border-border/60 bg-card/30 py-8 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} vocal oli AI · English &amp; Tamil Voice Cloning Studio.
        Built by YUGABHARATHI.VS
      </footer>
    </div>
  );
}
