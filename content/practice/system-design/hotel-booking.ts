import type { Question } from "@tintelix/schema";

export const hotelBookingQuestions: Question[] = [
  {
    id: "hotel-race",
    lesson: "hotel-booking",
    step: "race",
    level: 1,
    type: "number",
    prompt: "A booking site takes 400,000 bookings a day by checking for overlaps and then inserting. If 2 of every 1,000 bookings are the second guest to take a room another guest is booking for the same nights at the same moment, and both go through, how many rooms a day are sold twice?",
    answer: 800,
    unit: "rooms a day",
    trap: 400,
    why: "Each second guest is one room sold twice: 2 in 1,000 of 400,000 is 800. Both guests check, both see the room free because neither has inserted yet, and both insert.",
    model: { inputs: { mode: 2 }, output: "doubleBookings" },
  },
  {
    id: "hotel-refuse",
    lesson: "hotel-booking",
    step: "refuse",
    level: 3,
    type: "tradeoff",
    prompt: "How do you make sure two guests are never given the same room for overlapping nights?",
    options: [
      { text: "Let the database refuse: an exclusion constraint, or a lock on the room", why: "The losing insert fails and that guest gets another room. Only guests after the same room wait, and every code path is covered, even ones written later." },
      { text: "Check for overlapping bookings in the app, then insert the new one", why: "Two guests can both check before either inserts, so both see the room free and both book it." },
      { text: "Run each booking in a snapshot-isolation transaction", why: "Each guest's check sees a snapshot without the other's insert, so both still succeed." },
    ],
    answer: 0,
  },
  {
    id: "hotel-search",
    lesson: "hotel-booking",
    step: "search",
    level: 2,
    type: "choice",
    prompt: "Searches outnumber bookings 50 to 1 and may be a few seconds stale. How should searches be served?",
    options: ["From an availability cache, with booking still checking the database", "From the database, with the same exact check that booking uses", "From the cache, and let each booking trust the cache's answer as well"],
    answer: 0,
    why: "With 95% of searches from the cache, the database sees only about 46 search reads a second. Booking can't be stale, so it checks the database itself.",
  },
];
