import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';

interface ChartData {
  date: string;
  attendance: number;
  total: number;
}

interface AttendanceChartProps {
  data: ChartData[];
  title?: string;
}

export function AttendanceChart({ data, title = 'Attendance Trend' }: AttendanceChartProps) {
  const chartData = data.map((item, i, arr) => {
    const percentage = item.total > 0 ? Math.round((item.attendance / item.total) * 100) : 0;
    const prevPercentage = i > 0 && arr[i - 1].total > 0
      ? Math.round((arr[i - 1].attendance / arr[i - 1].total) * 100)
      : percentage;
    return {
      ...item,
      percentage,
      prevPercentage,
      isUp: percentage >= prevPercentage,
      absent: item.total - item.attendance,
    };
  });

  const getBarColor = (entry: typeof chartData[0]) => {
    if (entry.percentage >= 75) return 'hsl(142, 71%, 45%)';  // green
    if (entry.percentage >= 50) return 'hsl(38, 92%, 50%)';   // amber
    return 'hsl(0, 84%, 60%)';                                 // red
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-display">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="date"
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value) => `${value}%`}
                domain={[0, 100]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '8px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
                }}
                labelStyle={{ color: 'hsl(var(--foreground))', fontWeight: 600 }}
                formatter={(value: number, name: string) => {
                  if (name === 'percentage') return [`${value}%`, 'Attendance Rate'];
                  return [value, name];
                }}
              />
              <Bar dataKey="percentage" radius={[4, 4, 0, 0]} maxBarSize={40}>
                {chartData.map((entry, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={getBarColor(entry)}
                    stroke={getBarColor(entry)}
                    strokeWidth={1}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        {/* Legend */}
        <div className="flex items-center justify-center gap-6 mt-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: 'hsl(142, 71%, 45%)' }} />
            <span>≥75% (Good)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: 'hsl(38, 92%, 50%)' }} />
            <span>50-74% (Warning)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: 'hsl(0, 84%, 60%)' }} />
            <span>&lt;50% (Critical)</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
