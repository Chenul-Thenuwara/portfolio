import { trips } from "@/data/trips";
import BlockWord from "./rooms/BlockWord";
import Slab from "./rooms/Slab";

/** Trips that have a photo. Without any, the section stays away. */
export default function Journal() {
  const ready = trips.filter((trip) => trip.photo);
  if (!ready.length) return null;
  return (
    <section className="block" id="trips">
      <BlockWord>Trips</BlockWord>
      <div className="two-up">
        {ready.map(({ title, place, when, text, photo }) => (
          <article key={title}>
            {photo && <Slab picture={photo} sizes="(max-width: 760px) 92vw, 560px" />}
            <h3>{title}</h3>
            <p className="small">
              {place}, {when}
            </p>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
