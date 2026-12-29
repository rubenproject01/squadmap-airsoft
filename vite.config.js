import { defineConfig } from "vite";
import fs from "node:fs";

// Detecta las arenas al compilar: cada public/Fields/Arena_<id>.geojson es una
// arena, con sus ficheros opcionales Build_<id> y Others_<id> (entradas).
function arenasPlugin(dir = "public/Fields") {
  const ID = "virtual:arenas";
  return {
    name: "arenas",
    resolveId: (id) => (id === ID ? "\0" + ID : null),
    load(id) {
      if (id !== "\0" + ID) return null;
      const files = fs.readdirSync(dir);
      // Cada capa conserva sus objetos y propiedades; se descartan los vacíos.
      const read = (file) => {
        this.addWatchFile(`${dir}/${file}`);
        return JSON.parse(fs.readFileSync(`${dir}/${file}`, "utf8").replace(/^\uFEFF/, ""));
      };
      const layer = (file) => ({
        type: "FeatureCollection",
        features: (files.includes(file) ? read(file).features : [])
          .filter((f) => f.geometry?.coordinates?.flat(Infinity).length),
      });
      const arenas = files
        .filter((f) => /^Arena_.+\.geojson$/.test(f))
        .sort()
        .map((file) => {
          const key = file.slice("Arena_".length, -".geojson".length);
          this.addWatchFile(`${dir}/${file}`);
          const data = JSON.parse(fs.readFileSync(`${dir}/${file}`, "utf8").replace(/^\uFEFF/, ""));
          const { type, coordinates } = data.features[0].geometry;
          // Admite el perímetro como línea o como polígono.
          const polygon = type === "LineString" ? coordinates
            : type === "MultiPolygon" ? coordinates[0][0] : coordinates[0];
          const middle = (i) => {
            const v = polygon.map((p) => p[i]);
            return (Math.min(...v) + Math.max(...v)) / 2;
          };
          return {
            id: key,
            name: key.replace(/^\d+_/, "").replaceAll("_", " "),
            center: [middle(0), middle(1)],
            polygon,
            entrances: layer(`Others_${key}.geojson`),
            buildings: layer(`Build_${key}.geojson`),
          };
        });
      if (!arenas.length) this.error(`No hay ningún fichero Arena_*.geojson en ${dir}`);
      return `export default ${JSON.stringify(arenas)};`;
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [arenasPlugin()],
  build: { outDir: "dist", sourcemap: false }
});
