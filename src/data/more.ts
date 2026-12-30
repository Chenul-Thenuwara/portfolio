import type { Entry } from "@/types/project";
import millCard from "../../public/images/projects/paper-mill/card.jpg";
import millBoiler from "../../public/images/projects/paper-mill/boiler.webp";
import millCertificate from "../../public/images/projects/paper-mill/certificate.webp";
import millDaily from "../../public/images/projects/paper-mill/daily.webp";
import millExport from "../../public/images/projects/paper-mill/export.webp";
import millPdfDaily from "../../public/images/projects/paper-mill/pdf-daily.webp";
import millPdfRoll from "../../public/images/projects/paper-mill/pdf-roll.webp";
import millPeople from "../../public/images/projects/paper-mill/people.webp";
import millPhoneDaily from "../../public/images/projects/paper-mill/phone-daily.webp";
import millPhoneMenu from "../../public/images/projects/paper-mill/phone-menu.webp";
import millPhoneRoll from "../../public/images/projects/paper-mill/phone-roll.webp";
import millRewinder from "../../public/images/projects/paper-mill/rewinder.webp";
import millRoll from "../../public/images/projects/paper-mill/roll.webp";
import millRolls from "../../public/images/projects/paper-mill/rolls.webp";
import millSignIn from "../../public/images/projects/paper-mill/sign-in.webp";
import millStarch from "../../public/images/projects/paper-mill/starch.webp";
import millWasteWater from "../../public/images/projects/paper-mill/waste-water.webp";
import millWater from "../../public/images/projects/paper-mill/water.webp";

/** Projects without a letter in the name. They stand under "More" and have their own page too. */
export const moreProjects: Entry[] = [
  {
    slug: "paper-mill",
    name: "Paper mill",
    kind: "Quality checks at a paper mill",
    summary:
      "The quality management system (QMS) for KSPA Paper’s mill in Embilipitiya. The lab types in what it measures, from rolls of paper to waste water, and the day’s report comes out as a PDF. I’m its only developer.",
    card: millCard,
    lead: {
      src: millDaily,
      alt: "Report of one day with 14 tested rolls of paper, 12 of them passed and two on hold",
      caption: "The people, customers and measurements are made up.",
    },
    story: [
      {
        title: "One roll at a time",
        text: [
          "The lab measures a roll in 30 places across its width: how heavy the paper is, how thick, and how much pressure it takes before it bursts. The form works out the averages and the values that follow from them, and shows them next to what that kind of paper should reach.",
          "A roll that isn’t good enough goes on hold. After that, only an admin can release it.",
        ],
        pictures: [
          { src: millRoll, alt: "Form for one roll with 30 measurements, the averages and the roll on hold" },
          { src: millRolls, alt: "Table with all tested rolls, two of them on hold" },
        ],
      },
      {
        title: "Cut and sold",
        text: [
          "Large rolls are cut into smaller reels, and every reel keeps the number of the roll it came from. When a customer asks about their paper, the mill can pick the customer and the dates and send the results as Excel or PDF.",
        ],
        pictures: [
          { src: millRewinder, alt: "List of reels with the roll each one was cut from" },
          { src: millExport, alt: "Test results of reels, ready to export for a customer" },
        ],
      },
      {
        title: "Water, steam and starch",
        text: [
          "Paper needs a lot of water, so the lab also follows it on its way in, through the boiler and back out through the treatment plant. The starch that makes the paper stronger gets its own log.",
        ],
        pictures: [
          { src: millWasteWater, alt: "Waste water measured at nine points, in the day and at night" },
          { src: millWater, alt: "Fresh water measured at eight points of the treatment plant" },
          { src: millStarch, alt: "Batches of starch with temperature and thickness" },
          { src: millBoiler, alt: "Four measurements of the water in the boiler" },
        ],
      },
      {
        title: "Ready to sign",
        text: [
          "Every report becomes a PDF in the layout of the mill’s own forms, with a line for the signature. The customer’s certificate is one of them.",
        ],
        pictures: [
          { src: millPdfRoll, alt: "PDF about one roll with all 30 measurements" },
          { src: millPdfDaily, alt: "PDF with all rolls of the day shift and the night shift" },
          { src: millCertificate, alt: "Certificate for a customer with nine test results" },
        ],
      },
      {
        title: "In the lab and on the floor",
        text: [
          "It works on a phone as well. There are four kinds of accounts, from people who can only look to admins who manage everybody else.",
        ],
        pictures: [
          { src: millPhoneDaily, alt: "The report of the day on a phone" },
          { src: millPhoneRoll, alt: "The form for a roll on a phone" },
          { src: millPhoneMenu, alt: "The menu with all reports on a phone" },
          { src: millPeople, alt: "List of accounts with what each person can do" },
          { src: millSignIn, alt: "Sign-in page with the mill in the background" },
        ],
      },
    ],
    facts: [
      { label: "My part", value: "Only developer" },
      { label: "For", value: "KSPA Paper, Embilipitiya" },
      { label: "Started", value: "October 2026" },
      { label: "Built with", value: "Next.js, React, TypeScript, Firebase, Tailwind, jsPDF" },
    ],
    links: [],
    credits:
      "The system is private. I took these pictures in a separate copy without the mill’s data. The people, customers, limits and measurements in them are made up.",
  },
];
