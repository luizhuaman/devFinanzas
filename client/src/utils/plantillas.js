export function resolverPlantilla(plantillas, fecha) {
  if (!Array.isArray(plantillas) || !fecha) return null;
  const candidates = plantillas
    .filter((item) => item.vigente_desde <= fecha)
    .sort((a, b) => {
      if (a.vigente_desde !== b.vigente_desde) return a.vigente_desde < b.vigente_desde ? 1 : -1;
      return Number(b.version) - Number(a.version);
    });
  return candidates[0] || null;
}
