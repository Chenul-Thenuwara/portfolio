"use client";

import { useState } from "react";
import Image from "next/image";
import {
  ArrowUpRight,
  LayoutGrid,
  List,
} from "lucide-react";
import { travelJourneys } from "@/data/travelJourneys";
import JournalLightbox from "./JournalLightbox";

const CATEGORIES = [
  "All",
  "Mountains & Hikes",
  "Beaches & Coast",
  "Road Trips",
  "Culture & Heritage",
];

const journeys = travelJourneys
  .filter((journey) => journey.published)
  .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

export default function VisualJournal() {
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [viewMode, setViewMode] = useState<"grid" | "index">("grid");
  const [activeEntryIndex, setActiveEntryIndex] = useState<number | null>(null);

  const filteredJourneys =
    selectedCategory === "All"
      ? journeys
      : journeys.filter((j) => j.category === selectedCategory);

  const activeEntry =
    activeEntryIndex !== null ? filteredJourneys[activeEntryIndex] : null;

  const leadEntry = filteredJourneys.length > 0 ? filteredJourneys[0] : null;
  const gridEntries = filteredJourneys.length > 1 ? filteredJourneys.slice(1) : [];

  return (
    <section
      id="journal"
      className="relative w-full py-16 sm:py-24 md:py-32 px-4 sm:px-6 md:px-12 border-t border-[var(--card-border)] bg-[var(--background)] overflow-hidden"
    >
      <div className="max-w-7xl mx-auto w-full">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 sm:gap-6 pb-8 sm:pb-10 mb-8 sm:mb-10 border-b border-[var(--card-border)]">
          <div>
            <span className="text-xs font-mono uppercase tracking-[0.2em] text-walnut-accent block mb-2.5 sm:mb-3">
              04 / Beyond Code · Life &amp; Travels
            </span>
            <h2 className="text-2xl sm:text-4xl md:text-5xl font-bold tracking-[-0.025em] text-foreground">
              Trips, Trails &amp; Stories
            </h2>
          </div>

          <p className="text-foreground/60 text-xs sm:text-sm font-mono max-w-md leading-relaxed">
            When I&apos;m away from my keyboard, I love exploring the island—hiking mountain ridges, heading down south for the waves, and capturing quiet moments. Here are a few favorite memories from the road.
          </p>
        </div>

        {/* Filter & View Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-8 sm:mb-10">
          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar py-0.5">
            {CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-md text-xs font-mono transition-colors cursor-pointer shrink-0 ${
                    isSelected
                      ? "bg-foreground text-[var(--background)] font-medium"
                      : "bg-[var(--card-bg)] border border-[var(--card-border)] text-foreground/70 hover:border-foreground/30 hover:text-foreground"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Right View Switcher & Count */}
          <div className="flex items-center gap-3 ml-auto">
            <span className="hidden sm:inline text-xs font-mono text-foreground/45">
              {String(filteredJourneys.length).padStart(2, "0")} Stories
            </span>

            <div className="flex items-center rounded-md border border-[var(--card-border)] bg-[var(--card-bg)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Editorial grid view"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                  viewMode === "grid"
                    ? "bg-foreground text-[var(--background)] font-medium"
                    : "text-foreground/60 hover:text-foreground"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("index")}
                aria-label="Archive index view"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-mono transition-colors cursor-pointer ${
                  viewMode === "index"
                    ? "bg-foreground text-[var(--background)] font-medium"
                    : "text-foreground/60 hover:text-foreground"
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
          </div>
        </div>

        {/* ── VIEW MODE 1: EDITORIAL CARD LAYOUT ── */}
        {viewMode === "grid" && (
          <div className="flex flex-col gap-5 sm:gap-6">
            {/* Lead Featured Story (12-Column Split Card) */}
            {leadEntry && (
              <article
                onClick={() => setActiveEntryIndex(0)}
                className="group rounded-lg border border-[var(--card-border)] bg-[var(--card-bg-solid)] hover:border-[var(--card-border-hover)] transition-colors duration-300 overflow-hidden cursor-pointer"
              >
                {/* Top Index & Meta Bar */}
                <div className="px-4 sm:px-6 py-3 sm:py-3.5 border-b border-[var(--card-border)] flex items-center justify-between gap-2.5 text-xs font-mono">
                  <div className="flex items-center gap-2 truncate min-w-0">
                    <span className="text-walnut-accent font-semibold shrink-0">
                      01
                    </span>
                    <span className="text-foreground/25 shrink-0">/</span>
                    <span className="text-foreground/80 font-medium truncate">
                      Featured Story · {leadEntry.category}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-foreground/50 group-hover:text-foreground transition-colors shrink-0">
                    <span className="text-[11px]">Read Story</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>

                {/* Split Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  {/* Left 7 Cols: Pure Unobstructed Photograph */}
                  <div className="lg:col-span-7 relative aspect-[16/10] w-full bg-[#080807] border-b lg:border-b-0 lg:border-r border-[var(--card-border)] overflow-hidden">
                    <Image
                      src={leadEntry.imageUrl}
                      alt={leadEntry.title}
                      fill
                      sizes="(max-width: 1024px) 100vw, 60vw"
                      className="object-cover group-hover:scale-[1.02] transition-transform duration-500 ease-out"
                      unoptimized
                    />
                  </div>

                  {/* Right 5 Cols: Narrative Details */}
                  <div className="lg:col-span-5 p-5 sm:p-7 lg:p-8 flex flex-col justify-between gap-6">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-xs font-mono mb-3">
                        <span className="text-walnut-accent font-medium truncate">
                          {leadEntry.location}
                        </span>
                        <span className="text-foreground/45 shrink-0">
                          {leadEntry.date}
                        </span>
                      </div>

                      <h3 className="text-xl sm:text-2xl md:text-3xl font-bold text-foreground tracking-tight leading-snug mb-3 group-hover:text-walnut-accent transition-colors">
                        {leadEntry.title}
                      </h3>

                      <p className="text-xs sm:text-sm text-foreground/75 leading-relaxed">
                        {leadEntry.caption}
                      </p>

                      {leadEntry.highlights && leadEntry.highlights.length > 0 && (
                        <ul className="space-y-2 mt-5 pt-5 border-t border-[var(--card-border)] text-xs font-mono text-foreground/65">
                          {leadEntry.highlights.map((item, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <span className="text-walnut-accent shrink-0">—</span>
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="pt-4 border-t border-[var(--card-border)] flex items-center justify-between text-[11px] font-mono text-foreground/50">
                      <span>TRIP #01</span>
                      <span className="inline-flex items-center gap-1 text-foreground/75 group-hover:text-foreground transition-colors">
                        <span>View Photo &amp; Details</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              </article>
            )}

            {/* Uniform 3-Column Grid for Remaining Stories */}
            {gridEntries.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {gridEntries.map((entry, idx) => {
                  const actualIndex = idx + 1;
                  const displayNum = String(actualIndex + 1).padStart(2, "0");

                  return (
                    <article
                      key={entry.id}
                      onClick={() => setActiveEntryIndex(actualIndex)}
                      className="group rounded-lg border border-[var(--card-border)] bg-[var(--card-bg-solid)] hover:border-[var(--card-border-hover)] transition-colors duration-300 overflow-hidden cursor-pointer flex flex-col justify-between"
                    >
                      {/* Top Index & Meta Bar */}
                      <div className="px-4 sm:px-5 py-3 border-b border-[var(--card-border)] flex items-center justify-between gap-2 text-xs font-mono">
                        <div className="flex items-center gap-2 truncate min-w-0">
                          <span className="text-walnut-accent font-semibold shrink-0">
                            {displayNum}
                          </span>
                          <span className="text-foreground/25 shrink-0">/</span>
                          <span className="text-foreground/75 truncate">
                            {entry.category}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-foreground/45 group-hover:text-foreground transition-colors shrink-0">
                          <span className="text-[11px]">Read</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </div>

                      {/* Pure Unobstructed 16:10 Image Frame */}
                      <div className="relative aspect-[16/10] w-full bg-[#080807] border-b border-[var(--card-border)] overflow-hidden">
                        <Image
                          src={entry.imageUrl}
                          alt={entry.title}
                          fill
                          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                          className="object-cover group-hover:scale-[1.02] transition-transform duration-500 ease-out"
                          unoptimized
                        />
                      </div>

                      {/* Card Body & Footer */}
                      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                        <div>
                          {/* Location & Date Line */}
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono mb-2">
                            <span className="text-walnut-accent font-medium truncate">
                              {entry.location}
                            </span>
                            <span className="text-foreground/45 shrink-0">
                              {entry.date}
                            </span>
                          </div>

                          <h3 className="text-base sm:text-lg font-bold text-foreground tracking-tight leading-snug mb-1.5 group-hover:text-walnut-accent transition-colors">
                            {entry.title}
                          </h3>

                          <p className="text-xs text-foreground/65 line-clamp-2 leading-relaxed">
                            {entry.caption}
                          </p>
                        </div>

                        {/* Highlights Footer */}
                        {entry.highlights && entry.highlights.length > 0 && (
                          <div className="pt-3.5 border-t border-[var(--card-border)] flex flex-wrap gap-1.5">
                            {entry.highlights.slice(0, 3).map((tag, tagIdx) => (
                              <span
                                key={tagIdx}
                                className="text-[10px] sm:text-[11px] font-mono px-2 py-0.5 rounded border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground/65"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── VIEW MODE 2: LIST INDEX ── */}
        {viewMode === "index" && (
          <div className="rounded-lg border border-[var(--card-border)] bg-[var(--card-bg-solid)] overflow-hidden divide-y divide-[var(--card-border)]">
            {/* Table Header */}
            <div className="hidden md:grid md:grid-cols-12 gap-4 px-6 py-3 bg-[var(--card-bg)] text-[11px] font-mono uppercase tracking-wider text-foreground/45">
              <div className="col-span-1">No.</div>
              <div className="col-span-4">Story &amp; Photo</div>
              <div className="col-span-3">Location</div>
              <div className="col-span-2">Category</div>
              <div className="col-span-2 text-right">Date</div>
            </div>

            {filteredJourneys.map((entry, idx) => (
              <div
                key={entry.id}
                onClick={() => setActiveEntryIndex(idx)}
                className="group grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-center px-4 sm:px-6 py-4 hover:bg-[var(--card-bg)] transition-colors cursor-pointer"
              >
                <div className="md:col-span-1 flex items-center justify-between md:justify-start text-xs font-mono">
                  <span className="text-walnut-accent font-semibold">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="md:hidden text-foreground/45">
                    {entry.date}
                  </span>
                </div>

                <div className="md:col-span-4 flex items-center gap-3.5 min-w-0">
                  <div className="relative w-12 h-8 rounded overflow-hidden border border-[var(--card-border)] bg-[#080807] shrink-0">
                    <Image
                      src={entry.imageUrl}
                      alt={entry.title}
                      fill
                      sizes="48px"
                      className="object-cover"
                      unoptimized
                    />
                  </div>
                  <span className="text-sm font-bold text-foreground group-hover:text-walnut-accent transition-colors truncate">
                    {entry.title}
                  </span>
                </div>

                <div className="md:col-span-3 text-xs font-mono text-foreground/70 truncate">
                  {entry.location}
                </div>

                <div className="md:col-span-2">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground/65">
                    {entry.category}
                  </span>
                </div>

                <div className="hidden md:flex md:col-span-2 items-center justify-end gap-2 text-xs font-mono text-foreground/55 group-hover:text-foreground">
                  <span>{entry.date}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-walnut-accent" />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Section Footer Bar */}
        <div className="mt-8 sm:mt-10 pt-6 border-t border-[var(--card-border)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-mono text-foreground/50">
          <span>
            Moments from travels across the central hills, coasts, and historic sites of Sri Lanka.
          </span>
        </div>
      </div>

      {/* Lightbox Modal */}
      <JournalLightbox
        entry={activeEntry}
        entries={filteredJourneys}
        onClose={() => setActiveEntryIndex(null)}
        onSelectIndex={(index) => setActiveEntryIndex(index)}
        currentIndex={activeEntryIndex ?? 0}
      />
    </section>
  );
}
