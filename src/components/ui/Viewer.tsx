"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import { clamp } from "@/components/rooms/geometry";
import type { RoomId } from "@/components/rooms/letters";

interface Shown {
  link: HTMLAnchorElement;
  /** The version that is already on the page. It fills the space until the large one is there. */
  small: string;
  text: string;
  width: number;
  height: number;
}

const read = (link: HTMLAnchorElement): Shown => {
  const image = link.querySelector("img")!;
  const caption = link.closest("figure")?.querySelector("figcaption")?.textContent;
  return {
    link,
    small: image.currentSrc,
    text: caption ?? image.alt,
    width: Number(image.getAttribute("width")),
    height: Number(image.getAttribute("height")),
  };
};

/**
 * Shows the pictures of a project one by one, as large as the screen allows.
 * Every picture on the page is a link to its file, so they also open without this.
 */
export default function Viewer({ room }: { room?: RoomId }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const first = useRef(0);
  const held = useRef({ x: 0, y: 0, moved: 0 });
  const [pictures, setPictures] = useState<Shown[]>([]);
  const [at, setAt] = useState(0);
  const [zoom, setZoom] = useState(1);

  const slide = () => strip.current!.children[at] as HTMLElement;

  useEffect(() => {
    function open(event: MouseEvent) {
      const link = (event.target as Element).closest<HTMLAnchorElement>("a[data-larger]");
      if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const from = link.getBoundingClientRect();
      const links = [...document.querySelectorAll<HTMLAnchorElement>("a[data-larger]")];
      first.current = links.indexOf(link);
      flushSync(() => {
        setPictures(links.map(read));
        setAt(first.current);
        setZoom(1);
      });
      dialog.current!.showModal();
      close.current!.focus();
      strip.current!.scrollTo({ left: first.current * strip.current!.clientWidth, behavior: "instant" });

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const picture = strip.current!.children[first.current].firstElementChild!;
      const to = picture.getBoundingClientRect();
      const x = from.left + from.width / 2 - to.left - to.width / 2;
      const y = from.top + from.height / 2 - to.top - to.height / 2;
      picture.animate([{ transform: `translate(${x}px, ${y}px) scale(${from.width / to.width})` }, { transform: "none" }], {
        duration: 320,
        easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
      });
    }
    document.addEventListener("click", open);
    return () => document.removeEventListener("click", open);
  }, []);

  function go(to: number) {
    const next = (to + pictures.length) % pictures.length;
    setAt(next);
    setZoom(1);
    strip.current!.scrollTo({ left: next * strip.current!.clientWidth, behavior: "instant" });
  }

  /** Makes the small text in a screenshot readable, and keeps the place that was clicked where it is. */
  function toggleZoom(x = window.innerWidth / 2, y = window.innerHeight / 2) {
    const picture = slide().firstElementChild!;
    const before = picture.getBoundingClientRect();
    const [left, top] = [clamp((x - before.left) / before.width), clamp((y - before.top) / before.height)];
    flushSync(() => setZoom(zoom > 1 ? 1 : clamp(pictures[at].width / before.width, 1.7, 3.5)));
    const after = picture.getBoundingClientRect();
    slide().scrollBy({ left: after.left + left * after.width - x, top: after.top + top * after.height - y, behavior: "instant" });
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!step) return;
    event.preventDefault();
    if (zoom > 1) slide().scrollBy({ left: step[0] * 160, top: step[1] * 160 });
    else if (step[0]) go(at + step[0]);
  }

  /** A mouse can drag the zoomed picture. A finger scrolls it. */
  function onPointerMove({ pointerType, buttons, clientX, clientY }: PointerEvent) {
    if (pointerType !== "mouse" || !(buttons & 1)) return;
    const { x, y, moved } = held.current;
    slide().scrollBy({ left: x - clientX, top: y - clientY, behavior: "instant" });
    held.current = { x: clientX, y: clientY, moved: moved + Math.abs(x - clientX) + Math.abs(y - clientY) };
  }

  /** Back on the page, the last picture you looked at is on the screen. */
  function onClose() {
    const link = pictures[at]?.link;
    if (link && at !== first.current) {
      link.scrollIntoView({ block: "center" });
      link.focus({ preventScroll: true });
    }
    setPictures([]);
  }

  return (
    <dialog ref={dialog} className="viewer" data-room={room} aria-label="Pictures" onClose={onClose} onKeyDown={onKeyDown}>
      <div className="viewer-bar">
        <p>
          {at + 1} of {pictures.length}
        </p>
        <button ref={close} type="button" onClick={() => dialog.current!.close()}>
          Close
        </button>
      </div>
      <div
        ref={strip}
        className="viewer-strip"
        data-zoomed={zoom > 1 ? "" : undefined}
        onScroll={({ currentTarget, target }) => {
          const next = Math.round(currentTarget.scrollLeft / currentTarget.clientWidth);
          if (target !== currentTarget || next === at || !pictures[next]) return;
          setAt(next);
          setZoom(1);
        }}
      >
        {pictures.map(({ link, small, text, width, height }, i) => (
          <div
            key={link.href}
            className="viewer-slide"
            style={{ "--ratio": width / height, "--zoom": i === at ? zoom : 1 } as React.CSSProperties}
            onPointerDown={({ clientX, clientY }) => {
              held.current = { x: clientX, y: clientY, moved: 0 };
            }}
            onPointerMove={onPointerMove}
            onClick={({ target, currentTarget, clientX, clientY }) => {
              if (held.current.moved > 6) return;
              if (target === currentTarget) dialog.current!.close();
              else toggleZoom(clientX, clientY);
            }}
          >
            <Image
              src={link.href}
              alt={text}
              width={width}
              height={height}
              unoptimized
              loading={Math.abs(i - at) < 2 ? "eager" : "lazy"}
              draggable={false}
              style={{ backgroundImage: `url("${small}")` }}
            />
          </div>
        ))}
      </div>
      <div className="viewer-bar">
        <p aria-live="polite">{pictures[at]?.text}</p>
        <button type="button" onClick={() => toggleZoom()}>
          {zoom > 1 ? "Zoom out" : "Zoom in"}
        </button>
        <button type="button" onClick={() => go(at - 1)}>
          Previous
        </button>
        <button type="button" onClick={() => go(at + 1)}>
          Next
        </button>
      </div>
    </dialog>
  );
}
