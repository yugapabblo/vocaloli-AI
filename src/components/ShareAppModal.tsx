import { useState } from "react";
import { Check, Copy, QrCode, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";

const APP_URL = "https://vercel.app";

export function ShareAppButton() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const qrImageUrl =
    "https://qrserver.com" +
    encodeURIComponent(APP_URL);

  const handleShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "vocal oli AI",
          text: "Clone your voice in English & Tamil in 15 seconds with vocal oli AI!",
          url: APP_URL,
        });
        return;
      } catch {
        // User cancelled native share; fall back to QR modal
      }
    }
    setOpen(true);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(APP_URL);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Show QR Code"
          onClick={() => setOpen(true)}
          className="rounded-full"
        >
          <QrCode className="size-4" />
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={handleShare}
          className="rounded-full"
        >
          <Share2 className="mr-1.5 size-4" />
          Share App
        </Button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close"
              onClick={() => setOpen(false)}
              className="absolute right-4 top-4 rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" />
            </button>

            <h3 className="font-display text-xl font-bold">
              Share vocal oli <span className="text-gradient">AI</span>
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Scan with any phone camera to open &amp; install the app
            </p>

            <div className="mx-auto my-5 w-fit rounded-2xl bg-white p-3 shadow-md">
              <img
                src={qrImageUrl}
                alt="QR code for vocal oli AI"
                width={200}
                height={200}
                className="rounded-lg"
              />
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-border bg-background/70 p-2 pl-3 text-left">
              <span className="flex-1 truncate text-xs text-muted-foreground">
                {APP_URL}
              </span>
              <Button
                type="button"
                size="sm"
                variant="glow"
                onClick={handleCopy}
                className="rounded-lg"
              >
                {copied ? <Check className="mr-1 size-3.5" /> : <Copy className="mr-1 size-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
