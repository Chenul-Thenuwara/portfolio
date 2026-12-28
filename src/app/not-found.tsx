import type { Metadata } from "next";
import Link from "next/link";
import BlockWord from "@/components/rooms/BlockWord";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main id="main" tabIndex={-1} className="block lost" data-shot="ground">
      <BlockWord as="h1">404</BlockWord>
      <p>There is no room here.</p>
      <p>
        <Link href="/">Go back to the name</Link>
      </p>
    </main>
  );
}
