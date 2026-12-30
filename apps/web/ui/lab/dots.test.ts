import { evaluate, recipeRush } from "@tintelix/content/lab";
import { dotRoutes } from "./dots";

describe("Design Lab dots", () => {
  it("routes reads through the cache and writes to the database, weighted by the model's shares", () => {
    const r = evaluate(recipeRush.reference, recipeRush.traffic);
    const routes = dotRoutes(r);
    expect(routes.map((x) => [x.kind, x.links, x.stopAt])).toEqual([
      ["hit", ["users>lb", "lb>app", "app>cache"], null],
      ["miss", ["users>lb", "lb>app", "app>cache", "app>db"], null],
      ["write", ["users>lb", "lb>app", "app>db"], null],
    ]);
    [5400 / 6300, 600 / 6300, 300 / 6300].forEach((w, i) => expect(routes[i]!.weight).toBeCloseTo(w, 12));
    expect(dotRoutes({ ok: false, problem: "x" })).toEqual([]);
  });

  it("stops a class at the overloaded part and marks it as failing", () => {
    const r = evaluate(recipeRush.start, recipeRush.traffic);
    const routes = dotRoutes(r);
    const fail = routes.filter((x) => x.kind === "fail");
    expect(fail.map((x) => [x.links, x.stopAt])).toEqual([
      [["users>app"], "app"],
      [["users>app"], "app"],
    ]);
    const total = routes.reduce((s, x) => s + x.weight, 0);
    expect(total).toBeCloseTo(1, 9);
    expect(fail.reduce((s, x) => s + x.weight, 0)).toBeCloseTo(1 - 1600 / 6300, 9);
    expect(routes.filter((x) => x.kind === "read")[0]!.links).toEqual(["users>app", "app>db"]);
  });
});
