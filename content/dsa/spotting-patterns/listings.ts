import { listings as binarySearch } from "../binary-search/listings";
import { listings as hashing } from "../hashing/listings";
import { listings as heaps } from "../heaps/listings";
import { listings as slidingWindow } from "../sliding-window/listings";
import { listings as twoPointers } from "../two-pointers/listings";

/** Lesson 23's listings are the earlier lessons' own, so a guess is checked against the code that lesson taught. */
export const listings = {
  inward: twoPointers.inward,
  "every-pair": hashing["every-pair"],
  "one-pass": hashing["one-pass"],
  window: slidingWindow.window,
  "top-k": heaps["top-k"],
  binary: binarySearch.binary,
};
