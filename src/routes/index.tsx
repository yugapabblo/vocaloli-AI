import { createFileRoute } from "@tanstack/react-router";
import { AudioLines, Mic, Sparkles, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Studio } from "@/components/studio/Studio";
import { ShareAppButton } from "@/components/ShareAppModal";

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

const STEPS = [
  {
    icon: Mic,
    title: "Read a guided phrase",
    body: "Speak a short script for 15 seconds, or upload a clip.",
  },
  {
    icon: Sparkles,
    title: "Clone your voice",
    body: "vocal oli AI learns your tone, pitch and rhythm.",
  },
  {
    icon: Type,
    title: "Type anything",
    body: "Write in Tamil or English and hear it in your voice.",
  },
];

function Index() {
  const scrollToStudio = () =>
    document.getElementById("studio")?.scrollIntoView({ behavior: "smooth" });
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-glow-field" />
      <header className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6">
        <div className="flex min-w-0 items-center gap-2 font-display text-lg font-semibold">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-gradient-brand">
            <AudioLines className="size-4 text-primary-foreground" />
          </span>
          <span>
            vocal oli <span className="text-gradient">AI</span>
          </span>
        </div>
        <Button variant="outline" className="rounded-full" onClick={scrollToStudio}>
          Voice Studio
        </Button>
      </header>

      <section className="relative mx-auto max-w-6xl px-6 pb-24 pt-16 text-center sm:pt-24">
        <p className="mb-6 inline-block rounded-full border border-border bg-card/60 px-4 py-1 text-xs tracking-widest text-muted-foreground">
          ENGLISH · <span className="font-tamil">தமிழ்</span>
        </p>
        <h1 className="mx-auto max-w-4xl font-display text-5xl font-bold leading-[1.05] tracking-tight sm:text-7xl">
          Your voice, <span className="text-gradient">in every word.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
          vocal oli AI — <span className="font-tamil">ஒலி</span>, “sound” — clones how you sound in seconds, then speaks any English or Tamil text just like you.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <ShareAppButton />
          <Button variant="glow" size="lg" className="rounded-full px-8" onClick={scrollToStudio}>
            <Mic className="mr-1.5 size-4" /> Start Cloning
          </Button>
        </div>

        <ol className="mt-20 grid gap-4 text-left sm:grid-cols-3">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className="rounded-2xl border border-border bg-card/60 p-6 backdrop-blur-sm"
            >
              <div className="mb-4 flex items-center justify-between">
                <s.icon className="size-6 text-primary" />
                <span className="font-display text-4xl font-bold text-muted-foreground/30">
                  {i + 1}
                </span>
              </div>
              <h2 className="font-display text-lg font-semibold">{s.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="studio" className="relative scroll-mt-6 px-6 pb-32">
        <div className="mb-10 text-center">
          <h2 className="font-display text-4xl font-bold">
            Voice <span className="text-gradient">Studio</span>
          </h2>
          <p className="mt-2 text-muted-foreground">
            Three steps to your digital voice.
          </p>
        </div>
        <Studio />
      </section>
      <footer className="relative border-t border-border py-8 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} vocal oli AI · English &amp; Tamil Voice Cloning Studio. Build by YUGABHARATHI.VS
      </footer>
    </div>
  );
}
