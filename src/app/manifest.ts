import { appManifest } from "@/kit/manifest";
import { siteConfig } from "@/lib/site";

export const dynamic = "force-static";

export default function manifest() {
  return appManifest("markdownpad", { description: siteConfig.description, themeColor: "#e6f3f8", backgroundColor: "#e6f3f8" });
}
