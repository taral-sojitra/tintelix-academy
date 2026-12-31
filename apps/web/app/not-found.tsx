import type { Metadata } from "next";
import Link from "next/link";
import { NOT_FOUND } from "./site";

export const metadata: Metadata = NOT_FOUND;

export default function NotFound() {
  return (
    <main className="page narrow center">
      <p className="eyebrow">404</p>
      <h1>That page isn't here</h1>
      <p className="lead">The address may be mistyped, or the page may have moved.</p>
      <Link className="btn primary" href="/">
        Back to all subjects
      </Link>
    </main>
  );
}
