export function brokerTienePlantilla(broker) {
  return (broker?.plantillas || []).some((plantilla) => (plantilla.monedas || []).length > 0);
}

export function resolverVersionPlantilla(plantillas, fecha) {
  if (!Array.isArray(plantillas) || !fecha) return null;
  const candidates = plantillas
    .filter((item) => item.vigente_desde <= fecha)
    .sort((a, b) => {
      if (a.vigente_desde !== b.vigente_desde) return a.vigente_desde < b.vigente_desde ? 1 : -1;
      return Number(b.version) - Number(a.version);
    });
  return candidates[0] || null;
}

export function resolverPlantilla(plantillas, fecha, moneda) {
  if (!moneda) return null;
  const version = resolverVersionPlantilla(plantillas, fecha);
  if (!version) return null;
  const tarifa = (version.monedas || []).find((item) => item.moneda === moneda);
  if (!tarifa) return null;
  return {
    id: version.id,
    nombre: version.nombre,
    version: version.version,
    vigente_desde: version.vigente_desde,
    ...tarifa,
  };
}
