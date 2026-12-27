// Seven-pixel, proportional bitmap alphabet. Each byte is one column, top bit first.
const glyphs: Record<string, string> = {
  " ": "000000",
  "!": "7d",
  ".": "01",
  ":": "14",
  "-": "080808",
  A: "3f4848483f",
  B: "7f49494936",
  C: "3e41414122",
  D: "7f4141221c",
  E: "7f494941",
  F: "7f484840",
  G: "3e4149492e",
  H: "7f0808087f",
  I: "417f41",
  J: "0201417e",
  K: "7f08142241",
  L: "7f010101",
  M: "7f2010207f",
  N: "7f2010087f",
  O: "3e4141413e",
  P: "7f48484830",
  Q: "3e4145433f",
  R: "7f484c4a31",
  S: "3249494926",
  T: "40407f4040",
  U: "7e0101017e",
  V: "7c0201027c",
  W: "7e010e017e",
  X: "6314081463",
  Y: "60100f1060",
  Z: "4345495161",
  a: "021515150f",
  b: "7f1111110e",
  c: "0e111111",
  d: "0e1111117f",
  e: "0e1515150c",
  f: "103f50",
  g: "0c1313131e",
  h: "7f1010100f",
  i: "5f",
  j: "01015e",
  k: "7f040a11",
  l: "7e01",
  m: "1f101f100f",
  n: "1f1010100f",
  o: "0e1111110e",
  p: "1f14141408",
  q: "081414141f",
  r: "1f081010",
  s: "09151512",
  t: "107e1101",
  u: "1e0101011f",
  v: "1c0201021c",
  w: "1e0106011e",
  x: "110a040a11",
  y: "181505051e",
  z: "13151911",
  "0": "3e4141413e",
  "1": "11217f0101",
  "2": "2345454529",
  "3": "2241494936",
  "4": "0c14247f04",
  "5": "7249494946",
  "6": "3e49494926",
  "7": "4047485060",
  "8": "3649494936",
  "9": "324949493e",
};

export function Letters({ text }: { text: string }) {
  let width = 0;
  let path = "";
  for (const char of text) {
    const columns = glyphs[char]?.match(/../g) ?? [];
    for (const column of columns) {
      for (let row = 0; row < 7; row++) {
        if (Number.parseInt(column, 16) & (64 >> row)) {
          path += `M${width} ${row}h1v1h-1z`;
        }
      }
      width++;
    }
    width++;
  }
  return (
    <span className="letters">
      <span className="reader">{text}</span>
      <svg aria-hidden="true" viewBox={`0 0 ${width - 1} 7`} shapeRendering="crispEdges">
        <path fill="currentColor" d={path} />
      </svg>
    </span>
  );
}
