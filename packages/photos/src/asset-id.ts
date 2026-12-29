import { AssetId } from "@magpiecut/core";
import type { MediaSource } from "@magpiecut/core";

const cloudPrefix = "photos:";
const localPrefix = "photos-local:";
const diskPrefix = "disk:";

/**
 * Our ID says where the item is, so it can be found again after a restart without a database. It
 * uses the cloud identifier when there is one, because that also works on the user's next Mac.
 */
export const assetIdOf = (source: MediaSource): AssetId => {
  if (source._tag === "Disk") {
    return AssetId.make(`${diskPrefix}${source.path}`);
  }
  return AssetId.make(
    source.cloudIdentifier === undefined
      ? `${localPrefix}${source.localIdentifier}`
      : `${cloudPrefix}${source.cloudIdentifier}`,
  );
};

type Lookup = {
  readonly identifier: string;
  readonly place: "cloud" | "disk" | "local";
};

/** Where to look for an item, and what for. Undefined when the ID is not one of ours. */
export const lookupOf = (id: AssetId): Lookup | undefined => {
  if (id.startsWith(cloudPrefix)) {
    return { identifier: id.slice(cloudPrefix.length), place: "cloud" };
  }
  if (id.startsWith(localPrefix)) {
    return { identifier: id.slice(localPrefix.length), place: "local" };
  }
  return id.startsWith(diskPrefix)
    ? { identifier: id.slice(diskPrefix.length), place: "disk" }
    : undefined;
};
