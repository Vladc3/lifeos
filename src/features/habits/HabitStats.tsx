import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ui } from "../../i18n";
import { monthStats, type StatsRow } from "../../lib/stats";
import { ProgressRing } from "../goals/GoalsScreen";
import { HabitLabel } from "../CategoryIcon";

const t = ui.stats;

/** HAB-08: the month above the matrix. All numbers come from src/lib/stats.ts. */
export function HabitStats(props: {
  rows: StatsRow[];
  month: string;
  today: string;
}) {
  const { percent, trend, top, votes } = monthStats(
    props.rows,
    props.month,
    props.today,
  );
  if (percent === null && votes.length === 0)
    return <p className="text-text-muted">{t.empty}</p>;

  return (
    <section
      aria-label={t.heading}
      className="panel grid gap-x-8 gap-y-6 md:grid-cols-[minmax(0,1fr)_15rem]"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          {percent !== null && <ProgressRing percent={percent} over={false} />}
          <div>
            <h3 className="label">{t.heading}</h3>
            <p className="text-4xl font-semibold tracking-tight">
              {percent === null ? t.none : ui.percent(percent)}
            </p>
          </div>
        </div>
        {trend.some((d) => d.percent !== null) && (
          <div>
            <h3 className="label mb-2">{t.trend}</h3>
            <ResponsiveContainer width="100%" height={140}>
              <LineChart
                data={trend}
                title={t.trend}
                margin={{ top: 6, right: 6, bottom: 0, left: 0 }}
              >
                <CartesianGrid vertical={false} stroke="var(--color-border)" />
                <XAxis
                  dataKey="day"
                  stroke="var(--color-text-muted)"
                  tickLine={false}
                  fontSize={12}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 50, 100]}
                  tickFormatter={(value) =>
                    ui.percent(Number(value)).replace(" ", "\u00a0")
                  } // no line break
                  stroke="var(--color-text-muted)"
                  tickLine={false}
                  axisLine={false}
                  fontSize={12}
                  width={52}
                />
                <Tooltip
                  cursor={{ stroke: "var(--color-text-muted)" }}
                  contentStyle={{
                    background: "var(--color-surface)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 6,
                    color: "var(--color-text)",
                  }}
                  itemStyle={{ color: "var(--color-text)" }}
                  labelFormatter={(day) => ui.finance.day(Number(day))}
                  formatter={(value) => ui.percent(Number(value))}
                />
                <Line
                  dataKey="percent"
                  name={t.heading}
                  stroke="var(--color-text)"
                  strokeWidth={2}
                  // A lone day has no line to draw, so it needs its dot.
                  dot={{ r: 2, fill: "var(--color-text)" }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
            {props.rows.some((r) => r.habit.frequency === "weekly_count") && (
              <p className="mt-1 text-sm text-text-muted">{t.trendHint}</p>
            )}
          </div>
        )}
      </div>
      <div className="space-y-6">
        {top.length > 0 && (
          <div>
            <h3 className="label mb-2">{t.top}</h3>
            <ol className="space-y-1.5">
              {top.map((habit, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    <HabitLabel habit={habit} />
                  </span>
                  <span className="whitespace-nowrap">
                    {ui.percent(habit.percent)}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {votes.length > 0 && (
          <div>
            <h3 className="label mb-2">{t.votes}</h3>
            <ul className="space-y-1.5">
              {votes.map(({ identity, count }) => (
                <li key={identity} className="flex justify-between gap-3">
                  <span className="min-w-0">{identity}</span>
                  <span className="whitespace-nowrap">{t.vote(count)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
