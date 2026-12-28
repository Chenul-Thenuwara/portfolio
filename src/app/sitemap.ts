import type { MetadataRoute } from "next";
import { projects } from "@/data/projects";

const site = "https://www.chenul-thenuwara.tech";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: site }, ...projects.map(({ slug }) => ({ url: `${site}/projects/${slug}` }))];
}
