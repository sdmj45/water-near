// Pure logic: turn one Overpass element (amenity=drinking_water etc.) into a point.
const nn = (v) => (v === '' || v === undefined ? null : v);

export function classify(tags) {
  if (tags.amenity === 'fountain') return 'fountain';
  if (tags.man_made === 'water_tap') return 'tap';
  if (tags.natural === 'spring') return 'point';
  if (tags.fountain || tags.man_made === 'drinking_fountain') return 'fountain';
  if (tags.bottle === 'yes') return 'tap';
  return 'point';
}

export function normaliseOsmElement(el) {
  const tags = el.tags || {};
  const lat = el.lat ?? el.center?.lat, lon = el.lon ?? el.center?.lon;
  if (typeof lat !== 'number' || typeof lon !== 'number') return null;
  // Not publicly usable, or explicitly not drinkable.
  if (tags.drinking_water === 'no' || tags.access === 'private' || tags.access === 'no') return null;
  const osmId = `${el.type}/${el.id}`;
  return {
    id: `osm:${osmId}`, osmId, lon, lat,
    type: classify(tags),
    model: null, address: null, available: null, outage: null,
    fee: nn(tags.fee), wheelchair: nn(tags.wheelchair), bottle: nn(tags.bottle),
    hours: nn(tags.opening_hours), seasonal: nn(tags.seasonal),
    name: nn(tags.name), operator: nn(tags.operator), checked: nn(tags.check_date ?? tags['survey:date']), indoor: nn(tags.indoor),
    sources: ['osm'],
  };
}

export const OVERPASS_QUERY = `[out:json][timeout:300];
area["ISO3166-1"="FR"][admin_level=2]->.fr;
(
  nwr["amenity"="drinking_water"](area.fr);
  nwr["amenity"="fountain"]["drinking_water"="yes"](area.fr);
  nwr["man_made"="water_tap"]["drinking_water"="yes"](area.fr);
  nwr["natural"="spring"]["drinking_water"="yes"](area.fr);
);
out center tags;`;
