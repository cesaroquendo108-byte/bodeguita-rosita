import axios from 'axios';
import * as cheerio from 'cheerio';
import fs from 'fs';

async function testLocatel() {
  try {
    const res = await axios.get('https://www.locatel.com.ve/catalogo?q=acetaminofen', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    const $ = cheerio.load(res.data);
    const products = [];
    $('[class*="product"]').each((i, el) => {
      const name = $(el).text().trim().substring(0, 50);
      products.push(name);
    });
    console.log('Locatel Product Elements found:', products.length);
    fs.writeFileSync('locatel_raw.html', res.data);
  } catch(e) {
    console.error('Locatel Error:', e.message);
  }
}

testLocatel();
