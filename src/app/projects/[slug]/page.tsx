import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Gallery from "@/components/rooms/Gallery";
import RoomSection from "@/components/rooms/RoomSection";
import Slab, { shapeOf } from "@/components/rooms/Slab";
import Viewer from "@/components/ui/Viewer";
import { findProject, projects } from "@/data/projects";

export const dynamicParams = false;

export function generateStaticParams() {
  return projects.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/projects/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const project = findProject(slug);
  if (!project) return {};
  const { name, letter, kind, summary, card } = project;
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
      images: [
        { url: card.src, width: card.width, height: card.height, alt: `${name}, and the letter ${letter} built as a room` },
      ],
    },
  };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[slug]">) {
  const { slug } = await params;
  const project = findProject(slug);
  if (!project) notFound();
  const { letter, kind, summary, lead, story, facts, links, credits } = project;
  const next = projects[(projects.indexOf(project) + 1) % projects.length];
  /** A phone as the first picture stands next to the first part of the text. */
  const upright = shapeOf(lead) === "tall";

  return (
    <main id="main" tabIndex={-1}>
      <RoomSection project={project} place="start">
        <div className="project-intro">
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
          <dl>
            {facts.map(({ label, value }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </RoomSection>
      <article className="on-ground" data-shot="ground" data-room={letter}>
        <Slab
          picture={lead}
          opens={letter}
          larger
          height={34}
          sizes={upright ? "(max-width: 440px) 72vw, 320px" : "(max-width: 1470px) 92vw, (max-width: 2000px) 1344px, 1880px"}
        />
        {story.map(({ title, text, pictures }, i) => (
          <section key={title} className="story" data-text>
            <h2>{title}</h2>
            <div>
              {text.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            {pictures && <Gallery pictures={pictures} width={upright && i === 0 ? 928 : undefined} />}
          </section>
        ))}
        {credits && (
          <p className="credits" data-text>
            {credits}
          </p>
        )}
      </article>
      <RoomSection project={next} place="next">
        <p className="room-line">
          <Link href={`/projects/${next.slug}`} prefetch={false}>
            Next: {next.name}
          </Link>
        </p>
        <p className="room-hint">
          <Link href="/">Back to the whole name</Link>
        </p>
      </RoomSection>
      <Viewer room={letter} />
    </main>
  );
}
