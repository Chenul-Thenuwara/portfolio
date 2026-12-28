import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import RoomSection from "@/components/rooms/RoomSection";
import Slab from "@/components/rooms/Slab";
import Viewer from "@/components/ui/Viewer";
import { findProject, projects } from "@/data/projects";
import type { Picture } from "@/types/project";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = findProject(slug);
  if (!project) return {};
  const { name, kind, summary, lead } = project;
  const url = `/projects/${slug}`;
  const title = `${name}: ${kind}`;
  return {
    title,
    description: summary,
    alternates: { canonical: url },
    openGraph: {
      siteName: "Chenul Thenuwara",
      type: "article",
      url,
      title,
      description: summary,
      images: [{ url: lead.src.src, width: lead.src.width, height: lead.src.height, alt: lead.alt }],
    },
  };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const { slug } = await params;
  const project = findProject(slug);
  if (!project) notFound();
  const { letter, kind, summary, lead, story, facts, links, credits } = project;
  const next = projects[(projects.indexOf(project) + 1) % projects.length];

  return (
    <main id="main" tabIndex={-1}>
      <RoomSection project={project} as="h1" />
      <article className="on-ground" data-shot="ground" data-room={letter}>
        <div className="project-lead">
          <Slab picture={lead} opens={letter} larger height={34} sizes="(max-width: 760px) 92vw, 1100px" />
        </div>
        <div data-text>
          <div className="project-intro">
            <div>
              <h2>{kind}</h2>
              <p>{summary}</p>
              {links.length > 0 && (
                <p className="project-links">
                  {links.map(({ label, href }) => (
                    <a key={href} href={href}>
                      {label}
                    </a>
                  ))}
                </p>
              )}
            </div>
            <dl>
              {facts.map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
          {story.map(({ title, text, pictures }) => (
            <section key={title} className="story">
              <div className="story-text">
                <h2>{title}</h2>
                {text.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
              {pictures && <Gallery pictures={pictures} />}
            </section>
          ))}
          {credits && <p className="credits">{credits}</p>}
        </div>
      </article>
      <RoomSection project={next} quiet>
        <p className="room-line">
          <Link href={`/projects/${next.slug}`}>Next: {next.name}</Link>
        </p>
        <p className="room-hint">
          <Link href="/">Back to the whole name</Link>
        </p>
      </RoomSection>
      <Viewer room={letter} />
    </main>
  );
}

/** Pictures of one height next to each other, wrapped into rows. */
function Gallery({ pictures }: { pictures: Picture[] }) {
  return (
    <div className="gallery">
      {pictures.map((picture) => (
        <Slab key={picture.src.src} picture={picture} larger height={22} sizes="(max-width: 760px) 92vw, 620px" />
      ))}
    </div>
  );
}
