import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/email";
import { TEMPLATES } from "@/lib/templates";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = appUrl();
  return ["", "/signup", "/contact", "/privacy", "/terms", ...TEMPLATES.map((t) => `/for/${t.id}`)].map((path) => ({ url: `${base}${path}` }));
}
