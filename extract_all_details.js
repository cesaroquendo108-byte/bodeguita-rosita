import XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';

const recipesFolder = "C:\\Users\\cesar\\Downloads\\RECETAS";

const standardFiles = [
  { name: "Presentación de recetas desayunos.xlsx", type: "desayuno" },
  { name: "Presentación recetario fondos.xlsx", type: "fondos" },
  { name: "presentación principales.xlsx", type: "principales" }
];

const results = {
  standardRecipes: [],
  proposedRecipes: [],
  proposedSubRecipes: [],
  proposedPurchaseItems: [],
  masterIngredientsCount: 0,
  masterIngredientsSample: [],
  purchaseFormatCategories: []
};

// --- Helper: normalize string ---
function cleanStr(s) {
  if (s === null || s === undefined) return '';
  return String(s).trim();
}

// --- Parse standard format ---
for (const fileObj of standardFiles) {
  const filePath = path.join(recipesFolder, fileObj.name);
  if (!fs.existsSync(filePath)) continue;
  
  const workbook = XLSX.readFile(filePath);
  for (const sheetName of workbook.SheetNames) {
    if (sheetName.toLowerCase().includes('hoja')) continue;
    const sheet = workbook.Sheets[sheetName];
    if (!sheet['!ref']) continue;
    
    const range = XLSX.utils.decode_range(sheet['!ref']);
    
    // Extract metadata from row 4 (index 3)
    const portionsVal = sheet[XLSX.utils.encode_cell({ r: 3, c: 1 })]?.v || 1; // Col B
    const codeVal = sheet[XLSX.utils.encode_cell({ r: 3, c: 3 })]?.v || ''; // Col D
    const lessonVal = sheet[XLSX.utils.encode_cell({ r: 3, c: 4 })]?.v || ''; // Col E
    const nameVal = sheet[XLSX.utils.encode_cell({ r: 3, c: 5 })]?.v || sheetName; // Col F
    
    const recipe = {
      sourceFile: fileObj.name,
      sheetName,
      type: fileObj.type,
      name: cleanStr(nameVal),
      code: cleanStr(codeVal),
      lesson: cleanStr(lessonVal),
      portions: Number(portionsVal) || 1,
      ingredients: [],
      totals: {}
    };
    
    // Extract ingredients: start at row 7 (index 6)
    let r = 6;
    let inSection = '';
    while (r <= range.e.r) {
      const idxCell = sheet[XLSX.utils.encode_cell({ r, c: 1 })]; // Col B (#)
      const ingNameCell = sheet[XLSX.utils.encode_cell({ r, c: 4 })]; // Col E (Ingredientes)
      const procCell = sheet[XLSX.utils.encode_cell({ r, c: 5 })]; // Col F (Procedimiento)
      
      const idxStr = idxCell ? cleanStr(idxCell.v) : '';
      const ingName = ingNameCell ? cleanStr(ingNameCell.v) : '';
      const proc = procCell ? cleanStr(procCell.v) : '';
      
      // Check for section headers (e.g. BOUQUET GARNI, CALDO)
      if (!idxStr && !ingName && proc && proc === proc.toUpperCase() && proc.length > 3) {
        inSection = proc;
        r++;
        continue;
      }
      
      // Check if we hit the end of ingredient rows
      const costLabelCell = sheet[XLSX.utils.encode_cell({ r, c: 6 })]; // Col G
      const costLabel = costLabelCell ? cleanStr(costLabelCell.v) : '';
      if (costLabel.toLowerCase().includes('total costo') || costLabel.toLowerCase().includes('costo / porcion')) {
        // We reached summary rows
        break;
      }
      
      // If we have an ingredient row
      if (idxStr && ingName) {
        const qtyStr = sheet[XLSX.utils.encode_cell({ r, c: 2 })]?.w || ''; // Col C (gr. / porcion)
        const totalQtyStr = sheet[XLSX.utils.encode_cell({ r, c: 3 })]?.w || ''; // Col D (gr. totales)
        const grossQtyStr = sheet[XLSX.utils.encode_cell({ r, c: 6 })]?.w || ''; // Col G (grs. totales a comprar)
        const costPerGramStr = sheet[XLSX.utils.encode_cell({ r, c: 7 })]?.w || ''; // Col H (Costo por gramo)
        const totalCostStr = sheet[XLSX.utils.encode_cell({ r, c: 8 })]?.w || ''; // Col I (Costo Total)
        const mermaStr = sheet[XLSX.utils.encode_cell({ r, c: 9 })]?.w || ''; // Col J (% Merma / Coccion)
        const netPlateQtyStr = sheet[XLSX.utils.encode_cell({ r, c: 10 })]?.w || ''; // Col K (grs . / PLATO)
        
        const energyVal = sheet[XLSX.utils.encode_cell({ r, c: 11 })]?.v || 0; // Col L (Energia)
        const protVal = sheet[XLSX.utils.encode_cell({ r, c: 12 })]?.v || 0; // Col M (Proteinas)
        const fatVal = sheet[XLSX.utils.encode_cell({ r, c: 13 })]?.v || 0; // Col N (Grasas)
        const carbVal = sheet[XLSX.utils.encode_cell({ r, c: 14 })]?.v || 0; // Col O (Carbohidratos)
        
        recipe.ingredients.push({
          section: inSection,
          number: idxStr,
          name: ingName,
          quantityPerPortion: qtyStr,
          totalQuantity: totalQtyStr,
          grossQuantityToBuy: grossQtyStr,
          costPerGram: costPerGramStr,
          totalCost: totalCostStr,
          mermaPercentage: mermaStr,
          netPlateQuantity: netPlateQtyStr,
          procedure: proc,
          nutritional: {
            kcal: energyVal,
            proteinGrams: protVal,
            fatGrams: fatVal,
            carbGrams: carbVal
          }
        });
      }
      r++;
    }
    
    // Search for final cost and totals in the remaining rows
    for (let rowIdx = r; rowIdx <= Math.min(range.e.r, r + 15); rowIdx++) {
      for (let colIdx = 0; colIdx <= 15; colIdx++) {
        const cell = sheet[XLSX.utils.encode_cell({ r: rowIdx, c: colIdx })];
        if (!cell) continue;
        const val = cleanStr(cell.v);
        
        if (val.toLowerCase().includes('total costo') && !recipe.totals.totalCost) {
          const costCell = sheet[XLSX.utils.encode_cell({ r: rowIdx, c: colIdx + 2 })];
          recipe.totals.totalCost = costCell ? cleanStr(costCell.w || costCell.v) : '';
        }
        if (val.toLowerCase().includes('rendimiento total') && !recipe.totals.yield) {
          const yieldCell = sheet[XLSX.utils.encode_cell({ r: rowIdx, c: colIdx + 1 })];
          recipe.totals.yield = yieldCell ? cleanStr(yieldCell.w || yieldCell.v) : '';
        }
        if (val.toLowerCase().includes('costo / porcion') && !recipe.totals.costPerPortion) {
          const cppCell = sheet[XLSX.utils.encode_cell({ r: rowIdx, c: colIdx + 2 })];
          recipe.totals.costPerPortion = cppCell ? cleanStr(cppCell.w || cppCell.v) : '';
        }
        if (val.toLowerCase().includes('pvp por porcion') && !recipe.totals.pvpPerPortion) {
          const pvpCell = sheet[XLSX.utils.encode_cell({ r: rowIdx, c: colIdx + 1 })];
          recipe.totals.pvpPerPortion = pvpCell ? cleanStr(pvpCell.w || pvpCell.v) : '';
        }
        if (val.toLowerCase().includes('total kcal.') && !recipe.totals.totalKcal) {
          const kcalCell = sheet[XLSX.utils.encode_cell({ r: rowIdx, c: colIdx + 1 })];
          recipe.totals.totalKcal = kcalCell ? cleanStr(kcalCell.w || kcalCell.v) : '';
        }
      }
    }
    
    results.standardRecipes.push(recipe);
  }
}

// --- Parse recetas propuesta.xlsx ---
const propuestaPath = path.join(recipesFolder, "recetas propuesta.xlsx");
if (fs.existsSync(propuestaPath)) {
  const workbook = XLSX.readFile(propuestaPath);
  
  // Sheet 1: Hoja1 (Main recipes)
  const sheet1 = workbook.Sheets["Hoja1"];
  if (sheet1 && sheet1['!ref']) {
    const range = XLSX.utils.decode_range(sheet1['!ref']);
    let currentRecipeName = '';
    for (let r = 3; r <= range.e.r; r++) { // Row 4 is index 3
      const recipeNameCell = sheet1[XLSX.utils.encode_cell({ r, c: 1 })]; // Col B (preparacion)
      const ingredientCell = sheet1[XLSX.utils.encode_cell({ r, c: 4 })]; // Col E (producto)
      const qtyCell = sheet1[XLSX.utils.encode_cell({ r, c: 6 })]; // Col G (cantidad kg)
      const costCell = sheet1[XLSX.utils.encode_cell({ r, c: 8 })]; // Col I (Costo unit S/.)
      
      const recName = recipeNameCell ? cleanStr(recipeNameCell.v) : '';
      const ingName = ingredientCell ? cleanStr(ingredientCell.v) : '';
      const qtyVal = qtyCell ? cleanStr(qtyCell.w || qtyCell.v) : '';
      const costVal = costCell ? cleanStr(costCell.w || costCell.v) : '';
      
      if (recName) {
        currentRecipeName = recName;
      }
      
      if (currentRecipeName && ingName) {
        results.proposedRecipes.push({
          recipe: currentRecipeName,
          ingredient: ingName,
          quantityKg: qtyVal,
          unitCost: costVal
        });
      }
    }
  }
  
  // Sheet 2: sub recetas} (Sub recipes)
  const sheet2 = workbook.Sheets["sub recetas}"];
  if (sheet2 && sheet2['!ref']) {
    const range = XLSX.utils.decode_range(sheet2['!ref']);
    let currentSubRecipeName = '';
    for (let r = 3; r <= range.e.r; r++) {
      const subRecNameCell = sheet2[XLSX.utils.encode_cell({ r, c: 1 })]; // Col B (preparacion)
      const ingredientCell = sheet2[XLSX.utils.encode_cell({ r, c: 4 })]; // Col E (producto)
      const qtyCell = sheet2[XLSX.utils.encode_cell({ r, c: 6 })]; // Col G (cantidad kg)
      const costCell = sheet2[XLSX.utils.encode_cell({ r, c: 8 })]; // Col I (Costo unit S/.)
      
      const subRecName = subRecNameCell ? cleanStr(subRecNameCell.v) : '';
      const ingName = ingredientCell ? cleanStr(ingredientCell.v) : '';
      const qtyVal = qtyCell ? cleanStr(qtyCell.w || qtyCell.v) : '';
      const costVal = costCell ? cleanStr(costCell.w || costCell.v) : '';
      
      if (subRecName) {
        currentSubRecipeName = subRecName;
      }
      
      if (currentSubRecipeName && ingName) {
        results.proposedSubRecipes.push({
          subRecipe: currentSubRecipeName,
          ingredient: ingName,
          quantityKg: qtyVal,
          unitCost: costVal
        });
      }
    }
  }
  
  // Sheet 3: por comprar (Shopping list items)
  const sheet3 = workbook.Sheets["por comprar"];
  if (sheet3 && sheet3['!ref']) {
    const range = XLSX.utils.decode_range(sheet3['!ref']);
    let currentCategory = 'Desconocido';
    for (let r = 3; r <= range.e.r; r++) {
      const colB = sheet3[XLSX.utils.encode_cell({ r, c: 1 })]; // Col B (vegetales or secos or product name)
      const colC = sheet3[XLSX.utils.encode_cell({ r, c: 2 })]; // Col C (details)
      const colD = sheet3[XLSX.utils.encode_cell({ r, c: 3 })]; // Col D (quantity)
      const colE = sheet3[XLSX.utils.encode_cell({ r, c: 4 })]; // Col E (price)
      
      const bVal = colB ? cleanStr(colB.v) : '';
      const cVal = colC ? cleanStr(colC.v) : '';
      const dVal = colD ? cleanStr(colD.v) : '';
      const eVal = colE ? cleanStr(colE.v) : '';
      
      // If it's a category header
      if (bVal && !dVal && !eVal && (bVal === 'vegetales' || bVal === 'secos')) {
        currentCategory = bVal;
        continue;
      }
      
      if (bVal) {
        results.proposedPurchaseItems.push({
          category: currentCategory,
          product: bVal + (cVal ? ` (${cVal})` : ''),
          quantity: dVal,
          priceNote: eVal
        });
      }
    }
  }
}

// --- Parse Tabla de Costos y Analisis de Mermas Ingredientes TBC.xlsx ---
const masterPath = path.join(recipesFolder, "Tabla de Costos y Analisis de Mermas Ingredientes TBC.xlsx");
if (fs.existsSync(masterPath)) {
  const workbook = XLSX.readFile(masterPath);
  const sheet = workbook.Sheets["ingredientes restaurant"];
  if (sheet && sheet['!ref']) {
    const range = XLSX.utils.decode_range(sheet['!ref']);
    let count = 0;
    for (let r = 4; r <= range.e.r; r++) {
      const codeCell = sheet[XLSX.utils.encode_cell({ r, c: 0 })]; // Col A (Codigo)
      const nameCell = sheet[XLSX.utils.encode_cell({ r, c: 2 })]; // Col C (Alimento)
      const nameSci = sheet[XLSX.utils.encode_cell({ r, c: 3 })]; // Col D (Nombre Cientifico)
      const unitCell = sheet[XLSX.utils.encode_cell({ r, c: 4 })]; // Col E (Presentacion)
      const priceCell = sheet[XLSX.utils.encode_cell({ r, c: 5 })]; // Col F (Costo Bs)
      const weightCell = sheet[XLSX.utils.encode_cell({ r, c: 6 })]; // Col G (Peso Total gr)
      const costGramCell = sheet[XLSX.utils.encode_cell({ r, c: 7 })]; // Col H (Costo por g Bs)
      const yieldCell = sheet[XLSX.utils.encode_cell({ r, c: 8 })]; // Col I (Factor Correccion)
      const usdCell = sheet[XLSX.utils.encode_cell({ r, c: 9 })]; // Col J (Costo USD)
      
      const name = nameCell ? cleanStr(nameCell.v) : '';
      if (name) {
        count++;
        if (count <= 15) {
          results.masterIngredientsSample.push({
            code: codeCell ? cleanStr(codeCell.v) : '',
            name,
            scientificName: nameSci ? cleanStr(nameSci.v) : '',
            presentation: unitCell ? cleanStr(unitCell.v) : '',
            costBs: priceCell ? cleanStr(priceCell.w || priceCell.v) : '',
            weightGrams: weightCell ? cleanStr(weightCell.w || weightCell.v) : '',
            costPerGramBs: costGramCell ? cleanStr(costGramCell.w || costGramCell.v) : '',
            correctionFactor: yieldCell ? cleanStr(yieldCell.w || yieldCell.v) : '',
            costUsd: usdCell ? cleanStr(usdCell.w || usdCell.v) : ''
          });
        }
      }
    }
    results.masterIngredientsCount = count;
  }
}

// --- Parse Formato de compras.xlsx ---
const purchasePath = path.join(recipesFolder, "Formato de compras.xlsx");
if (fs.existsSync(purchasePath)) {
  const workbook = XLSX.readFile(purchasePath);
  const sheet = workbook.Sheets["Hoja1"];
  if (sheet && sheet['!ref']) {
    const range = XLSX.utils.decode_range(sheet['!ref']);
    let currentCategory = '';
    let currentSubCategory = '';
    
    for (let r = 0; r <= range.e.r; r++) {
      const colA = sheet[XLSX.utils.encode_cell({ r, c: 0 })]; // Col A
      const colB = sheet[XLSX.utils.encode_cell({ r, c: 1 })]; // Col B (Existencia)
      const valA = colA ? cleanStr(colA.v) : '';
      const valB = colB ? cleanStr(colB.v) : '';
      
      if (valA && !valB && valA.endsWith('.')) {
        // This is a category or subcategory header (e.g. Proteinas. or Carne de res.)
        if (valA.toLowerCase() === 'proteinas.' || valA.toLowerCase() === 'hortalizas.' || valA.toLowerCase() === 'viveres secos.' || valA.toLowerCase() === 'panaderia.' || valA.toLowerCase() === 'limpieza.' || valA.toLowerCase() === 'charcuteria.') {
          currentCategory = valA;
          currentSubCategory = '';
        } else {
          currentSubCategory = valA;
        }
        results.purchaseFormatCategories.push({ category: currentCategory, subCategory: currentSubCategory });
      }
    }
  }
}

// Write the JSON results to scratch
const destFile = "C:\\Users\\cesar\\.gemini\\antigravity\\brain\\b5a17d52-b2ff-4a37-b3b8-f8df6d5a3641\\scratch\\extracted_recipes_details.json";
fs.writeFileSync(destFile, JSON.stringify(results, null, 2), 'utf-8');
console.log("Details extraction complete! Output written to scratch/extracted_recipes_details.json");
console.log(`Standard recipes parsed: ${results.standardRecipes.length}`);
console.log(`Proposed recipes parsed: ${results.proposedRecipes.length}`);
console.log(`Proposed sub-recipes parsed: ${results.proposedSubRecipes.length}`);
console.log(`Proposed purchase list items: ${results.proposedPurchaseItems.length}`);
console.log(`Master ingredients count: ${results.masterIngredientsCount}`);
