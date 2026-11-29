"use client";

import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDate } from "@/lib/date";

// Expects attempts sorted oldest -> newest.
export default function ScoreTrendChart({ attempts, limit = 10, unit = "latihan" }) {
  if (attempts.length < 2) {
    return (
      <div className="card flex h-40 items-center justify-center text-center text-xs text-neutral-400">
        Kerjakan minimal 2 {unit} untuk melihat tren nilai.
      </div>
    );
  }

  const data = attempts.slice(-limit).map((a, i) => ({
    label: formatDate(a.createdAt, { day: "2-digit", month: "2-digit" }) || `#${i + 1}`,
    score: a.score,
  }));

  return (
    <div className="card">
      <p className="mb-2 text-xs font-semibold text-neutral-500">
        Tren Nilai ({data.length} {unit} terakhir)
      </p>
      <div className="h-40">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 5, right: 8, bottom: 0, left: -20 }}>
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#ffa57d" }} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#ffa57d" }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#ffc7ad" }}
              formatter={(value) => [value, "Nilai"]}
            />
            <Line
              type="monotone"
              dataKey="score"
              stroke="#f75b2b"
              strokeWidth={2.5}
              dot={{ r: 3, fill: "#f75b2b" }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
