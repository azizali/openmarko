// Pictures in the mock. A picked or snapped photo is shrunk and kept as a data address so it survives a reload;
// nothing is sent anywhere. A "made" picture is a stand-in drawing: the product would ask an image model.

/** A photo from the device, shrunk to fit and kept as a data address. */
export function fileToImage(file: File, max = 1200): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
}

const palettes = [
  ["#f4d9c6", "#e8a87c", "#41506b"],
  ["#dbe7e4", "#8fb8ad", "#2f4858"],
  ["#f6e7c1", "#e0b75e", "#5b4636"],
  ["#e3e0f3", "#a79fd6", "#3a3559"],
];

/** A stand-in for a picture made from a description: a soft scene with the description under it. */
export function madeImage(about: string, n = 0): string {
  const [a, b, c] = palettes[n % palettes.length];
  const text = about
    .trim()
    .slice(0, 60)
    .replace(/[<&>"]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" viewBox="0 0 1200 1200">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="1200" height="1200" fill="url(#g)"/>
<circle cx="${860 - n * 90}" cy="330" r="150" fill="#fff" opacity=".55"/>
<path d="M0 820 Q300 ${640 + n * 30} 600 780 T1200 720 V1200 H0Z" fill="${c}" opacity=".85"/>
<path d="M0 940 Q340 820 700 930 T1200 880 V1200 H0Z" fill="${c}"/>
<text x="600" y="1090" text-anchor="middle" font-family="system-ui,sans-serif" font-size="34" fill="#fff" opacity=".9">${text}</text>
</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
