"use client";

import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";

// Renders a donut gauge for a 0-100 score, with the number in the center.
export default function ScoreDonut({ score, label }) {
  const hasScore = score !== null && score !== undefined;
  const value = hasScore ? score : 0;
  const data = [
    { name: "score", value },
    { name: "rest", value: Math.max(0, 100 - value) },
  ];

  return (
    <div className="card flex flex-col items-center gap-1 py-3">
      <div className="relative h-28 w-28">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              startAngle={90}
              endAngle={-270}
              innerRadius="72%"
              outerRadius="100%"
              stroke="none"
              isAnimationActive={false}
            >
              <Cell fill="#26a862" />
              <Cell fill="#e7f5ec" />
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold text-brand-700">{hasScore ? value : "-"}</span>
        </div>
      </div>
      <span className="text-xs text-brand-500">{label}</span>
    </div>
  );
}
