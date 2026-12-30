import type { MetadataRoute } from "next";
import { moreProjects } from "@/data/more";
import { projects } from "@/data/projects";

const site = "https://www.chenul-thenuwara.tech";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: site }, ...[...projects, ...moreProjects].map(({ slug }) => ({ url: `${site}/projects/${slug}` }))];
}
