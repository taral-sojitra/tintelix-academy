import type { Question } from "@tintelix/schema";

export const apiGatewayQuestions: Question[] = [
  {
    id: "gateway-request-path",
    lesson: "api-gateway",
    step: "front-door",
    level: 1,
    type: "order",
    prompt: "Put what happens to an app's request at an API gateway in order.",
    items: ["The app sends the request to the gateway", "The gateway checks the sign-in token and the caller's rate limit", "It routes the request to a service by its path", "It passes the service's answer back to the app"],
    why: "Sign-in and limits are checked once, at the front door, and the services trust the gateway. The price is one more hop, about 2 ms a request.",
  },
  {
    id: "gateway-aggregate",
    lesson: "api-gateway",
    step: "aggregate",
    level: 2,
    type: "choice",
    prompt: "The home screen needs 2 rounds of calls. Why let the gateway make them and send back one answer?",
    options: ["The calls cross the fast internal network, not the phone's slow one", "Each service answers faster when the gateway calls it", "The gateway keeps a copy of each user's home screen"],
    answer: 0,
    why: "Each round over the phone network costs a 100 ms round trip. The gateway makes them over the internal network, so the phone makes 1 call and the screen takes 144 ms instead of 244.",
  },
  {
    id: "gateway-keep-thin",
    lesson: "api-gateway",
    step: "fleet",
    level: 3,
    type: "tradeoff",
    prompt: "Every request passes through the gateway, so a team wants to put order pricing in it. What do you say?",
    options: [
      { text: "Keep the gateway thin: pricing belongs in the Orders service", why: "A gateway that prices orders becomes a monolith every team must change, sitting in the one place every request touches." },
      { text: "Fine: it saves a call to Orders on every order", why: "It saves one hop, but every pricing change becomes a gateway deploy, and a pricing bug can break every request." },
      { text: "Move all the business logic into it, so it all lives in one place", why: "That rebuilds the monolith in the riskiest possible spot." },
    ],
    answer: 0,
  },
];
