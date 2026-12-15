require('dotenv').config();
const { pool, query } = require('../config/db');
const { runMigrations } = require('../db/migrate');

const NOTICIAS = [
  {
    simbolo: 'SCOTIAC1',
    fuente: 'Semana Económica',
    fecha: '2026-12-14',
    categoria: 'Empresas',
    titulo:
      'Scotiabank proyectó que las ventas de cemento crecerán cerca de 10% al cierre del 2026',
    resumen:
      'Entre enero y noviembre, el despacho nacional de cemento sumó 13 millones de TM, 10.4% más que en igual periodo del 2025, según datos de la Asociación Peruana de Cemento (Asocem). Para el 2027, Scotiabank estimó que el consumo de cemento anotará un avance de 5%.',
  },
  {
    simbolo: 'INVCENC1',
    fuente: 'Gestión',
    fecha: '2026-12-14',
    categoria: 'Empresas',
    titulo:
      'Grupo Centenario ‘estrena suelo’: la plaza a la que llegará por primera vez con sus lotes',
    resumen:
      'Tras crecer en ventas este año, su negocio de desarrollo urbano alista un cambio de mapa para el 2027. ¿Qué ciudades suma?',
  },
  {
    simbolo: 'INRETCI',
    fuente: 'Gestión',
    fecha: '2026-12-14',
    categoria: 'Empresas',
    titulo:
      'InRetail alista compra de acciones de Intercorp en Oechsle y Promart por US$ 355 millones',
    resumen:
      'El directorio de InRetail aprobó una potencial compra de acciones de las empresas que operan Oechsle, Promart Perú y Promart Ecuador. La operación…',
  },
  {
    simbolo: 'BAP',
    fuente: 'Gestión',
    fecha: '2026-12-14',
    categoria: 'Empresas',
    titulo:
      'Dólar global y el sol peruano: perspectivas para el 2027, según Credicorp Capital',
    resumen:
      'Las razones que sustentan la proyección del tipo de cambio para el próximo año. Entre ellas, las perspectivas del cobre y los fundamentos fiscales.',
  },
  {
    simbolo: null,
    fuente: 'RPP',
    fecha: '2026-12-14',
    categoria: 'Economía',
    titulo:
      'Miguel Jaramillo: En enero presentaremos el primer set de propuestas contra la informalidad; la pregunta es por qué Perú tiene más que países similares',
    resumen:
      'El ministro de Economía adelantó que en enero se presentará un paquete de propuestas para reducir la informalidad laboral y empresarial en el país.',
  },
  {
    simbolo: null,
    fuente: 'RPP',
    fecha: '2026-12-14',
    categoria: 'Economía',
    titulo:
      'Shinno duda que mineros se formalicen en el plazo previsto tras fin del Reinfo: “En 12 meses no se va a poder hacer lo que en 15 años no se logró”',
    resumen:
      'El titular del Ministerio de Energía y Minas cuestionó que la formalización minera se complete en el plazo fijado por el Ejecutivo.',
  },
  {
    simbolo: 'AAPL',
    fuente: 'Bloomberg Línea',
    fecha: '2026-12-13',
    categoria: 'Tecnología',
    titulo:
      'Apple acelera su estrategia de servicios y supera las expectativas del mercado para el cierre de año',
    resumen:
      'Los ingresos por servicios marcan un nuevo récord trimestral impulsados por suscripciones y publicidad, mientras los analistas elevan sus precios objetivo.',
  },
  {
    simbolo: 'MSFT',
    fuente: 'Reuters',
    fecha: '2026-12-13',
    categoria: 'Tecnología',
    titulo:
      'Microsoft amplía su inversión en centros de datos para atender la demanda de inteligencia artificial',
    resumen:
      'La compañía anunció nuevos planes de expansión de infraestructura en varias regiones, enfocados en cargas de trabajo de IA para empresas.',
  },
  {
    simbolo: 'ALICORC1',
    fuente: 'Gestión',
    fecha: '2026-12-12',
    categoria: 'Mercados',
    titulo:
      'Consumo masivo local: Alicorp y sus pares miran con optimismo la campaña de fin de año',
    resumen:
      'La recuperación del consumo privado y menores costos de insumos favorecen los márgenes del sector de consumo masivo en el mercado peruano.',
  },
];

async function seedNoticias() {
  let inserted = 0;
  for (const item of NOTICIAS) {
    const existing = await query('SELECT id FROM noticias WHERE titulo = $1', [item.titulo]);
    if (existing.rowCount > 0) continue;

    await query(
      `INSERT INTO noticias (simbolo, fuente, fecha_publicacion, categoria, titulo, resumen)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [item.simbolo, item.fuente, item.fecha, item.categoria, item.titulo, item.resumen]
    );
    inserted += 1;
  }
  return inserted;
}

async function main() {
  await runMigrations();
  const inserted = await seedNoticias();
  console.log(`Noticias seed complete. Inserted: ${inserted}, total defined: ${NOTICIAS.length}`);
  await pool.end();
}

main().catch(async (err) => {
  console.error('Noticias seed failed:', err.message);
  try {
    await pool.end();
  } catch {
    // ignore
  }
  process.exit(1);
});
