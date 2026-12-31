import type { MetadataRoute } from "next";
import { SITE_LINE } from "./site";

/** What "Add to home screen" shows: the name, the logo and Warm's colours. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Tintelix",
    short_name: "Tintelix",
    description: SITE_LINE,
    start_url: "/",
    display: "standalone",
    theme_color: "#e0602f",
    background_color: "#f6efe3",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
