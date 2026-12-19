import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BlindListeningTest } from "@/components/studio/BlindListeningTest";

export const Route = createFileRoute("/listening-test")({
  head: () => ({
    meta: [
      { title: "Blind A/B Listening Test — vocal oli AI" },
      {
        name: "description",
        content: "Compare two speech recordings in a randomized, local blind listening test.",
      },
    ],
  }),
  component: ListeningTestPage,
});

function ListeningTestPage() {
  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6">
          <Button asChild variant="ghost" className="rounded-full px-3">
            <Link to="/">
              <ArrowLeft className="mr-2 size-4" /> Back to Vocal Oli AI
            </Link>
          </Button>
        </div>
        <BlindListeningTest />
      </div>
    </main>
  );
}
