import { useMemo } from "react";

import { useSetupStore } from "@/stores/setup-store";

/** Isometric 3D-looking map of a small hotel — two floors stacked,
 *  rooms shown as flat tiles on each floor slab, the guest's room
 *  glowing gold so they instantly find it. Pure SVG (no Three.js)
 *  so it boots instantly on any tablet without a GPU. */

interface HotelMap3DProps {
  /** Inclusive ranges for each floor. The seed data ships rooms
   *  101–105 on floor 1 and 201–205 on floor 2; override per hotel. */
  floors?: Array<{ floor: number; rooms: number[] }>;
  /** Highlight the room the tablet is bound to. */
  currentRoom?: number | null;
}

const DEFAULT_FLOORS = [
  { floor: 1, rooms: [101, 102, 103, 104, 105] },
  { floor: 2, rooms: [201, 202, 203, 204, 205] },
];

// Isometric tilt constants — 2:1 cabinet projection. ``DX`` is the
// horizontal offset per cell on the "depth" axis (front-to-back),
// ``DY`` is the vertical offset (lifts the back row up).
const DX = 18;
const DY = 10;
const CELL_W = 50; // top face cell width
const CELL_H = 50; // top face cell depth
const FLOOR_GAP = 80; // vertical gap between stacked floor slabs

interface FloorBoxProps {
  floor: number;
  rooms: number[];
  /** Y offset for this floor (top of slab in SVG units). */
  baseY: number;
  currentRoom: number | null | undefined;
}

function FloorBox({ floor, rooms, baseY, currentRoom }: FloorBoxProps) {
  // Layout rooms in a 5-wide single row by default; wrap to 2 rows if
  // > 5 to keep the slab readable.
  const cols = Math.min(5, rooms.length);
  const slabW = cols * CELL_W;
  // Slab top face (a parallelogram in 2D, becomes a 3D floor in iso).
  const topLeft = { x: 0, y: baseY };
  const topRight = { x: slabW, y: baseY };
  const backLeft = { x: DX, y: baseY - DY };
  const backRight = { x: slabW + DX, y: baseY - DY };
  const slabH = 18; // floor slab thickness
  const frontBL = { x: 0, y: baseY + slabH };
  const frontBR = { x: slabW, y: baseY + slabH };
  const sideBR = { x: slabW + DX, y: baseY + slabH - DY };

  return (
    <g>
      {/* Right side panel (lit warmly) */}
      <polygon
        points={`${topRight.x},${topRight.y} ${backRight.x},${backRight.y} ${sideBR.x},${sideBR.y} ${frontBR.x},${frontBR.y}`}
        fill="#B8864F"
      />
      {/* Front panel */}
      <polygon
        points={`${topLeft.x},${topLeft.y} ${topRight.x},${topRight.y} ${frontBR.x},${frontBR.y} ${frontBL.x},${frontBL.y}`}
        fill="#D4A574"
      />
      {/* Top face (the floor itself) */}
      <polygon
        points={`${topLeft.x},${topLeft.y} ${topRight.x},${topRight.y} ${backRight.x},${backRight.y} ${backLeft.x},${backLeft.y}`}
        fill="#F5EDE0"
        stroke="#B8864F"
        strokeWidth="1"
      />

      {/* Floor label on the front panel */}
      <text
        x={6}
        y={baseY + slabH - 5}
        fontSize="9"
        fontWeight="600"
        fill="#FAF6EE"
        fontFamily="system-ui, sans-serif"
      >
        Floor {floor}
      </text>

      {/* Rooms on top — each room a small tile with its number. */}
      {rooms.slice(0, cols).map((roomNum, i) => {
        const cx = i * CELL_W + 6;
        const cy = baseY + 6;
        const w = CELL_W - 10;
        const h = CELL_H - 14;
        const isCurrent = currentRoom === roomNum;
        return (
          <g key={roomNum}>
            <rect
              x={cx}
              y={cy}
              width={w}
              height={h}
              rx={4}
              fill={isCurrent ? "#D4A574" : "#FFFFFF"}
              stroke={isCurrent ? "#8A6238" : "#E0BF92"}
              strokeWidth={isCurrent ? 2.5 : 1}
            />
            <text
              x={cx + w / 2}
              y={cy + h / 2 + 4}
              fontSize="12"
              fontWeight={isCurrent ? "700" : "500"}
              fill={isCurrent ? "#FFFFFF" : "#1F3864"}
              textAnchor="middle"
              fontFamily="system-ui, sans-serif"
            >
              {roomNum}
            </text>
            {isCurrent && (
              <>
                {/* Star marker hovering above the current room. */}
                <text
                  x={cx + w / 2}
                  y={cy - 2}
                  fontSize="11"
                  textAnchor="middle"
                  fill="#8A6238"
                >
                  ★
                </text>
              </>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Ground-floor amenity strip — lobby + pool + restaurant icons placed
 *  just below the bottom floor slab to give the map a "lived-in"
 *  feel. */
function GroundStrip({ baseY, width }: { baseY: number; width: number }) {
  const amenities = [
    { label: "Lobby", icon: "🛎", x: 0 },
    { label: "Restaurant", icon: "🍽", x: width * 0.35 },
    { label: "Pool", icon: "🏊", x: width * 0.7 },
  ];
  return (
    <g transform={`translate(0, ${baseY})`}>
      <rect
        x={DX / 2}
        y={0}
        width={width + DX}
        height={36}
        rx={4}
        fill="#1F3864"
        opacity={0.06}
      />
      {amenities.map((a) => (
        <g key={a.label} transform={`translate(${a.x + 12}, 8)`}>
          <text fontSize="14" y={12}>
            {a.icon}
          </text>
          <text
            x={20}
            y={14}
            fontSize="10"
            fill="#1F3864"
            fontFamily="system-ui, sans-serif"
            fontWeight="500"
          >
            {a.label}
          </text>
        </g>
      ))}
    </g>
  );
}

export function HotelMap3D({
  floors = DEFAULT_FLOORS,
  currentRoom,
}: HotelMap3DProps) {
  const setupRoomNumber = useSetupStore((s) => s.roomNumber);
  const myRoom = useMemo(() => {
    if (currentRoom !== undefined) return currentRoom;
    const n = setupRoomNumber ? parseInt(setupRoomNumber, 10) : NaN;
    return Number.isFinite(n) ? n : null;
  }, [currentRoom, setupRoomNumber]);

  // Sort floors descending so floor N is on top (matches real-world
  // intuition: higher floor = higher on screen).
  const sorted = [...floors].sort((a, b) => b.floor - a.floor);
  const maxCols = Math.max(...sorted.map((f) => f.rooms.length), 5);
  const slabW = maxCols * CELL_W;
  const totalWidth = slabW + DX + 20;
  const totalHeight = sorted.length * FLOOR_GAP + 60;

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${totalWidth} ${totalHeight}`}
        className="w-full max-w-md mx-auto"
        style={{ filter: "drop-shadow(0 6px 16px rgba(31,56,100,0.18))" }}
        role="img"
        aria-label="Hotel 3D map"
      >
        {sorted.map((f, idx) => (
          <FloorBox
            key={f.floor}
            floor={f.floor}
            rooms={f.rooms}
            baseY={20 + idx * FLOOR_GAP}
            currentRoom={myRoom}
          />
        ))}
        <GroundStrip baseY={20 + sorted.length * FLOOR_GAP} width={slabW} />
      </svg>

      {myRoom && (
        <p className="mt-2 text-center text-xs text-secondary-500">
          <span
            className="inline-block h-2 w-2 rounded-sm align-middle"
            style={{ background: "#D4A574" }}
          />{" "}
          You are in Room <span className="font-semibold">{myRoom}</span>
        </p>
      )}
    </div>
  );
}
