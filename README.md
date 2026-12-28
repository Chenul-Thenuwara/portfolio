# chenul-thenuwara.tech

My portfolio. The first screen is my name built as six rooms, seen from above. Each letter is one project, and your mouse is the lamp.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Change things

- Projects: `src/data/projects.ts`, with pictures in `public/images/projects/`
- Work, study and volunteering: `src/data/life.ts`
- Trips: `src/data/trips.ts`. A trip shows up once it has a photo.
- The rooms: `src/components/rooms/`. `letters.ts` has the floor plans and furniture, `engine.ts` draws the light and shadows, and `stage.ts` moves the camera while you scroll.

Built with Next.js, React and Tailwind. The rooms are drawn on a plain canvas.
