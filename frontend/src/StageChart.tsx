import { useText } from "./i18n";
import { ResponsiveContainer, BarChart, Bar, XAxis, Tooltip } from "recharts";
export default function StageChart({
  data,
}: {
  data: { stage: string; count: number }[];
}) {
  const t = useText();

  return (
    <ResponsiveContainer width="100%" height={210}>
      <BarChart data={data}>
        <XAxis dataKey="stage" tick={{ fill: "var(--muted)", fontSize: 11 }} />
        <Tooltip contentStyle={{ background: "var(--surface)" }} />
        <Bar dataKey="count" fill="var(--accent)" radius={[5, 5, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
