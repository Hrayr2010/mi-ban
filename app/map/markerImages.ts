import type mapboxgl from "mapbox-gl";

function markerSvg(icon: "basket" | "stamp" | "pin") {
  const icons = {
    basket: '<path d="M23 30h22l-2.4 13.8a4 4 0 0 1-4 3.3h-9.2a4 4 0 0 1-4-3.3L23 30Z" fill="none" stroke="#8d212d" stroke-width="3.4" stroke-linejoin="round"/><path d="M28.8 30c1-6 3.8-8.7 5.2-8.7s4.2 2.7 5.2 8.7" fill="none" stroke="#8d212d" stroke-width="3.4" stroke-linecap="round"/><path d="M30 37h8" stroke="#8d212d" stroke-width="3.2" stroke-linecap="round"/>',
    stamp: '<path d="M27 20h14v9a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5V20Z" fill="none" stroke="#8d212d" stroke-width="3.3" stroke-linejoin="round"/><path d="M24 36h20l3.2 8.5H20.8L24 36Z" fill="none" stroke="#8d212d" stroke-width="3.3" stroke-linejoin="round"/><path d="M21 48h26" stroke="#8d212d" stroke-width="3.6" stroke-linecap="round"/><path d="M31 26h6" stroke="#8d212d" stroke-width="3" stroke-linecap="round"/>',
    pin: '<path d="M34 49s12.5-11.2 12.5-21.5A12.5 12.5 0 0 0 34 15a12.5 12.5 0 0 0-12.5 12.5C21.5 37.8 34 49 34 49Z" fill="none" stroke="#8d212d" stroke-width="3.4" stroke-linejoin="round"/><circle cx="34" cy="27.5" r="5" fill="none" stroke="#8d212d" stroke-width="3.2"/>',
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="68" height="68" viewBox="0 0 68 68"><filter id="shadow" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#111318" flood-opacity=".26"/></filter><g filter="url(#shadow)"><circle cx="34" cy="34" r="24" fill="#fbfff4" stroke="#8d212d" stroke-width="4"/><circle cx="34" cy="34" r="14.5" fill="#fff" stroke="#8d212d" stroke-width="2.6" opacity=".28"/>${icons[icon]}</g></svg>`;
}

function addSvgImage(map: mapboxgl.Map, id: string, svg: string) {
  return new Promise<void>((resolve, reject) => {
    if (map.hasImage(id)) return resolve();
    const image = new Image(68, 68);
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 68;
      canvas.height = 68;
      const context = canvas.getContext("2d");
      if (!context) return reject(new Error("marker_canvas_unavailable"));
      context.drawImage(image, 0, 0, 68, 68);
      map.addImage(id, context.getImageData(0, 0, 68, 68), { pixelRatio: 1 });
      resolve();
    };
    image.onerror = () => reject(new Error("marker_image_failed"));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

export function addMarkerImages(map: mapboxgl.Map) {
  return Promise.all([
    addSvgImage(map, "passport-buy-marker", markerSvg("basket")),
    addSvgImage(map, "passport-stamp-marker", markerSvg("stamp")),
    addSvgImage(map, "passport-sticker-marker", markerSvg("pin")),
  ]).then(() => undefined);
}
