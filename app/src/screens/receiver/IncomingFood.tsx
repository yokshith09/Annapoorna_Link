import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { ReceiverHistoryItem, Status } from "../../types/api";
import { useLiveRefetch } from "../../hooks/useLiveEvents";
import { useT } from "../../i18n";
import { getReceiverHistory } from "../../services/api";
import { Card } from "../../components/ui/Card";
import { Icon } from "../../components/ui/Icon";
import { StatusSteps } from "../../components/food/FoodBits";
import { MealsBadge } from "../../components/food/ListingCard";
import { itemsTitle } from "../../components/food/format";
import { orgArea, orgName } from "../../mocks/fixtures";

const ACTIVE_STATUSES: Status[] = ["claimed", "volunteer_assigned", "picked_up"];

/**
 * "On its way to you": food this kitchen has claimed, with its progress and the delivery code
 * to show the volunteer on arrival. Also alerts once if an active claim is cancelled by the donor.
 */
export function IncomingFood() {
  const { t } = useT();
  const [items, setItems] = useState<ReceiverHistoryItem[]>([]);
  const seenActive = useRef(new Set<string>());
  const [dismissedCancelled, setDismissedCancelled] = useState<string[]>([]);

  const load = useCallback(
    () =>
      getReceiverHistory()
        .then((data) => setItems(data))
        .catch(() => undefined), // the offers below still work; retry on the next update
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  useLiveRefetch(() => void load());

  const active = items.filter(
    (item) =>
      item.offer_status === "accepted" && ACTIVE_STATUSES.includes(item.listing.status),
  );
  const justCancelled = items.filter(
    (item) =>
      item.listing.status === "cancelled" &&
      seenActive.current.has(item.listing.id) &&
      !dismissedCancelled.includes(item.listing.id),
  );
  useEffect(() => {
    active.forEach((item) => seenActive.current.add(item.listing.id));
  });

  if (active.length === 0 && justCancelled.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      {justCancelled.length > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl bg-chilli-50 p-3 font-medium text-chilli-700"
        >
          <p className="flex-1">{t("receiver.incoming.cancelledGone")}</p>
          <button
            type="button"
            onClick={() =>
              setDismissedCancelled((prev) => [
                ...prev,
                ...justCancelled.map((i) => i.listing.id),
              ])
            }
            aria-label={t("post.dismiss")}
            className="-m-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-xl leading-none hover:bg-chilli-100"
          >
            ×
          </button>
        </div>
      )}
      {active.length > 0 && (
        <>
          <h2 className="text-lg font-bold text-ink">{t("receiver.incoming.title")}</h2>
          <ul className="grid gap-4 lg:grid-cols-2">
            {active.map((item) => {
              const { listing } = item;
              const linkable =
                item.offer_id.startsWith("off-") || item.offer_id.startsWith("ofr-");
              const card = (
                <Card className="flex flex-col gap-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col">
                      <h3 className="font-bold leading-snug text-ink">{itemsTitle(listing)}</h3>
                      <p className="text-sm text-ink/70">
                        {orgName(listing.donor_org)} · {orgArea(listing.donor_org)}
                      </p>
                    </div>
                    <MealsBadge meals={listing.total_meals} />
                  </div>
                  <StatusSteps status={listing.status} />
                  {listing.volunteer && (
                    <p className="flex items-center gap-2 text-sm text-ink/80">
                      <Icon name="bike" className="h-4 w-4 text-leaf-700" />
                      {t("receiver.incoming.volunteer", { name: listing.volunteer })}
                    </p>
                  )}
                  {listing.delivery_code && (
                    <div className="flex items-center justify-between gap-3 rounded-xl bg-leaf-50 p-3">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-leaf-900">
                          {t("receiver.offer.deliveryCode")}
                        </span>
                        <span className="text-xs text-leaf-900/80">
                          {t("receiver.offer.deliveryCodeHint")}
                        </span>
                      </div>
                      <span
                        aria-label={listing.delivery_code.split("").join(" ")}
                        className="font-mono text-3xl font-bold tracking-[0.2em] text-leaf-800"
                      >
                        {listing.delivery_code}
                      </span>
                    </div>
                  )}
                </Card>
              );
              return (
                <li key={listing.id}>
                  {linkable ? (
                    <Link to={`/receiver/offers/${item.offer_id}`} className="block rounded-2xl">
                      {card}
                    </Link>
                  ) : (
                    card
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
