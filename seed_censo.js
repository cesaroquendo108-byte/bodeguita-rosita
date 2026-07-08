import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import PocketBase from 'pocketbase';

// Cargar variables de entorno
try {
  const envPath = path.resolve('.env.local');
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (match) {
        const key = match[1];
        let value = match[2] || '';
        if (value.startsWith('"') && value.endsWith('"')) value = value.substring(1, value.length - 1);
        process.env[key] = value.trim();
      }
    }
  }
} catch (e) {}

const PB_URL = process.env.AROCHA_PB_URL || 'https://pb.157.173.104.214.nip.io';
const PB_USER = process.env.AROCHA_PB_USER;
const PB_PASS = process.env.AROCHA_PB_PASS;
const ORG = 'arocha-1';

const FIRST_NAMES = ["Carlos", "Maria", "Jose", "Ana", "Luis", "Carmen", "Juan", "Rosa", "Pedro", "Elena", "Jesus", "Yuleisy", "Kevin", "Miguel", "Brayan", "Yendri", "Gleidys", "Wilmer"];
const LAST_NAMES = ["Perez", "Gonzalez", "Rodriguez", "Gomez", "Fernandez", "Lopez", "Diaz", "Martinez", "Sanchez", "Romero", "Mendoza", "Castillo", "Rojas"];
const GENDERS = ["Masculino", "Femenino"];

function randomChoice(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function generatePerson() {
  const isAdult = Math.random() > 0.3;
  const age = isAdult ? Math.floor(Math.random() * 50) + 18 : Math.floor(Math.random() * 17) + 1;
  const gender = randomChoice(GENDERS);
  const firstName = randomChoice(FIRST_NAMES);
  const lastName = randomChoice(LAST_NAMES);
  
  return {
    // Date.now() es constante dentro del bucle de seed y Math.random()*1000 solo da
    // 1000 valores: con 60 personas colisiona casi seguro (paradoja del cumpleanos).
    // randomUUID garantiza ids unicos aunque se generen en el mismo milisegundo.
    id: `p${Date.now()}${randomUUID().replace(/-/g, '').slice(0, 12)}`,
    orgId: ORG,
    name: `${firstName} ${lastName}`,
    cedula: isAdult ? `V-${Math.floor(Math.random() * 20000000) + 10000000}` : '',
    age: age,
    gender: gender,
    phone: isAdult ? `0414${Math.floor(Math.random() * 9000000) + 1000000}` : '',
    familyGroup: `Familia ${lastName}`,
    presence: 'Presente',
    schooling: 'No aplica',
    employment: 'No aplica',
    skills: 'Sin experiencia técnica',
    email: '',
    state: 'Miranda',
    municipality: 'Sucre',
    parish: 'Petare',
    bed: `Cama ${Math.floor(Math.random() * 50) + 1}`
  };
}

async function run() {
  if (!PB_USER || !PB_PASS) {
    console.log('Error: Configura AROCHA_PB_USER y AROCHA_PB_PASS en .env.local');
    return;
  }

  const pb = new PocketBase(PB_URL);
  try {
    console.log(`Intentando autenticar con: ${PB_USER}`);
    try {
      await pb.collection('users').authWithPassword(PB_USER, PB_PASS);
    } catch (err) {
      console.log('Falló auth en users, intentando como admin...');
      await pb.admins.authWithPassword(PB_USER, PB_PASS);
    }
    console.log('✅ Autenticación exitosa.');
    
    // Obtener dataset de people
    const listRes = await pb.collection('datasets').getList(1, 1, {
      filter: `orgId = "${ORG}" && name = "people"`
    });

    let peopleData = [];
    let recordId = null;

    if (listRes.items.length > 0) {
      recordId = listRes.items[0].id;
      peopleData = listRes.items[0].data || [];
    }

    console.log(`Población actual: ${peopleData.length} personas.`);
    
    for (let i = 0; i < 60; i++) {
      peopleData.push(generatePerson());
    }

    if (recordId) {
      await pb.collection('datasets').update(recordId, { data: peopleData });
    } else {
      await pb.collection('datasets').create({ orgId: ORG, name: 'people', data: peopleData });
    }

    console.log('🎉 60 personas agregadas con éxito al censo.');

  } catch (e) {
    console.error('Error:', e.message);
  }
}

run();
