// File: src/app/watch/page.tsx
import FilmPage, { filmMetadata } from "@/components/FilmPage";
import { FIND_FILM } from "@/lib/film";

export const metadata = filmMetadata(FIND_FILM, "Watch the LaunchLayer film");
export default function WatchPage() { return <FilmPage film={FIND_FILM} />; }
