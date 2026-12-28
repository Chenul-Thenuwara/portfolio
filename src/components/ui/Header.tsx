"use client";

import Link from "next/link";
import { projects } from "@/data/projects";
import { ROOMS } from "@/components/rooms/letters";
import { getRoomState, usePlace } from "@/components/rooms/state";
import LightSwitch from "./LightSwitch";

const start = getRoomState();
const letters = projects.map(({ slug, name, letter }) => {
  const outline = ROOMS[letter].outline(start);
  const xs = outline.map(([x]) => x);
  const left = Math.min(...xs);
  return {
    slug,
    name,
    letter,
    width: Math.max(...xs) - left,
    path: `M${outline.map(([x, y]) => `${(x - left).toFixed(2)} ${(y + 5).toFixed(2)}`).join("L")}Z`,
  };
});

/** The small name in the corner is the menu: one letter for each project. */
export default function Header() {
  const place = usePlace();
  return (
    <header className="site-header">
      <nav aria-label="Projects" className="letter-menu" data-inside={place ?? undefined}>
        {letters.map(({ slug, name, letter, width, path }) => (
          <Link key={slug} href={`/#${slug}`} aria-label={name} aria-current={place === letter ? "true" : undefined}>
            <svg viewBox={`0 0 ${width.toFixed(2)} 10`} aria-hidden="true">
              <path d={path} />
            </svg>
            <span className="letter-name" aria-hidden="true">
              {name}
            </span>
          </Link>
        ))}
      </nav>
      <nav aria-label="Pages" className="site-links">
        <Link href="/#work">Work</Link>
        <Link href="/#study">Study</Link>
        <a className="wide-only" href="https://github.com/Chenul-Thenuwara">
          GitHub
        </a>
        <a className="wide-only" href="https://www.linkedin.com/in/chenul-thenuwara">
          LinkedIn
        </a>
      </nav>
      <LightSwitch />
    </header>
  );
}
