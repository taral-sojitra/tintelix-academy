import type { Lesson } from "@tintelix/schema";

export const boundariesCheatsheet: Lesson["cheatsheet"] = [
  {
    heading: "Split by capability",
    text: ["One service per thing the business does (Orders, Payments, Stock, Shipping), owning its rules and data end to end. Split by layer, every change touches all {layerServices} services: {layerDeploys} deploys for {changesPerWeek} changes, against {capDeploys} split by capability."],
  },
  {
    heading: "Bounded contexts",
    text: ["From domain-driven design: a boundary inside which a word, and the model behind it, keeps one meaning. One shared Product has {sharedFields} fields; each context needs at most {contextFields}. Contexts share ids, such as a SKU, not models."],
  },
  {
    heading: "Signs the lines are wrong",
    text: ["Changes that need two teams, services that always deploy together, chatty calls between two services, a shared table. Fix it by moving the code or merging the services. Start with a modular monolith and split once a line holds."],
  },
];
