async function checkAuth() {
  try {
    const res = await fetch('https://pb.157.173.104.214.nip.io/api/collections/users/auth-methods');
    const data = await res.json();
    console.log('Status:', res.status);
    console.log('Auth Methods:', JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('Fetch error:', e.message);
  }
}

checkAuth();
