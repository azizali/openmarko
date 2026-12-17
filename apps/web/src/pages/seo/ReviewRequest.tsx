// "Ask for reviews": the link that opens Google's review form for the business, with a Copy button, and the same link as a
// QR code to print on a card or show at the counter, so a customer scans it and lands on the form. It needs only the
// business's Google place id, so it works before the Google Business Profile is linked.
import { Download } from "lucide-react";
import { Button, Card, CardHeader } from "../../components/ui";
import { useToast } from "../../components/Feedback";
import { Snippet } from "./actions";
import { download, qrCardPng, qrPath, qrSvg } from "./qr";
import { useSeo } from "./Seo";

/** The address that opens Google's review form for a place. */
export const reviewAddress = (placeId: string) => `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;

const fileName = (business: string) =>
  business
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "business";

export function ReviewRequest() {
  const { location } = useSeo();
  const toast = useToast();
  if (!location.googlePlaceId) return null;
  const address = reviewAddress(location.googlePlaceId);
  const { path, total } = qrPath(address);
  const name = fileName(location.name);
  const card = async () => {
    try {
      download(await qrCardPng(address, location.name), `${name}-review-card.png`);
    } catch {
      toast.error("Download the code as an SVG instead.", "Could not make the card");
    }
  };
  return (
    <Card>
      <CardHeader
        title="Ask for reviews"
        sub="Send the link to happy customers in a text or email, or print the code on a card or receipt. Both open Google's review form for the business."
      />
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        <div className="shrink-0">
          <svg
            role="img"
            aria-label={`QR code that opens the review form for ${location.name}`}
            viewBox={`0 0 ${total} ${total}`}
            shapeRendering="crispEdges"
            className="size-40 rounded-lg border border-line bg-white"
          >
            <rect width={total} height={total} fill="#fff" />
            <path d={path} fill="#000" />
          </svg>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button size="sm" icon={<Download size={13} />} onClick={() => void card()}>
              Card (PNG)
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<Download size={13} />}
              onClick={() => download(new Blob([qrSvg(address, 1024)], { type: "image/svg+xml" }), `${name}-review-qr.svg`)}
            >
              Code (SVG)
            </Button>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <Snippet label="Review link" text={address} />
          <p className="mt-3 max-w-[60ch] text-[12.5px] text-muted">
            The card has the business's name and the code, ready to print. Try the code with your own phone before you print a lot of them.
          </p>
        </div>
      </div>
    </Card>
  );
}
