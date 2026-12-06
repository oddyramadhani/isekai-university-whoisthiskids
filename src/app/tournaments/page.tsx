import React from "react";
import TournamentsClient from "@/components/TournamentsClient";

export const metadata = {
  title: "Turnamen Mingguan · Isekai University",
  description:
    "Ikuti turnamen bracket 1v1 Isekai University dengan tema karakter berbeda di setiap babak dan tonton pertandingan secara langsung.",
};

export default function TournamentsPage() {
  return <TournamentsClient />;
}
