import type { Trip } from "@/types/trip";

// To show a trip, put your photo in public/images/trips/ and import it here:
//   import ella from "../../public/images/trips/ella.jpg";
// Then add it to the trip:
//   photo: { src: ella, alt: "What the photo shows" },
export const trips: Trip[] = [
  {
    title: "Sunrise from Ella Rock",
    place: "Ella",
    when: "August 2025",
    text: "Up at 4:30, along the train tracks with flashlights, then up the steep trail to see the sun rise over the valley.",
  },
  {
    title: "Camping in the Knuckles",
    place: "Matale",
    when: "May 2025",
    text: "Two days without phone signal. Pine trails, cold rivers and a campfire at night.",
  },
  {
    title: "Tea country",
    place: "Nuwara Eliya",
    when: "February 2025",
    text: "A few cold days away from Colombo. Foggy tea estates and a walk around Lake Gregory.",
  },
  {
    title: "A weekend on the south coast",
    place: "Mirissa and Weligama",
    when: "December 2024",
    text: "Watching surfers catch the evening waves at Weligama.",
  },
  {
    title: "Pidurangala before sunrise",
    place: "Sigiriya",
    when: "October 2024",
    text: "Climbing over the boulders in the dark, then first light with Sigiriya right across.",
  },
  {
    title: "The coastal train",
    place: "Colombo to Galle",
    when: "July 2024",
    text: "Standing at the open door while the tracks run right next to the sea.",
  },
];
