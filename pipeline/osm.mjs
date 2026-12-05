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

// Metropolitan regions. One query per region keeps each Overpass request small.
const iso = (c) => `["ISO3166-2"="${c}"]`;
export const REGIONS = [
  ...['FR-ARA', 'FR-BFC', 'FR-BRE', 'FR-GES', 'FR-HDF', 'FR-IDF', 'FR-NOR', 'FR-NAQ', 'FR-OCC', 'FR-PDL', 'FR-PAC'].map((c) => ({ name: c, filter: iso(c) })),
  { name: 'FR-CVL', bbox: '46.30,0.05,48.95,3.15' },
  { name: 'Corse', bbox: '41.30,8.50,43.05,9.60' },
];

export const regionQuery = (r) => {
  const sel = r.bbox ? `(${r.bbox})` : '(area.a)';
  return `[out:json][timeout:240];
${r.bbox ? '' : `area${r.filter}->.a;\n`}(
  nwr["amenity"="drinking_water"]${sel};
  nwr["amenity"="fountain"]["drinking_water"="yes"]${sel};
  nwr["man_made"="water_tap"]["drinking_water"="yes"]${sel};
  nwr["natural"="spring"]["drinking_water"="yes"]${sel};
);
out center tags;`;
};
