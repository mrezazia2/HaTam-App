import {propertyBuildingYear} from "../mobile/property-filters.ts";

function detailsOf(raw: string): Record<string, unknown> | null {
  try {
    const data = JSON.parse(raw);
    return data && typeof data === "object" && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

export function editFields(raw: string) {
  const data = detailsOf(raw);
  return {
    description: data ? String(data.description ?? "") : raw,
    buildingYear: String(propertyBuildingYear(data ?? {}) ?? ""),
    parking: Array.isArray(data?.amenities) ? (data.amenities.includes("پارکینگ") ? "yes" : "no") : "",
  };
}

export function mergeFields(raw: string, form: Record<string, string>) {
  const data = detailsOf(raw);
  const before = editFields(raw);
  if (!data && !form.buildingYear && !form.parking) return form.description;
  const result: Record<string, unknown> = {...data, description: form.description};
  if (form.buildingYear !== before.buildingYear) {
    result.buildYear = result.buildingYear = Number(form.buildingYear) || null;
    delete result.age;
    delete result.buildingAge;
  }
  if (form.parking && form.parking !== before.parking) {
    const amenities = Array.isArray(data?.amenities) ? data.amenities : [];
    result.amenities = form.parking === "yes" ? [...amenities, "پارکینگ"] : amenities.filter(x => x !== "پارکینگ");
  }
  return JSON.stringify(result);
}
