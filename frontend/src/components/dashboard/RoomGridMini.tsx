import { useNavigate } from "react-router-dom";

import type { ApiRoom } from "@/api/dashboard";
import { cn } from "@/lib/utils";

/** Status -> background colour for a room tile. */
const STATUS_STYLE: Record<string, string> = {
  available: "bg-success-100 text-success-800 hover:bg-success-200",
  occupied: "bg-info-100 text-info-800 hover:bg-info-200",
  dirty: "bg-warning-100 text-warning-800 hover:bg-warning-200",
  cleaning: "bg-info-100 text-info-800 hover:bg-info-200",
  maintenance: "bg-danger-100 text-danger-800 hover:bg-danger-200",
  out_of_service: "bg-navy-100 text-navy-700 hover:bg-navy-200",
};

/** A compact 5×2 grid of the first 10 rooms; clicking opens the rooms page. */
export function RoomGridMini({ rooms }: { rooms: ApiRoom[] }) {
  const navigate = useNavigate();
  const tiles = rooms.slice(0, 10);

  return (
    <div className="grid grid-cols-5 gap-2">
      {tiles.map((room) => (
        <button
          key={room.id}
          type="button"
          onClick={() => navigate(`/rooms?room=${room.number}`)}
          className={cn(
            "flex aspect-square flex-col items-center justify-center rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-ring",
            STATUS_STYLE[room.status] ?? STATUS_STYLE.out_of_service,
          )}
        >
          <span className="text-base font-semibold">{room.number}</span>
          <span className="text-[10px] capitalize">
            {room.status.replace(/_/g, " ")}
          </span>
        </button>
      ))}
    </div>
  );
}
