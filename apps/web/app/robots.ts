import type { MetadataRoute } from "next";
import { SITE_URL } from "./site";

/** Every page may be crawled except the API lessons' practice sandbox, which only answers the lessons' own requests. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/sandbox/" },
    sitemap: new URL("/sitemap.xml", SITE_URL).href,
  };
}
