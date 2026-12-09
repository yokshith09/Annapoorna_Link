// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Listing, Offer, Task } from "../types/api";

// A donor, a kitchen and a volunteer, each in their own tab, run one rescue in mock mode:
// food posted in the browser must reach the kitchens and then the volunteer.
const tokenFor = (sub: string) => "mock." + btoa(JSON.stringify({ sub })) + ".mock";
const SRI_SAI = tokenFor("user-sri-sai");
const ASHA = tokenFor("user-asha");
const ANNADANAM = tokenFor("user-annadanam");
const RAVI = tokenFor("user-ravi");

async function api() {
  const { handleMockRequest } = await import("./handlers");
  return (method: "GET" | "POST", path: string, body: unknown, token: string) =>
    handleMockRequest(method, path, body, token);
}

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
});

const now = Date.now();
const POST = {
  items: [
    { name: "Veg biryani", category: "rice_dish", qty_meals: 30 },
    { name: "Dal", category: "curry", qty_meals: 10 },
  ],
  storage: "hot",
  cooked_at: new Date(now - 10 * 60_000).toISOString(),
  pickup_by: new Date(now + 60 * 60_000).toISOString(),
  veg: true,
  allergens: [],
  posted_in_ms: 20_000,
};

describe("food posted in this browser runs end to end", () => {
  it("is offered to the kitchens, claimed by one, and delivered by Ravi with both codes", async () => {
    const call = await api();
    const posted = (await call("POST", "/api/listings", POST, SRI_SAI)).body as Listing;
    expect(posted.pickup_code).toMatch(/^\d{4}$/);

    // Both demo kitchens can take veg food, so both get an offer, with its distance.
    const ashaOffer = ((await call("GET", "/api/offers", undefined, ASHA)).body as Offer[]).find(
      (o) => o.listing.id === posted.id,
    );
    const annOffer = ((await call("GET", "/api/offers", undefined, ANNADANAM)).body as Offer[]).find(
      (o) => o.listing.id === posted.id,
    );
    expect(ashaOffer?.status).toBe("open");
    expect(annOffer?.status).toBe("open");
    expect(annOffer!.distance_km).toBeGreaterThan(0);
    expect(annOffer!.listing.pickup_code).toBeUndefined();

    // Annadanam accepts first; Asha's offer closes.
    const accepted = await call("POST", `/api/offers/${annOffer!.id}/accept`, undefined, ANNADANAM);
    expect(accepted.status).toBe(200);
    const ashaAfter = (await call("GET", "/api/offers", undefined, ASHA)).body as Offer[];
    expect(ashaAfter.some((o) => o.listing.id === posted.id)).toBe(false);

    // Ravi starts free, sees the task with its food, and takes it.
    const tasks = (await call("GET", "/api/tasks", undefined, RAVI)).body as Task[];
    expect(tasks.every((t) => t.status === "open")).toBe(true);
    const task = tasks.find((t) => t.listing.id === posted.id)!;
    expect(task.listing.items.map((i) => i.name)).toEqual(["Veg biryani", "Dal"]);
    expect((await call("POST", `/api/tasks/${task.id}/accept`, undefined, RAVI)).status).toBe(200);

    const pickup = await call("POST", `/api/tasks/${task.id}/pickup`, { code: posted.pickup_code }, RAVI);
    expect(pickup.status).toBe(200);
    const kitchenView = ((await call("GET", "/api/listings", undefined, ANNADANAM)).body as Listing[]).find(
      (l) => l.id === posted.id,
    )!;
    const deliver = await call(
      "POST",
      `/api/tasks/${task.id}/deliver`,
      { code: kitchenView.delivery_code, meals_delivered: 40 },
      RAVI,
    );
    expect(deliver.status).toBe(200);
    expect((deliver.body as Listing).status).toBe("delivered");
  });
});
