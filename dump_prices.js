import PocketBase from 'pocketbase';

const pb = new PocketBase('https://pb.157.173.104.214.nip.io');

async function run() {
  try {
    // List all datasets without filter to see what's there
    const all = await pb.collection('datasets').getFullList();
    console.log(`Total datasets: ${all.length}`);
    for (const d of all) {
      const dataLen = Array.isArray(d.data) ? d.data.length : (typeof d.data === 'object' ? Object.keys(d.data).length : 'unknown');
      console.log(`  id: ${d.id}, name: "${d.name}", orgId: "${d.orgId}", dataItems: ${dataLen}`);
    }

    // Try to find any price-related data
    const priceDs = all.filter(d => /price/i.test(d.name));
    if (priceDs.length > 0) {
      console.log('\n=== PRICE DATASETS ===');
      for (const pd of priceDs) {
        console.log(`\nDataset: ${pd.name} (orgId: ${pd.orgId})`);
        if (Array.isArray(pd.data)) {
          for (const item of pd.data.slice(0, 10)) {
            console.log(JSON.stringify(item));
          }
        }
      }
    }
    
    // Also check inventory dataset to see items
    const invDs = all.find(d => d.name === 'inventory' && d.orgId === 'arocha-1');
    if (invDs && Array.isArray(invDs.data)) {
      console.log(`\n=== INVENTORY (${invDs.data.length} items) ===`);
      console.log('Items with unitCost > 0:');
      const priced = invDs.data.filter(i => Number(i.unitCost) > 0);
      console.log(`  ${priced.length} items have unitCost > 0`);
      for (const p of priced) {
        console.log(`  ${p.name}: $${p.unitCost}`);
      }
      
      console.log('\nAll inventory items (name, category, unit, unitCost, gramsPerUnit, goal):');
      for (const i of invDs.data) {
        console.log(`  "${i.name}" | cat: "${i.category}" | unit: "${i.unit}" | cost: $${i.unitCost || 0} | gpu: ${i.gramsPerUnit || 0} | goal: ${i.goal || 0}`);
      }
    }
  } catch (e) {
    console.error('Error:', e.message);
  }
}

run();
