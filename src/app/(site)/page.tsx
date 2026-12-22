import "katex/dist/katex.min.css";
import "@/components/home/home.css";
import { Home } from "@/components/home/home";
import { printed } from "@/components/home/print";
import { documentCss, documentDarkCss, slideCss } from "@/lib/markdown/styles";
import { siteConfig } from "@/lib/site";
import { slanted } from "../slanted";

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: siteConfig.name,
  applicationCategory: "ProductivityApplication",
  operatingSystem: "Any (web browser)",
  description: siteConfig.description,
  url: siteConfig.url,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
};

export default async function HomePage() {
  return (
    <div className={slanted.variable}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      {/* The same stylesheet that is written into exported files. */}
      <style dangerouslySetInnerHTML={{ __html: documentCss + documentDarkCss + slideCss }} />
      <Home printed={await printed()} />
    </div>
  );
}
