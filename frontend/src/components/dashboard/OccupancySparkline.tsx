import { Line, LineChart, ResponsiveContainer } from "recharts";

interface OccupancySparklineProps {
  /** Occupancy percentages, oldest to newest. */
  data: number[];
}

/** A tiny, axis-free 7-day occupancy trend line. */
export function OccupancySparkline({ data }: OccupancySparklineProps) {
  const points = data.map((value, index) => ({ index, value }));

  return (
    <ResponsiveContainer width="100%" height={36}>
      <LineChart
        data={points}
        margin={{ top: 2, right: 0, bottom: 2, left: 0 }}
      >
        <Line
          type="monotone"
          dataKey="value"
          stroke="#199473"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
