import type { Area } from './model';

const art: Record<Area, React.ReactNode> = {
  land: (
    <>
      <path fill="#c4d698" d="M3 23 18 12l26 8-14 15z" />
      <path strokeDasharray="3 3" d="M7 22 19 15l20 6-10 10z" />
      <path fill="#fff8e9" d="m20 23 18-4 6 20-18 4z" />
      <path d="m26 27 10-2m-9 6 10-2" />
      <circle cx="35" cy="35" r="3" />
    </>
  ),
  design: (
    <>
      <path fill="#e0eff1" d="M6 8h34v32H6z" />
      <path d="M12 14h21v20H12V14m11 0v9h10m-21 2h6" />
      <path d="M43 17v26H17z" fill="#ffbf68" />
      <path d="M38 30v8h-8z" fill="white" />
    </>
  ),
  site: (
    <>
      <path d="M6 36h36M18 8h10l3 9q8 3 9 13H6q1-10 9-13z" fill="#ffbc53" />
      <path d="m17 10 2 12m10-12-2 12M5 30h37v5H5z" />
    </>
  ),
  foundation: (
    <>
      <path d="m3 29 20-8 21 8v8l-21 7-20-7z" fill="#d8ccc0" />
      <path d="m3 29 20 7 21-7M23 36v8" />
      <path fill="#f9f3e8" d="m15 29 1-13h15l1 13-9 3z" />
      <path d="M19 23V5m8 18V5m-11 4h14m-14 6h14" />
    </>
  ),
  structure: (
    <>
      <path fill="#fff6e5" d="M7 40V15L24 5l17 10v25z" />
      <path d="M4 18 24 5l20 13M12 16v24m24 0V16M6 24h36v4H6z" />
      <path d="M19 40V29h11v11m-10-23h8v7h-8z" />
    </>
  ),
  roof: (
    <>
      <path d="M8 16h32v24H8zM8 24h32M8 32h32M24 16v8m0 8v8M16 24v8m16-8v8" />
      <path fill="#98c3bf" d="M4 17 16 6h28L34 17z" />
    </>
  ),
  plumbing: (
    <>
      <path fill="#a7d9e0" d="M5 39V25a12 12 0 0 1 12-12h21v9H19q-5 0-5 5v12z" />
      <path fill="#fff1d7" d="M3 35h14v6H3zm29-24h6v14h-6z" />
      <path fill="#68b7ce" d="M36 29q-10 12 0 13 10-1 0-13z" />
    </>
  ),
  water: (
    <>
      <path fill="#bae1e9" d="M4 32q5-5 10 0t10 0 10 0 10 0v8H4z" />
      <path d="M12 35V15h13v20M8 15h22v5H8zM24 8H10m8 0v6m4-6 16 8m-12 7h10v5" />
    </>
  ),
  electrical: (
    <>
      <rect x="8" y="5" width="32" height="38" rx="4" fill="#fff6df" />
      <path fill="#ffc353" d="M25 10 15 26h8l-2 12 12-19h-9z" />
    </>
  ),
  utilities: (
    <>
      <rect x="7" y="6" width="34" height="28" rx="4" fill="#d0e6e4" />
      <path d="M13 22a11 11 0 0 1 22 0zm11 0 5-7M18 35v8m12-8v8M17 28h14" />
    </>
  ),
  finishes: (
    <>
      <path d="M5 11h23v27H5z" fill="#ffe1bd" />
      <path d="m5 30 19-19M11 38l17-17" />
      <rect x="15" y="7" width="26" height="11" rx="3" />
      <path fill="none" d="M41 12h3v11H30v10" />
      <path d="M27 30h6v12h-6z" />
    </>
  ),
  interiors: (
    <>
      <rect x="9" y="10" width="30" height="25" rx="5" fill="#f6bc84" />
      <path d="M4 24q5-6 9 0v5h22v-5q5-6 9 0v13H4zm6 14v4m27-4v4M24 11v17" />
    </>
  ),
  outdoor: (
    <>
      <path fill="#c1d997" d="M4 25 13 6l9 19zm22 0 8-17 10 17z" />
      <path d="M12 26v13m22-13v13M4 33h40M4 40h40M24 28v15" />
    </>
  ),
};

export function AreaArt({ area }: { area: Area }) {
  return (
    <svg
      className="area-art"
      aria-hidden
      viewBox="0 0 48 48"
      fill="#ffa47b"
      stroke="#513a30"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {art[area]}
    </svg>
  );
}

// Draw the two facades in local coordinates, then project them around the corner column.
