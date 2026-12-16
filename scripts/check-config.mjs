import fs from "node:fs";
const s=fs.readFileSync("src/firebase-config.js","utf8");
const missing=["apiKey","authDomain","databaseURL","projectId","appId"].filter(k=>new RegExp(`${k}:\\s*""`).test(s));
if(missing.length){console.error("Faltan valores Firebase:",missing.join(", "));process.exitCode=1;}
else console.log("Configuración Firebase parece completa.");