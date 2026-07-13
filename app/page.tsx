import type { Metadata } from "next";
import MapExperience from "./MapExperience";

export const metadata: Metadata = {
  title: "Travel Passport Armenia Map",
  description: "Interactive Armenia travel passport map with places, stamps, stickers, and Google Maps directions.",
};

export default function Home() {
  return <MapExperience />;
}
