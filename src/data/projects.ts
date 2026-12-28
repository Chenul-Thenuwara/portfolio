import type { Project } from "@/types/project";

import cineoraDashboard from "../../public/images/projects/cineora/dashboard.webp";
import cineoraEpisodes from "../../public/images/projects/cineora/episodes.webp";
import cineoraHome from "../../public/images/projects/cineora/home.webp";
import cineoraMovie from "../../public/images/projects/cineora/movie-detail.webp";
import cineoraMusic from "../../public/images/projects/cineora/music.webp";
import cineoraPhoneHome from "../../public/images/projects/cineora/phone-home.webp";
import cineoraPhoneMovie from "../../public/images/projects/cineora/phone-movie-detail.webp";
import cineoraPhoneMusic from "../../public/images/projects/cineora/phone-music-player.webp";
import cineoraPhonePhotos from "../../public/images/projects/cineora/phone-photos.webp";
import cineoraPhotos from "../../public/images/projects/cineora/photos.webp";
import cineoraPlayer from "../../public/images/projects/cineora/player.webp";
import cineoraChat from "../../public/images/projects/cineora/ai-chat.webp";
import cineoraCard from "../../public/images/projects/cineora/card.jpg";
import cineoraMovies from "../../public/images/projects/cineora/movies.webp";
import cineoraNew from "../../public/images/projects/cineora/whats-new.webp";
import cineoraProfiles from "../../public/images/projects/cineora/profiles.webp";

import prismBudget from "../../public/images/projects/prism/budget.webp";
import prismCheck from "../../public/images/projects/prism/room-check.webp";
import prismEditor from "../../public/images/projects/prism/editor-plan.webp";
import prismGarden from "../../public/images/projects/prism/garden-evening.webp";
import prismHouse from "../../public/images/projects/prism/house-midday.webp";
import prismImport from "../../public/images/projects/prism/import-plan.webp";
import prismInside from "../../public/images/projects/prism/inside-ground-floor.webp";
import prismKitchen from "../../public/images/projects/prism/walk-kitchen.webp";
import prismLiving from "../../public/images/projects/prism/walk-living-room.webp";
import prismNight from "../../public/images/projects/prism/house-night.webp";
import prismPhone3d from "../../public/images/projects/prism/phone-3d.webp";
import prismPhonePlan from "../../public/images/projects/prism/phone-plan.webp";
import prismPhoneWalk from "../../public/images/projects/prism/phone-walk.webp";
import prism3d from "../../public/images/projects/prism/editor-3d.webp";
import prismApartment from "../../public/images/projects/prism/apartment-evening.webp";
import prismBathroom from "../../public/images/projects/prism/room-bathroom.webp";
import prismBedroom from "../../public/images/projects/prism/room-bedroom.webp";
import prismCabin from "../../public/images/projects/prism/cabin.webp";
import prismCost from "../../public/images/projects/prism/estimate.webp";
import prismCottage from "../../public/images/projects/prism/cottage.webp";
import prismFlat from "../../public/images/projects/prism/apartment-flat.webp";
import prismCard from "../../public/images/projects/prism/card.jpg";
import prismPrint from "../../public/images/projects/prism/print-plan.webp";
import prismRestaurant from "../../public/images/projects/prism/room-restaurant.webp";
import prismRoomKitchen from "../../public/images/projects/prism/room-kitchen.webp";
import prismShape from "../../public/images/projects/prism/editor-shape.webp";
import prismVilla from "../../public/images/projects/prism/villa.webp";
import prismVillaInside from "../../public/images/projects/prism/villa-inside.webp";

import portalInvoice from "../../public/images/projects/it-portal/upload-invoice.webp";
import portalItem from "../../public/images/projects/it-portal/add-item.webp";
import portalLicence from "../../public/images/projects/it-portal/add-licence.webp";
import portalRequest from "../../public/images/projects/it-portal/request.webp";
import portalSignIn from "../../public/images/projects/it-portal/sign-in.webp";
import portalTickets from "../../public/images/projects/it-portal/my-tickets.webp";
import portalWaiting from "../../public/images/projects/it-portal/equipment-requests.webp";
import portalAnswers from "../../public/images/projects/it-portal/answer-times.webp";
import portalCard from "../../public/images/projects/it-portal/card.jpg";
import portalBoard from "../../public/images/projects/it-portal/tickets-board.webp";
import portalDark from "../../public/images/projects/it-portal/dark.webp";
import portalEquipment from "../../public/images/projects/it-portal/equipment.webp";
import portalHandover from "../../public/images/projects/it-portal/handover.webp";
import portalInvoices from "../../public/images/projects/it-portal/invoices.webp";
import portalOverview from "../../public/images/projects/it-portal/overview.webp";

import standAnalog from "../../public/images/projects/nightstand/analog.webp";
import standCard from "../../public/images/projects/nightstand/card.jpg";
import standFonts from "../../public/images/projects/nightstand/font-picker.webp";
import standNight from "../../public/images/projects/nightstand/night-mode.webp";
import standPlaying from "../../public/images/projects/nightstand/now-playing.webp";
import standSolar from "../../public/images/projects/nightstand/solar-dusk.webp";
import standWidgets from "../../public/images/projects/nightstand/widgets.webp";
import standWorld from "../../public/images/projects/nightstand/world.webp";
import standDay from "../../public/images/projects/nightstand/solar-day.webp";
import standFloat from "../../public/images/projects/nightstand/float-script.webp";
import standOutline from "../../public/images/projects/nightstand/digital-outline.webp";
import standSettings from "../../public/images/projects/nightstand/settings.webp";
import standSettingsMore from "../../public/images/projects/nightstand/settings-widgets.webp";
import standStars from "../../public/images/projects/nightstand/solar-night.webp";

import loreCard from "../../public/images/projects/capelore/card.jpg";
import loreChallenge from "../../public/images/projects/capelore/challenge-phone.webp";
import loreFollow from "../../public/images/projects/capelore/follow-phone.webp";
import loreMap from "../../public/images/projects/capelore/map-desktop.webp";
import lorePlanner from "../../public/images/projects/capelore/planner-phone.webp";
import loreProgress from "../../public/images/projects/capelore/progress.webp";
import loreDecade from "../../public/images/projects/capelore/decade-phone.webp";
import loreDiscover from "../../public/images/projects/capelore/discover-phone.webp";
import loreFriends from "../../public/images/projects/capelore/friends.webp";
import loreFront from "../../public/images/projects/capelore/front-page.webp";
import loreMapPhone from "../../public/images/projects/capelore/map-phone.webp";
import loreMilestones from "../../public/images/projects/capelore/milestones-phone.webp";
import loreOrder from "../../public/images/projects/capelore/order-phone.webp";
import loreOwnOrder from "../../public/images/projects/capelore/own-order-phone.webp";
import loreShare from "../../public/images/projects/capelore/share-phone.webp";

import idamaChat from "../../public/images/projects/easy-idama/chat-offer.webp";
import idamaCompare from "../../public/images/projects/easy-idama/compare.webp";
import idamaHome from "../../public/images/projects/easy-idama/home.webp";
import idamaListing from "../../public/images/projects/easy-idama/listing.webp";
import idamaMap from "../../public/images/projects/easy-idama/map.webp";
import idamaPlots from "../../public/images/projects/easy-idama/plots.webp";
import idamaTools from "../../public/images/projects/easy-idama/buyer-tools.webp";
import idamaCard from "../../public/images/projects/easy-idama/card.jpg";
import idamaTrends from "../../public/images/projects/easy-idama/market-trends.webp";
import idamaChats from "../../public/images/projects/easy-idama/chats.webp";
import idamaDark from "../../public/images/projects/easy-idama/dark.webp";
import idamaFilters from "../../public/images/projects/easy-idama/filters.webp";
import idamaGuide from "../../public/images/projects/easy-idama/guide.webp";
import idamaInterests from "../../public/images/projects/easy-idama/interests.webp";
import idamaSearch from "../../public/images/projects/easy-idama/search.webp";
import idamaSell from "../../public/images/projects/easy-idama/sell.webp";
import idamaSeller from "../../public/images/projects/easy-idama/seller.webp";
import idamaSinhala from "../../public/images/projects/easy-idama/sinhala.webp";
import idamaWanted from "../../public/images/projects/easy-idama/wanted.webp";

/** One project for each letter of CHENUL, in that order. */
export const projects: Project[] = [
  {
    slug: "cineora",
    name: "Cineora",
    letter: "C",
    kind: "Home cinema",
    line: "C is for cinema. This one runs on a PC at home and plays on every screen in the house.",
    hint: "Click the screen to change the film.",
    summary:
      "Cineora turns the films, music and photos on a Windows PC into something like your own streaming service. It was my final-year project and got 79.6%.",
    card: cineoraCard,
    lead: { src: cineoraHome, alt: "Cineora home page with a large featured film and rows of films below it" },
    story: [
      {
        title: "What it does",
        text: [
          "You point Cineora at your folders. It works out which film or episode each file is from the file name, then adds the poster, the cast and the episode list. After that, every phone, tablet and laptop at home can open it in a browser.",
          "The player remembers where you stopped and starts the next episode. Many browsers can’t play formats like HEVC or DTS, so Cineora converts those files while you watch.",
        ],
        pictures: [
          { src: cineoraMovie, alt: "Film page with the poster, description, cast and video quality", caption: "It reads 4K, HDR and surround sound from the file." },
          { src: cineoraPlayer, alt: "Video player showing an animated film with playback controls", caption: "The player, with a film by the Blender Foundation." },
          { src: cineoraEpisodes, alt: "Series page with a list of episodes and their pictures" },
          { src: cineoraMovies, alt: "Film library with the newest films in the first row" },
        ],
      },
      {
        title: "Finding something to watch",
        text: [
          "One page shows what’s popular right now. The search looks through your own library and through every other film at the same time. If you add your own Gemini key, you can also just say what you’re in the mood for.",
        ],
        pictures: [
          { src: cineoraNew, alt: "What’s New page with popular films and series" },
          { src: cineoraChat, alt: "Chat that suggests three films after someone says they loved Interstellar and Arrival", caption: "The chat is optional and needs your own key." },
        ],
      },
      {
        title: "Music, photos and family",
        text: [
          "Music keeps playing while you look around, and photos have their own grid. Everyone in the house gets a profile with a watchlist, a history and a PIN if they want one. The admin decides who can open which library.",
        ],
        pictures: [
          { src: cineoraProfiles, alt: "Choosing who is watching, with four profiles" },
          { src: cineoraMusic, alt: "Music page with albums and a player bar at the bottom" },
          { src: cineoraPhotos, alt: "Photo library shown as a grid" },
          { src: cineoraDashboard, alt: "Admin dashboard with the state of the server and the libraries" },
        ],
      },
      {
        title: "On a phone",
        text: ["The phone layout isn’t a smaller copy of the desktop. The menu moves to the bottom and the players fill the screen."],
        pictures: [
          { src: cineoraPhoneHome, alt: "Cineora home page on a phone" },
          { src: cineoraPhoneMovie, alt: "Film page on a phone" },
          { src: cineoraPhoneMusic, alt: "Music player on a phone" },
          { src: cineoraPhonePhotos, alt: "Photo grid on a phone" },
        ],
      },
    ],
    facts: [
      { label: "My part", value: "All of it, as my final-year project at Plymouth" },
      { label: "Started", value: "December 2025" },
      { label: "Built with", value: "Electron, React, TypeScript, Express, MongoDB, FFmpeg" },
    ],
    links: [{ label: "Code on GitHub", href: "https://github.com/Chenul-Thenuwara/local-media-server" }],
    credits:
      "Film and series artwork belongs to its owners. This product uses the TMDB API but is not endorsed or certified by TMDB. Sample photos are from Unsplash through Lorem Picsum. Big Buck Bunny is © Blender Foundation, CC BY 3.0.",
  },
  {
    slug: "prism",
    name: "Prism",
    letter: "H",
    kind: "Home design in the browser",
    line: "H is for home. Draw one, furnish it, then walk through it.",
    hint: "Click a lamp to switch it on or off.",
    summary:
      "In our survey, more than half of 76 people couldn’t picture furniture in their own rooms. Prism lets them draw the room, fill it and walk through it before they buy anything.",
    card: prismCard,
    lead: { src: prismHouse, alt: "A white two-storey house with a garden and a blue car, designed in Prism, at midday" },
    story: [
      {
        title: "From a plan to a house",
        text: [
          "You start with an empty plan, an example home, or a plan you already have as a DXF, a PDF or a photo. Rooms can have up to 24 corners and a building up to 40 floors.",
          "There are 3,473 pieces to choose from, inside and outside. Prism can arrange a room for you, and it warns you when a door is blocked or a wardrobe can’t open.",
        ],
        pictures: [
          { src: prismEditor, alt: "Floor plan editor with furniture on the left and room settings on the right" },
          { src: prismCheck, alt: "Bedroom plan with a warning that the door can’t open fully", caption: "The wardrobe is in the way of the door, and Prism says so." },
          { src: prismShape, alt: "Villa plan with a round handle on every corner of the hall", caption: "Drag a corner, or push a whole wall." },
          { src: prismImport, alt: "Screen for importing a floor plan from a file" },
          { src: prismInside, alt: "The ground floor of a house from above, with the roof taken off" },
        ],
      },
      {
        title: "Then you walk in",
        text: ["The same plan opens in 3D. You can walk through it, set the time of day and see how the light changes."],
        pictures: [
          { src: prism3d, alt: "The house in 3D with a slider for the time of day" },
          { src: prismLiving, alt: "Living room with a leather sofa and a blue rug" },
          { src: prismKitchen, alt: "Kitchen with a wooden table and a view of the pool" },
          { src: prismGarden, alt: "Garden with a pool and trees in the evening" },
          { src: prismNight, alt: "The house at night with stars" },
        ],
      },
      {
        title: "Homes to start from",
        text: [
          "Prism comes with six examples: a modern house, a villa, a cottage, a cabin, an apartment building and a set of show rooms. You can walk through each one, or change it until it is yours.",
        ],
        pictures: [
          { src: prismVilla, alt: "Villa with a tiled roof around a pool" },
          { src: prismVillaInside, alt: "Living room of the villa with terracotta tiles and a fireplace" },
          { src: prismCottage, alt: "Red brick cottage with a garden" },
          { src: prismCabin, alt: "Wooden cabin by the water in the evening" },
          { src: prismApartment, alt: "Apartment building in the evening" },
          { src: prismFlat, alt: "Living room and kitchen of one of the apartments" },
        ],
      },
      {
        title: "Rooms that are ready",
        text: [
          "If you don’t want to begin with an empty room, you can put in a furnished one and swap what you don’t like.",
        ],
        pictures: [
          { src: prismBedroom, alt: "Bedroom with a large bed and an open wardrobe" },
          { src: prismBathroom, alt: "Bathroom with a free-standing tub in front of a wooden wall" },
          { src: prismRoomKitchen, alt: "White kitchen with an island and black stools" },
          { src: prismRestaurant, alt: "Restaurant with a dark green wall and red chairs" },
        ],
      },
      {
        title: "What it would cost",
        text: [
          "Prism gives a rough idea of what the furniture, the garden and the building would cost, and suggests swaps that fit a budget. The plan prints to scale, with a numbered list of everything in it.",
        ],
        pictures: [
          { src: prismCost, alt: "Cost estimate for a whole house" },
          { src: prismBudget, alt: "A budget of 3,000 dollars, and a cheaper wardrobe that brings the furniture down to it" },
          { src: prismPrint, alt: "Printed floor plan of a cabin with a numbered list and prices" },
        ],
      },
      {
        title: "On a phone",
        text: ["The editor, the 3D view and the walk all work on a phone too."],
        pictures: [
          { src: prismPhonePlan, alt: "Room plan on a phone" },
          { src: prismPhone3d, alt: "Room in 3D on a phone" },
          { src: prismPhoneWalk, alt: "Walking through a room on a phone" },
        ],
      },
      {
        title: "Who made what",
        text: [
          "Prism started as coursework for Human Computer Interaction at Plymouth, made by a group of six between February and March 2026. I made sign-in and the roles, set the project up, and worked on moving furniture and loading the 3D models faster.",
          "In December 2026 I went back to it on my own and added most of what you see here.",
        ],
      },
    ],
    facts: [
      { label: "My part", value: "Sign-in and roles in a group of six, then most of today’s app on my own" },
      { label: "When", value: "February to March 2026, and December 2026" },
      { label: "Built with", value: "Next.js, React, TypeScript, Three.js, Firebase" },
      { label: "Tests", value: "333" },
    ],
    links: [{ label: "Code on GitHub", href: "https://github.com/Chenul-Thenuwara/Human-computer-interaction" }],
    credits:
      "3D models are from Amazon Berkeley Objects (CC BY 4.0), makers on Objaverse (CC BY 4.0 or CC0) and Poly Haven (CC0).",
  },
  {
    slug: "it-portal",
    name: "IT portal",
    letter: "E",
    kind: "IT help desk for ten companies",
    line: "E is for everything that breaks in ten companies.",
    hint: "Click a red laptop to fix it.",
    summary:
      "The system people at Anunine Holdings use when something breaks or they need new equipment. I’m its only developer, from the first list of requirements to the rollout.",
    card: portalCard,
    lead: {
      src: portalBoard,
      alt: "Board of the IT portal with new, running and paused tickets",
      caption: "The people and tickets are made up.",
    },
    story: [
      {
        title: "What it’s for",
        text: [
          "Anunine Holdings is a group of ten companies with one IT team. Someone whose laptop won’t start opens a ticket here, sees when it should be fixed, and can rate the help afterwards. Someone who needs a new laptop asks for it in the same place.",
          "The clock on every ticket only runs during working hours, so a problem reported on Friday evening isn’t late by Saturday morning.",
        ],
        pictures: [
          { src: portalTickets, alt: "Page with a form for a new support ticket and a list of earlier ones" },
          { src: portalRequest, alt: "Form for asking for a monitor, next to earlier requests and where they stand" },
          { src: portalSignIn, alt: "Sign-in page of Anunine Holdings" },
        ],
      },
      {
        title: "On the other side",
        text: [
          "The IT team sees every ticket on one board and can tell at a glance what is new, who is working on it and how much time is left. Another page shows how fast tickets get an answer and what people thought of the help.",
        ],
        pictures: [
          { src: portalOverview, alt: "Overview with the number of open tickets and the free equipment" },
          { src: portalWaiting, alt: "Approved requests for equipment that wait for the IT team, each with its reason" },
          { src: portalAnswers, alt: "Page with the average time to answer and to solve a ticket" },
          { src: portalDark, alt: "The ticket board in dark mode" },
        ],
      },
      {
        title: "Keeping track of the equipment",
        text: [
          "The portal knows more than 25 types of equipment, who has each piece and when its warranty ends. When something changes hands it makes a handover document as a PDF, ready to sign. Lists can come in and go out as CSV files.",
          "It also keeps software licences and vendor invoices, and works out when each one has to be paid.",
        ],
        pictures: [
          { src: portalEquipment, alt: "List of laptops, monitors and other equipment with who has them" },
          { src: portalInvoices, alt: "List of vendor invoices that are paid, due or late", caption: "Sample invoices." },
          { src: portalHandover, alt: "Handover form for a laptop" },
          { src: portalItem, alt: "Form for adding a laptop to the inventory" },
          { src: portalLicence, alt: "Form for adding a software licence with its renewal date" },
          { src: portalInvoice, alt: "Form for uploading a vendor invoice in rupees" },
        ],
      },
      {
        title: "Five ways in",
        text: [
          "Employees, HR, IT, regional heads and the super admin each get their own part of the portal. Reminders go out by email at 8 every morning, a report follows every week, and urgent things land in Google Chat.",
        ],
      },
    ],
    facts: [
      { label: "My part", value: "Only developer" },
      { label: "For", value: "Anunine Holdings, where I work" },
      { label: "Built with", value: "Next.js, React, TypeScript, Firebase, Tailwind, Vitest" },
    ],
    links: [],
    credits: "The portal is private. The people, tickets, equipment and invoices in the lists are made up for these pictures.",
  },
  {
    slug: "nightstand",
    name: "Nightstand",
    letter: "N",
    kind: "Bedside clock for Android",
    line: "N lies down, like the phone does. On its side it turns into a bedside clock.",
    hint: "The time on the floor is your real time. The lamp works too.",
    summary:
      "Put an Android phone on charge on its side and Nightstand turns it into a bedside clock. It has five faces, a globe with real day and night, and a dim red mode for dark rooms.",
    card: standCard,
    lead: { src: standWorld, alt: "World clock with a globe showing day and night, and the time in four cities" },
    story: [
      {
        title: "Five faces",
        text: [
          "There is a digital clock with 13 fonts, an analogue one, a world clock, a sky that follows the sun, and one that floats around slowly. The globe on the world clock is lit the way the real sun lights it at that minute.",
        ],
        pictures: [
          { src: standDay, alt: "Clock over hills under a blue sky with the sun on its path" },
          { src: standSolar, alt: "Clock over a landscape at dusk with the path of the sun" },
          { src: standStars, alt: "The same hills at night with stars", caption: "One face, three times of day." },
          { src: standAnalog, alt: "Analogue clock with the date next to it" },
          { src: standOutline, alt: "Digital clock drawn as a thin blue outline" },
          { src: standFloat, alt: "Floating clock with round pink and purple digits" },
          { src: standFonts, alt: "Choosing a font and a colour for the digital clock" },
          { src: standNight, alt: "Clock in dim red on black", caption: "In a dark room it turns red and dims." },
        ],
      },
      {
        title: "More than the time",
        text: [
          "It shows what’s playing, with lyrics that follow the song, and has widgets for weather, calendar and more. In the last ten minutes before your alarm, a warm light rises from the bottom of the screen like the sun. The picture moves a little now and then, so the screen doesn’t burn in.",
          "There are no ads, no tracking and no account.",
        ],
        pictures: [
          { src: standPlaying, alt: "Music player with the cover, the title and large buttons" },
          { src: standWidgets, alt: "Clock and music widgets side by side" },
        ],
      },
      {
        title: "Setting it up",
        text: [
          "The settings start with a checklist, so you can see which permissions are still missing. You choose how long the phone has to lie still before the clock opens, which music app comes first, and which widgets go in the two stacks.",
        ],
        pictures: [
          { src: standSettings, alt: "Settings with a checklist of permissions" },
          { src: standSettingsMore, alt: "Settings for music, lyrics and widgets" },
        ],
      },
    ],
    facts: [
      { label: "My part", value: "All of it" },
      { label: "Started", value: "December 2026" },
      { label: "Built with", value: "Kotlin, Jetpack Compose, Material 3" },
      { label: "Needs", value: "Android 10 or newer" },
    ],
    links: [
      { label: "nightstand.dev", href: "https://nightstand.dev" },
      { label: "Code on GitHub", href: "https://github.com/Chenul-Thenuwara/StandBy" },
    ],
    credits: "Weather is from Open-Meteo. Nightstand has nothing to do with Apple or Google.",
  },
  {
    slug: "capelore",
    name: "Capelore",
    letter: "U",
    kind: "Marvel stories in order",
    line: "U is for unofficial: a guide to every Marvel story in order, since 1939.",
    hint: "Drag the ball through the years.",
    summary:
      "Where do you start with Marvel, and what comes next? Capelore puts the films, series, cartoons and comics in order and remembers where you are. I’m still working on it, so it isn’t out yet.",
    card: loreCard,
    lead: { src: loreProgress, alt: "Progress page in Capelore: 21 of 81 stories done, with milestones" },
    story: [
      {
        title: "What comes next",
        text: [
          "You choose what you want to follow: only the films, everything, or the 81 titles you need to understand the rest. Capelore shows the next one and keeps your place, also offline.",
          "It covers 273 films, shows and cartoons and 28 key comic stories, with 20 paths that follow one hero, team or event.",
        ],
        pictures: [
          { src: loreFollow, alt: "Choosing what to follow in Capelore on a phone" },
          { src: loreOrder, alt: "Choosing between release order, story order and only the essentials" },
          { src: loreDecade, alt: "All 43 titles of the 2000s ticked off at once", caption: "You can tick off a whole decade at once." },
          { src: lorePlanner, alt: "Planner that shows the date you’ll be caught up", caption: "Three a week, and you know the day you’re done." },
          { src: loreOwnOrder, alt: "An own order with three films in it" },
          { src: loreMilestones, alt: "List of milestones, from the first title to a week in a row" },
          { src: loreDiscover, alt: "Page with the connections map, the release calendar and a button that picks a title" },
        ],
      },
      {
        title: "How it all connects",
        text: [
          "The map draws a line between two stories when the same character is in both.",
        ],
        pictures: [
          { src: loreMap, alt: "Map with The Avengers in the middle and lines to related films" },
          { src: loreMapPhone, alt: "The same map on a phone in dark mode" },
        ],
      },
      {
        title: "With friends",
        text: [
          "You can see how far your friends are and race them to the end of a path. There are watch parties too, and discussions that stay hidden until you’ve seen the title.",
        ],
        pictures: [
          { src: loreFriends, alt: "Friends page with their progress, watch parties and a challenge" },
          { src: loreChallenge, alt: "Challenge between friends with a leaderboard" },
          { src: loreShare, alt: "Progress shown as a comic cover: 21 of 81 done", caption: "Your progress as a comic cover, to share." },
        ],
      },
      {
        title: "The front page",
        text: [
          "Capelore has its own website too, where a small hero pulls the whole story out of a knot.",
        ],
        pictures: [
          { src: loreFront, alt: "Front page of Capelore with a caped hero pulling at a tangled ball of lines" },
        ],
      },
    ],
    facts: [
      { label: "My part", value: "All of it" },
      { label: "Started", value: "December 2026, not released yet" },
      { label: "Built with", value: "Expo, React Native, TypeScript, Node, SQLite" },
    ],
    links: [],
    credits: "Capelore is unofficial and has nothing to do with Marvel or Disney. Posters belong to their owners.",
  },
  {
    slug: "easy-idama",
    name: "Easy Idama",
    letter: "L",
    kind: "Land for sale in Sri Lanka",
    line: "L is for land. Move an edge and the plot is measured again.",
    hint: "Drag a yellow dot.",
    summary:
      "An app for buying and selling land in Sri Lanka, in English, Sinhala and Tamil. We made the first version as a group of six at university, and I rebuilt it in December 2026.",
    card: idamaCard,
    lead: { src: idamaHome, alt: "Easy Idama home screen with featured land and houses" },
    story: [
      {
        title: "Finding land",
        text: [
          "You can search, or look at the map with prices on it. Each listing shows the price per perch next to what land usually costs in that area, and works out stamp duty and a loan before you call anyone.",
        ],
        pictures: [
          { src: idamaMap, alt: "Map with prices of land for sale" },
          { src: idamaSearch, alt: "Search results with land, houses and apartments" },
          { src: idamaFilters, alt: "Filters for price, size, type and district" },
          { src: idamaListing, alt: "Listing for land near Kandy with price and size" },
          { src: idamaTrends, alt: "Chart with the price per perch in Colombo" },
          { src: idamaTools, alt: "Loan repayment and stamp duty estimates for a listing" },
        ],
      },
      {
        title: "Trusting the seller",
        text: [
          "An admin looks at every listing before it goes up. Sellers can have their deed checked and get a Verified badge. Buyer and seller talk, make offers and agree on a viewing in the app, and it warns you about messages that look like a scam.",
        ],
        pictures: [
          { src: idamaSeller, alt: "Page of a seller with reviews and listings" },
          { src: idamaChats, alt: "List of chats about three properties" },
          { src: idamaChat, alt: "Chat with a viewing request and an offer" },
          { src: idamaCompare, alt: "Two properties compared side by side" },
        ],
      },
      {
        title: "Selling land",
        text: [
          "A listing takes up to ten photos, and a large block can be sold plot by plot. Buyers can also post what they’re looking for, and sellers who have a match hear about it.",
        ],
        pictures: [
          { src: idamaSell, alt: "Form for listing a property" },
          { src: idamaPlots, alt: "A large block of land divided into four plots" },
          { src: idamaWanted, alt: "Requests from buyers looking for land and houses" },
        ],
      },
      {
        title: "Made for here",
        text: [
          "You can switch the app to Sinhala or Tamil, and there is a dark mode. It asks which districts you like and puts those first. A short guide explains how buying land works in Sri Lanka, from checking the deed to signing with a notary.",
        ],
        pictures: [
          { src: idamaSinhala, alt: "Account page in Sinhala" },
          { src: idamaInterests, alt: "Choosing the types of property and the districts you like" },
          { src: idamaGuide, alt: "Guide with five steps for buying land" },
          { src: idamaDark, alt: "Home screen in dark mode" },
        ],
      },
      {
        title: "Who made what",
        text: [
          "The first version was coursework for Mobile Application Development in our second year. I made sign-up, sign-in and the map. The app and the website you see now are my rebuild.",
        ],
      },
    ],
    facts: [
      { label: "My part", value: "Sign-in and the map in a group of six, then the rebuild on my own" },
      { label: "When", value: "February 2025, and December 2026" },
      { label: "Built with", value: "Flutter, Firebase, OpenStreetMap, PayHere" },
    ],
    links: [{ label: "Website", href: "https://easy-idama.vercel.app" }],
    credits:
      "The people and listings in the pictures are made up. Map data © OpenStreetMap contributors. Photos are from Unsplash.",
  },
];

export const findProject = (slug: string) => projects.find((project) => project.slug === slug);
