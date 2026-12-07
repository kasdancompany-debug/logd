import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/email";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/app", "/k/", "/s/", "/i/", "/admin", "/api", "/reset", "/forgot"] },
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
