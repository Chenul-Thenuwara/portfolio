import { JournalEntry } from "@/types/journal";

// To use your own photo, put it in public/images/journal/ and set
// imageUrl to "/images/journal/your-photo.jpg".
// Lower "order" shows first; published: false hides a trip.
export const travelJourneys: JournalEntry[] = [
  {
    id: "ella-rock-ascent",
    title: "Sunrise Hike up Ella Rock",
    category: "Mountains & Hikes",
    location: "Ella, Badulla",
    date: "August 2025",
    imageUrl:
      "https://images.unsplash.com/photo-1588668214407-6ea9a6d8c272?auto=format&fit=crop&w=1600&q=80",
    caption:
      "Woke up around 4:30 AM, walked along the train tracks in the dark with flashlights, and scrambled up the steep trail just in time to watch the sun rise over the valley. Nothing beats cold mountain air and a hot cup of tea at the top.",
    aspectRatio: "landscape",
    highlights: ["Early morning trail", "Summit views", "Hot tea in the hills"],
    order: 1,
    published: true,
  },
  {
    id: "knuckles-mist-trail",
    title: "Weekend Camping in the Knuckles Range",
    category: "Mountains & Hikes",
    location: "Knuckles Range, Matale",
    date: "May 2025",
    imageUrl:
      "https://images.unsplash.com/photo-1546708973-b339540b5162?auto=format&fit=crop&w=1600&q=80",
    caption:
      "Zero phone signal for two days straight. Just misty pine trails, cold river swims, and breezy campfire nights. It's hands down my favorite place to completely disconnect, clear my mind, and recharge.",
    aspectRatio: "landscape",
    highlights: ["Off-grid camping", "Cold river swims", "Zero signal"],
    order: 2,
    published: true,
  },
  {
    id: "mirissa-coastline",
    title: "South Coast Sunset & Ocean Swells",
    category: "Beaches & Coast",
    location: "Mirissa & Weligama Bay",
    date: "December 2024",
    imageUrl:
      "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1600&q=80",
    caption:
      "Spent the weekend down south watching surfers catch evening waves at Weligama, followed by good food and relaxed conversations by the beach. The golden hour lighting down along this coast is always incredible.",
    aspectRatio: "landscape",
    highlights: ["Weekend getaway", "Evening surf", "Golden hour"],
    order: 3,
    published: true,
  },
  {
    id: "nuwara-eliya-tea-country",
    title: "Chilly Mornings in Nuwara Eliya",
    category: "Mountains & Hikes",
    location: "Nuwara Eliya",
    date: "February 2025",
    imageUrl:
      "https://images.unsplash.com/photo-1544735716-392fe2489ffa?auto=format&fit=crop&w=1600&q=80",
    caption:
      "Escaping the Colombo heat for a couple of days. Wandering through quiet tea plantations wrapped in thick fog, walking by Lake Gregory, and wearing jackets while drinking freshly brewed highland tea.",
    aspectRatio: "landscape",
    highlights: ["Crisp morning fog", "Tea estate walks", "Weekend road trip"],
    order: 4,
    published: true,
  },
  {
    id: "sigiriya-ancient-plains",
    title: "Dawn Climb up Pidurangala Rock",
    category: "Culture & Heritage",
    location: "Sigiriya",
    date: "October 2024",
    imageUrl:
      "https://images.unsplash.com/photo-1586861635167-e5223aadc9fe?auto=format&fit=crop&w=1600&q=80",
    caption:
      "Scrambling past the big boulders in pitch black to catch the first light. Looking directly across at the iconic Sigiriya rock while the morning mist gently burns off the jungle canopy is something you never get tired of.",
    aspectRatio: "landscape",
    highlights: ["Sunrise over Sigiriya", "Boulder scramble", "Quiet mornings"],
    order: 5,
    published: true,
  },
  {
    id: "coastal-train-journey",
    title: "Riding the Southern Coastal Train",
    category: "Road Trips",
    location: "Colombo to Galle Line",
    date: "July 2024",
    imageUrl:
      "https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&w=1600&q=80",
    caption:
      "Standing by the open train doorway with the ocean breeze rushing in as the tracks hug the coastline just meters from the breaking waves. Easily one of the most relaxing journeys you can take in Sri Lanka.",
    aspectRatio: "landscape",
    highlights: ["Doorway train ride", "Ocean breeze", "Scenic coastal line"],
    order: 6,
    published: true,
  },
];
