"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ComponentProps, type MouseEvent } from "react";
import { projects } from "@/data/projects";
import { ROOMS } from "@/components/rooms/letters";
import { getRoomState, usePlace } from "@/components/rooms/state";

const start = getRoomState();
const letters = projects.map(({ slug, name, kind, letter }) => {
  const outline = ROOMS[letter].outline(start, true);
  const xs = outline.map(([x]) => x);
  const left = Math.min(...xs);
  const shape = (
    <svg viewBox={`0 0 ${(Math.max(...xs) - left).toFixed(2)} 10`} aria-hidden="true">
      <path d={`M${outline.map(([x, y]) => `${(x - left).toFixed(2)} ${(y + 5).toFixed(2)}`).join("L")}Z`} />
    </svg>
  );
  return { slug, name, kind, letter, shape };
});

const sections = ["About", "Work", "Study", "Volunteering"];
const profiles = [
  { name: "GitHub", href: "https://github.com/Chenul-Thenuwara" },
  { name: "LinkedIn", href: "https://www.linkedin.com/in/chenul-thenuwara" },
];

/**
 * A link to a part of the home page. On the home page it is a plain link:
 * a Next.js link does nothing when its # is already in the address.
 */
function Jump({ to, ...rest }: { to: string } & Omit<ComponentProps<"a">, "href">) {
  return usePathname() === "/" ? <a href={`#${to}`} {...rest} /> : <Link href={`/#${to}`} {...rest} />;
}

function closeAfterLink({ target, currentTarget }: MouseEvent<HTMLElement>) {
  if ((target as Element).closest("a")) currentTarget.hidePopover();
}

/**
 * Loads the project pages one by one while the page stands still, or when somebody points at a link.
 * Links would do that by themselves, but in the middle of a scroll.
 */
function useProjectsAhead() {
  const router = useRouter();
  useEffect(() => {
    const pages = projects.map(({ slug }) => `/projects/${slug}`);
    let before = window.scrollY;
    const timer = window.setInterval(() => {
      const still = window.scrollY === before;
      before = window.scrollY;
      if (!still) return;
      const page = pages.shift();
      if (page) router.prefetch(page);
      else window.clearInterval(timer);
    }, 400);
    const point = ({ target }: Event) => {
      const page = target instanceof Element ? target.closest("a")?.pathname : undefined;
      if (page?.startsWith("/projects/")) router.prefetch(page);
    };
    window.addEventListener("pointerover", point, { passive: true });
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerover", point);
    };
  }, [router]);
}

/** The small name in the corner is a menu: one letter for each project. Phones also get a list with words. */
export default function Header() {
  const place = usePlace();
  useProjectsAhead();
  return (
    <header className="site-header">
      <nav aria-label="Projects" className="letter-menu">
        {letters.map(({ slug, name, letter, shape }) => (
          <Jump key={slug} to={slug} data-room={letter} aria-label={name} aria-current={place === letter ? "true" : undefined}>
            {shape}
            <span className="letter-name" aria-hidden="true">
              {name}
            </span>
          </Jump>
        ))}
      </nav>
      <nav aria-label="Pages" className="site-links">
        {sections.slice(0, 3).map((name) => (
          <Jump key={name} to={name.toLowerCase()}>
            {name}
          </Jump>
        ))}
        {profiles.map(({ name, href }) => (
          <a key={name} href={href}>
            {name}
          </a>
        ))}
      </nav>
      <button type="button" className="menu-button" popoverTarget="menu">
        <span>Menu</span>
        <span>Close</span>
      </button>
      <nav id="menu" popover="auto" aria-label="Menu" className="menu" onClick={closeAfterLink}>
        <ul>
          {letters.map(({ slug, name, kind, letter, shape }) => (
            <li key={slug} data-room={letter}>
              <Link href={`/projects/${slug}`} prefetch={false} className="menu-project">
                {shape}
                <b>{name}</b>
                <span>{kind}</span>
              </Link>
            </li>
          ))}
        </ul>
        <ul className="menu-links">
          {sections.map((name) => (
            <li key={name}>
              <Jump to={name.toLowerCase()}>{name}</Jump>
            </li>
          ))}
          {profiles.map(({ name, href }) => (
            <li key={name}>
              <a href={href}>{name}</a>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
