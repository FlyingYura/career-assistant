import { useMotion } from "./Experience";
import { ResponsiveContainer, BarChart, Bar, XAxis, Tooltip } from "recharts";
export default function StageChart({
  data,
}: {
  data: { stage: string; count: number }[];
}) {
  const { power } = useMotion();

  return (
    <ResponsiveContainer width="100%" height={210}>
      <BarChart
        data={data}
        aria-label={data.map((d) => d.stage + " " + d.count).join(", ")}
      >
        <XAxis dataKey="stage" tick={{ fill: "var(--muted)", fontSize: 11 }} />
        <Tooltip
          isAnimationActive={power > 0}
          contentStyle={{ background: "var(--surface)" }}
        />
        <Bar
          isAnimationActive={power > 0}
          animationDuration={900 * power}
          dataKey="count"
          fill="var(--accent)"
          radius={[5, 5, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
