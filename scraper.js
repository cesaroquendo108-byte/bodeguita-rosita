import fs from 'fs';
import path from 'path';
import axios from 'axios';
import * as cheerio from 'cheerio';
import PocketBase from 'pocketbase';

// 1. Cargar Variables de Entorno de .env.local
try {
  const envPath = path.resolve('.env.local');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const key = match[1];
        let value = match[2] || '';
        if (value.startsWith('"') && value.endsWith('"')) {
          value = value.substring(1, value.length - 1);
        }
        process.env[key] = value.trim();
      }
    }
    console.log('✅ Variables de entorno cargadas desde .env.local');
  }
} catch (e) {
  console.log('ℹ️ No se cargó .env.local:', e.message);
}

const PB_URL = process.env.AROCHA_PB_URL || 'https://pb.157.173.104.214.nip.io';
const PB_USER = process.env.AROCHA_PB_USER;
const PB_PASS = process.env.AROCHA_PB_PASS;
const ORG = 'arocha-1';

// 2. Definición de Reglas de Matching y Conversión Matemática
const ITEM_RULES = [
  // --- CLORO, DESINFECTANTE, DESENGRASANTE, JABON ---
  {
    name: "Cloro 3.75L (garrafa)",
    source: "tco",
    query: "cloro 1l",
    match: /cloro/i,
    conversion: 3.75,
    fallback: 5.62
  },
  {
    name: "Cloro (galón)",
    source: "tco",
    query: "cloro 1l",
    match: /cloro/i,
    conversion: 3.78,
    fallback: 5.67
  },
  {
    name: "Desinfectante 3.75L (garrafa)",
    source: "tco",
    query: "desinfectante 1l",
    match: /desinfectante/i,
    conversion: 3.75,
    fallback: 6.00
  },
  {
    name: "Desinfectante (galón)",
    source: "tco",
    query: "desinfectante 1l",
    match: /desinfectante/i,
    conversion: 3.78,
    fallback: 6.05
  },
  {
    name: "Desengrasante 3.75L (garrafa)",
    source: "tco",
    query: "desengrasante",
    match: /desengrasante/i,
    conversion: 3.75,
    fallback: 9.37
  },
  {
    name: "Jabón líquido 3.75L (garrafa)",
    source: "tco",
    query: "jabon liquido 1l",
    match: /jabon|jabón/i,
    conversion: 3.75,
    fallback: 8.25
  },
  {
    name: "Jabón líquido (galón)",
    source: "tco",
    query: "jabon liquido 1l",
    match: /jabon|jabón/i,
    conversion: 3.78,
    fallback: 8.31
  },
  {
    name: "Cloro Kris",
    source: "tco",
    query: "cloro kris",
    match: /cloro/i,
    conversion: 1.0,
    fallback: 1.50
  },
  {
    name: "Desinfectante Kris (lavanda/floral)",
    source: "tco",
    query: "desinfectante kris",
    match: /desinfectante/i,
    conversion: 1.0,
    fallback: 1.60
  },

  // --- PAPEL HIGIENICO ---
  {
    name: "Papel higiénico (rollos)",
    source: "tco",
    query: "papel higienico 4",
    match: /papel/i,
    conversion: 0.25, // Precio del pack de 4 dividido entre 4
    fallback: 0.40
  },
  {
    name: "Papel sanitario (rollos)",
    source: "tco",
    query: "papel higienico 4",
    match: /papel/i,
    conversion: 0.25,
    fallback: 0.40
  },
  {
    name: "Papel higiénico (bulto)",
    source: "tco",
    query: "papel higienico 4",
    match: /papel/i,
    conversion: 12.0, // 48 rollos = 12 packs de 4
    fallback: 18.00
  },

  // --- CESTAS (HORTALIZAS Y VERDURAS, 15KG PROMEDIO) ---
  {
    name: "Calabacín (cesta)",
    source: "tco",
    query: "calabacin",
    match: /calabac/i,
    conversion: 15.0,
    fallback: 18.00
  },
  {
    name: "Pimentón (cesta)",
    source: "tco",
    query: "pimenton",
    match: /piment/i,
    conversion: 15.0,
    fallback: 42.00
  },
  {
    name: "Plátano (cesta)",
    source: "tco",
    query: "platano",
    match: /platano/i,
    conversion: 15.0,
    fallback: 19.50
  },
  {
    name: "Papa (cesta)",
    source: "tco",
    query: "papa",
    match: /papa/i,
    conversion: 15.0,
    fallback: 27.00
  },
  {
    name: "Zanahoria (cesta)",
    source: "tco",
    query: "zanahoria",
    match: /zanahoria/i,
    conversion: 15.0,
    fallback: 22.50
  },
  {
    name: "Cebolla (cesta)",
    source: "tco",
    query: "cebolla",
    match: /cebolla/i,
    conversion: 15.0,
    fallback: 30.00
  },
  {
    name: "Cebollín (cesta)",
    source: "tco",
    query: "cebollin",
    match: /cebollin/i,
    conversion: 15.0,
    fallback: 33.00
  },

  // --- ALIMENTOS Y VIVERES ---
  {
    name: "Yuca (kg)",
    source: "tco",
    query: "yuca",
    match: /yuca/i,
    conversion: 1.0,
    fallback: 0.90
  },
  {
    name: "Ñame (kg)",
    source: "tco",
    query: "ñame",
    match: /ñame/i,
    conversion: 1.0,
    fallback: 1.80
  },
  {
    name: "Ocumo (kg)",
    source: "tco",
    query: "ocumo",
    match: /ocumo/i,
    conversion: 1.0,
    fallback: 2.00
  },
  {
    name: "Cilantro (kg)",
    source: "tco",
    query: "cilantro",
    match: /cilantro/i,
    conversion: 1.0,
    fallback: 3.50
  },
  {
    name: "Pulpa de fruta (kg)",
    source: "tco",
    query: "pulpa de fruta",
    match: /pulpa|fresa|guanabana/i,
    conversion: 1.0,
    fallback: 3.80
  },
  {
    name: "Lentejas (kg)",
    source: "tco",
    query: "lenteja 1kg",
    match: /lenteja/i,
    conversion: 1.0,
    fallback: 2.20
  },
  {
    name: "Arroz (bulto)",
    source: "tco",
    query: "arroz 1kg",
    match: /arroz/i,
    conversion: 24.0, // 24 kg por bulto
    fallback: 28.80
  },
  {
    name: "Pasta Corta (bulto)",
    source: "tco",
    query: "pasta 1kg",
    match: /pasta/i,
    conversion: 12.0, // 12 kg por bulto
    fallback: 16.80
  },
  {
    name: "Harina PAN (bulto)",
    source: "tco",
    query: "harina pan 1kg",
    match: /harina pan/i,
    conversion: 20.0, // 20 kg por bulto
    fallback: 23.00
  },
  {
    name: "Harina Juana (bulto)",
    source: "tco",
    query: "harina juana 1kg",
    match: /harina juana/i,
    conversion: 20.0, // 20 kg por bulto
    fallback: 21.00
  },
  {
    name: "Leche en polvo (bulto)",
    source: "tco",
    query: "leche en polvo",
    match: /leche/i,
    conversion: 10.0, // 10 kg por bulto
    fallback: 85.00
  },
  {
    name: "Mantequilla (caja)",
    source: "tco",
    query: "mantequilla 500g",
    match: /margarina|mantequilla/i,
    conversion: 20.0, // Caja de 10kg (20 unidades de 500g)
    fallback: 44.00
  },
  {
    name: "Azúcar (bulto)",
    source: "tco",
    query: "azucar 1kg",
    match: /azucar|azúcar/i,
    conversion: 20.0,
    fallback: 26.00
  },
  {
    name: "Papelón (bulto)",
    source: "tco",
    query: "papelon",
    match: /papelon|papelón|azucar/i,
    conversion: 24.0,
    fallback: 36.00
  },
  {
    name: "Café (kg)",
    source: "tco",
    query: "cafe 500g",
    match: /cafe|café/i,
    conversion: 2.0,
    fallback: 7.00
  },
  {
    name: "Aceite comestible (caja)",
    source: "tco",
    query: "aceite 1l",
    match: /aceite/i,
    conversion: 12.0, // Caja de 12 litros
    fallback: 26.40
  },
  {
    name: "Sal (bulto)",
    source: "tco",
    query: "sal 1kg",
    match: /sal /i,
    conversion: 20.0,
    fallback: 12.00
  },
  {
    name: "Cubito de caldo (kg)",
    source: "tco",
    query: "cubito",
    match: /cubito/i,
    conversion: 4.0, // Caja de 24 cubitos (aprox 250g) a 1kg
    fallback: 12.00
  },
  {
    name: "Carmencita (kg)",
    source: "tco",
    query: "adobo",
    match: /adobo|carmencita/i,
    conversion: 10.0, // Escalar sobre de 100g a 1kg
    fallback: 14.00
  },
  {
    name: "Color de cocina (kg)",
    source: "tco",
    query: "color onoto",
    match: /color|onoto/i,
    conversion: 10.0,
    fallback: 15.00
  },
  {
    name: "Vinagre (galón)",
    source: "tco",
    query: "vinagre",
    match: /vinagre/i,
    conversion: 3.8,
    fallback: 3.80
  },

  // --- MEDICINAS (LOCATEL) ---
  {
    name: "Acetaminofén (650mg y 500mg)",
    source: "locatel",
    query: "acetaminofen",
    match: /acetaminofen/i,
    conversion: 1.0,
    fallback: 1.50
  },
  {
    name: "Ibuprofeno (Pediátrico / suspensión)",
    source: "locatel",
    query: "ibuprofeno suspension",
    match: /ibuprofeno/i,
    conversion: 1.0,
    fallback: 2.50
  },
  {
    name: "Ketoprofeno 50mg",
    source: "locatel",
    query: "ketoprofeno 50mg",
    match: /ketoprofeno/i,
    conversion: 1.0,
    fallback: 3.00
  },
  {
    name: "Diclofenac 50mg",
    source: "locatel",
    query: "diclofenac 50mg",
    match: /diclofenac/i,
    conversion: 1.0,
    fallback: 2.00
  },
  {
    name: "Captopril 25mg",
    source: "locatel",
    query: "captopril 25mg",
    match: /captopril/i,
    conversion: 1.0,
    fallback: 4.50
  },
  {
    name: "Omeprazol 20mg",
    source: "locatel",
    query: "omeprazol 20mg",
    match: /omeprazol/i,
    conversion: 1.0,
    fallback: 1.80
  },
  {
    name: "Lámparas de iluminación",
    source: "epa",
    query: "bombillo led",
    match: /bombillo/i,
    conversion: 1.0,
    fallback: 2.50
  },
  {
    name: "Tobos de 14 lts",
    source: "epa",
    query: "tobo",
    match: /tobo|balde/i,
    conversion: 1.0,
    fallback: 3.50
  },
  {
    name: "Escobas (sin palo)",
    source: "epa",
    query: "escoba",
    match: /escoba/i,
    conversion: 1.0,
    fallback: 1.80
  },
  {
    name: "Contenedor para agua (150L)",
    source: "epa",
    query: "pipote 150",
    match: /pipote/i,
    conversion: 1.0,
    fallback: 49.85
  },
  {
    name: "Pipote con tapa (50L)",
    source: "epa",
    query: "pipote 80",
    match: /pipote/i,
    conversion: 1.0,
    fallback: 27.20
  },
  {
    name: "Coletos grandes",
    source: "epa",
    query: "coleto grande",
    match: /coleto/i,
    conversion: 1.0,
    fallback: 3.22
  },
  {
    name: "Detergente Titan en polvo (20kg)",
    source: "epa",
    query: "detergente 900",
    match: /detergente/i,
    conversion: 22.22, // De 900g a 20kg
    fallback: 45.00
  }
];

// 3. Motores de Scraping
async function scrapeTCO(query) {
  try {
    const url = `https://tucentralonline.com/?s=${encodeURIComponent(query)}&post_type=product`;
    const res = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      },
      timeout: 10000
    });
    const $ = cheerio.load(res.data);
    const results = [];
    $('.product, .post-grid, [class*="product"]').each((i, el) => {
      const title = $(el).find('[class*="title"], h3, h2, a').first().text().trim();
      const priceText = $(el).find('.price, [class*="price"]').text().trim();
      if (title && priceText) {
        const priceClean = priceText.replace(/[^\d.,]/g, '').replace(',', '.');
        const priceVal = parseFloat(priceClean);
        if (!isNaN(priceVal) && priceVal > 0) {
          results.push({ title, price: priceVal });
        }
      }
    });
    return results;
  } catch (e) {
    console.warn(`⚠️ [TuCentralOnline] No se pudo buscar "${query}":`, e.message);
    return [];
  }
}

async function scrapeLocatel(query) {
  try {
    const url = `https://www.locatel.com.ve/api/catalog_system/pub/products/search/${encodeURIComponent(query)}`;
    const res = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/json'
      },
      timeout: 8000
    });
    if (Array.isArray(res.data) && res.data.length > 0) {
      const results = [];
      for (const prod of res.data) {
        const title = prod.productName;
        const seller = prod.items?.[0]?.sellers?.[0];
        const price = seller?.commertialOffer?.Price;
        if (title && price > 0) {
          results.push({ title, price });
        }
      }
      return results;
    }
    return [];
  } catch (e) {
    console.warn(`⚠️ [Locatel] No se pudo buscar "${query}":`, e.message);
    return [];
  }
}

async function scrapeEPA(query) {
  try {
    const appId = 'D8WPXV9MEC';
    const apiKey = 'ZDdmZWFmNjFlNDM3ZjZkYjk4MzhkZmM2ZjgwODE3YTIwZGY3YjVmN2ZlOWIwNDU4NWMwZDRiZTY4YzNiNzA5YXRhZ0ZpbHRlcnM9';
    const indexName = 'prodve_t6_products';
    const url = `https://${appId}-dsn.algolia.net/1/indexes/${indexName}/query`;
    const res = await axios.post(url, {
      params: `query=${encodeURIComponent(query)}&hitsPerPage=10`
    }, {
      headers: {
        'X-Algolia-Application-Id': appId,
        'X-Algolia-API-Key': apiKey,
        'Content-Type': 'application/json'
      },
      timeout: 8000
    });
    if (res.data && Array.isArray(res.data.hits)) {
      const results = [];
      for (const hit of res.data.hits) {
        const title = hit.name;
        const price = hit.price?.USD?.default;
        if (title && price > 0) {
          results.push({ title, price });
        }
      }
      return results;
    }
    return [];
  } catch (e) {
    console.warn(`⚠️ [EPA] No se pudo buscar "${query}":`, e.message);
    return [];
  }
}

// 4. Proceso Principal
async function run() {
  console.log('🤖 Iniciando Scraper de Precios y Conversor del Refugio Arocha...');

  let pb;
  if (PB_USER && PB_PASS) {
    pb = new PocketBase(PB_URL);
    try {
      try {
        await pb.admins.authWithPassword(PB_USER, PB_PASS);
      } catch (adminErr) {
        await pb.collection('users').authWithPassword(PB_USER, PB_PASS);
      }
      console.log('✅ Autenticación exitosa.');
    } catch (e) {
      console.error('❌ Error de autenticación con PocketBase:', e.message);
      process.exit(1);
    }
  } else {
    console.log('⚠️ Ejecución de PRUEBA LOCAL (sin credenciales de PocketBase).');
  }

  const scrapedPrices = [];

  for (const rule of ITEM_RULES) {
    console.log(`🔍 Procesando: "${rule.name}"...`);
    let bestPrice = null;
    let matchTitle = '';
    
    // Ejecutar Scraper correspondiente
    let candidates = [];
    if (rule.source === 'tco') {
      candidates = await scrapeTCO(rule.query);
    } else if (rule.source === 'locatel') {
      candidates = await scrapeLocatel(rule.query);
    } else if (rule.source === 'epa') {
      candidates = await scrapeEPA(rule.query);
    }

    // Filtrar candidatos
    const matches = candidates.filter(c => rule.match.test(c.title));
    if (matches.length > 0) {
      // Ordenar por precio para tomar el más económico disponible
      matches.sort((a, b) => a.price - b.price);
      bestPrice = matches[0].price;
      
      // Locatel devuelve los precios en Bolívares (VES). Convertimos a USD (Aprox 40 VES/USD)
      if (rule.source === 'locatel') {
         bestPrice = bestPrice / 40.0;
      }
      
      matchTitle = matches[0].title;
      console.log(`   ✨ Match encontrado en vivo: "${matchTitle}" -> $${bestPrice.toFixed(2)}`);
    } else {
      console.log(`   ℹ️ Sin resultados en vivo para "${rule.query}". Usando fallback de precio estimado.`);
    }

    // Calcular precio final con factor de conversión o usar fallback
    let finalPrice = rule.fallback;
    let isFallback = true;
    
    if (bestPrice !== null) {
      finalPrice = Number((bestPrice * rule.conversion).toFixed(2));
      isFallback = false;
    }

    console.log(`   💵 Precio Final Calculado para "${rule.name}": $${finalPrice} ${isFallback ? '(Fallback)' : ''}`);

    scrapedPrices.push({
      item_name: rule.name,
      price_usd: finalPrice,
      is_fallback: isFallback,
      matched_on: matchTitle || 'Estimado de Mercado (Caracas)',
      last_updated: new Date().toISOString()
    });

    // Pequeño delay de cortesía para no saturar servidores
    await new Promise(r => setTimeout(r, 1000));
  }

  // 5. Guardar/Actualizar en PocketBase (refuge_prices) o JSON local
  if (PB_USER && PB_PASS && pb) {
    try {
      console.log('📦 Guardando precios en PocketBase...');
      const listRes = await pb.collection('datasets').getList(1, 1, {
        filter: `orgId = "${ORG}" && name = "refuge_prices"`
      });

      const existingRecord = listRes.items[0];
      if (existingRecord) {
        console.log(`   🔄 Actualizando dataset existente (ID: ${existingRecord.id})...`);
        await pb.collection('datasets').update(existingRecord.id, {
          data: scrapedPrices
        });
      } else {
        console.log('   ➕ Creando nuevo dataset "refuge_prices"...');
        await pb.collection('datasets').create({
          orgId: ORG,
          name: 'refuge_prices',
          data: scrapedPrices
        });
      }
      console.log('🎉 ¡Scraper completado con éxito y base de datos actualizada!');
    } catch (e) {
      console.error('❌ Error al actualizar PocketBase:', e.message);
    }
  } else {
    console.log('⚠️ AROCHA_PB_USER / AROCHA_PB_PASS no configurados. Guardando en local: refuge_prices.json');
    fs.writeFileSync('refuge_prices.json', JSON.stringify(scrapedPrices, null, 2));
    console.log('🎉 ¡Scraper completado. Datos guardados localmente.');
  }
}

run();
