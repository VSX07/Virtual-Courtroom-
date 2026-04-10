require('dotenv').config();
async function run() {
  const apiKey = process.env.GEMINI_API_KEY;
  const url = 'https://generativelanguage.googleapis.com/v1beta/models?key=' + apiKey;
  const res = await fetch(url);
  const data = await res.json();
  if (data.error) {
    console.error(data.error);
    return;
  }
  const names = data.models.map(m => m.name);
  console.log(names);
}
run();
