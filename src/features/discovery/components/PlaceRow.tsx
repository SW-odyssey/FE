import { LocalIcon } from "../../../components/ui/LocalIcon";
import type { DiscoveryController } from "../hooks/useDiscoveryController";
import type { LocalPlace } from "../model";
import { Photo, type SheetThumbnail } from "./PlacePhoto";
export function renderPlaceRow(
  model: Pick<
    DiscoveryController,
    "openPlace" | "view" | "mapId" | "name" | "kind" | "areaName"
  >,
  p: LocalPlace,
  onClick = () => model.openPlace(p),
  small = false,
  thumbnail?: SheetThumbnail,
) {
  const { view, mapId, name, kind, areaName } = model;
  const area = areaName(p.area);
  return (
    <button
      key={p.id}
      className={`local-place-row ${small ? "is-small" : ""} ${view === "map" && mapId === p.id ? "is-selected" : ""}`}
      aria-current={view === "map" && mapId === p.id ? "true" : undefined}
      onClick={onClick}
    >
      <Photo
        place={p}
        thumbnail={thumbnail}
        caption={(attribution) => (
          <span className="local-place-info">
            <strong>{name(p)}</strong>
            {/* Same order and separator as the carousel and the detail. */}
            <span>{area ? `${area} · ${kind(p)}` : kind(p)}</span>
            {attribution}
          </span>
        )}
      />
      <LocalIcon name="chevron-right" size={16} />
    </button>
  );
}
