# chenul-thenuwara.tech

My portfolio. The first screen is my name, built as six rooms and seen from above. Each letter is something I made, your mouse is the lamp, and people follow it around.

**See it live: [www.chenul-thenuwara.tech](https://www.chenul-thenuwara.tech)**

![My name as six rooms seen from above: a cinema, a home, an office, a bedroom, a story track and a garden](docs/first-screen.jpg)

When you scroll, you fly from one letter into the next.

![Flying from the whole name into the cinema and on to the house](docs/scroll.webp)

## The six rooms

Every room has something to try, and leads to the page of its project.

| ![The letter C as a cinema](docs/room-c.jpg) | ![The letter H as a home](docs/room-h.jpg) | ![The letter E as an office](docs/room-e.jpg) |
| :-- | :-- | :-- |
| **C is for Cineora**, a cinema at home. Click the screen to change the film. | **H is for Prism**, where you draw and furnish a home. Click a lamp to switch it on or off. | **E is for the IT portal** we use at work. Click a red laptop to fix it. |
| ![The letter N lying on its side as a bedroom](docs/room-n.jpg) | ![The letter U as a track with a red ball](docs/room-u.jpg) | ![The letter L as a garden](docs/room-l.jpg) |
| **N is for Nightstand**, a bedside clock. The time on the floor is your real time. | **U is for Capelore**, an unofficial guide to every Marvel story. Drag the ball through the years. | **L is for Easy Idama**, for finding and selling land. Drag an edge and the plot is measured again. |

## Festivals

The site dresses up for 22 festivals and holidays, and almost all of them come with a small game.

| ![Christmas, with snow and a tree](docs/festival-christmas.jpg) | ![Lunar New Year, with a dragon between the letters](docs/festival-lunar-new-year.jpg) |
| :-- | :-- |
| **Christmas.** Push a snowball with your lamp until it's large, then roll it into the others. | **Lunar New Year.** The dragon follows your lamp, and every pearl makes it longer. |
| ![Diwali, with small lamps in the dark](docs/festival-diwali.jpg) | ![Halloween, with pumpkins in the dark](docs/festival-halloween.jpg) |
| **Diwali.** Light the small lamps with yours, and the pattern on the ground grows. | **Halloween.** The pumpkins only move when your lamp is somewhere else. |

You don't have to wait for the day. Add `?festival=halloween` to the address to see one, or `?festival=none` to see the site without any.

## Dark, and on a phone

The site is light, and turns dark when your device asks for it. On a phone your finger is the lamp.

![The first screen in the dark](docs/dark.jpg)

<p align="center">
  <img src="docs/phone.webp" width="720" alt="Three phones: the first screen, the bedroom of Nightstand, and Christmas">
</p>

## How it works

- The rooms are drawn with WebGL 2, without any 3D or animation library. The code for it is in this repo, shaders included.
- The graphics card keeps the walls and the furniture. For each picture it only gets the camera, the lamp and the colours, so there is little to do while you scroll.
- Light and shadows are worked out from where your lamp is.
- All text is normal text on the page. The site also works with a keyboard, with less motion, and on devices that can't draw the rooms.

Built with [Next.js](https://nextjs.org) 16, React 19, TypeScript and Tailwind CSS 4.

## Run it

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

| Command | What it does |
| :-- | :-- |
| `npm run dev` | Starts the site and shows your changes right away |
| `npm run build` | Makes the finished site |
| `npm start` | Runs the finished site |
| `npm run lint` | Checks the code |

## Where things are

| To change | Look in |
| :-- | :-- |
| Projects | `src/data/projects.ts` for the six letters and `src/data/more.ts` for all others, with pictures in `public/images/projects/` |
| Work, study and volunteering | `src/data/life.ts` |
| Trips | `src/data/trips.ts`. A trip shows up once it has a photo. |
| Festival dates and texts | `src/data/festivals.ts`. Dates that move from year to year are filled in for 2027 and 2028. |
| Festival colours and games | `src/components/festivals/` |
| Floor plans and furniture | `src/components/rooms/letters.ts` |
| Light, shadows and drawing | `src/components/rooms/engine.ts`, `solids.ts` and `paint.ts` |
| Scrolling and the camera | `src/components/rooms/stage.ts` and `wheel.ts` |
