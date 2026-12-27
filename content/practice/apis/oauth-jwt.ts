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
    id: "oauth-expired",
    lesson: "api-oauth-jwt",
    step: "expired",
    level: 2,
    type: "tradeoff",
    prompt: "Kabir is using the app when its access token expires. What should the app do?",
    options: [
      { text: "Swap its refresh token for a new pair", why: "Kabir carries on without noticing: that's what refresh tokens are for." },
      { text: "Send Kabir back to the sign-in page", why: "It works, but it interrupts him for no reason while a refresh token could do it." },
      { text: "Set a later exp in the token's payload", why: "The signature no longer matches the edited payload, so the API answers 401." },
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
