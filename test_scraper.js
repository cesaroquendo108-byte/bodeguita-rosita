import axios from 'axios';
import * as cheerio from 'cheerio';

async function testScrape() {
  try {
    const res = await axios.get('https://tucentralonline.com/?s=cloro&post_type=product', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    const $ = cheerio.load(res.data);
    const products = [];
    $('.product').each((i, el) => {
      const name = $(el).find('.woocommerce-loop-product__title').text().trim() || $(el).find('h3').text().trim();
      const priceStr = $(el).find('.price').text().trim();
      if (name) {
        products.push({ name, price: priceStr });
      }
    });
    console.log('TuCentralOnline Cloro:', products);
  } catch(e) {
    console.error('TuCentralOnline Error:', e.message);
  }
}

testScrape();
