import axios from 'axios';
import * as cheerio from 'cheerio';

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

async function test() {
  console.log("Cloro:", await scrapeTCO('cloro'));
  console.log("Arroz:", await scrapeTCO('arroz'));
}
test();
