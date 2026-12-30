import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import Journal from "@/components/Journal";
import BlockWord from "@/components/rooms/BlockWord";
import RoomSection from "@/components/rooms/RoomSection";
import Slab, { shapeOf } from "@/components/rooms/Slab";
import FestivalHint from "@/components/ui/FestivalHint";
import { courses, degree, jobs, otherProjects, volunteering } from "@/data/life";
import { moreProjects } from "@/data/more";
import { projects } from "@/data/projects";
import type { Project } from "@/types/project";
import rooms from "./opengraph-image.jpg";
import portrait from "../../public/images/chenul.webp";
import foss from "../../public/images/foss-2025.webp";

export default function Home() {
  return (
    <main id="main" tabIndex={-1}>
      <Hero />
      {projects.map((project) => (
        <div key={project.slug} className="project">
          <RoomSection project={project} id={project.slug} />
          <Showing project={project} />
        </div>
      ))}
      <WholeName />
      <div data-shot="ground">
        <div data-text>
          <Others />
          <About />
          <Work />
          <Study />
          <Volunteering />
          <Journal />
        </div>
      </div>
    </main>
  );
}

function Hero() {
  return (
    <section className="hero" data-shot="name">
      <div className="hero-text" data-text>
        <h1>Chenul Thenuwara</h1>
        <p>
          I&rsquo;m a software engineer in Sri Lanka. I work at Anunine Holdings, where I built the system we use to ask
          for IT help and keep track of equipment. I finished my software engineering degree in December 2026 with First
          Class Honours.
        </p>
        <p className="hero-hint">
          Each letter is something I made. <FestivalHint />
        </p>
      </div>
      <div className="name-frame" data-frame>
        <Image className="name-still" src={rooms} alt="The name Chenul built as six rooms, seen from above" />
      </div>
      <nav className="letter-links" aria-label="Projects in the name">
        {projects.map(({ slug, name, letter }) => (
          <a key={slug} href={`#${slug}`} data-spot={`letter-${letter}`} className="spot spot-letter" aria-label={name}>
            <span>{name}</span>
          </a>
        ))}
      </nav>
    </section>
  );
}

function Showing({ project }: { project: Project }) {
  const { slug, name, kind, letter, lead, summary } = project;
  return (
    <section
      className="showing"
      data-shot="floor"
      data-room={letter}
      aria-label={`${name}, pictures and text`}
      style={{ "--lead": lead.src.width / lead.src.height } as CSSProperties}
    >
      <Slab
        picture={{ src: lead.src, alt: lead.alt }}
        opens={letter}
        to={`/projects/${slug}`}
        height={34}
        sizes={shapeOf(lead) === "tall" ? "(max-width: 440px) 72vw, 320px" : "(max-width: 760px) 92vw, (max-width: 2000px) 1100px, 1530px"}
      />
      <div className="showing-text" data-text>
        <h3>{kind}</h3>
        <p>{summary}</p>
        <Link href={`/projects/${slug}`} prefetch={false}>
          More about {name}
        </Link>
      </div>
    </section>
  );
}

function WholeName() {
  return (
    <section className="hero evening" data-shot="name" data-evening>
      <div className="hero-text" data-text>
        <h2>That&rsquo;s the whole name.</h2>
        <ul className="index">
          {projects.map(({ slug, name, kind }) => (
            <li key={slug}>
              <Link href={`/projects/${slug}`} prefetch={false}>
                <b>{name}</b> {kind}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <div className="name-frame" data-frame />
    </section>
  );
}

function Others() {
  return (
    <section className="block" id="more" data-text>
      <BlockWord>More</BlockWord>
      {moreProjects.map(({ slug, name, kind, summary, lead }) => (
        <article key={slug} className="more-project">
          <Slab
            picture={{ src: lead.src, alt: lead.alt }}
            to={`/projects/${slug}`}
            height={34}
            sizes="(max-width: 760px) 92vw, (max-width: 2000px) 760px, 1080px"
          />
          <div>
            <h3>{kind}</h3>
            <p>{summary}</p>
            <p className="more-link">
              <Link href={`/projects/${slug}`} prefetch={false}>
                More about the {name.toLowerCase()}
              </Link>
            </p>
          </div>
        </article>
      ))}
      <div className="two-up">
        {otherProjects.map(({ name, text, built }) => (
          <article key={name}>
            <h3>{name}</h3>
            <p>{text}</p>
            <p className="small">{built}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function About() {
  return (
    <section className="block about" id="about">
      <Slab
        picture={{ src: portrait, alt: "Chenul in a black suit and sunglasses on a balcony at university" }}
        height={40}
        sizes="(max-width: 760px) 80vw, (max-width: 2000px) 420px, 520px"
      />
      <div>
        <BlockWord>Hello</BlockWord>
        <p>
          I studied networks before software: a diploma in network engineering, then the Cisco courses, then the
          degree.
        </p>
        <p>
          I built four of the six letters on my own: Cineora, the IT portal, Nightstand and Capelore. Prism and
          Easy Idama began in groups of six, and I went back to both of them in December 2026.
        </p>
      </div>
    </section>
  );
}

function Work() {
  return (
    <section className="block" id="work">
      <BlockWord>Work</BlockWord>
      <ol className="entries">
        {jobs.map(({ role, place, when, text }) => (
          <li key={role}>
            <p className="when">{when}</p>
            <div>
              <h3>{role}</h3>
              <p className="place">{place}</p>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Study() {
  return (
    <section className="block" id="study">
      <BlockWord>Study</BlockWord>
      <ol className="entries">
        <li>
          <p className="when">{degree.when}</p>
          <div>
            <h3>{degree.title}</h3>
            <p className="place">{degree.place}</p>
            <table className="marks">
              <tbody>
                {degree.marks.map(({ subject, mark }) => (
                  <tr key={subject}>
                    <th scope="row">{subject}</th>
                    <td>{mark}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </li>
        {courses.map(({ title, place, when }) => (
          <li key={title}>
            <p className="when">{when}</p>
            <div>
              <h3>{title}</h3>
              <p className="place">{place}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Volunteering() {
  return (
    <section className="block" id="volunteering">
      <BlockWord>Volunteering</BlockWord>
      <div className="volunteering">
        <Slab
          picture={{
            src: foss,
            alt: "Members of the FOSS Community in suits on the steps of the university",
            caption: "The FOSS Community in March 2025. Photo by Oshan.",
          }}
          height={34}
          sizes="(max-width: 760px) 92vw, (max-width: 2000px) 760px, 1080px"
        />
        <div>
          <p>
            For two and a half years I helped run the Free and Open Source Software Community at NSBM: events, hackathons,
            and sessions about Linux and open source.
          </p>
          <ul>
            {volunteering.map(({ role, when }) => (
              <li key={role}>
                <b>{role}</b> {when}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
