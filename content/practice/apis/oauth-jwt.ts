import type { Question } from "@tintelix/schema";

export const oauthJwtQuestions: Question[] = [
  {
    id: "oauth-code-flow",
    lesson: "api-oauth-jwt",
    step: "use-it",
    level: 2,
    type: "order",
    prompt: "Put Kabir's sign-in, up to the app's first call for his orders, in order.",
    items: ["The browser goes to /authorize with a code_challenge", "Kabir signs in at the sign-in server", "The browser comes back to the app with a one-time code", "The app posts the code and its code_verifier to /oauth/token", "The app sends Authorization: Bearer with its request"],
    why: "The code alone is useless without the verifier behind the challenge (PKCE). The access token it buys then rides on every request.",
  },
  {
    id: "oauth-token-life",
    lesson: "api-oauth-jwt",
    step: "no-lookup",
    level: 2,
    type: "tradeoff",
    prompt: "How long should the shop's access tokens last?",
    options: [
      { text: "About an hour, with a refresh token for longer", why: "A stolen token works only briefly, and Kabir isn't asked to sign in again." },
      { text: "A month, so Kabir hardly ever signs in", why: "The API checks tokens without a lookup, so a stolen one can't be cancelled: it works for a month." },
      { text: "One minute, with no refresh token", why: "Safe, but Kabir has to sign in again every minute." },
    ],
    answer: 0,
  },
  {
    id: "oauth-scope",
    lesson: "api-oauth-jwt",
    step: "scopes",
    level: 2,
    type: "choice",
    prompt: "Kabir's valid token carries the scope orders:read profile. What does PATCH /v1/me get?",
    options: ["403: the token lacks profile:write", "401: the token isn't valid any more", "200: it's Kabir's own profile"],
    answer: 0,
    why: "The token is valid, so not 401; it just isn't allowed to change the profile. The reply names the scope it needs.",
  },
];
