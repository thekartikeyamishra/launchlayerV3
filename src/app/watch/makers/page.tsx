// File: src/app/watch/makers/page.tsx
import FilmPage, { filmMetadata } from "@/components/FilmPage";
import { MADE_FILM } from "@/lib/film";

export const metadata = filmMetadata(MADE_FILM, "Made something? Watch how people find it");
export default function MakersFilmPage() { return <FilmPage film={MADE_FILM} />; }
