import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/utils";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getAppUrl();
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pricing", "/platform", "/status", "/passport/", "/legal/"],
        disallow: ["/dashboard/", "/api/", "/upload/"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
