import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import RoomsCanvas from "@/components/rooms/RoomsCanvas";
import Footer from "@/components/ui/Footer";
import Header from "@/components/ui/Header";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });

const url = "https://www.chenul-thenuwara.tech";
const description =
  "Software engineer in Sri Lanka. I build web, desktop and mobile apps, from an IT portal for ten companies to a bedside clock for Android.";

export const metadata: Metadata = {
  metadataBase: new URL(url),
  title: { default: "Chenul Thenuwara, software engineer", template: "%s | Chenul Thenuwara" },
  description,
  authors: [{ name: "Chenul Dulmika Thenuwara", url }],
  openGraph: { siteName: "Chenul Thenuwara", type: "website", url, title: "Chenul Thenuwara, software engineer", description },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

const schema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Person",
      "@id": `${url}/#person`,
      name: "Chenul Dulmika Thenuwara",
      alternateName: ["Chenul Thenuwara", "Chenul"],
      jobTitle: "Associate Software Engineer",
      worksFor: { "@type": "Organization", name: "Anunine Holdings" },
      description,
      url,
      image: `${url}/images/profile.jpg`,
      sameAs: ["https://github.com/Chenul-Thenuwara", "https://www.linkedin.com/in/chenul-thenuwara"],
      alumniOf: [
        { "@type": "EducationalOrganization", name: "NSBM Green University", url: "https://www.nsbm.ac.lk" },
        { "@type": "EducationalOrganization", name: "University of Plymouth", url: "https://www.plymouth.ac.uk" },
      ],
      nationality: { "@type": "Country", name: "Sri Lanka" },
    },
    { "@type": "WebSite", "@id": `${url}/#website`, url, name: "Chenul Thenuwara", publisher: { "@id": `${url}/#person` } },
  ],
};

/** Sets the lights before the first paint: the saved choice, or else what the device prefers. */
const lights = `(function(d){var s=null;try{s=localStorage.getItem("portfolio-theme")}catch(e){}
d.dataset.lights=(s?s==="dark":matchMedia("(prefers-color-scheme: dark)").matches)?"off":"on"})(document.documentElement)`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={archivo.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: lights }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      </head>
      <body>
        <RoomsCanvas />
        <Header />
        {children}
        <Footer />
      </body>
    </html>
  );
}
