import type { MetadataRoute } from "next";
import { getAppUrl } from "@/lib/utils";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = getAppUrl();
  const lastModified = new Date();

  const routes: {
    path: string;
    changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
    priority: number;
  }[] = [
    { path: "/", changeFrequency: "weekly", priority: 1.0 },
    { path: "/pricing", changeFrequency: "weekly", priority: 0.9 },
    { path: "/platform", changeFrequency: "weekly", priority: 0.9 },
    { path: "/status", changeFrequency: "daily", priority: 0.6 },
    { path: "/legal/privacy", changeFrequency: "monthly", priority: 0.4 },
    { path: "/legal/terms", changeFrequency: "monthly", priority: 0.4 },
    { path: "/legal/security", changeFrequency: "monthly", priority: 0.5 },
    { path: "/passport/TR-2027-DNM-884", changeFrequency: "weekly", priority: 0.8 },
    { path: "/passport/TR-2027-TEE-410", changeFrequency: "weekly", priority: 0.8 },
  ];

  return routes.map((route) => ({
    url: `${baseUrl}${route.path}`,
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
