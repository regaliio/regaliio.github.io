// =============================================================================
// Generador de ideas de regalo (Privacidad estricta)
// Nunca incluye nombre, teléfono, código ni identificadores personales.
// =============================================================================

export function buildAnonymizedGiftPayload({ wishlist, budget }) {
  return {
    budget: budget || '25 € - 30 €',
    gustos: Array.isArray(wishlist?.gustos) ? wishlist.gustos.slice(0, 20) : [],
    noQuiero: Array.isArray(wishlist?.no_quiero) ? wishlist.no_quiero.slice(0, 20) : [],
    ideasExistentes: Array.isArray(wishlist?.ideas)
      ? wishlist.ideas.map((i) => i.title).filter(Boolean).slice(0, 15)
      : [],
    tallas: {
      ropa: wishlist?.tallas?.ropa || '',
      calzado: wishlist?.tallas?.calzado || '',
    },
  };
}

export function buildGoogleSearchUrl(query) {
  return `https://www.google.com/search?q=${encodeURIComponent(String(query || '').trim())}`;
}

const KEYWORD_IDEAS = [
  {
    match: ['café', 'cafe', 'taza', 'desayuno'],
    ideas: [
      {
        title: 'Pack de café de especialidad recién tostado',
        reason: 'Dos variedades aromáticas de tueste artesanal para disfrutar cada mañana.',
        searchQuery: 'pack cata café de especialidad regalo',
      },
      {
        title: 'Taza térmica de cerámica minimalista',
        reason: 'Diseño cálido que conserva la temperatura en casa o en movimiento.',
        searchQuery: 'taza cerámica térmica diseño regalo',
      },
    ],
  },
  {
    match: ['leer', 'lectura', 'libro', 'novela', 'misterio'],
    ideas: [
      {
        title: 'Lámpara de lectura recargable con luz cálida',
        reason: 'Súper práctica para leer por la noche sin molestar y llevar de viaje.',
        searchQuery: 'lámpara lectura libro recargable luz cálida',
      },
      {
        title: 'Marcapáginas metálico artesanal + diario de lectura',
        reason: 'Un detalle original para anotar libros favoritos y citas memorables.',
        searchQuery: 'diario de lectura regalo elegante',
      },
    ],
  },
  {
    match: ['cocina', 'cocinar', 'gastronomía', 'dulce', 'repostería', 'chocolate', 'vino'],
    ideas: [
      {
        title: 'Estuche gourmet de aceite, sal en escamas o especias del mundo',
        reason: 'Ideal para probar sabores nuevos sin ocupar demasiado espacio.',
        searchQuery: 'estuche regalo especias gourmet cocina',
      },
      {
        title: 'Delantal de lino lavado con bolsillo amplio',
        reason: 'Cómodo, bonito y duradero para disfrutar cocinando.',
        searchQuery: 'delantal lino regalo cocina',
      },
    ],
  },
  {
    match: ['viaje', 'viajar', 'escapada', 'montaña', 'senderismo', 'naturaleza'],
    ideas: [
      {
        title: 'Botella térmica inoxidable de diseño compacto',
        reason: 'Perfecta para rutas, escapadas o el día a día manteniendo el frío o calor.',
        searchQuery: 'botella térmica acero inoxidable diseño 500ml',
      },
      {
        title: 'Organizador de maleta o neceser de viaje ligero',
        reason: 'Un básico que se agradece en cada escapada de fin de semana.',
        searchQuery: 'organizador viaje neceser compacto regalo',
      },
    ],
  },
  {
    match: ['música', 'musica', 'vinilo', 'concierto', 'podcast'],
    ideas: [
      {
        title: 'Altavoz Bluetooth portátil con acabado cálido',
        reason: 'Buen sonido para cocina, terraza o pequeñas reuniones en casa.',
        searchQuery: 'altavoz bluetooth pequeño diseño bonito',
      },
    ],
  },
  {
    match: ['planta', 'jardín', 'jardin', 'huerto', 'casa', 'decoración', 'decoracion', 'vela'],
    ideas: [
      {
        title: 'Vela aromática de cera de soja con envase reutilizable',
        reason: 'Aroma suave y natural que transforma cualquier rincón de casa.',
        searchQuery: 'vela soja aromática artesanal regalo',
      },
      {
        title: 'Maceta de cerámica con kit de cultivo aromático',
        reason: 'Albaca, menta o romero frescos listos para crecer en la ventana.',
        searchQuery: 'kit cultivo hierbas aromáticas regalo',
      },
    ],
  },
  {
    match: ['deporte', 'correr', 'yoga', 'padel', 'pádel', 'gimnasio', 'bici'],
    ideas: [
      {
        title: 'Toalla de microfibra premium + cinturón deportivo',
        reason: 'Útil, ligera y perfecta para entrenamientos o escapadas activas.',
        searchQuery: 'set toalla microfibra deporte compacta regalo',
      },
    ],
  },
  {
    match: ['juego', 'mesa', 'puzzle', 'puzle', 'cine', 'series'],
    ideas: [
      {
        title: 'Juego de mesa rápido para sobremesas en familia',
        reason: 'Partidas ágiles de 20 minutos que enganchan a todas las edades.',
        searchQuery: 'juego de mesa familiar cartas divertido',
      },
    ],
  },
];

const UNIVERSAL_IDEAS = [
  {
    title: 'Manta suave de punto con textura acogedora',
    reason: 'Un acierto clásico para tardes de sofá, lectura o cine en casa.',
    searchQuery: 'manta plaid suave algodón regalo',
  },
  {
    title: 'Caja de té e infusiones artesanales de degustación',
    reason: 'Selección variada sin cafeína y con mezclas aromáticas especiales.',
    searchQuery: 'estuche degustación infusiones artesanales regalo',
  },
  {
    title: 'Cuaderno de tapa dura en papel crema + bolígrafo metálico',
    reason: 'Sencillo, elegante y práctico para ideas, recetas o apuntes diarios.',
    searchQuery: 'cuaderno tapa dura regalo elegante',
  },
  {
    title: 'Juego de posavasos de corcho o piedra con diseño geométrico',
    reason: 'Detalle útil para el salón que siempre se utiliza y luce bien.',
    searchQuery: 'posavasos diseño regalo casa',
  },
  {
    title: 'Experiencia de merienda o cata local para dos',
    reason: 'Un recuerdo compartido que no ocupa sitio en casa.',
    searchQuery: 'tarjeta experiencia desayuno merienda regalo',
  },
];

export function generateLocalGiftIdeas(payload) {
  const likes = (payload.gustos || []).map((g) => g.toLowerCase());
  const dislikes = (payload.noQuiero || []).map((d) => d.toLowerCase());
  const budget = payload.budget || '25 € - 30 €';

  const matchesDislike = (text) => {
    const lower = text.toLowerCase();
    return dislikes.some((bad) => bad.length > 2 && lower.includes(bad));
  };

  const candidates = [];

  for (const group of KEYWORD_IDEAS) {
    const isHit = group.match.some((kw) => likes.some((like) => like.includes(kw)));
    if (isHit) {
      candidates.push(...group.ideas);
    }
  }

  for (const idea of UNIVERSAL_IDEAS) {
    candidates.push(idea);
  }

  // Filtrar estrictamente cualquier coincidencia con «No quiero» y eliminar duplicados
  const seen = new Set();
  const filtered = [];
  for (const item of candidates) {
    if (seen.has(item.title)) continue;
    if (matchesDislike(`${item.title} ${item.reason}`)) continue;
    seen.add(item.title);
    filtered.push({
      title: item.title,
      reason: item.reason,
      price: budget,
      searchQuery: item.searchQuery,
    });
    if (filtered.length >= 5) break;
  }

  // Pequeña variación aleatoria en el orden para que sea entretenido volver a generar
  return {
    source: 'local',
    ideas: filtered,
  };
}
